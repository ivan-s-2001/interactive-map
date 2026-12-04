import {useEffect,useRef,useState} from "react";
import QRCode from "qrcode";
/** Each invitation surface owns its QR lifecycle; late results cannot replace a different link. */
export function useInvitationQr(url:string,onError:(s:string)=>void){
 const [qr,setQr]=useState<{url:string;src:string}|null>(null);
 const error=useRef(onError);error.current=onError;
 useEffect(()=>{
  setQr(null);if(!url)return;
  let active=true;
  QRCode.toDataURL(url,{width:200,margin:1,color:{dark:"#172422",light:"#ffffff"}})
   .then(src=>{if(active)setQr({url,src});})
   .catch(()=>{if(active)error.current("Не удалось создать QR-код");});
  return()=>{active=false;};
 },[url]);
 return qr?.url===url?qr:null;
}
