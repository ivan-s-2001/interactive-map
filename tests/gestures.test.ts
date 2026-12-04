import { test } from "node:test";
import assert from "node:assert/strict";
import { Gestures } from "../src/map/gestures.ts";
test("drag beginning on a token emits only pan, never tap or commit", () => {
  const g = new Gestures();
  g.down(1, { x: 10, y: 10 }, false);
  const actions = [
    ...g.move(1, { x: 60, y: 70 }),
    ...g.up(1, { x: 60, y: 70 }),
  ];
  assert.deepEqual(actions, [{ type: "pan", dx: 50, dy: 60 }]);
});
test("placing a token allows pan without confirming; a separate tap confirms", () => {
  const g = new Gestures();
  g.down(1, { x: 10, y: 10 }, false);
  g.move(1, { x: 70, y: 20 });
  assert.deepEqual(g.up(1, { x: 70, y: 20 }), []);
  g.down(2, { x: 80, y: 40 }, false);
  assert.equal(g.up(2, { x: 80, y: 40 })[0].type, "tap");
});
test("second finger cancels unfinished stroke and lifting fingers never commits it", () => {
  const g = new Gestures();
  g.down(1, { x: 10, y: 10 }, true);
  g.move(1, { x: 70, y: 20 });
  assert.equal(g.down(2, { x: 100, y: 100 }, true)[0].type, "cancel");
  assert.equal(g.move(2, { x: 130, y: 130 })[0].type, "pinch");
  assert.deepEqual(g.up(2, { x: 130, y: 130 }), []);
  assert.deepEqual(g.move(1, { x: 80, y: 30 }), []);
  assert.deepEqual(g.up(1, { x: 80, y: 30 }), []);
});
test("tap jitter stays a tap, pointer cancellation saves nothing", () => {
  const g = new Gestures();
  g.down(1, { x: 10, y: 10 }, false);
  assert.deepEqual(g.move(1, { x: 12, y: 12 }), []);
  assert.equal(g.up(1, { x: 12, y: 12 })[0].type, "tap");
  g.down(2, { x: 10, y: 10 }, true);
  g.move(2, { x: 80, y: 50 });
  g.reset();
  assert.deepEqual(g.up(2, { x: 80, y: 50 }), []);
});
test("pinch uses midpoint and distance ratio", () => {
  const g = new Gestures();
  g.down(1, { x: 0, y: 0 }, false);
  g.down(2, { x: 100, y: 0 }, false);
  assert.deepEqual(g.move(2, { x: 200, y: 0 }), [
    {
      type: "pinch",
      anchor: { x: 50, y: 0 },
      target: { x: 100, y: 0 },
      factor: 2,
    },
  ]);
});


test("eraser taps commit and a second pointer cancels the gesture",()=>{
  const g=new Gestures();
  const p={x:20,y:20};
  assert.deepEqual(g.down(1,p,true,true),[{type:"begin",point:p}]);
  assert.deepEqual(g.up(1,p),[{type:"draw",point:p},{type:"commit",point:p}]);
  g.down(1,p,true,true);
  assert.deepEqual(g.down(2,{x:50,y:50},true,true),[{type:"cancel"}]);
  assert.deepEqual(g.up(1,p),[]);
  assert.deepEqual(g.up(2,{x:50,y:50}),[]);
});


test("mouse drag is armed explicitly and preserves ordinary map pan",()=>{
 const g=new Gestures();g.down(1,{x:10,y:10},false,false,true);
 assert.deepEqual(g.move(1,{x:50,y:60}),[{type:"drag",point:{x:50,y:60}}]);
 assert.deepEqual(g.up(1,{x:50,y:60}),[{type:"drop",point:{x:50,y:60}}]);
 g.down(2,{x:10,y:10},false);g.move(2,{x:30,y:30});assert.equal(g.armDrag(2),false);
 assert.deepEqual(g.up(2,{x:30,y:30}),[]);
});
test("touch capture needs a stationary hold, and pinch cancels even an armed drag",()=>{
 const g=new Gestures();g.down(1,{x:10,y:10},false);
 assert.equal(g.armDrag(1),true);
 assert.equal(g.move(1,{x:30,y:30})[0].type,"drag");
 assert.equal(g.down(2,{x:80,y:80},false)[0].type,"cancel");
 assert.equal(g.move(2,{x:100,y:100})[0].type,"pinch");
 assert.deepEqual(g.up(2,{x:100,y:100}),[]);assert.deepEqual(g.up(1,{x:30,y:30}),[]);
 g.down(3,{x:10,y:10},false);g.armDrag(3);assert.equal(g.up(3,{x:10,y:10})[0].type,"tap");
});
