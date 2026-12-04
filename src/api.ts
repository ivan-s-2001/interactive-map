import type { Auth } from "../shared/model";
export function headers(a: Auth) {
  return {
    Authorization:
      "Bearer " +
      btoa(JSON.stringify(a))
        .replace(/=/g, "")
        .replace(/\+/g, "-")
        .replace(/\//g, "_"),
  };
}
/** The deadline covers both headers and the single actual body read. */
export async function readWithDeadline<T>(
  url:string, init:RequestInit, timeout:number, read:(response:Response)=>Promise<T>
):Promise<T>{
  const controller=new AbortController();
  const external=init.signal;
  const abort=()=>controller.abort();
  let timedOut=false;
  if(external?.aborted) abort();
  else external?.addEventListener("abort",abort,{once:true});
  const timer=setTimeout(()=>{timedOut=true;controller.abort();},timeout);
  try{
    const response=await fetch(url,{...init,signal:controller.signal});
    return await read(response);
  }catch(error){
    if(timedOut)throw Error("Сервер не отвечает. Проверьте подключение или режим VPN");
    throw error;
  }finally{clearTimeout(timer);external?.removeEventListener("abort",abort);}
}
export async function timedFetch(url:string,init:RequestInit={},timeout=20000){
  return readWithDeadline(url,init,timeout,async response=>{
    const body=response.body===null?null:await response.arrayBuffer();
    return new Response(body,{status:response.status,statusText:response.statusText,headers:response.headers});
  });
}
export class ApiError extends Error{constructor(message:string,public status:number){super(message);this.name="ApiError";}}
export async function api<T = any>(
  url: string,
  body?: unknown,
  a?: Auth,
): Promise<T> {
  return readWithDeadline("/api/" + url, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...(a ? headers(a) : {}),
      ...(body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
    },
    body:
      body === undefined
        ? undefined
        : body instanceof FormData
          ? body
          : JSON.stringify(body),
  }, body instanceof FormData ? 120000 : 20000,async r=>{
    const result=await r.json();
    if(!r.ok)throw new ApiError(result.error??"Не удалось выполнить действие",r.status);
    return result as T;
  });
}
export async function imageUrl(url:string,a:Auth,signal?:AbortSignal){
  const blob=await readWithDeadline(url,{headers:headers(a),signal},45000,async r=>{
    if(!r.ok)throw Error("Не удалось загрузить изображение");
    return r.blob();
  });
  return URL.createObjectURL(blob);
}
