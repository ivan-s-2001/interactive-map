import type {CSSProperties} from "react";
import hand from "@material-design-icons/svg/filled/pan_tool.svg?raw";
import pencil from "@material-design-icons/svg/filled/edit.svg?raw";
import users from "@material-design-icons/svg/filled/person.svg?raw";
import assets from "@material-design-icons/svg/filled/dashboard_customize.svg?raw";
import search from "@material-design-icons/svg/filled/search.svg?raw";
import undo from "@material-design-icons/svg/filled/undo.svg?raw";
import redo from "@material-design-icons/svg/filled/redo.svg?raw";
import more from "@material-design-icons/svg/filled/more_vert.svg?raw";
import down from "@material-design-icons/svg/filled/expand_more.svg?raw";
import up from "@material-design-icons/svg/filled/expand_less.svg?raw";

// Only bundled Apache-2.0 SVGs enter this markup; never user-provided SVGs.
const icon=(svg:string)=>({size=24,style}:{size?:number;style?:CSSProperties})=><span className="material-icon" aria-hidden="true" style={{width:size,height:size,...style}} dangerouslySetInnerHTML={{__html:svg}}/>;
export const Hand=icon(hand), Pencil=icon(pencil), Users=icon(users), Grid2X2=icon(assets), Search=icon(search), Undo2=icon(undo), Redo2=icon(redo), Ellipsis=icon(more), ChevronDown=icon(down), ChevronUp=icon(up);
