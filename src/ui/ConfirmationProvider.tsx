import {useCallback,useEffect,useLayoutEffect,useRef,useState,type ReactNode} from "react";
import {ConfirmationContext,type Confirmation,type Confirm} from "./confirmation";
import {Button} from "./components";
import {Surface} from "./Surface";
export function ConfirmationProvider({children}:{children:ReactNode}){
 const [request,setRequest]=useState<Confirmation|null>(null);
 const pending=useRef<((value:boolean)=>void)|null>(null);
 const settle=useCallback((value:boolean)=>{
  const resolve=pending.current;if(!resolve)return;
  pending.current=null;setRequest(null);resolve(value);
 },[]);
 const confirm=useCallback<Confirm>(value=>new Promise(resolve=>{
  if(pending.current){resolve(false);return;}
  pending.current=resolve;setRequest(value);
 }),[]);
 const cancel=useCallback(()=>settle(false),[settle]);
 useEffect(()=>()=>{pending.current?.(false);pending.current=null;},[]);
 return <ConfirmationContext.Provider value={{confirm,cancel}}>
  {children}
  {request&&<Surface title={request.title} kind="dialog" className="confirmation-surface" onClose={cancel}
    footer={<><Button onClick={cancel}>Отмена</Button><Button className={request.danger?"":"primary"} danger={request.danger} onClick={()=>settle(true)}>{request.accept??"Подтвердить"}</Button></>}>
   <p className="confirmation-message">{request.message}</p>
  </Surface>}
 </ConfirmationContext.Provider>;
}
