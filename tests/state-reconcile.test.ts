import {test} from "node:test";
import assert from "node:assert/strict";
import {applyPatch,type State} from "../shared/model.ts";
import {reconcileSnapshot} from "../src/stateReconcile.ts";
const state={id:"room",revision:1,locations:[{id:"a",width:100}],tokens:[{id:"t1",x:20,locationId:"a"},{id:"t2",x:30,locationId:"a"}],marks:[{id:"m",points:[1,2,3,4]}],participants:[],claimableTokens:[{id:"free",name:"Free"}],broadcast:{locationId:null,camera:{x:0,y:0,zoom:1}}} as unknown as State;
test("snapshots reuse unchanged rows and arrays without suppressing actual changes",()=>{
 const copy=structuredClone(state);copy.revision++;
 const next=reconcileSnapshot(state,copy);
 assert.equal(next.tokens,state.tokens);assert.equal(next.marks,state.marks);assert.equal(next.locations,state.locations);assert.equal(next.claimableTokens,state.claimableTokens);
 copy.tokens[0].x=500;copy.marks[0].points[0]=10;
 const changed=reconcileSnapshot(state,copy);
 assert.notEqual(changed.tokens[0],state.tokens[0]);assert.equal(changed.tokens[1],state.tokens[1]);assert.notEqual(changed.marks[0],state.marks[0]);
});
test("projection changes remove closed scene coordinates even with unchanged object versions",()=>{
 const copy=structuredClone(state);copy.revision++;
 copy.locations=[];copy.tokens=[{...copy.tokens[0],sceneStatus:"other-scene",locationId:null,x:0,y:0}];copy.claimableTokens=[];
 const next=reconcileSnapshot(state,copy);
 assert.deepEqual(next.locations,[]);assert.equal(next.tokens.length,1);assert.equal(next.tokens[0].locationId,null);assert.equal(next.tokens[0].x,0);assert.deepEqual(next.claimableTokens,[]);
 assert.equal(reconcileSnapshot(next,state),next);
});
test("incremental update preserves token stacking order",()=>{
 const updated=applyPatch(state,{revision:2,collection:"tokens",id:"t1",value:{...state.tokens[0],x:100}});
 assert.deepEqual(updated.tokens.map(t=>t.id),["t1","t2"]);assert.equal(updated.tokens[1],state.tokens[1]);
});
