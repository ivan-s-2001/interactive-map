import {useLayoutEffect,type RefObject} from "react";
import type {Camera,Location,Token} from "../../shared/model";
import type {Viewport} from "./camera";
import type {TokenAnchor} from "../ui/tokenContextLayout";
import {tokenVisualRadius} from "./tokenSize";
export function useTokenAnchor({host,tokens,selectedTokenId,c,scale,size,location,onTokenAnchor}:{host:RefObject<HTMLDivElement|null>;tokens:Token[];selectedTokenId?:string;c:Camera;scale:number;size:Viewport;location:Location;onTokenAnchor?:(anchor:TokenAnchor|null)=>void}){
  const selectedToken = tokens.find((t) => t.id === selectedTokenId);
  useLayoutEffect(() => {
    if (!selectedToken || !size.width || !size.height) {
      onTokenAnchor?.(null);
      return;
    }
     const rect = host.current!.getBoundingClientRect();
    onTokenAnchor?.({
      x: rect.left + (selectedToken.x - c.x) * scale + size.width / 2,
      y: rect.top + (selectedToken.y - c.y) * scale + size.height / 2,
      radius: tokenVisualRadius(selectedToken, location, scale) + 5,
      scale, cameraX: c.x, cameraY: c.y, cameraZoom: c.zoom,
    });
  }, [selectedTokenId, selectedToken?.x, selectedToken?.y, selectedToken?.sizeMultiplier,
      location.tokenSize, location.tokenScale, selectedToken?.size, c.x, c.y, scale, size.width, size.height]);

}
