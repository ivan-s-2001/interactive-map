import {Button,Field} from "./components";
import type {useAppearance} from "./useAppearance";
export function AppearanceFields({appearance}:{appearance:ReturnType<typeof useAppearance>}){
 const {theme,setTheme,accent,setAccent,accentText,setAccentText,uiSize,setUiSize}=appearance;
 return <>
              <Field label="Тема оформления">
                <select value={theme} onChange={e=>setTheme(e.target.value)}>
                  <option value="system">Как в системе</option><option value="light">Светлая</option><option value="dark">Тёмная</option>
                </select>
              </Field>
              <Field label="Цвет акцента">
                <div className="accent-setting"><input type="color" aria-label="Выбрать цвет акцента" value={accent} onInput={e=>setAccent(e.currentTarget.value)} onChange={e=>setAccent(e.target.value)}/><input aria-label="Код цвета акцента" value={accentText} maxLength={7} spellCheck={false} onChange={e=>{setAccentText(e.target.value);if(/^#[0-9a-f]{6}$/i.test(e.target.value))setAccent(e.target.value);}} onBlur={()=>setAccentText(accent)}/><Button onClick={()=>setAccent("#4e97d1")}>Сбросить</Button></div>
              </Field>
              <Field label="Размер интерфейса">
                <select
                  value={uiSize}
                  onChange={(e) => {
                    setUiSize(e.target.value);
                  }}
                >
                  <option value="auto">Авто — под устройство</option>
                  <option value="compact">Компактный</option>
                  <option value="large">Крупный</option>
                </select>
              </Field>
 </>;
}
