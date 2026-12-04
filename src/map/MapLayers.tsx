import {memo,useMemo} from "react";
import {Stage,Layer,Image as KImage,Rect,Group,Circle,Text} from "react-konva";
import type {Auth,Location,Camera,Token,Mark} from "../../shared/model";
import {toWorld,type Viewport,type Point} from "./camera";
import {visibleBounds,intersects,tokenVisible,markBounds} from "./bounds";
import {MarkShape,TokenShape} from "./shapes";
import type {Tool,VisibleLiveEvent} from "./mapTypes";
const MapBackground=memo(function MapBackground({image,width,height,x,y,scale}:{image?:HTMLImageElement;width:number;height:number;x:number;y:number;scale:number}){
 return <Layer x={x} y={y} scaleX={scale} scaleY={scale} listening={false}>
  <Rect width={width} height={height} fill="#23332e"/>
  {image&&<KImage image={image} width={width} height={height}/>}
 </Layer>;
});

type Props={auth:Auth;location:Location;size:Viewport;c:Camera;scale:number;image?:HTMLImageElement;tokens:Token[];marks:Mark[];previewTokens:Token[];selectedTokenId?:string;draft:Mark|null;erased:string[];localPing:Point|null;liveEvents:VisibleLiveEvent[];readonly:boolean;tool:Tool};
export function MapLayers({auth,location,size,c,scale,image,tokens,marks,previewTokens,selectedTokenId,draft,erased,localPing,liveEvents,readonly,tool}:Props){
  const bounds = useMemo(()=>visibleBounds(c,size,scale),[c.x,c.y,size.width,size.height,scale]);
  const visibleTokens = useMemo(()=>tokens.filter(t=>t.id===selectedTokenId||tokenVisible(t,location,scale,bounds)),[tokens,location,scale,bounds,selectedTokenId]);
  const visibleMarks = useMemo(()=>marks.filter(m=>intersects(markBounds(m,scale),bounds)),[marks,scale,bounds]);

 return <Stage width={size.width} height={size.height} listening={false}>
        <MapBackground image={image} width={location.width} height={location.height} x={size.width/2-c.x*scale} y={size.height/2-c.y*scale} scale={scale}/>
        <Layer
          x={size.width / 2 - c.x * scale}
          y={size.height / 2 - c.y * scale}
          scaleX={scale}
          scaleY={scale}
          listening={false}
        >
          {visibleMarks.map((m) => (
            <Group key={m.id} opacity={erased.includes(m.id)?0.25:1}>
              <MarkShape mark={m} scale={scale} />
            </Group>
          ))}
          {liveEvents.filter(event=>event.locationId===location.id && event.type==="live.stroke").map(event=>event.type==="live.stroke" &&
            <Group key={event.id} opacity={0.65}><MarkShape mark={event.mark} scale={scale}/></Group>)}
          {draft && <MarkShape mark={draft} scale={scale} />}
          {[
            ...visibleTokens,
            ...previewTokens.map((t, i) => ({
              ...t,
              ...toWorld(
                {
                  x: (size.width * (i + 1)) / (previewTokens.length + 1),
                  y: size.height * 0.45,
                },
                c,
                location,
                size,
              ),
            })),
          ].map((t) => (
            <TokenShape
              key={t.id}
              token={t}
              animate={!t.id.startsWith("preview-")}
              selected={t.id === selectedTokenId}
              location={location}
              scale={scale}
              auth={auth}
            />
          ))}
          {!readonly && tool.kind === "groupMove" && tool.locationId === location.id &&
            tool.positions?.map(p => {
              const t = tool.tokens.find(t => t.id === p.id)!;
              return <TokenShape key={"placement-" + p.id} token={{ ...t, x: p.x, y: p.y }}
                location={location} scale={scale} auth={auth} animate={false} ghost />;
            })}
          {[
            ...liveEvents.filter(event=>event.locationId===location.id && event.type==="live.ping").map(event=>event.type==="live.ping"?event:null).filter(e=>e!==null),
            ...(localPing?[{...localPing,id:"local",color:"#ffd45b",name:"Вы"}]:[])
          ].map(p=><Group key={p.id} x={p.x} y={p.y} scaleX={1/scale} scaleY={1/scale}>
            <Circle radius={24} stroke="#fff" strokeWidth={2} opacity={0.9}/>
            <Circle radius={17} stroke={p.color} strokeWidth={4}/>
            <Circle radius={4} fill={p.color} stroke="#fff" strokeWidth={1}/>
            <Text x={-70} y={29} width={140} align="center" text={p.name} fontSize={13} fontStyle="bold" fill="#fff" stroke="#172422" strokeWidth={0.5} />
          </Group>)}
        </Layer>
      </Stage>;
}
