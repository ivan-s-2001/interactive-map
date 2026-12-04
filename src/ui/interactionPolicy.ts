import type {Workspace} from "./workspaceState";
export function isPlacement(tool:Workspace["tool"]){return tool.kind==="move"||tool.kind==="groupMove"||tool.kind==="markMove";}
export function interactionPolicy(workspace:Workspace,{busy,submitting,online,canEdit,hasLocation}:{busy:boolean;submitting:boolean;online:boolean;canEdit:boolean;hasLocation:boolean}){
 const editing=!!workspace.editor,placing=isPlacement(workspace.tool),drawing=workspace.panel==="draw";
 const navigationLocked=editing||busy||submitting;
 const mutations=online&&canEdit&&hasLocation&&!navigationLocked;
 return {editing,placing,drawing,navigationLocked,mutations,canSelect:!editing&&!submitting&&!busy,showTools:hasLocation&&canEdit&&!editing&&!placing,canChangeScene:mutations&&!placing&&!drawing};
}
