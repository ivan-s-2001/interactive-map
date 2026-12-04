import {useCallback,useEffect,useRef} from "react";
import type {Auth,Camera,State} from "../../shared/model";
import {projectorMode} from "../../shared/projectorCamera";
type Props={auth:Auth|null;state:State|null;enabled:boolean;locationId?:string;camera?:Camera;aspect:number;viewportReady:boolean;send:(command:Record<string,unknown>)=>Promise<boolean>};
export function useProjectorBroadcast({auth,state,enabled,locationId,camera,aspect,viewportReady,send}:Props){
 const stateRef=useRef(state);stateRef.current=state;
 const currentSend=useRef(send);currentSend.current=send;
 const canBroadcast=useRef(false);canBroadcast.current=enabled;
 const cameraTimer=useRef<ReturnType<typeof setTimeout>>(undefined);
 const latestCamera=useRef<{id:string;camera:Camera;aspect:number;sceneVersion:number}>(undefined);
 const session=auth?JSON.stringify([auth.gameId,auth.participantId,auth.secret]):"";
 useEffect(()=>()=>{clearTimeout(cameraTimer.current);cameraTimer.current=undefined;latestCamera.current=undefined;},[session]);
  const broadcast = useCallback(
    (id: string, c: Camera,aspect:number) => {
      if (
        !canBroadcast.current ||
        stateRef.current?.broadcast.locationId !== id || stateRef.current.broadcast.locked || projectorMode(stateRef.current.broadcast)!=="master"
      )
        return;
      latestCamera.current = { id, camera: c,aspect,sceneVersion:stateRef.current?.sceneVersion??0 };
      if (cameraTimer.current) return;
      cameraTimer.current = setTimeout(() => {
        cameraTimer.current = undefined;
        const latest = latestCamera.current;
        if (latest&&canBroadcast.current&&stateRef.current?.broadcast.locationId===latest.id&&(stateRef.current.sceneVersion??0)===latest.sceneVersion&&!stateRef.current.broadcast.locked&&projectorMode(stateRef.current.broadcast)==="master")
          void currentSend.current({
            type: "camera",
            locationId: latest.id,
            camera: latest.camera,aspect:latest.aspect,
          });
      }, 120);
    },
    [],
  );

 useEffect(()=>{
  if(locationId&&camera&&enabled&&viewportReady)broadcast(locationId,camera,aspect);
 },[session,locationId,camera?.x,camera?.y,camera?.zoom,aspect,viewportReady,enabled,state?.sceneVersion,state?.broadcast.mode,state?.broadcast.locationId,state?.broadcast.aspect,state?.broadcast.locked,broadcast]);
}
