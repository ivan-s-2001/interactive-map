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
    live = useRef(false),
    generation = useRef(0),
    httpPending = useRef(0),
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
    generation.current++;
    setState(null);
    if (!auth) return;
    let disposed = false,
      timer: ReturnType<typeof setTimeout>,
      attempt = 0,
      refreshing = false,
      hasSnapshot = false,
      handshake: ReturnType<typeof setTimeout> | undefined;
    live.current = false;
    const refresh = async () => {
      if (disposed || refreshing || live.current) return;
      refreshing = true;
      try {
        const snapshot = await api<State>("state", undefined, auth);
        if (!disposed && !live.current) {
          setState(s => !s || snapshot.revision >= s.revision ? snapshot : s);
          hasSnapshot = true;
          setStatus("online");
        }
      } catch { if (!disposed && !live.current) setStatus("offline"); }
      finally { refreshing = false; }
    };
    const poll = setInterval(refresh, 3000);
    void refresh();
    const failPending = () => {
      waiting.current.forEach((p) => {
        clearTimeout(p.timer);
        p.reject(
          Error("Соединение потеряно. Проверьте состояние перед повтором"),
        );
      });
      waiting.current.clear();
      setPending(httpPending.current);
    };
    const connect = async () => {
      if (disposed) return;
      if (!hasSnapshot) setStatus(attempt ? "offline" : "connecting");
      try {
        const { ticket } = await api("ticket", {}, auth);
        if (disposed) return;
        const ws = new WebSocket(
          `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/ws?ticket=${ticket}`,
        );
        socket.current = ws;
        handshake = setTimeout(() => { if (!live.current) ws.close(); }, 10000);
        ws.onmessage = (e) => {
          const m = JSON.parse(e.data);
          if (m.type === "snapshot") {
            clearTimeout(handshake);
            live.current = true;
            hasSnapshot = true;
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
              setPending(waiting.current.size + httpPending.current);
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
          clearTimeout(handshake);
          live.current = false;
          failPending();
          void refresh();
          timer = setTimeout(connect, Math.min(1000 * 2 ** attempt++, 15000));
        };
        ws.onerror = () => ws.close();
      } catch {
        if (!disposed) {
          void refresh();
          timer = setTimeout(connect, Math.min(1000 * 2 ** attempt++, 15000));
        }
      }
    };
    connect();
    return () => {
      disposed = true;
      generation.current++;
      clearTimeout(timer);
      clearTimeout(handshake);
      clearInterval(poll);
      live.current = false;
      socket.current?.close();
      failPending();
    };
  }, [auth?.gameId, auth?.participantId]);
  const send = async (command: Record<string, unknown>) => {
    const sentGeneration = generation.current;
    try {
      if (!auth || status !== "online")
        throw Error("Нет соединения. Изменения пока недоступны");
      const opId = crypto.randomUUID();
      if (!live.current || socket.current?.readyState !== WebSocket.OPEN) {
        httpPending.current++;
        setPending(waiting.current.size + httpPending.current);
        try {
          await api("command", { ...command, opId }, auth);
          if (sentGeneration !== generation.current) return false;
          // A sparse HTTP patch may overtake older WebSocket events. Re-read a
          // complete snapshot so no intervening changes can be skipped.
          const snapshot = await api<State>("state", undefined, auth);
          if (sentGeneration !== generation.current) return false;
          setState(s => !s || snapshot.revision >= s.revision ? snapshot : s);
          return true;
        } finally {
          httpPending.current--;
          setPending(waiting.current.size + httpPending.current);
        }
      }
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          waiting.current.delete(opId);
          setPending(waiting.current.size + httpPending.current);
          reject(Error("Сервер не подтвердил действие. Проверьте состояние"));
        }, 12000);
        waiting.current.set(opId, { resolve, reject, timer });
        setPending(waiting.current.size + httpPending.current);
        socket.current!.send(JSON.stringify({ ...command, opId }));
      });
      return true;
    } catch (e) {
      if (sentGeneration === generation.current) err.current((e as Error).message);
      return false;
    }
  };
  return { state, status, pending, send };
}
