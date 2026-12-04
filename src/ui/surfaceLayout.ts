export type Viewport = {
  x: number; y: number; width: number; height: number; keyboard: boolean; portrait?: boolean;
};
export type Anchor = { x: number; y: number };
export type SurfaceKind = "drawer" | "library" | "dialog" | "preview" | "popover";
export function surfaceLayout(v:Viewport,height:number,anchor?:Anchor|null,preview=false,editor=false,kind:SurfaceKind=preview?"preview":editor?"dialog":anchor?"popover":"drawer",expanded=true){
  const gap=Math.min(12,v.width/4,v.height/4);
  const sheet=v.width<=760&&(v.portrait??v.height>=v.width);
  const rail=!sheet&&v.height<=360?124:!sheet&&v.height<=600?80:112;
  const dialog=kind==="dialog",popover=kind==="popover",isPreview=kind==="preview";
  const availableWidth=Math.max(1,v.width-gap*2-(sheet||dialog||popover?0:rail));
  const library=kind==="library";
  const width=Math.min(sheet?440:library?760:dialog?420:popover?280:360,availableWidth);
  const reserve=sheet&&!v.keyboard&&!dialog&&!isPreview&&!popover?Math.min(88,v.height*.2):gap;
  const availableHeight=Math.max(1,v.height-reserve-gap);
  const limit=sheet?(v.keyboard?availableHeight:isPreview?v.height*.36:dialog?v.height*.85:popover?v.height*.4:library?v.height*(expanded?.72:.4):v.height*.4):library?v.height*(expanded?.72:.4):availableHeight;
  const maxHeight=Math.max(1,Math.min(availableHeight,limit));
  const h=Math.min(height||maxHeight,maxHeight);
  let left=sheet||dialog?v.x+(v.width-width)/2:v.x+v.width-rail-width;
  let top=sheet||library?v.y+v.height-reserve-h:dialog?v.y+(v.height-h)/2:v.y+gap;
  if(library&&!sheet)left=v.x+(v.width-rail-width)/2;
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
