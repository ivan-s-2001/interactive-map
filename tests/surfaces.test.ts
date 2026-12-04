import { test } from "node:test";
import assert from "node:assert/strict";
import { surfaceLayout, viewportAboveDock } from "../src/ui/surfaceLayout.ts";
const sizes = [
  [320, 568],
  [360, 640],
  [390, 844],
  [430, 932],
  [568, 320],
  [667, 375],
  [844, 390],
  [768, 1024],
  [1024, 768],
  [1280, 800],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
  [3840, 2160],
];
test("dialogs stay centered and use a wider layout on short landscape screens", () => {
  for (const [width,height] of sizes) for (const contentHeight of [140,1200]) {
    const r=surfaceLayout({x:0,y:20,width,height,keyboard:false},contentHeight,null,false,true);
    const h=Math.min(contentHeight,r.maxHeight);
    const landscape=width>=480&&height<=500, margin=landscape?16:32;
    assert.equal(r.width,Math.min(landscape?760:444,width-margin*2));
    assert.equal(r.left,(width-r.width)/2);
    assert.equal(r.top,20+(height-h)/2);
    assert.equal(r.maxHeight,height-margin*2);
    assert.equal(r.sheet,false);
  }
});
test("OBR resource manager is full screen below 900px and inset on desktop in either orientation", () => {
  for (const [width, height] of sizes) {
    const v = {x: 0, y: 0, width, height, keyboard: false};
    const r = surfaceLayout(v, 1200, null, false, false, "library", false);
    assert.equal(r.top, width < 900 ? 0 : 32);
    assert.equal(r.maxHeight, width < 900 ? height : height - 64);
    assert.equal(r.width, width < 900 ? width : Math.min(1248, width - 64));
    assert.equal(r.left, (width - r.width) / 2);
  }
});
test("all panel types stay within viewport, including anchors at every corner", () => {
  for (const [width, height] of sizes)
    for (const contentHeight of [140, 400, 1200])
      for (const preview of [false, true])
        for (const anchor of [
          null,
          { x: 0, y: 0 },
          { x: width, y: height },
          { x: width / 2, y: height / 2 },
        ]) {
          const v = { x: 0, y: 0, width, height, keyboard: false };
          const r = surfaceLayout(v, contentHeight, anchor, preview);
          const h = Math.min(contentHeight, r.maxHeight);
          assert.ok(r.width >= 200);
          assert.ok(r.left >= 12);
          assert.ok(r.top >= 12);
          assert.ok(r.left + r.width <= width - 12 + 0.01);
          assert.ok(r.top + h <= height - 12 + 0.01);
        }
});
test("phone editor remains a sheet when keyboard reduces the visual viewport", () => {
  const v = {
    x: 0,
    y: 30,
    width: 390,
    height: 300,
    keyboard: true,
    portrait: true,
  };
  const r = surfaceLayout(v, 600, null, true);
  assert.equal(r.sheet, true);
  assert.ok(r.top >= 42);
  assert.ok(r.top + r.maxHeight <= 318);
  assert.ok(r.width >= 360);
});


test("token card never moves the camera and avoids the token when space permits", async () => {
  const { tokenContextLayout } = await import("../src/ui/tokenContextLayout.ts");
  for (const [width, height] of sizes)
    for (const radius of [10, 24, 60, 500, Math.max(width,height)])
      for (const contentHeight of [140, 240, 800])
        for (const [x, y] of [[0, 0], [width, height], [width / 2, height / 2], [width, 0], [0, height]]) {
          const r = tokenContextLayout({x: 0, y: 0, width, height, keyboard: false}, contentHeight,
            {x, y, radius, scale: 1});
          const h = Math.min(contentHeight, r.maxHeight);
          assert.ok(r.left >= 12 && r.top >= 12);
          assert.ok(r.left + r.width <= width - 12 + .01);
          assert.ok(r.top + h <= height - 12 + .01);
          assert.equal(r.moveX, 0); assert.equal(r.moveY, 0);
          assert.equal(r.tokenX, x); assert.equal(r.tokenY, y);
          assert.equal(r.tokenRadius, radius);
          if (!r.fallback) {
            const nx = Math.max(r.left, Math.min(x, r.left + r.width));
            const ny = Math.max(r.top, Math.min(y, r.top + h));
            assert.ok(Math.hypot(nx - x, ny - y) >= radius + 11.9);
          }
        }
});


test("mobile editor gets a larger independent height budget than a map preview",()=>{
 const v={x:0,y:0,width:320,height:568,keyboard:false,portrait:true};
 const dialog=surfaceLayout(v,1000,null,false,true);
 const preview=surfaceLayout(v,1000,null,true,true);
 const list=surfaceLayout(v,1000,null,false,false,"library");
 assert.equal(surfaceLayout(v,1000).maxHeight,568*.4);
 assert.equal(list.maxHeight,568);
 assert.equal(dialog.maxHeight,568-64);
 assert.equal(preview.maxHeight,568*.36);
 assert.ok(list.maxHeight>preview.maxHeight);
 const keyboard=surfaceLayout({...v,y:20,height:280,keyboard:true},1000,null,false,true);
 assert.equal(keyboard.maxHeight,216);
 assert.ok(keyboard.top+keyboard.maxHeight<=288);
});

test("projector control panel stays accessible without covering the entire map",()=>{
 for(const [width,height] of sizes){
  for(const keyboard of [false,true]){
   const v={x:0,y:0,width,height,keyboard,portrait:height>=width};
   const r=surfaceLayout(v,1000,null,false,false,"control");
   assert.ok(r.width<=width-24&&r.left>=12&&r.top>=12);
   assert.ok(r.left+r.width<=width-12+.01&&r.top+r.maxHeight<=height-12+.01);
   assert.ok(r.maxHeight>100);
   if(width<=760&&height>=width&&!keyboard)assert.ok(r.maxHeight>height*.4&&r.maxHeight<=height*.76);
  }
 }
});

test("object context reserves the actual dock area on small and wide displays",async()=>{
 const {tokenContextLayout}=await import("../src/ui/tokenContextLayout.ts");
 for(const [width,height] of sizes){
  const v={x:0,y:0,width,height,keyboard:false,portrait:height>=width};
  const dockTop=height-110,room=viewportAboveDock(v,dockTop);
  for(const [x,y] of [[width/2,height/2],[width/4,dockTop-16],[width/2,height-10]]){
   const r=tokenContextLayout(room,240,{x,y,radius:20,scale:1});
   assert.ok(r.top>=0&&r.top+Math.min(240,r.maxHeight)<=dockTop+.01);
  }
  assert.equal(viewportAboveDock(v,height+20),v);
 }
});
