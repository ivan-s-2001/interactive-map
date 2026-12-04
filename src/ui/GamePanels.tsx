import {Copy,Link,LogOut,Maximize,UserPlus} from "lucide-react";
import {useConfirmation} from "./confirmation";
import {ParticipantPanel} from "./ParticipantPanel";
import type {Auth,Token,State} from "../../shared/model";
import {Button,Panel} from "./components";
import {AppearanceFields} from "./AppearanceFields";
import type {useAppearance} from "./useAppearance";
import type {useGameAccess} from "./useGameAccess";
import {useInvitationQr} from "./useInvitationQr";
import {useEffect,useState} from "react";
type Props={auth:Auth;onLocate:(t:Token)=>void;onAssign:(t:Token,owner:string|null)=>Promise<boolean>;panel:string;state:State|null;master:boolean;status:string;pending:number;busy:boolean;hasLocation:boolean;appearance:ReturnType<typeof useAppearance>;access:ReturnType<typeof useGameAccess>;setPanel:(panel:string)=>void;onFit:()=>void;onExit:()=>void;setError:(s:string)=>void};
export function GamePanels({auth,onLocate,onAssign,panel,state,master,status,pending,busy,hasLocation,appearance,access,setPanel,onFit,onExit,setError}:Props){
 const online=status==="online";
 const {confirm}=useConfirmation();
 const {invite,links,ensureLinks,createRecovery,copy,masterBackup,setMasterBackup,createMasterBackup,recoveryLink,setRecoveryLink}=access;
 const qr=useInvitationQr(panel==="invite"&&master?links("player"):"",setError);
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{if(panel!=="recovery")return;setNow(Date.now());const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t);},[panel,recoveryLink?.expires]);
 return <>
          {panel==="party"&&<ParticipantPanel state={state} auth={auth} enabled={online&&!busy} onClose={()=>setPanel("")} onInvite={()=>{setPanel("invite");void ensureLinks();}} onRecovery={p=>createRecovery({owner:p.id,name:p.name})} onRevoke={p=>void access.revokeParticipant(p.id,"player",p.name)} onLocate={onLocate} onAssign={onAssign}/>}
          {panel === "game" && (
            <Panel title="Дополнительно" onClose={() => setPanel("")}>
              <p className="muted">{state?.name}</p>
              <span className={"connection " + status} role="status">
                {status === "online"
                  ? pending
                    ? "Сохраняем…"
                    : "Все изменения сохранены"
                  : status === "connecting"
                    ? "Подключение…"
                    : "Нет связи"}
              </span>
              <AppearanceFields appearance={appearance}/>
              <div className="context-actions game-actions">
                {master&&<Button disabled={busy||!online} onClick={()=>{setMasterBackup(null);setPanel("master-backup");}}>Резервный доступ мастера</Button>}
                <Button
                  icon={Maximize}
                  disabled={!hasLocation}
                  onClick={() => {
                    onFit();
                    setPanel("");
                  }}
                >
                  Показать всю карту
                </Button>
                {master && (
                  <>
                    <Button
                      icon={Link}
                      onClick={() => {
                        setPanel("invite");
                        void ensureLinks();
                      }}
                    >
                      Пригласить игроков
                    </Button>
                  </>
                )}
                <Button
                  icon={LogOut}
                  onClick={async()=>{if(await confirm({title:"Выйти из игры?",message:"Доступ сохранится на этом устройстве.",accept:"Выйти"}))onExit();}}
                >
                  Выйти из игры
                </Button>
              </div>
            </Panel>
          )}

          {panel==="invite"&&master&&<Panel title="Пригласить игроков" onClose={()=>setPanel("")}>
            <p className="muted">Отправьте ссылку или покажите QR-код. Регистрация не нужна.</p>
            {invite?.invite?<>{qr?.url===links("player")&&<img className="qr" src={qr.src} alt="QR-код приглашения"/>}<input className="link-input" readOnly aria-label="Ссылка приглашения" value={links("player")}/><Button icon={Copy} className="primary wide" onClick={()=>void copy(links("player"))}>Скопировать ссылку</Button></>:<Button className="wide" disabled={busy||!online} onClick={()=>void ensureLinks("player")}>Создать ссылку</Button>}
            <Button className="wide" disabled={busy||!online} onClick={async()=>{if(await confirm({title:"Обновить приглашение?",message:"Старая ссылка перестанет работать. Уже подключённые игроки сохранят доступ.",accept:"Обновить"}))void ensureLinks("player",true);}}>Обновить ссылку</Button>
            <p className="panel-footnote">Приглашение не передаёт права мастера.</p>
          </Panel>}
          {panel==="master-backup"&&master&&<Panel title="Резервный доступ мастера" onClose={()=>{setMasterBackup(null);setPanel("");}}>
            <p className="muted">Сохраните резервную ссылку в защищённом месте, например в менеджере паролей. Она даёт полные права мастера, действует один раз и не имеет срока действия. Не отправляйте её игрокам.</p>
            {masterBackup?<><input readOnly aria-label="Резервная ссылка мастера" value={masterBackup}/><Button icon={Copy} className="primary wide" onClick={()=>void copy(masterBackup)}>Скопировать резервную ссылку</Button><p>После восстановления создайте новую ссылку.</p></>:<Button className="primary wide" disabled={busy||!online} onClick={createMasterBackup}>Создать новую резервную ссылку</Button>}
          </Panel>}
          {panel==="recovery"&&master&&recoveryLink&&<Panel title={"Восстановление: "+recoveryLink.name} onClose={()=>{setRecoveryLink(null);setPanel("");}}>
            <p className="muted">Передайте ссылку только этому игроку. Она действует 15 минут и один раз. После использования старое устройство потеряет доступ, а токен и разметка останутся у игрока.</p>
            <input readOnly aria-label="Одноразовая ссылка восстановления" value={recoveryLink.url}/>
            <Button icon={Copy} className="primary wide" disabled={now>=recoveryLink.expires} onClick={()=>void copy(recoveryLink.url)}>Скопировать ссылку</Button>
          </Panel>}

 </>;
}
