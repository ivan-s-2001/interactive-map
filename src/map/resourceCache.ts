/** Shared in-flight and decoded resources, scoped by caller-provided identity.
 * No disk cache or idle private images: release after the last consumer leaves.
 */
export class ResourceCache<T>{
  private entries=new Map<string,{refs:number;controller:AbortController;promise:Promise<T>;value?:T}>();
  constructor(private load:(key:string,signal:AbortSignal)=>Promise<T>,private dispose:(value:T)=>void){}
  acquire(key:string){
    let entry=this.entries.get(key);
    if(!entry){
      const controller=new AbortController();
      const next={refs:0,controller,promise:Promise.resolve().then(()=>this.load(key,controller.signal))} as {refs:number;controller:AbortController;promise:Promise<T>;value?:T};
      next.promise=next.promise.then(value=>{
        if(this.entries.get(key)!==next){this.dispose(value);throw new DOMException("Aborted","AbortError");}
        next.value=value;return value;
      },error=>{if(this.entries.get(key)===next)this.entries.delete(key);throw error;});
      // A caller can release before its subscription handles the rejection.
      void next.promise.catch(()=>{});
      this.entries.set(key,next);entry=next;
    }
    const current=entry;current.refs++;
    let released=false;
    return {promise:current.promise,release:()=>{
      if(released)return;released=true;current.refs--;
      if(current.refs===0 && this.entries.get(key)===current){
        this.entries.delete(key);current.controller.abort();
        if(current.value!==undefined)this.dispose(current.value);
      }
    }};
  }
}
