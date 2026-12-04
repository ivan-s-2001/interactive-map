import { useMemo, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import type { Auth, Location, Participant, Token } from "../../shared/model";
import { Thumbnail } from "../map/MapCanvas";
import { Button } from "./components";
import {LibraryPanel,type LibraryTab,type LibrarySizeProps} from "./LibraryPanel";

export function TokenLibrary({ tokens, participants, locations, auth, online, onChoose, onCreate, onClose, onSwitch, expanded, onExpand }: {
  tokens: Token[];
  participants: Participant[];
  locations: Location[];
  auth: Auth;
  online: boolean;
  onChoose: (token: Token) => void;
  onCreate: () => void;
  onClose: () => void;
  onSwitch?: (tab:LibraryTab)=>void;
}&LibrarySizeProps) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState(false);
  const groups = useMemo(() => {
    const people = new Map(participants.map(p=>[p.id,p]));
    const maps = new Map(locations.map(l=>[l.id,l.name]));
    const term = query.trim().toLocaleLowerCase();
    const rows = tokens.map(token=>{
      const participant=token.owner?people.get(token.owner):undefined;
      const player=token.purpose==="player" || (!token.purpose&&participant?.role==="player");
      const location=token.locationId?maps.get(token.locationId)??"Другая локация":"Не размещён";
      const status=player?(token.owner?(participant?.online?"В сети":"Не в сети"):"Свободен"):"";
      return {token,player,location,status};
    }).filter(row=>[row.token.name,row.location,row.status].some(value=>value.toLocaleLowerCase().includes(term)));
    return [{title:"Токены игроков",rows:rows.filter(r=>r.player)},{title:"Объекты мастера",rows:rows.filter(r=>!r.player)}].filter(g=>g.rows.length);
  },[tokens,participants,locations,query]);
  return <LibraryPanel tab="tokens" expanded={expanded} onExpand={onExpand} onSwitch={auth.role==="master"?onSwitch:undefined} onClose={onClose} footer={auth.role==="master"?<Button icon={Plus} className="primary wide" disabled={!online} onClick={onCreate}>Создать токен</Button>:undefined}>
      <div className="library-search-toggle"><Button icon={Search} active={search} onClick={()=>{setSearch(!search);setQuery("");}}>Поиск</Button></div>
      {search && <div className="token-search">
        <Search size={18} aria-hidden />
        <input aria-label="Найти токен" placeholder="Имя или локация" value={query}
          onChange={e => setQuery(e.target.value)} />
        {query && <Button icon={X} aria-label="Очистить поиск" onClick={() => setQuery("")} />}
      </div>}
      <div className="token-library-rows">
        {groups.map(group=><section className="token-library-group" key={group.title}>
          <h3>{group.title} <small>{group.rows.length}</small></h3>
          {group.rows.map(({token:t,player,location,status})=><button type="button" className="token-library-row" key={t.id} onClick={()=>onChoose(t)}>
            <span className="token-library-avatar" style={{background:t.color}}>
              {t.image?<Thumbnail auth={auth} url={t.image}/>:Array.from(t.name)[0]?.toUpperCase()}
            </span>
            <span className="token-row-description"><strong>{t.name}</strong><small>{location}</small></span>
            {player && <span className="token-player-label" data-online={status==="В сети"}>{status}</span>}
          </button>)}
        </section>)}
        {!groups.length && <p className="token-library-empty">{query ? "Ничего не найдено" : "Токенов пока нет"}</p>}
      </div>
  </LibraryPanel>;
}
