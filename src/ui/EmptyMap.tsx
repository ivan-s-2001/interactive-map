import {Map as MapIcon,Upload} from "lucide-react";
export function EmptyMap({master,status,busy,uploadLocation}:{master:boolean;status:string;busy:boolean;uploadLocation:(file:File)=>void}){
 const online=status==="online";
 return <div className="empty-map">
  <div className="empty-map-symbol"><MapIcon size={36}/></div>
  <h1>{!online?"Подключаемся к игре…":master?"Начните с картинки":"Мастер ещё не открыл сцену"}</h1>
  {online&&<p>{master?"Любое изображение станет местом вашей игры.":"Назначенная карта появится здесь автоматически."}</p>}
  {master&&online&&<label className="button primary upload-button">
   <Upload size={19}/>Загрузить карту
   <input type="file" accept="image/*" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)uploadLocation(f);e.target.value="";}}/>
  </label>}
 </div>;
}
