import {House,Monitor,LogOut} from "lucide-react";
import {Users,Ellipsis} from "./RodeoIcons";
import {Button} from "./components";
import type {PlayerMode} from "../../shared/permissions";
import type {State,Location} from "../../shared/model";
type Props={playerMode?:PlayerMode;blockSceneChange:boolean;navigationLocked:boolean;state:State|null;loc:Location|undefined;master:boolean;status:string;pending:number;busy:boolean;panel:string;canEditScene:boolean;tokenCount:number;setPanel:(panel:string)=>void;cancelPlacement:()=>void;clearSelection:()=>void;onHome:()=>void;activate:(id:string|null)=>void};
export function WorkspaceHeader({playerMode,blockSceneChange,navigationLocked,state,loc,master,status,pending,busy,panel,canEditScene,tokenCount,setPanel,cancelPlacement,clearSelection,onHome,activate}:Props){
  const sessionMenu=<Button className="session-more" icon={Ellipsis} aria-label="Дополнительно" active={panel==="game"} disabled={navigationLocked}
    onClick={()=>{cancelPlacement();setPanel(panel==="game"?"":"game");clearSelection();}}/>;

 return <>
          <button
            className="map-info"
            disabled={navigationLocked}
            onClick={() => {
              cancelPlacement();
              onHome();
            }}
            aria-label={
              "К списку игр: " + (state?.name ?? "Карта игры")
            }
          >
            <House size={22} aria-hidden="true" />
            <strong className="sr-only">{loc?.name ?? state?.name ?? "Карта игры"}</strong>
            <small className="sr-only">
              <span className={"status-dot " + status} aria-hidden="true" />
              {master ? "Мастер" : "Игрок"}
              
              <span className="sr-only">
                {" "}
                ·{" "}
                {status === "online"
                  ? pending
                    ? "Сохраняем"
                    : "На связи"
                  : "Нет связи"}
              </span>
            </small>
          </button>
          <div className="desktop-extras">{sessionMenu}</div>
          <Button className="party-toggle" icon={Users} aria-label="Участники" active={panel === "party"} disabled={navigationLocked} onClick={()=>{cancelPlacement();setPanel(panel === "party" ? "" : "party");}}/>
          {master&&<Button className="projector-toggle" icon={Monitor} aria-label={"Проектор / экран · "+(state?.screenCount??0)+" подключено"} active={panel==="screen"} disabled={navigationLocked} onClick={()=>{cancelPlacement();setPanel(panel==="screen"?"":"screen");}}><span className="projector-indicator" data-online={!!state?.screenCount}/></Button>}
          {master&&loc&&<div className="scene-session"><span className="master-scene-caption" title={loc.name}><strong>{loc.name}</strong><small>{state?.activeSceneId===loc.id?"Активная сцена":state?.activeSceneId?"Подготовка · идёт другая сцена":"Подготовка сцены"}</small></span><Button active={state?.activeSceneId===loc.id} disabled={blockSceneChange||busy||status!=="online"||state?.activeSceneId===loc.id} onClick={()=>activate(loc.id)}>{state?.activeSceneId===loc.id?"Сцена открыта":"Открыть игрокам"}</Button>{state?.activeSceneId&&<Button aria-label="Закрыть общую сцену" icon={LogOut} disabled={blockSceneChange||busy||status!=="online"} onClick={()=>activate(null)}/>}</div>}
          {!master&&loc&&<div className="active-location-title" title={loc.name}>{loc.name}</div>}
          {!master&&loc&&!canEditScene&&<div className="observer-status" role="status">{playerMode==="unplaced"?"Ваш токен ожидает размещения":playerMode==="unassigned"?"Наблюдение · выберите или получите токен":"Наблюдение · ваш токен вне сцены"}</div>}

 </>;
}
