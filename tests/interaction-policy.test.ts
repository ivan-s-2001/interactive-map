import {test} from "node:test";
import assert from "node:assert/strict";
import {interactionPolicy} from "../src/ui/interactionPolicy.ts";
import {initialWorkspace} from "../src/ui/workspaceState.ts";
import type {Token} from "../shared/model.ts";
const ready={busy:false,submitting:false,online:true,canEdit:true,hasLocation:true};
test("pending placement blocks navigation and repeated actions",()=>{
 const workspace={...initialWorkspace,tool:{kind:"move" as const,token:{id:"t"} as Token}};
 const p=interactionPolicy(workspace,{...ready,submitting:true});
 assert.equal(p.navigationLocked,true);assert.equal(p.mutations,false);assert.equal(p.showTools,false);assert.equal(p.canChangeScene,false);
 assert.equal(interactionPolicy(workspace,ready).mutations,true);
});
test("observer and offline permissions are distinct from navigation",()=>{
 const p=interactionPolicy(initialWorkspace,{...ready,canEdit:false});
 assert.equal(p.showTools,false);assert.equal(p.mutations,false);assert.equal(p.canSelect,true);
 assert.equal(interactionPolicy(initialWorkspace,{...ready,online:false}).mutations,false);
});
test("preview permits no mutations and drawing never activates another scene",()=>{
 const p=interactionPolicy({...initialWorkspace,editor:{kind:"location"}},ready);
 assert.equal(p.navigationLocked,true);assert.equal(p.canChangeScene,false);
 assert.equal(interactionPolicy({...initialWorkspace,panel:"draw"},ready).canChangeScene,false);
});
