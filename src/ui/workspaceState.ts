import type { Location, Mark, Token, State } from "../../shared/model";
import type { Tool } from "../map/MapCanvas";
import type { Point } from "../map/camera";
import type { TokenAnchor } from "./tokenContextLayout";

export type EditorState = {kind:"token"|"note"|"location"|"mark";obj?:Token|Mark|Location;point?:Point};
export type Workspace = {panel:string;tool:Tool;selection:(Token|Mark)[];selectionAnchor:Point|null;tokenAnchor:TokenAnchor|null;editor:EditorState|null};
/** Location settings temporarily preview their own image without changing master navigation. */
export function masterViewLocation(viewId:string|null,editor:EditorState|null):string|null{
 return editor?.kind==="location"&&editor.obj?editor.obj.id:viewId;
}
export const initialWorkspace:Workspace={panel:"",tool:{kind:"view"},selection:[],selectionAnchor:null,tokenAnchor:null,editor:null};
export type WorkspaceAction =
 | {type:"panel";value:string}
 | {type:"tool";value:Tool}
 | {type:"selection";value:(Token|Mark)[]}
 | {type:"selectionAnchor";value:Point|null}
 | {type:"tokenAnchor";value:TokenAnchor|null}
 | {type:"editor";value:EditorState|null}
 | {type:"reset"}
 | {type:"scene-changed";master:boolean}
 | {type:"prune";state:State;actor:string;master:boolean;locationId?:string|null}
 | {type:"offline"}
 | {type:"permission-lost"}
 | {type:"geometry-changed"};
const view:Tool={kind:"view"};
function clearSelection(s:Workspace):Workspace{return {...s,selection:[],selectionAnchor:null,tokenAnchor:null};}
export function workspaceReducer(s:Workspace,a:WorkspaceAction):Workspace{
 switch(a.type){
  case "reset":return {...initialWorkspace};
  case "scene-changed":return a.master?s:{...initialWorkspace};
  case "panel":
   if(s.editor)return s;
   if(!a.value)return {...s,panel:"",tool:s.panel==="draw"?view:s.tool};
   return {...clearSelection(s),panel:a.value,tool:a.value==="draw"?s.tool:view};
  case "tool":
   if(s.editor)return s;
   return a.value.kind==="view"?{...s,tool:view}:{...clearSelection(s),tool:a.value,panel:s.panel==="draw"?"draw":""};
  case "selection":
   if(s.editor)return s;
   return a.value.length?{...s,selection:a.value,panel:"",tool:view,editor:null,tokenAnchor:s.selection[0]?.id===a.value[0]?.id?s.tokenAnchor:null}:clearSelection(s);
  case "selectionAnchor":return s.editor?s:{...s,selectionAnchor:a.value};
  case "tokenAnchor":return s.editor?s:{...s,tokenAnchor:a.value};
  case "editor":
   if(s.editor&&a.value)return s;
   return a.value?{...s,editor:a.value,tool:s.panel==="draw"?s.tool:view}:{...s,editor:null};
  case "geometry-changed":return {...clearSelection(s),editor:null,tool:view,panel:s.panel==="draw"||s.panel==="transfer"||s.panel==="group-transfer"?"":s.panel};
  case "permission-lost":return {...clearSelection(s),editor:null,tool:view,panel:s.panel==="draw"||s.panel==="transfer"||s.panel==="group-transfer"?"":s.panel};
  case "offline":return {...clearSelection(s),tool:view,editor:s.editor?.obj?s.editor:null,panel:s.panel==="draw"||s.panel==="transfer"||s.panel==="group-transfer"?"":s.panel};
  case "prune":{
   const objects=[...a.state.tokens,...a.state.marks];
   const allowed=(o:Token|Mark)=>a.master||!!a.locationId&&o.locationId===a.locationId;
   const selection=s.selection.map(o=>objects.find(x=>x.id===o.id)).filter((o):o is Token|Mark=>!!o&&allowed(o));
   let editor=s.editor;
   if(editor?.obj){
    const object=[...objects,...a.state.locations].find(o=>o.id===editor!.obj!.id);
    if(!object||(!a.master&&(!("owner" in object)||object.owner!==a.actor||!a.locationId||object.locationId!==a.locationId)))editor=null;
   }
   if(selection.length===s.selection.length && selection.every((o,i)=>o===s.selection[i])&&editor===s.editor)return s;
   return selection.length?{...s,selection,editor}:{...clearSelection(s),editor};
  }
 }
}
export function backTarget(s:Workspace):"editor"|"selection"|"placement"|"panel"|"none"{
 if(s.editor)return "editor";
 if(s.selection.length)return "selection";
 if(s.tool.kind!=="view"&&s.panel!=="draw")return "placement";
 if(s.panel)return "panel";
 return "none";
}
