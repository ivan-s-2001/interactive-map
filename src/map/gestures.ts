import type { Point } from "./camera";
import {Math2} from "../vendor/owlbear-sdk/src/math/Math2";
export type GestureAction =
  | { type: "begin" | "draw" | "commit" | "tap" | "drag" | "drop"; point: Point }
  | { type: "pan"; dx: number; dy: number }
  | { type: "pinch"; anchor: Point; target: Point; factor: number }
  | { type: "cancel" };
const distance = (a: Point, b: Point) => Math2.distance(a,b);
const midpoint = (a: Point, b: Point) => Math2.divide(Math2.add(a,b),2);
/** Pointer-only state machine. A pinch consumes every remaining finger until release. */
export class Gestures {
  pointers = new Map<number, Point>();
  private start: Point | null = null;
  private moved = false;
  private multi = false;
  private drawing = false;
  private tapCommit = false;
  private dragReady = false;
  armDrag(id:number){
    if(this.pointers.size!==1||!this.pointers.has(id)||this.multi||this.moved||this.drawing)return false;
    this.dragReady=true;return true;
  }
  reset() {
    this.pointers.clear();
    this.start = null;
    this.moved = false;
    this.multi = false;
    this.dragReady=false;
  }
  down(id: number, p: Point, drawing: boolean, tapCommit = false, dragReady=false): GestureAction[] {
    this.pointers.set(id, p);
    if (this.pointers.size === 1) {
      this.start = p;
      this.moved = false;
      this.multi = false;
      this.drawing = drawing;
      this.tapCommit = tapCommit;
      this.dragReady = dragReady&&!drawing;
      return drawing ? [{ type: "begin", point: p }] : [];
    }
    this.multi = true;
    return [{ type: "cancel" }];
  }
  move(id: number, p: Point): GestureAction[] {
    const old = this.pointers.get(id);
    if (!old || !this.start) return [];
    const before = [...this.pointers.values()];
    this.pointers.set(id, p);
    if (this.pointers.size >= 2) {
      const after = [...this.pointers.values()];
      return [
        {
          type: "pinch",
          anchor: midpoint(before[0], before[1]),
          target: midpoint(after[0], after[1]),
          factor:
            distance(after[0], after[1]) /
            Math.max(1, distance(before[0], before[1])),
        },
      ];
    }
    if (this.multi) return [];
    if (distance(p, this.start) > 6) this.moved = true;
    if (this.drawing) return [{ type: "draw", point: p }];
    if(this.dragReady&&this.moved)return [{type:"drag",point:p}];
    return this.moved
      ? [{ type: "pan", dx: p.x - old.x, dy: p.y - old.y }]
      : [];
  }
  up(id: number, p: Point): GestureAction[] {
    if (!this.pointers.has(id) || !this.start) return [];
    this.pointers.delete(id);
    if (this.multi) {
      if (!this.pointers.size) this.reset();
      return [];
    }
    const moved = this.moved || distance(p, this.start) > 6;
    const result: GestureAction[] = this.drawing
      ? moved || this.tapCommit
        ? [
            { type: "draw", point: p },
            { type: "commit", point: p },
          ]
        : [{ type: "cancel" }]
      : moved
        ? this.dragReady?[{type:"drop",point:p}]:[]
        : [{ type: "tap", point: p }];
    this.reset();
    return result;
  }
}
