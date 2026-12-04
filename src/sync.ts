import { useCallback, useEffect, useRef, useState } from "react";
import type { Auth, State, LiveInput, LiveEvent } from "../shared/model";
type TimedLive = {event: Exclude<LiveEvent,{type:"live.clear"}>; expires:number};
import { applyPatch } from "../shared/model";
import {reconcileSnapshot} from "./stateReconcile";
import { api, ApiError } from "./api";
import {operationId,CommandRejected,recoverCommand} from "./commandTransport";
export function useSync(auth: Auth | null, onError: (s: string) => void) {
  const sessionKey=auth?JSON.stringify([auth.gameId,auth.participantId,auth.secret]):"";
  const currentSession=useRef(sessionKey);currentSession.current=sessionKey;
  const [activeSession,setActiveSession]=useState("");
  const [state, setState] = useState<State | null>(null),
    [status, setStatus] = useState<"connecting" | "online" | "offline" | "denied">(
      "connecting",
    ),
    [pending, setPending] = useState(0),
    [realtime,setRealtime]=useState(false),
    [liveEvents,setLiveEvents]=useState<TimedLive[]>([]);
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
  const stateSnapshot=useRef(state);stateSnapshot.current=state;
  err.current = onError;
  useEffect(() => {
    generation.current++;
    setActiveSession(sessionKey);
    setStatus("connecting");
    setState(null);
    setRealtime(false);
    setLiveEvents([]);
    if (!auth) return;
    let disposed = false,
      timer: ReturnType<typeof setTimeout>,
      attempt = 0,
      refreshing = false,
      hasSnapshot = false,
      denied=false,
      handshake: ReturnType<typeof setTimeout> | undefined;
    live.current = false;
    const refresh = async () => {
      if (disposed || denied || refreshing || live.current) return;
      refreshing = true;
      try {
        const snapshot = await api<State>("state", undefined, auth);
        if (!disposed && !live.current) {
          setState(s=>reconcileSnapshot(s,snapshot));
          hasSnapshot = true;
          setStatus("online");
        }
      } catch(e) { if (!disposed && !live.current){
        if(e instanceof ApiError&&e.status===403){denied=true;setState(null);setStatus("denied");}
        else setStatus("offline");
      } }
      finally { refreshing = false; }
    };
    const poll = setInterval(refresh, 3000);
    const cleanupLive = setInterval(()=>setLiveEvents(old=>{
      const next=old.filter(e=>e.expires>Date.now());return next.length===old.length?old:next;
    }),250);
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
      if (disposed||denied) return;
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
          if(disposed || socket.current!==ws) return;
          let m:any;
          try{m=JSON.parse(e.data);}catch{ws.close();return;}
          if(m.type==="live.clear"){
            setLiveEvents(old=>old.filter(item=>item.event.id!==m.id));return;
          }
          if(m.type==="live.stroke" || m.type==="live.ping"){
            const event=m as TimedLive["event"];
            setLiveEvents(old=>[...old.filter(item=>item.event.id!==event.id && item.expires>Date.now()).slice(-99),{event,expires:Date.now()+(event.type==="live.ping"?4000:2500)}]);return;
          }
          if (m.type === "snapshot") {
            clearTimeout(handshake);
            live.current = true;
            setRealtime(true);
            hasSnapshot = true;
            setState(s=>reconcileSnapshot(s,m.state));
            setLiveEvents(old=>old.filter(item=>m.state.locations.some((l:{id:string})=>l.id===item.event.locationId)));
            setStatus("online");
            attempt = 0;
          }
          if (m.type === "presence")
            setState((s) => (s ? { ...s, participants: m.participants, ...(auth.role==="master"&&typeof m.screenCount==="number"?{screenCount:m.screenCount,screens:Array.isArray(m.screens)?m.screens:s.screens}:{}) } : s));
          if (m.type === "patch")
            setState((s) => (s ? applyPatch(s, m.patch) : s));
          if (m.type === "ack" || m.type === "error") {
            const p = waiting.current.get(m.opId);
            if (p) {
              clearTimeout(p.timer);
              waiting.current.delete(m.opId);
              setPending(waiting.current.size + httpPending.current);
              if (m.type === "error") p.reject(new CommandRejected(m.error));
              else p.resolve(); // Ordered publish/snapshot precedes the ack; never apply its sparse patch twice.
            }
          }
        };
        ws.onclose = (event) => {
          if (disposed || socket.current!==ws) return;
          clearTimeout(handshake);
          live.current = false;
          setRealtime(false);
          setLiveEvents([]);
          setStatus("connecting");
          failPending();
          if(event.code===4003){denied=true;setState(null);setStatus("denied");return;}
          void refresh();
          timer = setTimeout(connect, Math.min(1000 * 2 ** attempt++, 15000));
        };
        ws.onerror = () => ws.close();
      } catch(e) {
        if (!disposed) {
          if(e instanceof ApiError&&e.status===403){denied=true;setState(null);setStatus("denied");return;}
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
      clearInterval(cleanupLive);
      live.current = false;
      socket.current?.close();
      failPending();
    };
  }, [auth?.gameId, auth?.participantId, auth?.secret]);
  const sendLive=useCallback((input:LiveInput)=>{
    const ws=socket.current;
    if(!live.current || ws?.readyState!==WebSocket.OPEN || ws.bufferedAmount>64*1024) return false;
    try{ws.send(JSON.stringify({...input,sceneVersion:stateSnapshot.current?.sceneVersion??0}));return true;}catch{return false;}
  },[]);
  const send = async (command: Record<string, unknown>) => {
    if(currentSession.current!==sessionKey)return false;
    const sentGeneration=generation.current;
    const active=()=>sentGeneration===generation.current&&currentSession.current===sessionKey;
    try{
      if(!auth||status!=="online"||activeSession!==sessionKey)throw Error("Нет соединения. Изменения пока недоступны");
      // The exact same ID and scene version survive transport retries.
      const payload={sceneVersion:stateSnapshot.current?.sceneVersion??0,...command,opId:operationId()};
      const retryable=(e:unknown)=>!(e instanceof CommandRejected)&&!(e instanceof ApiError&&e.status<500);
      const http=async()=>{
        if(!active())throw Error("Игра изменилась");
        httpPending.current++;setPending(waiting.current.size+httpPending.current);
        try{
          await api("command",payload,auth);
          if(!active())return;
          // A successful command is committed even if the subsequent state request fails.
          try{
            const snapshot=await api<State>("state",undefined,auth);
            if(active())setState(s=>reconcileSnapshot(s,snapshot));
          }catch(e){
            if(active()&&!live.current)setStatus("connecting");
          }
        }finally{
          httpPending.current--;setPending(waiting.current.size+httpPending.current);
        }
      };
      const ws=socket.current;
      if(!live.current||ws?.readyState!==WebSocket.OPEN){
        await recoverCommand(http,http,retryable,active);
      }else{
        const sendSocket=()=>new Promise<void>((resolve,reject)=>{
          const finish=(error?:Error)=>{
            const item=waiting.current.get(payload.opId);
            if(item){clearTimeout(item.timer);waiting.current.delete(payload.opId);}
            setPending(waiting.current.size+httpPending.current);
            if(error)reject(error);else resolve();
          };
          const timer=setTimeout(()=>finish(Error("Сервер не подтвердил действие")),12000);
          waiting.current.set(payload.opId,{resolve,reject,timer});
          setPending(waiting.current.size+httpPending.current);
          try{ws.send(JSON.stringify(payload));}catch(e){finish(e instanceof Error?e:Error("Соединение потеряно"));}
        });
        await recoverCommand(sendSocket,http,retryable,active);
      }
      return active();
    }catch(e){
      if(active())err.current((e as Error).message);
      return false;
    }
  };
  return { state:activeSession===sessionKey?state:null, status:activeSession===sessionKey?status:"connecting" as const, pending, send, sendLive, realtime:activeSession===sessionKey&&realtime, liveEvents:activeSession===sessionKey?liveEvents.map(item=>item.event):[] };
}
