import {useConfirmation} from "./confirmation";
import {useState} from "react";
import {ArrowRight,Trash2,Link,Monitor} from "lucide-react";
import type {Auth} from "../../shared/model";
import {Button,Field} from "./components";
import {savedGames,forgetGame,inviteHash} from "./savedGames";
export function GameHome({busy,error,onCreate,onResume,onJoin,onNavigate,params}:{
 busy:boolean;error:string;onCreate:(name:string)=>void;onResume:(a:Auth,name:string)=>void;
 onJoin:(name?:string)=>void;onNavigate:(hash:string)=>void;params:URLSearchParams;
}){
 const {confirm}=useConfirmation();
 const [games,setGames]=useState(()=>savedGames()),[link,setLink]=useState(""),[linkError,setLinkError]=useState("");
 const joining=!!params.get("game"),screen=params.get("role")==="screen",masterRecovery=params.get("role")==="master-recovery",recovery=params.get("role")==="recovery"||masterRecovery;
 return <main className="welcome game-start">
  <section className="welcome-card game-home" data-joining={joining} data-has-games={games.length>0}>
   <h1>{joining?(recovery?"Восстановление доступа":screen?"Общий экран":"Присоединиться к игре"):"Ваши игры"}</h1>
   {joining?<><p>{masterRecovery?"Резервная ссылка восстановит права мастера на этом устройстве. Старый доступ и сама ссылка перестанут работать.":recovery?"Одноразовая ссылка восстановит доступ на этом устройстве. Предыдущий доступ перестанет работать.":screen?"Подключение к карте мастера.":"Укажите имя, под которым вас увидят мастер и другие игроки."}</p>
   <form onSubmit={e=>{e.preventDefault();onJoin(String(new FormData(e.currentTarget).get("playerName")??"").trim()||undefined);}}>
   {!screen&&!recovery&&<Field label="Ваше имя"><input name="playerName" required maxLength={40} autoComplete="nickname" pattern=".*\S.*" placeholder="Как вас зовут"/></Field>}
   <Button type="submit" className="primary wide" disabled={busy}>{busy?"Подключаемся…":recovery?"Восстановить доступ":"Войти в игру"}<ArrowRight size={18}/></Button>
   </form>
   <Button className="wide" onClick={()=>onNavigate("")}>К списку игр</Button></>:<>
    {games.length>0&&<div className="home-games"><div className="saved-games">{games.map(g=><div className="saved-game" key={g.auth.gameId}>
     <button type="button" className="saved-game-open" disabled={busy} onClick={()=>onResume(g.auth,g.name)}><strong>{g.name}</strong><small>{g.auth.role==="master"?"Мастер":"Игрок"}</small></button>
     <Button icon={Trash2} aria-label={"Убрать сохранённый доступ: "+g.name} disabled={busy} onClick={async()=>{if(await confirm({title:"Убрать сохранённый доступ?",message:g.auth.role==="master"?"Убедитесь, что сохранили резервную ссылку мастера. Игра останется на сервере.":"Игра и токен останутся на сервере.",accept:"Убрать доступ",danger:true})){forgetGame(g.auth.gameId);setGames(savedGames());}}}/>
    </div>)}</div></div>}
    <div className="home-actions">
    <form onSubmit={e=>{e.preventDefault();onCreate(String(new FormData(e.currentTarget).get("name")));}}>
     <Field label="Название новой игры"><input name="name" maxLength={80} required pattern=".*\S.*" placeholder="Например, четверговая игра"/></Field>
     <Button type="submit" className="primary wide" disabled={busy}>Создать</Button>
    </form>
    <form onSubmit={e=>{e.preventDefault();try{onNavigate(inviteHash(link,location.origin));setLinkError("");}catch(err){setLinkError((err as Error).message);}}}>
     <Field label="Ссылка приглашения"><input value={link} onChange={e=>setLink(e.target.value)} placeholder="Вставьте ссылку мастера" required/></Field>
     <Button type="submit" className="wide" icon={Link} disabled={busy}>Присоединиться</Button>
     {linkError&&<p role="alert">{linkError}</p>}
    </form>
    <Button className="wide projector-home" icon={Monitor} onClick={()=>onNavigate("#role=screen")}>Проектор / экран</Button>
    </div>
   </>}
   {error&&<p role="alert" className="home-error">{error}</p>}
  </section>
 </main>;
}
