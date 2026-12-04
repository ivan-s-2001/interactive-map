import {readdir,lstat,rename,mkdir} from "node:fs/promises";
import path from "node:path";
import type {State} from "../shared/model.ts";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const assetFile=/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\.original|\.webp|-thumb\.webp)$/i;
export function referencedAssets(state:State){
 const names=new Set<string>();
 for(const url of [...state.locations.flatMap(l=>[l.image,l.thumbnail]),...state.tokens.map(t=>t.image)]){
  if(!url?.startsWith("/media/"+state.id+"/"))continue;
  const match=assetFile.exec(url.slice(("/media/"+state.id+"/").length));
  if(match)names.add(match[1]);
 }
 return names;
}
export type AssetCandidate={game:string;asset:string;files:string[];bytes:number};
export async function inspectAssets(dataDir:string,states:State[],now=Date.now(),grace=24*60*60*1000){
 const root=path.join(dataDir,"images"),statesById=new Map(states.map(s=>[s.id,s]));
 let games:string[];
 try{games=await readdir(root);}catch(e){if((e as NodeJS.ErrnoException).code==="ENOENT")return [];throw e;}
 const result:AssetCandidate[]=[];
 for(const game of games){
  if(!uuid.test(game)||!statesById.has(game))continue; // Unknown game directories require manual review.
  const folder=path.join(root,game);const info=await lstat(folder);
  if(!info.isDirectory()||info.isSymbolicLink())continue;
  const refs=referencedAssets(statesById.get(game)!);
  const groups=new Map<string,{files:string[];bytes:number;mtime:number}>();
  for(const name of await readdir(folder)){
   const match=assetFile.exec(name);if(!match||refs.has(match[1]))continue;
   const file=await lstat(path.join(folder,name));if(!file.isFile()||file.isSymbolicLink())continue;
   const group=groups.get(match[1])??{files:[],bytes:0,mtime:0};
   group.files.push(name);group.bytes+=file.size;group.mtime=Math.max(group.mtime,file.mtimeMs);
   groups.set(match[1],group);
  }
  for(const [asset,g] of groups)if(g.mtime<=now-grace)result.push({game,asset,files:g.files.sort(),bytes:g.bytes});
 }
 return result;
}
/** Only call with application stopped, after making a backup. Never permanently deletes files. */
export async function quarantineAssets(dataDir:string,candidates:AssetCandidate[],stamp:string){
 if(!/^[a-zA-Z0-9-]+$/.test(stamp))throw Error("Invalid quarantine name");
 for(const c of candidates){
  if(!uuid.test(c.game)||!uuid.test(c.asset)||c.files.some(f=>assetFile.exec(f)?.[1]!==c.asset))throw Error("Invalid asset candidate");
  const dest=path.join(dataDir,"quarantine",stamp,c.game);await mkdir(dest,{recursive:true});
  for(const f of c.files)await rename(path.join(dataDir,"images",c.game,f),path.join(dest,f));
 }
}
