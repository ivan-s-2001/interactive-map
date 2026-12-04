import {test} from "node:test";
import assert from "node:assert/strict";
import {initialWorkspace,workspaceReducer,backTarget,masterViewLocation} from "../src/ui/workspaceState.ts";
import {objectActions,availableOwners} from "../src/ui/objectActions.ts";
import type {Token,Mark,Auth,State} from "../shared/model.ts";
const player={gameId:"game",participantId:"p",secret:"x",role:"player"} as Auth;
const master={...player,participantId:"m",role:"master"} as Auth;
const token={id:"token",name:"Player",color:"#123456",size:40,owner:"p",purpose:"player",locationId:"a",x:10,y:20,version:1} as Token;
const mark={id:"mark",owner:"p",locationId:"a",kind:"note",points:[10,20],text:"A",color:"#123456",width:4,version:1} as Mark;
const state={tokens:[token],marks:[mark],locations:[],participants:[]} as unknown as State;
test("workspace switches between drawing, selection, editing and placement without incompatible panels",()=>{
 let s=workspaceReducer(initialWorkspace,{type:"panel",value:"draw"});
 s=workspaceReducer(s,{type:"tool",value:{kind:"note"}});
 s=workspaceReducer(s,{type:"editor",value:{kind:"note",point:{x:1,y:2}}});
 assert.equal(backTarget(s),"editor");
 s=workspaceReducer(s,{type:"editor",value:null});
 assert.equal(s.panel,"draw");assert.equal(s.tool.kind,"note");assert.equal(backTarget(s),"panel");
 s=workspaceReducer(s,{type:"panel",value:""});assert.equal(s.tool.kind,"view");
 s=workspaceReducer(s,{type:"selection",value:[token]});assert.equal(backTarget(s),"selection");
 s=workspaceReducer(s,{type:"tool",value:{kind:"move",token}});assert.equal(s.selection.length,0);assert.equal(backTarget(s),"placement");
 s=workspaceReducer(s,{type:"panel",value:"locations"});assert.equal(s.tool.kind,"view");
 assert.equal(backTarget(s),"panel");
});
test("selection resolves current objects and closes after deletion or loss of location access",()=>{
 let s=workspaceReducer(initialWorkspace,{type:"selection",value:[token,mark]});
 const moved={...token,x:40,version:2};
 s=workspaceReducer(s,{type:"prune",state:{...state,tokens:[moved],marks:[]},actor:"p",master:false,locationId:"a"});
 assert.deepEqual(s.selection,[moved]);
 s=workspaceReducer(s,{type:"editor",value:{kind:"token",obj:moved}});
 s=workspaceReducer(s,{type:"prune",state:{...state,tokens:[{...moved,owner:"other"}]},actor:"p",master:false,locationId:"a"});
 assert.equal(s.editor,null);
 s=workspaceReducer(s,{type:"selection",value:[mark]});
 s=workspaceReducer(s,{type:"prune",state,actor:"p",master:false,locationId:"b"});
 assert.equal(s.selection.length,0);
});
test("context actions respect role, ownership, current location and connection",()=>{
 assert.equal(objectActions(token,player,"a",true).edit,true);
 assert.equal(objectActions(token,player,"a",true).move,true);
 assert.equal(objectActions(token,player,"a",true).transfer,false);
 assert.equal(objectActions(token,player,"a",true).remove,false);
 assert.equal(objectActions({...token,locationId:null},player,null,true).edit,false);
 assert.equal(objectActions({...token,locationId:null},player,null,true).move,false);
 assert.equal(objectActions(token,player,"b",true).move,false);
 assert.equal(objectActions({...token,owner:"other"},player,"a",true).edit,false);
 assert.equal(objectActions(mark,player,"a",true).remove,true);
 assert.equal(objectActions(mark,player,"b",true).remove,false);
 assert.equal(objectActions(token,master,"b",true).transfer,true);
 assert.equal(objectActions(token,master,"b",true).locate,true);
 assert.equal(objectActions(token,master,"a",false).assign,false);
 assert.equal(objectActions(token,{...master,role:"screen"},"a",true).edit,false);
 const owners=availableOwners({...state,tokens:[token,{...token,id:"second",owner:"busy"}],participants:[{id:"p",name:"Player",role:"player"},{id:"busy",name:"Busy",role:"player"},{id:"free",name:"Free",role:"player"}]});
 assert.deepEqual(owners.map(p=>p.id),["p","busy","free"]);
});
test("offline transition clears unfinished tools and transfer panels",()=>{
 let s=workspaceReducer(initialWorkspace,{type:"panel",value:"draw"});
 s=workspaceReducer(s,{type:"tool",value:{kind:"erase"}});
 s=workspaceReducer(s,{type:"offline"});
 assert.equal(s.panel,"");assert.equal(s.tool.kind,"view");
 s=workspaceReducer(s,{type:"panel",value:"group-transfer"});
 s=workspaceReducer(s,{type:"offline"});assert.equal(s.panel,"");
});


test("editing retains the selected object and returns to its context",()=>{
 let s=workspaceReducer(initialWorkspace,{type:"selection",value:[token]});
 s=workspaceReducer(s,{type:"editor",value:{kind:"token",obj:token}});
 assert.equal(backTarget(s),"editor");
 s=workspaceReducer(s,{type:"editor",value:null});
 assert.equal(backTarget(s),"selection");assert.equal(s.selection[0].id,token.id);
});

test("public scene switches preserve master preparation but reset player tools",()=>{
 let s=workspaceReducer(initialWorkspace,{type:"panel",value:"locations"});
 s=workspaceReducer(s,{type:"editor",value:{kind:"token",obj:token}});
 assert.equal(workspaceReducer(s,{type:"scene-changed",master:true}),s);
 assert.deepEqual(workspaceReducer(s,{type:"scene-changed",master:false}),initialWorkspace);
 let placement=workspaceReducer(initialWorkspace,{type:"tool",value:{kind:"move",token}});
 assert.equal(workspaceReducer(placement,{type:"scene-changed",master:true}),placement);
 assert.deepEqual(workspaceReducer(placement,{type:"scene-changed",master:false}),initialWorkspace);
});

test("location settings preview another map and restore the master working location on close",()=>{
 const editor={kind:"location" as const,obj:{id:"b",name:"B",image:"",thumbnail:"",width:800,height:600,published:false,order:1,version:1}};
 let s=workspaceReducer(initialWorkspace,{type:"panel",value:"locations"});
 s=workspaceReducer(s,{type:"editor",value:editor});
 assert.equal(masterViewLocation("a",s.editor),"b");
 s=workspaceReducer(s,{type:"editor",value:null});
 assert.equal(masterViewLocation("a",s.editor),"a");
 assert.equal(s.panel,"locations");
});

test("editing cannot be silently replaced by another panel, selection or tool",()=>{
 let s=workspaceReducer(initialWorkspace,{type:"panel",value:"locations"});
 s=workspaceReducer(s,{type:"editor",value:{kind:"token",obj:token}});
 for(const action of [{type:"panel",value:"screen"},{type:"selection",value:[mark]},{type:"tool",value:{kind:"move",token}},{type:"editor",value:{kind:"note",point:{x:1,y:2}}}] as const){
  assert.equal(workspaceReducer(s,action as unknown as Parameters<typeof workspaceReducer>[1]),s);
 }
 assert.equal(workspaceReducer(s,{type:"geometry-changed"}).editor,null);
 assert.equal(workspaceReducer(s,{type:"editor",value:null}).panel,"locations");
});
