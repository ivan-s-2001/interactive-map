import {DatabaseSync} from "node:sqlite";
import path from "node:path";
import {inspectAssets,quarantineAssets} from "../server/assetMaintenance.ts";
import type {State} from "../shared/model.ts";
const dir=path.resolve(process.env.DATA_DIR??"data");
const apply=process.argv.includes("--quarantine");
if(apply&&!process.argv.includes("--server-stopped"))throw Error("Stop the server, make a backup, then pass --quarantine --server-stopped");
const db=new DatabaseSync(path.join(dir,"games.sqlite"),{readOnly:true});
try{
 const states=(db.prepare("SELECT state FROM games").all() as {state:string}[]).map(r=>JSON.parse(r.state) as State);
 const candidates=await inspectAssets(dir,states);
 console.log(JSON.stringify({mode:apply?"quarantine":"dry-run",assets:candidates.length,bytes:candidates.reduce((n,c)=>n+c.bytes,0),candidates},null,2));
 if(apply){const stamp=new Date().toISOString().replaceAll(":","-").replace(".","-");await quarantineAssets(dir,candidates,stamp);console.log("Quarantine: "+path.join(dir,"quarantine",stamp));}
}finally{db.close();}
