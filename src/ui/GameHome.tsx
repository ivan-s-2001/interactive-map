import {useState} from "react";
import {ArrowRight,Map as MapIcon,Users,Trash2,Link} from "lucide-react";
import type {Auth} from "../../shared/model";
import {Button,Field} from "./components";
import {MapIllustration} from "./MapIllustration";
import {savedGames,forgetGame,inviteHash} from "./savedGames";
export function GameHome({busy,error,onCreate,onResume,onJoin,onNavigate,params}:{
 busy:boolean;error:string;onCreate:(name:string)=>void;onResume:(a:Auth,name:string)=>void;
 onJoin:()=>void;onNavigate:(hash:string)=>void;params:URLSearchParams;
}){
 const [games,setGames]=useState(()=>savedGames()),[link,setLink]=useState(""),[linkError,setLinkError]=useState("");
 const joining=!!params.get("game"),screen=params.get("role")==="screen",masterRecovery=params.get("role")==="master-recovery",recovery=params.get("role")==="recovery"||masterRecovery;
 return <main className="welcome">
  <div className="brand"><MapIcon size={23}/><b>рядом</b><span>Карта вашей игры</span></div>
  <div className="welcome-layout"><section className="welcome-card game-home">
   <h1>{joining?(recovery?"Восстановление доступа":screen?"Общий экран":"Присоединиться к игре"):"Ваши игры"}</h1>
   {joining?<><p>{masterRecovery?"Резервная ссылка восстановит права мастера на этом устройстве. Старый доступ и сама ссылка перестанут работать.":recovery?"Одноразовая ссылка перенесёт ваш токен на это устройство. Предыдущий доступ перестанет работать.":screen?"Подключение к карте мастера.":"Выберите свою фишку, подготовленную мастером."}</p>
   <Button className="primary wide" disabled={busy} onClick={onJoin}>{busy?"Подключаемся…":recovery?"Восстановить доступ":"Войти в игру"}<ArrowRight size={18}/></Button>
   <Button className="wide" onClick={()=>onNavigate("")}>К списку игр</Button></>:<>
    {games.length>0&&<div className="saved-games">{games.map(g=><div className="saved-game" key={g.auth.gameId}>
     <button type="button" className="saved-game-open" disabled={busy} onClick={()=>onResume(g.auth,g.name)}><strong>{g.name}</strong><small>{g.auth.role==="master"?"Мастер":"Игрок"}</small></button>
     <Button icon={Trash2} aria-label={"Убрать сохранённый доступ: "+g.name} disabled={busy} onClick={()=>{if(window.confirm(g.auth.role==="master"?"Удалить доступ мастера с этого устройства? Убедитесь, что сохранили резервную ссылку. Игра останется на сервере.":"Удалить доступ с этого устройства? Игра и токен останутся на сервере.")){forgetGame(g.auth.gameId);setGames(savedGames());}}}/>
    </div>)}</div>}
    <form onSubmit={e=>{e.preventDefault();onCreate(String(new FormData(e.currentTarget).get("name")));}}>
     <Field label="Название новой игры"><input name="name" maxLength={80} required placeholder="Например, четверговая игра"/></Field>
     <Button type="submit" className="primary wide" disabled={busy}>Создать игру<ArrowRight size={18}/></Button>
    </form>
    <form onSubmit={e=>{e.preventDefault();try{onNavigate(inviteHash(link,location.origin));setLinkError("");}catch(err){setLinkError((err as Error).message);}}}>
     <Field label="Ссылка приглашения"><input value={link} onChange={e=>setLink(e.target.value)} placeholder="Вставьте ссылку мастера" required/></Field>
     <Button type="submit" className="wide" icon={Link} disabled={busy}>Присоединиться</Button>
     {linkError&&<p role="alert">{linkError}</p>}
    </form>
   </>}
   {error&&<p role="alert" className="home-error">{error}</p>}
   <small>Без регистрации и подписок.</small>
  </section><aside className="welcome-preview"><MapIllustration/><div className="preview-caption"><Users size={18}/><span>У каждого свой путь. Карта — общая.</span></div></aside></div>
 </main>;
}
