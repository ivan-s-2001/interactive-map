import {useEffect,useRef,useState} from "react";
import {Monitor,RefreshCw,ArrowLeft} from "lucide-react";
import type {Auth} from "../../shared/model";
import {api} from "../api";
import {Button} from "./components";
type Pair={code:string;key:string;expires:number};
type Poll={status:"waiting"|"expired"|"connected";auth?:Auth};
export function ScreenPairing({onConnect,onBack}:{onConnect:(a:Auth)=>void;onBack:()=>void}){
 const [pair,setPair]=useState<Pair|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[generation,setGeneration]=useState(0);
 const connect=useRef(onConnect);connect.current=onConnect;
 useEffect(()=>{
  let alive=true,timer:ReturnType<typeof setTimeout>;
  const poll=async(p:Pair)=>{
   try{
    const r=await api<Poll>("screens/poll",{key:p.key});if(!alive)return;
    if(r.status==="connected"&&r.auth){connect.current(r.auth);return;}
    if(r.status==="expired"){setPair(null);setError("Код истёк. Получите новый код.");return;}
    setError("");
   }catch{if(alive)setError("Нет связи с сервером. Повторяем подключение…");}
   if(alive)timer=setTimeout(()=>void poll(p),2500);
  };
  setBusy(true);setPair(null);setError("");
  void api<Pair>("screens/pair",{}).then(p=>{if(alive){setPair(p);setBusy(false);timer=setTimeout(()=>void poll(p),1500);}}).catch(e=>{if(alive){setBusy(false);setError((e as Error).message);}});
  return()=>{alive=false;clearTimeout(timer);};
 },[generation]);
 return <main className="projector-pairing">
  <section className="projector-pair-card">
   <Monitor size={64} strokeWidth={1.4} aria-hidden/>
   <h1>Проектор / экран</h1>
   <p>Откройте раздел проектора на устройстве мастера и введите этот код.</p>
   <div className="projector-code" role="status">{pair?pair.code.slice(0,3)+" "+pair.code.slice(3):busy?"··· ···":"—"}</div>
   <p className="projector-pair-status">{error|| (pair?"Ожидание подключения · код действует 5 минут":"Получаем код…")}</p>
   <div className="projector-pair-actions">
    <Button icon={RefreshCw} disabled={busy} onClick={()=>setGeneration(v=>v+1)}>Новый код</Button>
    <Button icon={ArrowLeft} onClick={onBack}>К играм</Button>
   </div>
  </section>
 </main>;
}
