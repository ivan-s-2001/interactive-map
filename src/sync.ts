import { useEffect, useRef, useState } from "react";
import type { Auth, State } from "../shared/model";
import { applyPatch } from "../shared/model";
import { api } from "./api";
export function useSync(auth: Auth | null, onError: (s: string) => void) {
  const [state, setState] = useState<State | null>(null),
    [status, setStatus] = useState<"connecting" | "online" | "offline">(
      "connecting",
    ),
    [pending, setPending] = useState(0);
  const socket = useRef<WebSocket | null>(null),
    waiting = useRef(
      new Map<
        string,
        {
          resolve: () => void;
          reject: (e: Error) => void;
          timer: ReturnType<typeof setTimeout>;
        }
      >(),
    );
  const err = useRef(onError);
  err.current = onError;
  useEffect(() => {
    setState(null);
    if (!auth) return;
    let disposed = false,
      timer: ReturnType<typeof setTimeout>,
      attempt = 0;
    const failPending = () => {
      waiting.current.forEach((p) => {
        clearTimeout(p.timer);
        p.reject(
          Error("Соединение потеряно. Проверьте состояние перед повтором"),
        );
      });
      waiting.current.clear();
      setPending(0);
    };
    const connect = async () => {
      if (disposed) return;
      setStatus(attempt ? "offline" : "connecting");
      try {
        const { ticket } = await api("ticket", {}, auth);
        if (disposed) return;
        const ws = new WebSocket(
          `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/ws?ticket=${ticket}`,
        );
        socket.current = ws;
        ws.onmessage = (e) => {
          const m = JSON.parse(e.data);
          if (m.type === "snapshot") {
            setState(m.state);
            setStatus("online");
            attempt = 0;
          }
          if (m.type === "presence")
            setState((s) => (s ? { ...s, participants: m.participants } : s));
          if (m.type === "patch")
            setState((s) => (s ? applyPatch(s, m.patch) : s));
          if (m.type === "ack" || m.type === "error") {
            const p = waiting.current.get(m.opId);
            if (p) {
              clearTimeout(p.timer);
              waiting.current.delete(m.opId);
              setPending(waiting.current.size);
              if (m.type === "error") p.reject(Error(m.error));
              else {
                setState((s) => (s ? applyPatch(s, m.patch) : s));
                p.resolve();
              }
            }
          }
        };
        ws.onclose = () => {
          if (disposed) return;
          failPending();
          setStatus("offline");
          timer = setTimeout(connect, Math.min(1000 * 2 ** attempt++, 15000));
        };
        ws.onerror = () => ws.close();
      } catch {
        if (!disposed) {
          setStatus("offline");
          timer = setTimeout(connect, Math.min(1000 * 2 ** attempt++, 15000));
        }
      }
    };
    connect();
    return () => {
      disposed = true;
      clearTimeout(timer);
      socket.current?.close();
      failPending();
    };
  }, [auth?.gameId, auth?.participantId]);
  const send = async (command: Record<string, unknown>) => {
    try {
      if (socket.current?.readyState !== WebSocket.OPEN || status !== "online")
        throw Error("Нет соединения. Изменения пока недоступны");
      const opId = crypto.randomUUID();
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          waiting.current.delete(opId);
          setPending(waiting.current.size);
          reject(Error("Сервер не подтвердил действие. Проверьте состояние"));
        }, 12000);
        waiting.current.set(opId, { resolve, reject, timer });
        setPending(waiting.current.size);
        socket.current!.send(JSON.stringify({ ...command, opId }));
      });
      return true;
    } catch (e) {
      err.current((e as Error).message);
      return false;
    }
  };
  return { state, status, pending, send };
}
