import {ArrowRight} from "lucide-react";
import type {Auth,Location} from "../../shared/model";
import {Thumbnail,type Tool} from "../map/MapCanvas";
import type {usePlacement} from "../map/usePlacement";
import {Button,Panel} from "./components";
type Props={auth:Auth;locations:Location[];tool:Tool;panel:string;master:boolean;online:boolean;busy:boolean;placement:ReturnType<typeof usePlacement>};
export function PlacementPanels({auth,locations,tool,panel,master,online,busy,placement:p}:Props){
 const {transferToken,groupTarget,candidates,selected,submitting}=p;
 const disabled=busy||submitting||!online;
 return <>
  {tool.kind!=="view"&&panel!=="draw"&&<div className="action-hint">
   <span>{submitting?"Сохраняем положение…":tool.kind==="move"?"Нажмите, куда поставить «"+tool.token.name+"»":tool.kind==="groupMove"?tool.positions?"Проверьте положение группы":"Нажмите, где разместить группу":tool.kind==="markMove"?"Выберите новое положение":tool.kind==="note"?"Нажмите, где поставить пометку":"Один палец рисует · Два двигают карту"}</span>
   {tool.kind==="groupMove"&&tool.positions&&<Button className="primary" disabled={disabled} onClick={()=>void p.confirmGroup()}>Перенести ({tool.tokens.length})</Button>}
   <Button disabled={busy||submitting} onClick={()=>p.cancelPlacement()}>Отмена</Button>
  </div>}
  {panel==="transfer"&&master&&transferToken&&<Panel title="В другую локацию" onClose={p.closeTransfer}>
   <p className="panel-footnote">{transferToken.name}: выберите карту, затем точку. До размещения токен останется на прежнем месте.</p>
   <div className="panel-list">
    {locations.filter(l=>l.id!==transferToken.locationId).map(l=><button type="button" className="location-open" key={l.id} disabled={disabled} onClick={()=>p.beginTransfer(l)}><Thumbnail auth={auth} url={l.thumbnail}/><span><strong>{l.name}</strong></span><ArrowRight size={18}/></button>)}
    {!locations.some(l=>l.id!==transferToken.locationId)&&<p className="muted">Сначала загрузите ещё одну локацию.</p>}
   </div>
  </Panel>}
  {panel==="group-transfer"&&master&&groupTarget&&<Panel title={"Переместить в «"+groupTarget.name+"»"} onClose={p.closeGroup}>
   <p className="muted">Выберите токены игроков, в том числе тех, кто сейчас не подключён.</p>
   <div className="panel-list">
    {candidates.map(t=><label className="checkbox" key={t.id}><input type="checkbox" checked={selected.some(s=>s.id===t.id)} disabled={disabled} onChange={e=>p.toggleToken(t.id,e.target.checked)}/><span>{t.name}</span></label>)}
    {!candidates.length&&<p className="muted">Нет токенов для переноса.</p>}
   </div>
   <Button className="wide" disabled={disabled||!candidates.length} onClick={p.toggleAll}>{selected.length===candidates.length&&candidates.length?"Снять все":"Выбрать все"}</Button>
   <Button className="primary wide" disabled={disabled||!selected.length} onClick={p.beginGroup}>Выбрать место ({selected.length})</Button>
  </Panel>}
 </>;
}
