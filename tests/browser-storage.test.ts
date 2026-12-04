import {test} from "node:test";
import assert from "node:assert/strict";
import {createBrowserStorage} from "../src/ui/browserStorage.ts";
import {rememberGame,savedGames,initialAuth,forgetGame} from "../src/ui/savedGames.ts";
import type {Auth} from "../shared/model.ts";
const auth:Auth={gameId:"game",participantId:"master",secret:"secret",role:"master"};
function backingStorage():Storage {
 const values=new Map<string,string>();
 return {get length(){return values.size;},key:i=>[...values.keys()][i]??null,getItem:k=>values.get(k)??null,setItem:(k,v)=>{values.set(k,v);},removeItem:k=>{values.delete(k);},clear:()=>values.clear()};
}
test("blocked browser storage retains access and invitations until the tab closes",()=>{
 const fallback=createBrowserStorage(()=>{throw new Error("SecurityError");});
 let notifications=0;fallback.subscribe(()=>notifications++);
 assert.equal(savedGames(fallback.storage).length,0);
 rememberGame(auth,"Игра",fallback.storage);
 fallback.storage.setItem("near:links:game",JSON.stringify({invite:"invitation"}));
 assert.deepEqual(initialAuth("#game=game",fallback.storage),auth);
 assert.equal(savedGames(fallback.storage)[0].name,"Игра");
 assert.equal(JSON.parse(fallback.storage.getItem("near:links:game")!).invite,"invitation");
 assert.equal(fallback.isTemporary(),true);
 assert.equal(notifications,1);
 forgetGame("game",fallback.storage);
 assert.equal(initialAuth("#game=game",fallback.storage),null);
 assert.equal(fallback.storage.getItem("near:links:game"),null);
});
test("quota failure preserves existing games, new credentials and subsequent edits in memory",()=>{
 const backing=backingStorage();rememberGame(auth,"Старая игра",backing);
 const fallback=createBrowserStorage(()=>backing);
 assert.equal(fallback.isTemporary(),false);
 backing.setItem=()=>{throw new Error("QuotaExceededError");};
 const player:Auth={...auth,gameId:"second",participantId:"player",role:"player"};
 rememberGame(player,"Новая игра",fallback.storage);
 assert.deepEqual(initialAuth("#game=second",fallback.storage),player);
 assert.deepEqual(initialAuth("#game=game",fallback.storage),auth);
 assert.equal(savedGames(fallback.storage).length,2);
 fallback.storage.removeItem("near:auth:game");
 assert.equal(fallback.storage.getItem("near:auth:game"),null);
 fallback.storage.clear();assert.equal(fallback.storage.length,0);
 assert.equal(fallback.isTemporary(),true);
});
test("available browser storage persists across fresh application instances",()=>{
 const backing=backingStorage();
 rememberGame(auth,"Игра",createBrowserStorage(()=>backing).storage);
 const reopened=createBrowserStorage(()=>backing);
 assert.deepEqual(initialAuth("#game=game",reopened.storage),auth);
 assert.equal(reopened.isTemporary(),false);
});
