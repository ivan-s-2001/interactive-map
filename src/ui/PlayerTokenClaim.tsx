import {Users,UserRound} from "lucide-react";
import type {Auth,ClaimableToken} from "../../shared/model";
import {Thumbnail} from "../map/MapCanvas";
import {Button,Panel} from "./components";
export function PlayerTokenClaim({auth,options,online,busy,onClaim,onClose}:{auth:Auth;options:ClaimableToken[];online:boolean;busy:boolean;onClaim:(id:string)=>void;onClose:()=>void}){
 return <Panel title="Выберите своего персонажа" onClose={onClose} className="player-claim-panel" footer={<Button className="wide" onClick={onClose}>Продолжить наблюдение</Button>}>
  <p className="muted">Выберите свободный токен. Он сохранится за вами при повторном входе в игру.</p>
  <div className="player-claim-list">
   {options.map(t=><button type="button" className="entity-manager-item player-claim-option" key={t.id} disabled={busy||!online} onClick={()=>onClaim(t.id)}>
    <span className="entity-token-portrait" style={{background:t.color}}>{t.image?<Thumbnail auth={auth} url={t.image}/>:Array.from(t.name)[0]?.toUpperCase()||<UserRound size={20}/>}</span>
    <span className="entity-manager-item-text"><strong>{t.name}</strong><small>Свободен</small></span><Users size={18} aria-hidden/>
   </button>)}
   {!options.length&&<p className="panel-footnote" role="status">Свободных токенов пока нет. Мастер может создать или назначить вам токен.</p>}
  </div>
 </Panel>;
}
