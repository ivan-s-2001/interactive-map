import {useEffect,useState} from "react";
import type {Auth,Token} from "../../shared/model";
import {Thumbnail} from "../map/MapCanvas";
import {Field} from "./components";
export function TokenAppearanceFields({ token, auth, defaultColor }: { token?: Token; auth: Auth; defaultColor: string }) {
  const [name, setName] = useState(token?.name ?? "");
  const [color, setColor] = useState(token?.color ?? defaultColor);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  useEffect(() => {
    if (!file) { setPreviewUrl(null); return; }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <>
    <div className="token-editor-preview">
      <span className="token-editor-avatar" style={{ backgroundColor: color }} aria-label="Предпросмотр токена">
        {!removeImage && previewUrl ? <img src={previewUrl} alt="" /> :
          !removeImage && token?.image ? <Thumbnail url={token.image} auth={auth} /> :
          (Array.from(name.trim())[0] ?? "?").toLocaleUpperCase()}
      </span>
      <span>{name.trim() || "Новый токен"}</span>
    </div>
    <Field label="Название">
      <input name="name" required maxLength={80} value={name} onChange={e => setName(e.target.value)} />
    </Field>
    <Field label="Цвет">
      <input type="color" name="color" value={color} onChange={e => setColor(e.target.value)} />
    </Field>
    <Field label="Изображение · необязательно">
      <input name="image" type="file" accept="image/*" onChange={e => { setFile(e.target.files?.[0] ?? null); setRemoveImage(false); }} />
    </Field>
    {(token?.image || file) && <label className="checkbox">
      <input name="removeImage" type="checkbox" checked={removeImage} onChange={e => setRemoveImage(e.target.checked)} />
      Убрать изображение
    </label>}
  </>;
}
