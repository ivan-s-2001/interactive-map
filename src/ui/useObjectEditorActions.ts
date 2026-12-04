import {useConfirmation} from "./confirmation";
import {useRef,type FormEvent} from "react";
import type {Auth,Location,Token,Mark} from "../../shared/model";
import {api} from "../api";
import type {EditorState} from "./workspaceState";
type Props={auth:Auth|null;editor:EditorState|null;loc:Location|undefined;previewTokenSize:number;master:boolean;online:boolean;run:(fn:()=>Promise<any>)=>Promise<any>;send:(command:Record<string,unknown>)=>Promise<boolean>;setEditor:(editor:EditorState|null)=>void;setViewId:(id:string)=>void};
export function useObjectEditorActions({auth,editor,loc,previewTokenSize,master,online,run,send,setEditor,setViewId}:Props){
 const {confirm}=useConfirmation();
 const session=auth?JSON.stringify([auth.gameId,auth.participantId,auth.secret]):"";
 const latest=useRef({session,editor});latest.current={session,editor};
 const active=()=>latest.current.session===session&&latest.current.editor===editor;
  const uploadLocation = (file: File) =>
    run(async () => {
      if(!auth||!master||!online)return;
      const f = new FormData();
      f.append("image", file);
      f.append(
        "name",
        file.name
          .replace(/\.[^.]+$/, "")
          .trim()
          .slice(0, 80) || "Новая локация",
      );
      const l = await api<Location>("upload", f, auth);
      if(!active())return;
      setViewId(l.id);
      setEditor({ kind: "location", obj: l });
    });

  const saveEditor = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void run(async () => {
      if (!editor||!auth||!online||!active()) return;
      let ok = false;
      const obj = editor.obj;
      if (editor.kind === "token") {
        const file = f.get("image") as File;
        let image = (obj as Token)?.image;
        if (file?.size && !f.get("removeImage")) {
          const data = new FormData();
          data.append("image", file);
          image = (await api("upload?kind=token", data, auth)).image;
          if(!active())return;
        }
        if (f.get("removeImage")) image = undefined;
        if (!master && obj) {
          const token = obj as Token;
          ok = await send({ type: "token.appearance", id: token.id,
            appearanceVersion: token.appearanceVersion ?? 0,
            name: f.get("name"), color: f.get("color"), image });
        } else ok = await send({
          type: obj ? "token.update" : "token.create",
          ...(obj ? { id: obj.id, version: obj.version } : {}),
          ...(!obj ? { owner: f.get("owner") || null } : {}),
          name: f.get("name"),
          color: f.get("color"),
          size: (obj as Token)?.size ?? 40,
          sizeMultiplier: Number(f.get("sizeMultiplier")),
          image,
        });
      } else if (editor.kind === "location" && obj) {
        const old=obj as Location;
        const file=f.get("replacement") as File;
        if(file?.size){
          if(!await confirm({title:"Заменить карту?",message:"Токены и рисунки сохранят относительные координаты. Если планировка изменилась, проверьте их положение.",accept:"Заменить"})||!active())return;
          const data=new FormData();
          data.append("image",file);data.append("name",String(f.get("name")));data.append("version",String(old.version));data.append("tokenSize",String(previewTokenSize));
          await api<Location>("upload?replace="+encodeURIComponent(old.id),data,auth);
          ok=true;
        }else ok = await send({
          ...obj,
          type: "location.update",
          name: f.get("name"),
          published: old.published,
          tokenSize: previewTokenSize,
        });
      } else if (editor.kind === "note" && loc) {
        const m = obj as Mark | undefined;
        ok = await send({
          type: m ? "mark.update" : "mark.create",
          ...(m ? { id: m.id, version: m.version } : {locationImage:loc!.image}),
          locationId: loc!.id,
          kind: "note",
          points: m?.points ?? [editor.point!.x, editor.point!.y],
          color: f.get("color"),
          width: 3,
          text: f.get("text"),
          icon: f.get("icon"),
        });
      } else if (editor.kind === "mark" && obj) {
        ok = await send({
          ...obj,
          type: "mark.update",
          color: f.get("color"),
          width: Number(f.get("width")),
        });
      }
      if (ok&&active()) setEditor(null);
    });
  };

 return {uploadLocation,saveEditor};
}
