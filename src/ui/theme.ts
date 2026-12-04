export function accentInk(hex:string){
  const rgb=hex.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if(!rgb)return "#000000";
  const [r,g,b]=rgb.slice(1).map(v=>{const c=parseInt(v,16)/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;});
  return .2126*r+.7152*g+.0722*b>.179?"#000000":"#ffffff";
}
