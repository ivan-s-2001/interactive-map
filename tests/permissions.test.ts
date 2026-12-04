import {test} from "node:test";
import assert from "node:assert/strict";
import {canEditLocation,playerParticipation,maySelfClaim} from "../shared/permissions.ts";
import {gameNotifications} from "../src/ui/gameNotifications.ts";
import {workspaceReducer,initialWorkspace} from "../src/ui/workspaceState.ts";
import type {State,Token,Location} from "../shared/model.ts";
const token={id:"t",owner:"p",purpose:"player",locationId:"a",name:"Hero"} as Token;
const state={id:"game",activeSceneId:"a",locations:[{id:"a",name:"Village"},{id:"b",name:"House"}] as Location[],tokens:[token],participants:[],broadcast:{locationId:null,camera:{x:0,y:0,zoom:1}}} as unknown as State;
test("permissions follow actual token placement and ignore other roles",()=>{
 assert.equal(canEditLocation(state,"player","p","a"),true);
 assert.equal(canEditLocation(state,"player","p","b"),false);
 assert.equal(canEditLocation(state,"screen","p","a"),false);
 assert.equal(canEditLocation(state,"master","m","b"),true);
 assert.equal(playerParticipation(state,"p"),"active");
 assert.equal(playerParticipation({...state,tokens:[{...token,locationId:"b"}]},"p"),"observer");
 assert.equal(playerParticipation({...state,tokens:[{...token,locationId:null}]},"p"),"unplaced");
 assert.equal(playerParticipation({...state,activeSceneId:null},"p"),"waiting");
 assert.equal(maySelfClaim(state,"p"),false);assert.equal(maySelfClaim(state,"other"),true);
});
test("permission loss discards a new annotation and drawing tool",()=>{
 const w={...initialWorkspace,panel:"draw",tool:{kind:"note" as const},editor:{kind:"note" as const,point:{x:5,y:5}}};
 assert.deepEqual(workspaceReducer(w,{type:"permission-lost"}),initialWorkspace);
});
test("player notification does not reveal the destination of a hidden token",()=>{
 const next={...state,tokens:[{...token,locationId:null,sceneStatus:"other-scene" as const}]};
 const notices=gameNotifications(state,next,{role:"player",participantId:"p"});
 assert.equal(notices.length,1);assert.match(notices[0].text,/наблюдения/);assert.doesNotMatch(notices[0].text,/House/);
 assert.deepEqual(gameNotifications(state,state,{role:"player",participantId:"p"}),[]);
});
