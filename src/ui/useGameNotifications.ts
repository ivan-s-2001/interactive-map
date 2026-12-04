import {useEffect,useRef,useState} from "react";
import type {Auth,State} from "../../shared/model";
import {gameNotifications,type Notice} from "./gameNotifications";
export function useGameNotifications(state:State|null,auth:Auth,status:string){
 const previous=useRef<State|null>(null),wasOnline=useRef(false),interrupted=useRef(false);
 const [queue,setQueue]=useState<Notice[]>([]);
 useEffect(()=>{
  if(status!=="online"){if(wasOnline.current)interrupted.current=true;return;}
  if(!state)return;
  const notices=previous.current?gameNotifications(previous.current,state,auth):[];
  if(interrupted.current){notices.unshift({key:"connection",text:"Соединение восстановлено"});interrupted.current=false;}
  previous.current=state;wasOnline.current=true;
  if(notices.length)setQueue(old=>[...old.filter(n=>!notices.some(x=>x.key===n.key)),...notices].slice(-5));
 },[state,status,auth.participantId,auth.role]);
 const first=queue[0];
 const dismiss=()=>setQueue(old=>old.slice(1));
 useEffect(()=>{if(!first)return;const t=setTimeout(()=>setQueue(old=>old.slice(1)),4000);return()=>clearTimeout(t);},[first]);
 return {notice:first,dismiss};
}
