import {persistentStorage} from "./browserStorage";
import {useConfirmation} from "./confirmation";
import {useEffect,useRef,useState} from "react";
import type {Auth,Token} from "../../shared/model";
import {api} from "../api";
type Links={invite:string;screen:string};
type RecoveryLink={url:string;name:string;expires:number};
type Props={auth:Auth|null;run:(fn:()=>Promise<any>)=>Promise<any>;setPanel:(panel:string)=>void;setError:(s:string)=>void};
const sessionKey=(auth:Auth|null)=>auth?JSON.stringify([auth.gameId,auth.participantId,auth.secret,auth.role]):"";
function readLinks(auth:Auth|null):Links|null{
 if(auth?.role!=="master")return null;
 try{const x=JSON.parse(persistentStorage.getItem("near:links:"+auth.gameId)??"null");return x&&typeof x==="object"?{invite:typeof x.invite==="string"?x.invite:"",screen:typeof x.screen==="string"?x.screen:""}:null;}catch{return null;}
}
export function useGameAccess({auth,run,setPanel,setError}:Props){
 const {confirm}=useConfirmation();
 const session=sessionKey(auth),current=useRef(session);current.current=session;
 const [stored,setStored]=useState(()=>({session,links:readLinks(auth)}));
 const invite=stored.session===session?stored.links:null;
 const [recoveryLink,setRecoveryLink]=useState<RecoveryLink|null>(null),[masterBackup,setMasterBackup]=useState<string|null>(null);
 useEffect(()=>{setStored(old=>old.session===session?old:{session,links:readLinks(auth)});setRecoveryLink(null);setMasterBackup(null);},[session]);
 const mergeLinks=(patch:Partial<Links>)=>{
  if(!auth||current.current!==session)return;
  setStored(old=>{
   if(old.session!==session)return old;
   const next={invite:old.links?.invite??"",screen:old.links?.screen??"",...patch};
   try{persistentStorage.setItem("near:links:"+auth.gameId,JSON.stringify(next));}catch{}
   return {session,links:next};
  });
 };
 const links=(kind:"player"|"screen")=>{
  const key=kind==="player"?invite?.invite:invite?.screen;
  return auth&&key?location.origin+"/#"+new URLSearchParams({game:auth.gameId,role:kind,key}):"";
 };
 const ensureLinks=(kind:"player"|"screen"="player",rotate=false)=>run(async()=>{
  if(auth?.role!=="master"||(!rotate&&links(kind)))return;
  const result=await api<Partial<Links>>("invitations",{kind},auth);mergeLinks(result);
 });
 const revokeScreens=()=>run(async()=>{
  if(auth?.role!=="master"||!await confirm({title:"Отключить все экраны?",message:"Старые ссылки и доступы перестанут работать. Для нового подключения используйте код или новую ссылку.",accept:"Отключить все",danger:true}))return;
  const result=await api<{screen:string}>("screens/revoke",{},auth);
  if(current.current!==session)return false;
  mergeLinks(result);return true;
 });
 const revokeParticipant=(id:string,kind:"player"|"screen",name:string)=>run(async()=>{
  if(auth?.role!=="master")return false;
  const message=kind==="player"?"Отозвать доступ игрока «"+name+"»? Его токены останутся на карте и станут свободными. Разметка сохранится. Игрок сможет войти заново по действующему приглашению.":"Отозвать доступ экрана «"+name+"»? Для нового подключения потребуется код или ссылка.";
  if(!await confirm({title:kind==="player"?"Отозвать доступ игрока?":"Отключить экран?",message,accept:"Отозвать доступ",danger:true}))return false;
  await api("participants/revoke",{participantId:id,kind},auth);
  return current.current===session;
 });
 const createMasterBackup=()=>void run(async()=>{
  if(auth?.role!=="master"||!await confirm({title:"Обновить резервную ссылку?",message:"Предыдущая ссылка перестанет работать. Храните новую в защищённом месте.",accept:"Создать ссылку"}))return;
  const r=await api<{key:string}>("recovery/master/issue",{},auth);
  if(current.current!==session)return;
  setMasterBackup(location.origin+"/#"+new URLSearchParams({game:auth.gameId,role:"master-recovery",key:r.key}));setPanel("master-backup");
 });
 const createRecovery=(token:Pick<Token,"owner"|"name">)=>void run(async()=>{
  if(auth?.role!=="master"||!token.owner)return;
  const r=await api<{key:string;expires:number}>("recovery/issue",{participantId:token.owner},auth);
  if(current.current!==session)return;
  setRecoveryLink({name:token.name,expires:r.expires,url:location.origin+"/#"+new URLSearchParams({game:auth.gameId,role:"recovery",key:r.key})});setPanel("recovery");
 });
 const copy=async(s:string)=>{try{await navigator.clipboard.writeText(s);setError("Ссылка скопирована");}catch{setError("Не удалось скопировать. Выделите ссылку вручную");}};
 return {invite,links,ensureLinks,revokeScreens,revokeParticipant,createMasterBackup,createRecovery,copy,recoveryLink,setRecoveryLink,masterBackup,setMasterBackup};
}
