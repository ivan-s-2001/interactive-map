import {useEffect,useRef,useState} from "react";
import type {Auth,State,Token,Mark,Location} from "../../shared/model";
import type {Tool} from "./MapCanvas";
import type {Point} from "./camera";
import {groupPlacement} from "./tokenSize";
import {groupCandidates,placementConflict} from "./placementRules";
import type {EditorState} from "../ui/workspaceState";
type Props={auth:Auth|null;state:State|null;loc:Location|undefined;tool:Tool;panel:string;editor:EditorState|null;master:boolean;online:boolean;busy:boolean;canEditScene:boolean;setTool:(tool:Tool)=>void;setEditor:(editor:EditorState|null)=>void;setViewId:(id:string|null)=>void;setPanel:(panel:string)=>void;setSelection:(objects:(Token|Mark)[])=>void;send:(command:Record<string,unknown>)=>Promise<boolean>;setError:(s:string)=>void};
export function usePlacement({auth,state,loc,tool,panel,editor,master,online,busy,canEditScene,setTool,setEditor,setViewId,setPanel,setSelection,send,setError}:Props){
 const [transferId,setTransferId]=useState<string|null>(null),[groupId,setGroupId]=useState<string|null>(null),[groupSelected,setGroupSelected]=useState<string[]>([]);
 const [submitting,setSubmitting]=useState(false);
 const transferFrom=useRef<string|null>(null),operation=useRef<object|null>(null);
 const committedTool=useRef<Tool|null>(null);
 const session=auth?JSON.stringify([auth.gameId,auth.participantId,auth.secret]):"";
 const latest=useRef({session,tool});latest.current={session,tool};
 const transferToken=state?.tokens.find(t=>t.id===transferId);
 const groupTarget=state?.locations.find(l=>l.id===groupId);
 const candidates=groupTarget?groupCandidates(state?.tokens??[],groupTarget.id):[];
 const selected=candidates.filter(t=>groupSelected.includes(t.id));
 const resetPlacement=()=>{transferFrom.current=null;operation.current=null;setSubmitting(false);setTransferId(null);setGroupId(null);setGroupSelected([]);};
 const cancelPlacement=(force=false)=>{
  if(operation.current&&!force)return;
  if(transferFrom.current)setViewId(transferFrom.current);
  resetPlacement();setTool({kind:"view"});
 };
 const closeTransfer=()=>{setTransferId(null);setPanel("");};
 const closeGroup=()=>{setGroupId(null);setGroupSelected([]);setPanel("");};
 const openTransfer=(t:Token)=>{if(!master||!online||busy||operation.current)return;setTransferId(t.id);setPanel("transfer");};
 const openGroupTransfer=(l:Location)=>{if(!master||!online||busy||operation.current)return;setGroupId(l.id);setGroupSelected([]);setPanel("group-transfer");};
 const beginTransfer=(l:Location)=>{
  if(!master||!online||busy||operation.current||!transferToken||transferToken.locationId===l.id||!state?.locations.some(x=>x.id===l.id))return;
  transferFrom.current=loc?.id??null;setViewId(l.id);setSelection([]);setPanel("");setTool({kind:"move",token:transferToken});setTransferId(null);
 };
 const beginGroup=()=>{
  if(!master||!online||busy||operation.current||!groupTarget||!selected.length)return;
  transferFrom.current=loc?.id??null;setViewId(groupTarget.id);setSelection([]);setPanel("");setTool({kind:"groupMove",tokens:selected,locationId:groupTarget.id});setGroupId(null);setGroupSelected([]);
 };
 const toggleToken=(id:string,checked:boolean)=>setGroupSelected(ids=>checked?[...new Set([...ids,id])]:ids.filter(x=>x!==id));
 const toggleAll=()=>setGroupSelected(selected.length===candidates.length?[]:candidates.map(t=>t.id));
 useEffect(()=>{
  if(panel==="transfer"&&state&&!transferToken){closeTransfer();setError("Токен больше недоступен");}
  if(panel==="group-transfer"&&state&&!groupTarget){closeGroup();setError("Локация больше недоступна");}
 },[state,panel,transferId,groupId]);
 // A changed target/owner/version invalidates a preview instead of permitting stale placements.
 useEffect(()=>{
  // The committed patch can render before the queued switch back to view.
  if(committedTool.current===tool)return;
  committedTool.current=null;
  if(!state||operation.current||editor||!online)return;
  if(placementConflict(tool,state,master,auth?.participantId,loc?.id)){cancelPlacement();setError("Объект изменился. Выберите его заново");}
 },[state,tool,loc?.id,master,auth?.participantId,online,editor,submitting]);
 const commit=async(command:Record<string,unknown>)=>{
  if(operation.current||busy||!online)return;
  const id={};operation.current=id;setSubmitting(true);
  try{
   const ok=await send(command);
   if(ok&&operation.current===id&&latest.current.session===session&&latest.current.tool===tool){committedTool.current=tool;transferFrom.current=null;setTool({kind:"view"});}
  }finally{if(operation.current===id){operation.current=null;setSubmitting(false);}}
 };
 const tap=async(p:Point)=>{
  if(editor||busy||operation.current||!canEditScene||!online||!state||!loc)return;
  if(placementConflict(tool,state,master,auth?.participantId,loc.id)){cancelPlacement();setError("Объект изменился. Выберите его заново");return;}
  if(tool.kind==="groupMove"&&master&&tool.locationId===loc.id)setTool({...tool,positions:groupPlacement(tool.tokens,loc,p)});
  else if(tool.kind==="move")await commit({type:"token.move",id:tool.token.id,version:tool.token.version,positionVersion:tool.token.positionVersion??0,locationId:loc.id,...p});
  else if(tool.kind==="markMove"){
   const m=tool.mark,dx=p.x-m.points[0],dy=p.y-m.points[1];
   await commit({...m,type:"mark.update",points:m.points.map((n,i)=>n+(i%2?dy:dx))});
  }else if(tool.kind==="note")setEditor({kind:"note",point:p});
 };
 const confirmGroup=async()=>{
  if(!master||!state||tool.kind!=="groupMove"||!tool.positions||tool.locationId!==loc?.id)return;
  if(placementConflict(tool,state,master,auth?.participantId,loc.id)){cancelPlacement();setError("Группа изменилась. Выберите токены заново");return;}
  await commit({type:"token.transferGroup",locationId:tool.locationId,placements:tool.positions});
 };
 return {cancelPlacement,resetPlacement,tap,openTransfer,openGroupTransfer,transferToken,groupTarget,candidates,selected,closeTransfer,closeGroup,beginTransfer,beginGroup,toggleToken,toggleAll,confirmGroup,submitting};
}
