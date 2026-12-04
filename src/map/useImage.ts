import { useCallback,useEffect,useRef,useState } from "react";
import type { Auth } from "../../shared/model";
import { imageUrl } from "../api";
import { ResourceCache } from "./resourceCache";

type Decoded={image:HTMLImageElement;blob:string};
const cache=new ResourceCache<Decoded>(async(key,signal)=>{
  const [url,auth]=JSON.parse(key) as [string,Auth];
  const blob=await imageUrl(url,auth,signal);
  try{
    if(signal.aborted)throw new DOMException("Aborted","AbortError");
    const image=new Image();image.src=blob;
    await image.decode();
    if(signal.aborted)throw new DOMException("Aborted","AbortError");
    return {image,blob};
  }catch(error){URL.revokeObjectURL(blob);throw error;}
},resource=>URL.revokeObjectURL(resource.blob));

type Result={key:string;image?:HTMLImageElement;status:"loading"|"ready"|"error"};
export function useImageResource(url:string|undefined,auth:Auth,onError?:(s:string)=>void){
  const key=url?JSON.stringify([url,{gameId:auth.gameId,participantId:auth.participantId,secret:auth.secret,role:auth.role}]):"";
  const [result,setResult]=useState<Result>({key:"",status:"loading"});
  const [retryCount,setRetryCount]=useState(0);
  const error=useRef(onError);error.current=onError;
  const retry=useCallback(()=>setRetryCount(n=>n+1),[]);
  useEffect(()=>{
    if(!key)return;
    let disposed=false,attempt=0,timer:ReturnType<typeof setTimeout>|undefined;
    let release:(()=>void)|undefined;
    let ready=false,loading=false;
    const load=()=>{
      if(disposed||ready||loading)return;
      loading=true;
      release?.();
      const resource=cache.acquire(key);release=resource.release;
      setResult({key,status:"loading"});
      resource.promise.then(({image})=>{
        loading=false;
        if(!disposed){ready=true;setResult({key,image,status:"ready"});}
      },e=>{
        loading=false;
        if(disposed)return;
        if(attempt++<2)timer=setTimeout(load,1000*attempt);
        else{setResult({key,status:"error"});error.current?.((e as Error).message);}
      });
    };
    load();
    const online=()=>{if(!ready&&!loading){clearTimeout(timer);attempt=0;load();}};
    window.addEventListener("online",online);
    return ()=>{disposed=true;clearTimeout(timer);release?.();window.removeEventListener("online",online);};
  },[key,retryCount]);
  return {...(result.key===key?result:{key,status:"loading" as const}),retry};
}
export function useImage(url:string|undefined,auth:Auth,onError?:(s:string)=>void){
  return useImageResource(url,auth,onError).image;
}
