import { useEffect, useRef, useState } from "react";
import type { Auth } from "../../shared/model";
import { imageUrl } from "../api";
export function useImage(
  url: string | undefined,
  auth: Auth,
  onError?: (s: string) => void,
) {
  const [img, setImg] = useState<HTMLImageElement>(),
    error = useRef(onError);
  error.current = onError;
  useEffect(() => {
    setImg(undefined);
    if (!url) return;
    let disposed = false,
      blob: string | undefined,
      attempt = 0,
      timer: ReturnType<typeof setTimeout>;
    let loading = false;
    const load = async () => {
      if (disposed || loading) return;
      loading = true;
      try {
        const next = await imageUrl(url, auth);
        if (disposed) {
          URL.revokeObjectURL(next);
          return;
        }
        if (blob) URL.revokeObjectURL(blob);
        blob = next;
        const image = new Image();
        image.src = next;
        await image.decode();
        if (!disposed) setImg(image);
      } catch (e) {
        if (!disposed) {
          if (attempt++ < 3) timer = setTimeout(load, 1000 * attempt);
          else error.current?.((e as Error).message);
        }
      } finally {
        loading = false;
      }
    };
    const online = () => {
      attempt = 0;
      void load();
    };
    void load();
    window.addEventListener("online", online);
    return () => {
      disposed = true;
      clearTimeout(timer);
      window.removeEventListener("online", online);
      if (blob) URL.revokeObjectURL(blob);
    };
  }, [url, auth.secret]);
  return img;
}
