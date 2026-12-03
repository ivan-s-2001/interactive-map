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
export async function api<T = any>(
  url: string,
  body?: unknown,
  a?: Auth,
): Promise<T> {
  const r = await fetch("/api/" + url, {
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
  });
  const result = await r.json();
  if (!r.ok) throw Error(result.error ?? "Не удалось выполнить действие");
  return result;
}
export async function imageUrl(url: string, a: Auth) {
  const r = await fetch(url, { headers: headers(a) });
  if (!r.ok) throw Error("Не удалось загрузить изображение");
  return URL.createObjectURL(await r.blob());
}
