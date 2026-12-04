/** Limit concurrent fetch/decode jobs without delaying full-size map loading behind thumbnails.
 * Cancelling a queued job releases it immediately; a running job frees a slot when it settles.
 */
export class ImageQueue{
 private running=0;
 private waiting:{start:()=>void;cancel:()=>void}[]=[];
 constructor(private limit=4){}
 run<T>(task:()=>Promise<T>,signal:AbortSignal):Promise<T>{
  return new Promise<T>((resolve,reject)=>{
   const cancelled=()=>new DOMException("Aborted","AbortError");
   if(signal.aborted){reject(cancelled());return;}
   const item={
    start:()=>{
     signal.removeEventListener("abort",item.cancel);
     if(signal.aborted){reject(cancelled());this.drain();return;}
     this.running++;
     Promise.resolve().then(task).then(resolve,reject).finally(()=>{this.running--;this.drain();});
    },
    cancel:()=>{
     const i=this.waiting.indexOf(item);if(i>=0)this.waiting.splice(i,1);
     signal.removeEventListener("abort",item.cancel);reject(cancelled());
    }
   };
   signal.addEventListener("abort",item.cancel,{once:true});
   this.waiting.push(item);this.drain();
  });
 }
 private drain(){while(this.running<this.limit&&this.waiting.length)this.waiting.shift()!.start();}
}
