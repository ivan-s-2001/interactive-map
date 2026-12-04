import {readdir,stat} from "node:fs/promises";
import path from "node:path";
export class UploadGate{
 private games=new Set<string>();
 private maximum:number;
 constructor(maximum=3){this.maximum=maximum;}
 acquire(game:string){
  if(this.games.has(game)||this.games.size>=this.maximum)throw Error("Сервер обрабатывает изображения. Повторите чуть позже");
  this.games.add(game);let released=false;
  return ()=>{if(!released){released=true;this.games.delete(game);}};
 }
}
export async function folderBytes(folder:string){
 let names:string[];
 try{names=await readdir(folder);}catch(e){if((e as NodeJS.ErrnoException).code==="ENOENT")return 0;throw e;}
 let size=0;
 for(const name of names){const info=await stat(path.join(folder,name));if(info.isFile())size+=info.size;}
 return size;
}
export function uploadLimit(value:string|undefined){
 const n=Number(value??1024);
 return (Number.isFinite(n)&&n>=64&&n<=65536?n:1024)*1024*1024;
}
