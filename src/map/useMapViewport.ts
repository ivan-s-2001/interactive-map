import {useEffect,useRef,useState} from "react";
export function useMapViewport(locationId:string,onViewport?:(id:string,width:number,height:number)=>void){
 const host=useRef<HTMLDivElement>(null),[size,setSize]=useState({width:1,height:1});
 useEffect(()=>{
  const el=host.current;if(!el)return;
  const observer=new ResizeObserver(([e])=>{if(!e)return;const {width,height}=e.contentRect;setSize(old=>old.width===width&&old.height===height?old:{width,height});});
  observer.observe(el);
  return()=>observer.disconnect();
 },[]);
 useEffect(()=>{if(size.width>1&&size.height>1)onViewport?.(locationId,size.width,size.height);},[size.width,size.height,locationId,onViewport]);
 return {host,size};
}
