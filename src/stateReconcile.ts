import {applySnapshot,type State} from "../shared/model";
function sameFields(a:object,b:object){
 if(a===b)return true;
 const left=Object.entries(a),right=Object.entries(b);
 if(left.length!==right.length)return false;
 return left.every(([key,value])=>{
  if(!Object.prototype.hasOwnProperty.call(b,key))return false;
  const next=(b as Record<string,unknown>)[key];
  return Object.is(value,next)||(Array.isArray(value)&&Array.isArray(next)&&value.length===next.length&&value.every((v,i)=>Object.is(v,next[i])));
 });
}
/** Reuse only exactly equal authorized objects. Never reuse removed rows or hidden coordinates. */
function reuseRows<T extends {id:string}>(old:T[],next:T[]):T[]{
 if(old===next)return old;
 const byId=new Map(old.map(row=>[row.id,row]));
 const rows=next.map(row=>{
  const before=byId.get(row.id);
  return before&&sameFields(before,row)?before:row;
 });
 return old.length===rows.length&&rows.every((row,i)=>row===old[i])?old:rows;
}
export function reconcileSnapshot(old:State|null,next:State):State{
 const accepted=applySnapshot(old,next);
 if(!old||accepted!==next||old.id!==next.id)return accepted;
 return {...next,locations:reuseRows(old.locations,next.locations),tokens:reuseRows(old.tokens,next.tokens),marks:reuseRows(old.marks,next.marks),participants:reuseRows(old.participants,next.participants),claimableTokens:next.claimableTokens?reuseRows(old.claimableTokens??[],next.claimableTokens):undefined};
}
