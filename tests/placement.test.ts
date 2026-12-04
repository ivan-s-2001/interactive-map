import {test} from "node:test";
import assert from "node:assert/strict";
import {groupCandidates,canPlaceToken,placementConflict} from "../src/map/placementRules.ts";
import type {Token,State} from "../shared/model.ts";
const token={id:"t",name:"Hero",owner:"p",purpose:"player",locationId:"a",positionVersion:2,appearanceVersion:1,version:3,x:10,y:20} as Token;
test("placement uses position revision rather than appearance revision",()=>{
 assert.equal(canPlaceToken(token,{...token,name:"New",version:4,appearanceVersion:2},false,"p","a"),true);
 assert.equal(canPlaceToken(token,{...token,positionVersion:3},true,"m","b"),false);
 assert.equal(canPlaceToken(token,{...token,owner:"other"},false,"p","a"),false);
 assert.equal(canPlaceToken(token,token,false,"p","b"),false);
 assert.equal(canPlaceToken(token,undefined,true,"m","b"),false);
});
test("group candidates exclude NPCs and tokens already at destination",()=>{
 assert.deepEqual(groupCandidates([token,{...token,id:"n",purpose:"master"},{...token,id:"b",locationId:"b"},{...token,id:"u",locationId:null}],"b").map(t=>t.id),["t","u"]);
 const tool={kind:"groupMove" as const,tokens:[token],locationId:"b"};
 const state={tokens:[token],marks:[]} as State;
 assert.equal(placementConflict(tool,state,true,"m","b"),false);
 assert.equal(placementConflict(tool,{...state,tokens:[]},true,"m","b"),true);
 assert.equal(placementConflict(tool,{...state,tokens:[{...token,purpose:"master"}]},true,"m","b"),true);
 assert.equal(placementConflict(tool,state,true,"m","a"),true);
});
