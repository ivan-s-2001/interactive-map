import {useEffect,useState} from "react";
import type {Camera,Location,Token} from "../../shared/model";
import {defaultTokenDiameter} from "../../shared/model";
import type {EditorState} from "../ui/workspaceState";
export function useLocationSizePreview(editor:EditorState|null,loc:Location|undefined,camera:Camera|undefined){
 const [previewTokenSize,setPreviewTokenSize]=useState(80);
  useEffect(() => {
    if (editor?.kind === "location") {
      const l = editor.obj as Location;
      setPreviewTokenSize(
        l.tokenSize ?? defaultTokenDiameter(l),
      );
    }
  }, [editor]);
  const sizing = editor?.kind === "location" && editor.obj?.id === loc?.id;
  const displayedLocation =
    loc && sizing ? { ...loc, tokenSize: previewTokenSize } : loc;
  const sizePreviewTokens: Token[] =
    sizing && loc && camera
      ? ([1, 1.5, 2] as const).map((multiplier, i) => ({
          id: "preview-" + i,
          name: ["Стандартный", "Крупный", "Большой"][i],
          color: "#0066d6",
          size: previewTokenSize,
          sizeMultiplier: multiplier,
          owner: null,
          locationId: loc.id,
          x: camera.x + (i - 1) * previewTokenSize * 2.8,
          y: camera.y - previewTokenSize * 2,
          version: 1,
        }))
      : [];
 return {previewTokenSize,setPreviewTokenSize,displayedLocation,sizePreviewTokens};
}
