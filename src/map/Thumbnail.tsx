import {useEffect,useState} from "react";
import type {Auth} from "../../shared/model";
import {useImage} from "./useImage";
export function Thumbnail({ url, auth }: { url: string; auth: Auth }) {
  const [node,setNode]=useState<HTMLElement|null>(null);
  const [near,setNear]=useState(()=>typeof IntersectionObserver==="undefined");
  useEffect(()=>{
    if(!node||typeof IntersectionObserver==="undefined")return;
    const observer=new IntersectionObserver(([entry])=>setNear(entry.isIntersecting),{rootMargin:"160px"});
    observer.observe(node);
    return()=>observer.disconnect();
  },[node]);
  const image = useImage(near?url:undefined, auth);
  return image ? (
    <img ref={setNode} src={image.src} alt="" />
  ) : (
    <span ref={setNode} className="thumb-placeholder" />
  );
}
