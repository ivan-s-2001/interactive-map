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
export async function timedFetch(url: string, init: RequestInit = {}, timeout = 20000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    await response.clone().arrayBuffer();
    return response;
  }
  catch (error) {
    if (controller.signal.aborted) throw Error("Сервер не отвечает. Проверьте подключение или режим VPN");
    throw error;
  } finally { clearTimeout(timer); }
}
export async function api<T = any>(
  url: string,
  body?: unknown,
  a?: Auth,
): Promise<T> {
  const r = await timedFetch("/api/" + url, {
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
  }, body instanceof FormData ? 120000 : 20000);
  const result = await r.json();
  if (!r.ok) throw Error(result.error ?? "Не удалось выполнить действие");
  return result;
}
export async function imageUrl(url: string, a: Auth) {
  const r = await timedFetch(url, { headers: headers(a) }, 45000);
  if (!r.ok) throw Error("Не удалось загрузить изображение");
  return URL.createObjectURL(await r.blob());
}
