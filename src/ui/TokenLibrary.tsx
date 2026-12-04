import { useState } from "react";
import { Check, Plus, Search, X } from "lucide-react";
import type { Auth, Participant, Token } from "../../shared/model";
import { Thumbnail } from "../map/MapCanvas";
import { Button } from "./components";

export function TokenLibrary({ tokens, participants, auth, online, onChoose, onCreate, onClose }: {
  tokens: Token[];
  participants: Participant[];
  auth: Auth;
  online: boolean;
  onChoose: (token: Token) => void;
  onCreate: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState(false);
  const visible = tokens.filter(t => t.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <section className="token-library" aria-label="Токены">
    <header className="token-library-heading">
      <Button icon={Check} onClick={onClose}>Готово</Button>
    </header>
    <div className="token-library-list">
      <header className="token-library-actions">
      <h2>Токены</h2>
      <Button icon={Search} aria-label="Поиск токенов" active={search} onClick={() => {
        setSearch(!search); setQuery("");
      }} />
      {auth.role === "master" && <Button icon={Plus} className="primary"
        aria-label="Создать токен" disabled={!online} onClick={onCreate} />}
      </header>
      {search && <div className="token-search">
        <Search size={18} aria-hidden />
        <input aria-label="Найти токен" placeholder="Найти токен" value={query}
          onChange={e => setQuery(e.target.value)} />
        {query && <Button icon={X} aria-label="Очистить поиск" onClick={() => setQuery("")} />}
      </div>}
      <div className="token-library-rows">
        {visible.map(t => {
          const player = t.purpose === "player" || participants.some(p => p.id === t.owner && p.role === "player");
          return <button className="token-library-row" key={t.id} onClick={() => onChoose(t)}>
            <span className="token-library-avatar" style={{ background: t.color }}>
              {t.image ? <Thumbnail auth={auth} url={t.image} /> : t.name.charAt(0).toUpperCase()}
            </span>
            <strong>{t.name}</strong>
            {player && <span className="token-player-label">Игрок</span>}
          </button>;
        })}
        {!visible.length && <p className="token-library-empty">
          {query ? "Ничего не найдено" : "Токенов пока нет"}
        </p>}
      </div>
    </div>
  </section>;
}
