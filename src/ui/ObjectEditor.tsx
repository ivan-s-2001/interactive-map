import type {FormEvent} from "react";
import {Trash2} from "lucide-react";
import type {Auth,State,Token,Mark,Location} from "../../shared/model";
import {locationDeleteReason} from "../../shared/permissions";
import {defaultTokenDiameter} from "../../shared/model";
import {tokenSizeSlider,diameterFromSlider} from "../map/tokenSize";
import {Button,Editor,Field} from "./components";
import {TokenAppearanceFields} from "./TokenAppearanceFields";
import {availableOwners} from "./objectActions";
import type {EditorState} from "./workspaceState";
type Props={editor:EditorState;auth:Auth;state:State|null;master:boolean;online:boolean;busy:boolean;defaultColor:string;color:string;previewTokenSize:number;setPreviewTokenSize:(size:number)=>void;onClose:()=>void;onSubmit:(e:FormEvent<HTMLFormElement>)=>void;remove:(obj:Location,collection:"locations")=>void};
export function ObjectEditor({editor,auth,state,master,online,busy,defaultColor,color,previewTokenSize,setPreviewTokenSize,onClose,onSubmit,remove}:Props){
 return <Editor
              title={
                editor.kind === "token"
                  ? editor.obj
                    ? "Оформление токена"
                    : "Новый токен"
                  : editor.kind === "location"
                    ? "Настройки локации"
                    : editor.kind === "note"
                      ? "Пометка"
                      : "Оформление рисунка"
              }
              onClose={onClose}
              onSubmit={onSubmit}
              busy={busy}
               submitDisabled={!online}
              preview={editor.kind === "location"}
              changed={editor.kind === "location" &&
                previewTokenSize !== ((editor.obj as Location).tokenSize ?? defaultTokenDiameter(editor.obj as Location))}
            >
              {editor.kind === "token" && (
                <>
                  <TokenAppearanceFields key={editor.obj?.id ?? "new"} token={editor.obj as Token | undefined} auth={auth} defaultColor={defaultColor} />
                  {master && <><Field label="Размер токена">
                    <select
                      name="sizeMultiplier"
                      defaultValue={(editor.obj as Token)?.sizeMultiplier ?? 1}
                    >
                      <option value="1">Стандартный · ×1</option>
                      <option value="1.5">Крупный · ×1,5</option>
                      <option value="2">Большой · ×2</option>
                    </select>
                  </Field>
                  <p className="panel-footnote">
                    Базовый размер задаёт мастер для каждой локации.
                  </p></>}
                  {!editor.obj && (
                    <Field label="Кто управляет токеном">
                      <select name="owner" defaultValue={auth.participantId}>
                        <option value={auth.participantId}>
                          Только мастер (NPC и объекты)
                        </option>
                        <option value="">
                          Свободный токен игрока
                        </option>
                        {availableOwners(state)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                      </select>
                    </Field>
                  )}
                </>
              )}
              {editor.kind === "location" && (
                <>
                  <Field label="Название">
                    <input name="name" required maxLength={80}
                      defaultValue={(editor.obj as Location)?.name} />
                  </Field>
                  <Field label="Заменить изображение">
                    <input type="file" name="replacement" accept="image/*" disabled={busy||!online}/>
                  </Field>
                  <p className="panel-footnote">При замене карты положение объектов сохраняется относительно её границ.</p>
                  <Field label="Стандартный размер токенов">
                    <input type="range" min="0" max="100" step="0.5"
                      aria-valuetext={Math.round(previewTokenSize / defaultTokenDiameter(editor.obj as Location) * 100) + "% от стандартного"}
                      value={tokenSizeSlider(previewTokenSize)}
                      onChange={e => setPreviewTokenSize(diameterFromSlider(Number(e.target.value)))} />
                  </Field>
                  <div className="token-scale-hints"><span>Меньше</span><span>Больше</span></div>
                  <p className="panel-footnote">
                    Сравните примерные фишки с картой. Изменение действует только на эту локацию.
                  </p>
                  <Button type="button" onClick={() => setPreviewTokenSize(defaultTokenDiameter(editor.obj as Location))}>
                    Сбросить размер
                  </Button>
                  <details className="location-details">
                    <summary>Управление локацией</summary>
                    <Button type="button" danger icon={Trash2}
                      disabled={busy||!online||!!(state&&locationDeleteReason(state,editor.obj!.id))}
                      onClick={() => remove(editor.obj as Location, "locations")}>
                      Удалить локацию
                    </Button>
                    {state&&locationDeleteReason(state,editor.obj!.id)&&<p className="panel-footnote">{locationDeleteReason(state,editor.obj!.id)}</p>}
                  </details>
                </>
              )}
              {editor.kind === "note" && (
                <>
                  <Field label="Подпись">
                    <input
                      name="text"
                      maxLength={120}
                      required
                      defaultValue={(editor.obj as Mark)?.text}
                    />
                  </Field>
                  <Field label="Значок · необязательно">
                    <input
                      name="icon"
                      maxLength={8}
                      placeholder="Например, ! или ★"
                      defaultValue={(editor.obj as Mark)?.icon}
                    />
                  </Field>
                  <Field label="Цвет">
                    <input
                      type="color"
                      name="color"
                      defaultValue={(editor.obj as Mark)?.color ?? color}
                    />
                  </Field>
                </>
              )}
              {editor.kind === "mark" && (
                <>
                  <Field label="Цвет">
                    <input
                      name="color"
                      type="color"
                      defaultValue={(editor.obj as Mark).color}
                    />
                  </Field>
                  <Field label="Толщина">
                    <input
                      name="width"
                      type="number"
                      min="1"
                      max="30"
                      required
                      defaultValue={(editor.obj as Mark).width}
                    />
                  </Field>
                </>
              )}
            </Editor>;
}
