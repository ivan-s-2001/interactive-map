import {test} from "node:test";
import assert from "node:assert/strict";
import {canDragToken,grabOffset,dragPosition} from "../src/map/tokenDrag.ts";
import type {Token,Auth} from "../shared/model.ts";
test("grab offset prevents snap and final coordinates remain inside the map",()=>{
 const offset=grabOffset({x:110,y:95},{x:100,y:100});
 assert.deepEqual(offset,{x:10,y:-5});
 assert.deepEqual(dragPosition({x:160,y:120},offset,{width:500,height:500}),{x:150,y:125});
 assert.deepEqual(dragPosition({x:-10,y:1000},offset,{width:500,height:500}),{x:0,y:500});
});
test("token drag is scoped by role, ownership and current location",()=>{
 const token={id:"t",owner:"p",locationId:"l",purpose:"player"} as Token;
 const player={role:"player",participantId:"p"} as Auth;
 assert.equal(canDragToken(token,player,"l"),true);
 assert.equal(canDragToken(token,player,"other"),false);
 assert.equal(canDragToken({...token,owner:"other"},player,"l"),false);
 assert.equal(canDragToken({...token,purpose:"master"},player,"l"),false);
 assert.equal(canDragToken(token,{...player,role:"master"},"l"),true);
 assert.equal(canDragToken(token,{...player,role:"screen"},"l"),false);
});
