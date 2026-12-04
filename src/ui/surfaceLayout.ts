export type Viewport = {
  x: number; y: number; width: number; height: number; keyboard: boolean; portrait?: boolean;
};
export type Anchor = { x: number; y: number };
/** Reserve visible bottom navigation so contextual actions never cover it. */
export function viewportAboveDock(v:Viewport,dockTop:number|undefined):Viewport{
 if(dockTop===undefined||!Number.isFinite(dockTop)||dockTop<=v.y||dockTop>=v.y+v.height)return v;
 return {...v,height:Math.max(1,dockTop-v.y)};
}
export type SurfaceKind = "drawer" | "library" | "dialog" | "preview" | "popover" | "control";
export function surfaceLayout(v:Viewport,height:number,anchor?:Anchor|null,preview=false,editor=false,kind:SurfaceKind=preview?"preview":editor?"dialog":anchor?"popover":"drawer",expanded=true){
  // A compact nonmodal control panel, anchored to the top-left tools on wide screens.
  // On narrow portrait screens it leaves a usable map area and has its own scrolling body.
  if(kind==="control"){
    const gap=Math.min(12,v.width/4,v.height/4);
    const sheet=v.width<=760&&(v.portrait??v.height>=v.width);
    const width=Math.min(sheet?440:360,v.width-gap*2);
    const reserve=sheet&&!v.keyboard?64:gap;
    const topInset=sheet?gap:Math.min(64,v.height*.2);
    const maxHeight=Math.max(1,Math.min(v.height-topInset-reserve,sheet&&!v.keyboard?v.height*.76:v.height));
    const h=Math.min(height||maxHeight,maxHeight);
    return {left:v.x+(sheet?(v.width-width)/2:gap),top:v.y+(sheet?v.height-reserve-h:topInset),width,maxHeight,sheet};
  }
  if(kind==="library"){
    const sheet=v.width<900;
    const width=sheet?v.width:Math.min(1248,v.width-64);
    return {left:v.x+(v.width-width)/2,top:v.y+(sheet?0:32),width,maxHeight:sheet?v.height:v.height-64,sheet};
  }
  if(kind==="dialog"&&!preview){
    const landscapePhone=v.width>=480&&v.height<=500;
    const margin=Math.min(landscapePhone?16:32,v.width/8,v.height/8);
    const width=Math.min(landscapePhone?760:444,v.width-margin*2);
    const maxHeight=Math.max(1,v.height-margin*2);
    const h=Math.min(height||maxHeight,maxHeight);
    return {left:v.x+(v.width-width)/2,top:v.y+(v.height-h)/2,width,maxHeight,sheet:false};
  }
  if(kind==="preview"&&editor&&v.width>=480&&v.height<=500){
    const width=Math.min(420,v.width*.5-24);
    return {left:v.x+v.width-width-16,top:v.y+16,width,maxHeight:v.height-32,sheet:false};
  }
  const gap=Math.min(12,v.width/4,v.height/4);
  const sheet=v.width<=760&&(v.portrait??v.height>=v.width);
  const rail=!sheet&&v.height<=360?124:!sheet&&v.height<=600?80:112;
  const dialog=kind==="dialog",popover=kind==="popover",isPreview=kind==="preview";
  const availableWidth=Math.max(1,v.width-gap*2-(sheet||dialog||popover?0:rail));
  const width=Math.min(sheet?440:dialog?420:popover?280:360,availableWidth);
  const reserve=sheet&&!v.keyboard&&!dialog&&!isPreview&&!popover?Math.min(88,v.height*.2):gap;
  const availableHeight=Math.max(1,v.height-reserve-gap);
  const limit=sheet?(v.keyboard?availableHeight:isPreview?v.height*.36:dialog?v.height*.85:popover?v.height*.4:v.height*.4):availableHeight;
  const maxHeight=Math.max(1,Math.min(availableHeight,limit));
  const h=Math.min(height||maxHeight,maxHeight);
  let left=sheet||dialog?v.x+(v.width-width)/2:v.x+v.width-rail-width;
  let top=sheet?v.y+v.height-reserve-h:dialog?v.y+(v.height-h)/2:v.y+gap;
  if(anchor&&popover&&!sheet){
    left=anchor.x+gap;
    if(left+width>v.x+v.width-gap)left=anchor.x-width-gap;
    top=anchor.y+gap;
    if(top+h>v.y+v.height-gap)top=anchor.y-h-gap;
  }
  left=Math.max(v.x+gap,Math.min(left,v.x+v.width-width-gap));
  top=Math.max(v.y+gap,Math.min(top,v.y+v.height-h-gap));
  return {left,top,width,maxHeight,sheet};
}
