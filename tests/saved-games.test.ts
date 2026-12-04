import {test} from "node:test";
import assert from "node:assert/strict";
import {savedGames,rememberGame,forgetGame,initialAuth,inviteHash} from "../src/ui/savedGames.ts";
import type {Auth} from "../shared/model.ts";
function storage():Storage{
 const data=new Map<string,string>();
 return {get length(){return data.size;},key:i=>[...data.keys()][i]??null,getItem:k=>data.get(k)??null,setItem:(k,v)=>{data.set(k,v);},removeItem:k=>{data.delete(k);},clear:()=>data.clear()};
}
const player:Auth={gameId:"one",participantId:"p",secret:"key",role:"player"};
const master:Auth={gameId:"two",participantId:"m",secret:"other",role:"master"};
test("saved games reopen explicitly, preserve names and do not save screen identities",()=>{
 const s=storage();rememberGame(player,"Village",s);rememberGame(master,"Forest",s);
 rememberGame({...master,gameId:"screen",role:"screen"},"TV",s);
 rememberGame(player,undefined,s);
 assert.equal(savedGames(s).length,2);
 assert.equal(savedGames(s).find(g=>g.auth.gameId==="one")?.name,"Village");
 assert.equal(initialAuth("",s),null);
 assert.deepEqual(initialAuth("#game=one",s),player);
 assert.equal(initialAuth("#game=one&role=recovery&key=new",s),null);
 assert.equal(initialAuth("#game=two&role=screen",s),null);
 assert.equal(initialAuth("#game=two&role=player",s),null);
 forgetGame("one",s);assert.equal(initialAuth("#game=one",s),null);
 assert.equal(savedGames(s).length,1);
});
test("legacy saved access is discoverable and foreign invitation URLs are rejected",()=>{
 const s=storage();s.setItem("near:last",JSON.stringify(player));
 assert.deepEqual(initialAuth("#game=one",s),player);
 assert.equal(inviteHash("https://near.test/#game=one&role=player&key=abc","https://near.test"),"#game=one&role=player&key=abc");
 assert.throws(()=>inviteHash("https://evil.test/#game=one&role=player&key=abc","https://near.test"));
 assert.throws(()=>inviteHash("https://near.test/#game=one&role=master&key=abc","https://near.test"));
 forgetGame("one",s);assert.equal(savedGames(s).length,0);
});


test("master backup always requires explicit redemption",()=>{
 const s=storage();rememberGame(master,"Forest",s);
 assert.equal(initialAuth("#game=two&role=master-recovery&key=secret",s),null);
 assert.equal(inviteHash("https://near.test/#game=two&role=master-recovery&key=secret","https://near.test"),"#game=two&role=master-recovery&key=secret");
});
