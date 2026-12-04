import type {Auth,Camera,Location,Mark,Token,DrawingKind,LiveInput,LiveEvent} from "../../shared/model";
import type {Point} from "./camera";
import type {TokenAnchor} from "../ui/tokenContextLayout";
export type Tool =
  | { kind: "view" }
  | { kind: "move"; token: Token }
  | { kind: "groupMove"; tokens: Token[]; locationId: string; positions?: { id: string; positionVersion: number; x: number; y: number }[] }
  | { kind: "markMove"; mark: Mark }
  | { kind: "note" }
  | { kind: "erase" }
  | { kind: DrawingKind; color: string; width: number };
export type MapCanvasProps = {
  auth: Auth;
  location: Location;
  tokens: Token[];
  previewTokens?: Token[];
  marks: Mark[];
  camera?: Camera;
  onCamera: (c: Camera) => void;
  onViewport?: (id:string,width:number,height:number)=>void;
  tool: Tool;
  onTap: (p: Point) => void;
  onDraw: (m: Omit<Mark, "id" | "owner" | "version">) => void;
  onErase: (locationId: string, marks: {id:string;version:number}[]) => void;
  onLive: (event:LiveInput)=>boolean;
  liveEvents?: Exclude<LiveEvent,{type:"live.clear"}>[];
  realtime?:boolean;
  onSelect: (objects: (Token | Mark)[], p: Point) => void;
  onError: (s: string) => void;
  readonly?: boolean;
  selectedTokenId?: string;
  onTokenAnchor?: (anchor: TokenAnchor | null) => void;
};
export type VisibleLiveEvent=Exclude<LiveEvent,{type:"live.clear"}>;
