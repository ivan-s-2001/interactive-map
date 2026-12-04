import {useConfirmation} from "./confirmation";
import {useState} from "react";
import {Monitor,Lock,Unlock,Map as MapIcon,LocateFixed,Copy} from "lucide-react";
import {Users} from "./RodeoIcons";
import type {Auth,State,Camera,LiveEvent,ProjectorMode} from "../../shared/model";
import {projectorEnabled,projectorMode} from "../../shared/projectorCamera";
import {api} from "../api";
import {Button,Panel} from "./components";
import {ScreenPreview} from "./ScreenDisplay";
import {useInvitationQr} from "./useInvitationQr";
type Props={
 auth:Auth;state:State;online:boolean;busy:boolean;cameraAspect:number;
 cameraForLocation:(id:string|null|undefined)=>Camera|undefined;
 send:(command:Record<string,unknown>)=>Promise<boolean>;
 run:(fn:()=>Promise<any>)=>Promise<any>;
 liveEvents:Exclude<LiveEvent,{type:"live.clear"}>[];
 screenLink:string;ensureLink:(rotate:boolean)=>Promise<any>;
 revokeScreens:()=>Promise<boolean|undefined>;
 revokeScreen:(id:string)=>Promise<boolean|undefined>;
 copy:(s:string)=>Promise<void>;setError:(s:string)=>void;onClose:()=>void;
};
export function ProjectorPanel({auth,state,online,busy,cameraAspect,cameraForLocation,send,run,liveEvents,screenLink,ensureLink,revokeScreens,revokeScreen,copy,setError,onClose}:Props){
 const {confirm}=useConfirmation();
 const [preview,setPreview]=useState(false),[pairCode,setPairCode]=useState(""),[pairMessage,setPairMessage]=useState(""),[screenLinks,setScreenLinks]=useState(false);
 const qr=useInvitationQr(screenLinks?screenLink:"",setError);
 return <Panel title="Проектор / экран" kind="control" className="projector-panel" onClose={onClose}>
            <div className="projector-panel-body">
              <div className="projector-status">
                <Monitor size={24} aria-hidden/>
                <div className="projector-status-copy">
                  <strong>{state.broadcast.locationId?state.locations.find(l=>l.id===state.broadcast.locationId)?.name??"Карта":projectorEnabled(state.broadcast)?"Ожидание сцены":"Показ остановлен"}</strong>
                  <span><span className={"status-dot "+(state.screenCount?"online":"offline")}/>{state.screenCount?"Экранов на связи: "+state.screenCount:"Нет подключённых экранов"}</span>
                </div>
                <Button icon={Monitor} aria-label={projectorEnabled(state.broadcast)?"Остановить показ":"Включить показ"} active={projectorEnabled(state.broadcast)} disabled={busy||!online} onClick={()=>void run(async()=>{await send({type:projectorEnabled(state.broadcast)?"display.stop":"display.start"});})}>{projectorEnabled(state.broadcast)?"Вкл.":"Выкл."}</Button>
              </div>
              <section className="projector-section">
                <h3>Камера</h3>
                <div className="projector-modes" role="group" aria-label="Режим камеры">
              {([{id:"tokens",label:"По токенам",hint:"Автоматический кадр и масштаб по игрокам",icon:Users},{id:"map",label:"Вся карта",hint:"Неподвижный общий план",icon:MapIcon},{id:"master",label:"Вид мастера",hint:"Следовать за вашей камерой",icon:LocateFixed}] as const).map(m=>
                <Button key={m.id} icon={m.icon} active={projectorMode(state.broadcast)===m.id} disabled={busy||!online} onClick={()=>void run(async()=>{
                  const c=cameraForLocation(state.activeSceneId);
                  const mode:ProjectorMode=m.id;
                  await send({type:"display.mode",mode,...(mode==="master"&&c?{camera:c,aspect:cameraAspect}:{})});
                })}><span className="projector-mode-label"><strong>{m.label}</strong><small>{m.hint}</small></span><span className="projector-radio" aria-hidden="true"/></Button>)}
                </div>
                <div className="projector-actions">
            <Button className="projector-lock" icon={state.broadcast.locked?Lock:Unlock} active={!!state.broadcast.locked} disabled={busy||!online||!state.broadcast.locationId} onClick={()=>void run(async()=>{
              const locked=!state.broadcast.locked;
              const c=cameraForLocation(state.broadcast.locationId);
              await send({type:"display.lock",locked,...(!locked&&projectorMode(state.broadcast)==="master"&&c?{camera:c,aspect:cameraAspect}:{})});
            })}>{state.broadcast.locked?"Снять фиксацию":"Зафиксировать"}</Button>

                  <Button active={preview} aria-expanded={preview} onClick={()=>setPreview(v=>!v)}>{preview?"Скрыть превью":"Предпросмотр"}</Button>
                </div>
                {state.broadcast.locked&&<p className="projector-lock-note" role="status">Кадр зафиксирован. Выбранный режим начнёт действовать после снятия фиксации.</p>}
                {preview&&<ScreenPreview auth={auth} state={state} liveEvents={liveEvents} onError={setError}/>}
              </section>
              {!!state.screens?.length&&<section className="projector-section"><h3>Экраны</h3>
                {state.screens.map(s=><div className="participant-token" key={s.id}><div><strong>Экран {s.id.slice(0,6)}</strong><small>{s.online?"На связи":"Не в сети"}</small></div><Button danger disabled={busy||!online} onClick={()=>void revokeScreen(s.id)}>Отключить</Button></div>)}
                <p className="panel-footnote">Отключение отзывает доступ выбранного экрана.</p>
              </section>}
              <section className="projector-section projector-connect">
                <h3>Подключение</h3>
                <p className="muted">Введите код, показанный на экране телевизора.</p>
              <form className="projector-code-form" onSubmit={e=>{e.preventDefault();void run(async()=>{setPairMessage("");await api("screens/approve",{code:pairCode},auth);setPairCode("");setPairMessage("Код подтверждён. Ожидаем подключения экрана.");});}}>
                <input aria-label="Шестизначный код экрана" inputMode="numeric" autoComplete="off" maxLength={6} placeholder="000000" value={pairCode} onChange={e=>setPairCode(e.target.value.replace(/\D/g,"").slice(0,6))}/>
                <Button type="submit" className="primary" disabled={busy||!online||pairCode.length!==6}>Подключить</Button>
              </form>

                {pairMessage&&<p role="status" className="muted">{pairMessage}</p>}
                <a className="button wide projector-secondary" href="/#role=screen" target="_blank" rel="noreferrer">Открыть экран в новой вкладке</a>
              <Button className="projector-link-toggle wide" active={screenLinks} aria-expanded={screenLinks} onClick={()=>{setScreenLinks(v=>!v);if(!screenLinks)void ensureLink(false);}}>Ссылка и QR-код</Button>
              {screenLinks&&<div className="projector-link-details">
                {screenLink&&<>{qr?.url===screenLink&&<img className="qr" src={qr.src} alt="QR-код экрана"/>}<input className="link-input" readOnly aria-label="Ссылка экрана" value={screenLink}/><Button icon={Copy} className="wide" onClick={()=>void copy(screenLink)}>Скопировать ссылку</Button><a className="button wide" href={screenLink} target="_blank" rel="noreferrer">Открыть напрямую</a></>}
                <Button className="wide" disabled={busy||!online} onClick={async()=>{if(await confirm({title:"Обновить ссылку экрана?",message:"Старая ссылка перестанет работать. Подключённые экраны останутся на связи.",accept:"Обновить"}))void ensureLink(true);}}>Обновить ссылку</Button>
                <Button className="wide" danger disabled={busy||!online} onClick={()=>void revokeScreens().then(ok=>{if(ok)setPreview(false);})}>Отключить все экраны</Button>
              </div>}
              </section>
            </div>
          </Panel>;
}
