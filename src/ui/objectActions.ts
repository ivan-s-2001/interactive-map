import type {Auth,Mark,Token,State} from "../../shared/model";
export function isToken(obj:Token|Mark):obj is Token{return "size" in obj;}
export function objectActions(obj:Token|Mark,auth:Auth,currentId:string|null|undefined,online:boolean){
 const master=auth.role==="master",owner=obj.owner===auth.participantId,token=isToken(obj);
 const local=obj.locationId===currentId && !!currentId;
 const manage=master||auth.role==="player"&&owner;
 return {
  edit:online&&manage&&(token||local||master),
  move:online&&manage&&!!currentId&&(token?(master||local):local),
  locate:token&&!!obj.locationId&&!local&&master,
  transfer:online&&token&&master,
  assign:online&&token&&master,
  remove:online&&(token?master:manage&&(local||master)),
 };
}
export function availableOwners(state:State|null,token:Token){
 return (state?.participants??[]).filter(p=>p.role==="player"&&!state?.tokens.some(t=>t.id!==token.id&&t.owner===p.id));
}
