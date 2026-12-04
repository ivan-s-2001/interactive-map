import {test} from "node:test";
import assert from "node:assert/strict";
import {accentInk} from "../src/ui/theme.ts";
test("accent foreground keeps at least 4.5 contrast for RGB colors",()=>{
  for(let r=0;r<=255;r+=17)for(let g=0;g<=255;g+=17)for(let b=0;b<=255;b+=17){
    const hex="#"+[r,g,b].map(c=>c.toString(16).padStart(2,"0")).join("");
    const [lr,lg,lb]=[r,g,b].map(v=>{const c=v/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;});
    const l=.2126*lr+.7152*lg+.0722*lb;
    assert.ok((accentInk(hex)==="#000000"?(l+.05)/.05:1.05/(l+.05))>=4.5);
  }
});
