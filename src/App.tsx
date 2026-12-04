import {persistentStorage,isStorageTemporary,subscribeStorage} from "./ui/browserStorage";
import {useEffect,useSyncExternalStore} from "react";
import {useConfirmation} from "./ui/confirmation";
import {FeedbackToast} from "./ui/FeedbackToast";
import {api} from "./api";
import {useSync} from "./sync";
import {useGameSession,useRememberSession} from "./ui/useGameSession";
import {useAppearance} from "./ui/useAppearance";
import {forgetScreen} from "./ui/screenSession";
import {ScreenPairing} from "./ui/ScreenPairing";
import {GameHome} from "./ui/GameHome";
import {ScreenControls,ScreenScene} from "./ui/ScreenDisplay";
import {Button} from "./ui/components";
import {GameWorkspace} from "./GameWorkspace";

export default function App(){
 const temporaryStorage=useSyncExternalStore(subscribeStorage,isStorageTemporary);
 const session=useGameSession();
 const {route,params,auth,error,setError,busy,run,login,navigate,joinRoute}=session;
 const appearance=useAppearance();
 const sync=useSync(auth,setError);
 const {state,status,liveEvents}=sync;
 useRememberSession(auth,state);
 const screen=auth?.role==="screen";
 const {cancel}=useConfirmation();
 useEffect(()=>{cancel();},[route,auth?.participantId,auth?.secret,status,cancel]);
  if(!auth&&params.get("role")==="screen"&&!params.get("key"))return <ScreenPairing onConnect={login} onBack={()=>{forgetScreen();navigate("");}}/>;
  if(!auth)return <GameHome key={route} busy={busy} error={error} params={params} onNavigate={navigate}
    onResume={login} onJoin={name=>void joinRoute(name)} onCreate={name=>void run(async()=>{
      const r=await api("games",{name});persistentStorage.setItem("near:links:"+r.auth.gameId,JSON.stringify({invite:r.invite,screen:r.screen}));
      login(r.auth,name);
    })}/>;
  if(status==="denied"||(!state&&!screen))return <main className="welcome"><section className="welcome-card">
    <h1>{status==="denied"?"Доступ недействителен":"Подключение к игре"}</h1>
    <p>{status==="denied"?auth.role==="master"?"Используйте сохранённую резервную ссылку мастера.":screen?"Доступ экрана отозван. Подключите экран повторно.":"Доступ был отозван или перенесён. Попросите мастера восстановить его или дать приглашение.":status==="offline"?"Нет связи с сервером. Подключение повторяется автоматически.":"Загружаем состояние игры…"}</p>
    <Button onClick={()=>{if(screen){forgetScreen();navigate("#role=screen");}else navigate("");}}>{screen?"Подключить экран заново":"К списку игр"}</Button>
  </section></main>;
  if(screen)return <main className="workspace screen-mode"><ScreenScene auth={auth} state={state} liveEvents={liveEvents} onError={setError} online={status==="online"}/><ScreenControls onExit={()=>{forgetScreen();navigate("#role=screen");}} onError={setError}/>{status!=="online"&&<span className="screen-connection" role="status">Соединение потеряно · Переподключаемся…</span>}{error&&<FeedbackToast message={error} kind="error" onClose={()=>setError("")}/> }</main>;
 return <>{temporaryStorage&&<div className="storage-warning" role="alert">Доступ хранится только до закрытия или перезагрузки вкладки. {auth.role==="master"?"Сохраните резервную ссылку мастера в меню «Дополнительно».":"Для повторного входа потребуется приглашение или восстановление у мастера."}</div>}<GameWorkspace key={JSON.stringify([auth.gameId,auth.participantId,auth.role,auth.secret])} auth={auth} sync={sync} session={session} appearance={appearance}/></>;
}
