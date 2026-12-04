import {fit,constrainCamera,initialCamera} from "./camera";
import {useImageResource} from "./useImage";
import {useMapViewport} from "./useMapViewport";
import {useTokenAnchor} from "./useTokenAnchor";
import {useMapInput} from "./useMapInput";
import {MapLayers} from "./MapLayers";
import type {MapCanvasProps,VisibleLiveEvent} from "./mapTypes";
import type {Token} from "../../shared/model";
export type {Tool} from "./mapTypes";
export {Thumbnail} from "./Thumbnail";
const EMPTY_TOKENS:Token[]=[];
const EMPTY_LIVE:VisibleLiveEvent[]=[];
export function MapCanvas(props:MapCanvasProps){
 const {auth,location,tokens,marks,tool,camera,onViewport,onError,selectedTokenId,onTokenAnchor,readonly=false,realtime=false,previewTokens=EMPTY_TOKENS,liveEvents=EMPTY_LIVE}=props;
 const {host,size}=useMapViewport(location.id,onViewport);
 const c=readonly?(camera??initialCamera(location)):constrainCamera(camera??initialCamera(location),location,size);
 const scale=fit(location,size)*c.zoom;
 const imageResource=useImageResource(location.image,auth,onError),image=imageResource.image;
 useTokenAnchor({host,tokens,selectedTokenId,c,scale,size,location,onTokenAnchor});
 const {draft,erased,localPing,handlers}=useMapInput({...props,host,c,size,scale,readonly,realtime});
 return <div ref={host} className={"map-canvas "+(tool.kind!=="view"?"map-action":"")} {...handlers}>
  <MapLayers auth={auth} location={location} size={size} c={c} scale={scale} image={image} tokens={tokens} marks={marks} previewTokens={previewTokens} selectedTokenId={selectedTokenId} draft={draft} erased={erased} localPing={localPing} liveEvents={liveEvents} readonly={readonly} tool={tool}/>
      {!image && (
        <div className="canvas-loading" role="status">
          {imageResource.status==="error"?<div className="map-image-error">
            <span>Не удалось загрузить карту</span>
            <button type="button" className="button" onClick={imageResource.retry}
              onPointerDown={e=>e.stopPropagation()} onPointerUp={e=>e.stopPropagation()}>Повторить</button>
          </div>:"Загрузка карты…"}
        </div>
      )}

 </div>;
}
