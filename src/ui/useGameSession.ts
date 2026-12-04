import {useEffect,useRef,useState} from "react";
import type {Auth,State} from "../../shared/model";
import {api} from "../api";
import {rememberGame} from "./savedGames";
import {routeAuth,rememberScreen} from "./screenSession";
export function useRememberSession(auth:Auth|null,state:State|null){
  useEffect(()=>{if(auth&&state?.id===auth.gameId)rememberGame(auth,state.name);},[auth?.gameId,auth?.participantId,auth?.secret,state?.name,state?.id]);
}
export function useGameSession(){
 const [route,setRoute]=useState(location.hash);
 const params=new URLSearchParams(route.slice(1));
 const [auth,setAuth]=useState<Auth|null>(()=>routeAuth(route)),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const routeRef=useRef(route);routeRef.current=route;
 const running=useRef<{route:string;id:object}|null>(null);
  const login=(a:Auth,name?:string)=>{
    rememberGame(a,name);
    if(a.role==="screen")rememberScreen(a);
    const hash="#"+new URLSearchParams({game:a.gameId,...(a.role==="screen"?{role:"screen"}:{})});
    history.replaceState(null,"",location.pathname+location.search+hash);setRoute(hash);
    setAuth(a);
  };
  const navigate=(hash:string)=>{
    history.pushState(null,"",location.pathname+location.search+hash);
    setRoute(hash);setAuth(routeAuth(hash));setError("");
  };
  useEffect(()=>{
    const routeChange=()=>{setRoute(location.hash);setAuth(routeAuth(location.hash));setError("");};
    window.addEventListener("popstate",routeChange);window.addEventListener("hashchange",routeChange);
    return()=>{window.removeEventListener("popstate",routeChange);window.removeEventListener("hashchange",routeChange);};
  },[]);
  useEffect(()=>{
    if(auth&&auth.role!=="screen"&&params.get("key")&&params.get("role")!=="recovery"){
      const hash="#"+new URLSearchParams({game:auth.gameId});
      history.replaceState(null,"",location.pathname+location.search+hash);setRoute(hash);
    }
  },[auth?.gameId,auth?.role,route]);
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(""), 7000);
    return () => clearTimeout(t);
  }, [error]);
  const run = async (fn: () => Promise<any>) => {
    if(running.current?.route===route)return;
    const task={route,id:{}};running.current=task;setBusy(true);
    try {return await fn();}
    catch(e){if(routeRef.current===task.route)setError((e as Error).message);}
    finally{if(running.current===task){running.current=null;setBusy(false);}}
  };

  const joinRoute=(name?:string)=>run(async()=>{
    const requestedRoute=route;
    const role=params.get("role");
    const endpoint=role==="master-recovery"?"recovery/master/redeem":role==="recovery"?"recovery/redeem":"join";
    const r=await api(endpoint,{gameId:params.get("game"),key:params.get("key"),...(endpoint==="join"?{role:role==="screen"?"screen":"player",...(role!=="screen"?{name}:{})}:{})});
    // A response from an abandoned invitation must not take over a new route.
    if(routeRef.current===requestedRoute&&location.hash===requestedRoute)login(r.auth,r.state?.name);
  });
  useEffect(()=>{if(params.get("role")==="screen"&&params.get("key")&&!auth)void joinRoute();},[route]);

 return {route,params,auth,error,setError,busy,run,login,navigate,joinRoute};
}
