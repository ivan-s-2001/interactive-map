import {persistentStorage} from "./browserStorage";
import {useEffect,useState} from "react";
import {accentInk} from "./theme";
export function useAppearance(){
  const [theme,setTheme]=useState(()=>persistentStorage.getItem("near:theme")??"system");
  const [accent,setAccent]=useState(()=>{const saved=persistentStorage.getItem("near:accent");return saved&&/^#[0-9a-f]{6}$/i.test(saved)?saved:"#4e97d1";});
  const [accentText,setAccentText]=useState(accent);
  useEffect(()=>{
    document.documentElement.style.setProperty("--accent",accent);
    document.documentElement.style.setProperty("--accent-ink",accentInk(accent));
    persistentStorage.setItem("near:accent",accent);
    setAccentText(accent);
  },[accent]);
  useEffect(()=>{
    const media=matchMedia("(prefers-color-scheme: dark)");
    const update=()=>{document.documentElement.dataset.theme=theme==="system"?(media.matches?"dark":"light"):theme;};
    update();persistentStorage.setItem("near:theme",theme);media.addEventListener("change",update);
    return()=>media.removeEventListener("change",update);
  },[theme]);
  const [uiSize,setUiSize]=useState(()=>{
    const saved=persistentStorage.getItem("near:ui-size");
    return saved==="compact"||saved==="large"?saved:"auto";
  });
  const changeUiSize=(size:string)=>{setUiSize(size);persistentStorage.setItem("near:ui-size",size);};
  return {theme,setTheme,accent,setAccent,accentText,setAccentText,uiSize,setUiSize:changeUiSize};
}
