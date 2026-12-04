export type Role = "master" | "player" | "screen";
export type Camera = { x: number; y: number; zoom: number }; // center in image pixels, zoom relative to fit
export type Location = {
  id: string;
  name: string;
  image: string;
  thumbnail: string;
  width: number;
  height: number;
  tokenScale?: number;
  tokenSize?: number;
  published: boolean;
  order: number;
  version: number;
};
export type Token = {
  /** Player projection only; inactive own tokens do not reveal closed scene coordinates. */
  sceneStatus?: "other-scene" | "unplaced";
  id: string;
  name: string;
  color: string;
  image?: string;
  size: number;
  sizeMultiplier?: 1 | 1.5 | 2;
  owner: string | null;
  purpose?: "player" | "master";
  /** Independent revisions allow appearance and movement to be edited concurrently. */
  appearanceVersion?: number;
  positionVersion?: number;
  locationId: string | null;
  x: number;
  y: number;
  version: number;
};
export type DrawingKind = "free" | "line" | "arrow" | "circle" | "rect";
export type Mark = {
  id: string;
  locationId: string;
  owner: string;
  kind: DrawingKind | "note";
  points: number[];
  color: string;
  width: number;
  /** New strokes have a stable width in map coordinates. Legacy marks retain screen width. */
  worldWidth?: number;
  text?: string;
  icon?: string;
  version: number;
};
export type Participant = {
  id: string;
  name: string;
  role: Role;
  online?: boolean;
};
export type ProjectorMode = "tokens" | "map" | "master";
export type Broadcast = {
  locationId: string | null;
  camera: Camera;
  mode?: ProjectorMode;
  enabled?: boolean;
  /** Freeze the current world frame without stopping live scene updates. */
  locked?: boolean;
  aspect?: number;
  masterView?: { camera: Camera; aspect: number };
};
/** A claim option reveals appearance only, never private map coordinates. */
export type ClaimableToken = Pick<Token,"id"|"name"|"color"|"image">;
export type State = {
  id: string;
  name: string;
  revision: number;
  activeSceneId?: string | null;
  sceneVersion?: number;
  locations: Location[];
  tokens: Token[];
  /** Available player tokens, sent only in the player projection. */
  claimableTokens?: ClaimableToken[];
  marks: Mark[];
  /** Personal history availability, included only in an authorized view. */
  history?: Record<string, { undo: boolean; redo: boolean }>;
  participants: Participant[];
  /** Computed online WebSocket screen connections; present only in master's projection. */
  screenCount?: number;
  /** Master only: authorized screen identities and their connection state. */
  screens?: {id:string;online:boolean}[];
  broadcast: Broadcast;
};
export type Auth = {
  gameId: string;
  participantId: string;
  secret: string;
  role: Role;
};
export type Patch = {
  revision: number;
  collection?: "locations" | "tokens" | "marks";
  id?: string;
  value?: Location | Token | Mark;
  deleted?: boolean;
  broadcast?: Broadcast;
  participants?: Participant[];
  reset?: boolean;
};
export function applyPatch(s: State, p: Patch): State {
  if (p.revision < s.revision) return s;
  const n = { ...s, revision: p.revision };
  if (p.collection && p.id) {
    const items = n[p.collection] as { id: string }[];
    // Updates preserve server collection order, including overlapping token stacking.
    const index=items.findIndex(x=>x.id===p.id);
    (n as any)[p.collection]=p.deleted
      ? (index<0?items:items.filter(x=>x.id!==p.id))
      : index<0?[...items,p.value]:items.map((x,i)=>i===index?p.value:x);
  }
  if (p.broadcast) n.broadcast = p.broadcast;
  if (p.participants) n.participants = p.participants;
  return n;
}
export function applySnapshot(current:State|null,next:State):State{
  return !current || current.id!==next.id || next.revision>=current.revision ? next : current;
}

/** Default for new locations: use the shorter side, independent of orientation. */
export function defaultTokenDiameter(l: Pick<Location, "width" | "height">) {
  return Math.max(4, Math.min(1000, Math.round(Math.min(l.width,l.height) / 30)));
}

export function newMarkWorldWidth(l: Pick<Location,"width"|"height"|"tokenSize">, width: number) {
  return (l.tokenSize ?? defaultTokenDiameter(l)) * width / 30;
}
export function markScreenWidth(m: Pick<Mark,"width"|"worldWidth">, scale: number) {
  return m.worldWidth === undefined ? m.width : Math.max(1,m.worldWidth*scale);
}

/** Ephemeral messages never change the persisted game revision. */
export type LiveInput =
  | {type:"live.ping";locationId:string;x:number;y:number}
  | {type:"live.stroke";locationId:string;kind:DrawingKind;points:number[];color:string;width:number}
  | {type:"live.clear";locationId:string};
export type LiveEvent =
  | {type:"live.ping";id:string;actor:string;locationId:string;x:number;y:number;color:string;name:string}
  | {type:"live.stroke";id:string;actor:string;locationId:string;mark:Mark}
  | {type:"live.clear";id:string;locationId:string};
