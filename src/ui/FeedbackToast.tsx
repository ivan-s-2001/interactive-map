import {useLayoutEffect,useState} from "react";
import {createPortal} from "react-dom";
import {AlertCircle,Info,X} from "lucide-react";
/** Native modal dialogs occupy the browser top layer. Put feedback inside the active dialog. */
export function FeedbackToast({message,kind="info",onClose}:{message:string;kind?:"info"|"error";onClose:()=>void}){
 const [host,setHost]=useState<HTMLElement|null>(null);
 useLayoutEffect(()=>{
  const update=()=>setHost(Array.from(document.querySelectorAll<HTMLDialogElement>("dialog[open]")).at(-1)??null);
  update();const observer=new MutationObserver(update);
  observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["open"]});
  return()=>observer.disconnect();
 },[]);
 const Icon=kind==="error"?AlertCircle:Info;
 const content=<div className={"toast feedback-toast "+kind} role={kind==="error"?"alert":"status"}><Icon size={19} aria-hidden/><span>{message}</span><button type="button" className="feedback-close" aria-label="Закрыть сообщение" onClick={onClose}><X size={18}/></button></div>;
 return host?createPortal(content,host):content;
}
