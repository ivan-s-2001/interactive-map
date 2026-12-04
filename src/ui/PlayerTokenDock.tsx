import type {Auth,Token} from "../../shared/model";
import {Users} from "./RodeoIcons";
import {Thumbnail} from "../map/MapCanvas";
import {Button} from "./components";
export function PlayerTokenDock({disabled=false,auth,tokens,claimCount,claimOpen,selectedId,onClaim,onToken}:{disabled?:boolean;auth:Auth;tokens:Token[];claimCount:number;claimOpen:boolean;selectedId?:string;onClaim:()=>void;onToken:(token:Token)=>void}){
 if(!tokens.length)return <nav className="player-token-picker player-claim-dock" aria-label="Ваш персонаж"><Button disabled={disabled} icon={Users} active={claimOpen} onClick={onClaim}>{claimCount?"Выбрать токен":"Получить токен"}</Button></nav>;
 return <nav className="player-token-picker" aria-label="Ваши токены">{tokens.map(t=><button type="button" className="player-token-choice" key={t.id} disabled={disabled||!!t.sceneStatus} title={t.sceneStatus?t.name+": "+(t.sceneStatus==="unplaced"?"не размещён":"в другой локации"):t.name} aria-pressed={selectedId===t.id} onClick={()=>onToken(t)}><span className="dock-asset dock-token" style={{background:t.color}}>{t.image?<Thumbnail auth={auth} url={t.image}/>:Array.from(t.name)[0]?.toUpperCase()}</span><span className="player-token-name">{t.name}{t.sceneStatus&&<small>{t.sceneStatus==="unplaced"?"Не размещён":"В другой локации"}</small>}</span></button>)}</nav>;
}
