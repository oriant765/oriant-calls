"use client";

import { useMemo, useState } from "react";
import {
  AudioLines, Bell, Check, ChevronDown, CircleHelp, Copy, Headphones,
  LayoutGrid, Link2, LogOut, Mic, MicOff, Plus, Search, Settings2,
  ShieldCheck, Sparkles, Users, Volume2, Waves, X
} from "lucide-react";

type Room = { id: number; name: string; people: number; host: string; color: string; initials: string; active?: boolean };

const initialRooms: Room[] = [
  { id: 1, name: "Вечерний разговор", people: 4, host: "Алексей", color: "lavender", initials: "ВР", active: true },
  { id: 2, name: "Комната друзей", people: 2, host: "Марк", color: "mint", initials: "КД" },
  { id: 3, name: "Обсуждение проекта", people: 6, host: "Саша", color: "peach", initials: "ОП" },
];

export default function Home() {
  const [rooms, setRooms] = useState(initialRooms);
  const [active, setActive] = useState<Room | null>(null);
  const [muted, setMuted] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [roomName, setRoomName] = useState("");
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState("rooms");
  const [showProfile, setShowProfile] = useState(false);
  const visibleRooms = useMemo(() => rooms.filter(r => r.name.toLowerCase().includes(query.toLowerCase())), [rooms, query]);

  function createRoom() {
    const name = roomName.trim();
    if (!name) return;
    const room = { id: Date.now(), name, people: 1, host: "Вы", color: "blue", initials: name.slice(0, 2).toUpperCase(), active: true };
    setRooms([room, ...rooms]);
    setActive(room);
    setRoomName("");
    setShowCreate(false);
  }

  async function copyInvite() {
    const url = typeof window !== "undefined" ? window.location.origin + "/room/" + (active?.id ?? "demo") : "";
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); }
    catch { setCopied(false); }
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#"><span className="brand-mark"><AudioLines size={21}/></span><span>oriant<span className="brand-light">calls</span></span></a>
        <div className="side-label">Рабочее пространство</div>
        <button className={tab === "rooms" ? "nav-item selected" : "nav-item"} onClick={() => {setTab("rooms");setActive(null)}}><LayoutGrid size={18}/>Комнаты<span className="nav-count">{rooms.length}</span></button>
        <button className={tab === "recent" ? "nav-item selected" : "nav-item"} onClick={() => setTab("recent")}><Waves size={18}/>Недавние</button>
        <div className="side-divider"/>
        <div className="side-label side-label-row">Ваши комнаты <button className="icon-button tiny" onClick={() => setShowCreate(true)} aria-label="Создать комнату"><Plus size={16}/></button></div>
        <div className="side-rooms">{rooms.slice(0,4).map(room => <button key={room.id} className="side-room" onClick={() => setActive(room)}><span className={"room-dot " + room.color}/><span>{room.name}</span>{room.active && <i/>}</button>)}</div>
        <div className="sidebar-bottom">
          <div className="help-card"><span className="help-icon"><CircleHelp size={17}/></span><div><b>Нужна помощь?</b><small>Как пользоваться Oriant Calls</small></div><ChevronDown size={15}/></div>
          <button className="profile" onClick={() => setShowProfile(!showProfile)}><span className="avatar">О</span><span className="profile-copy"><b>Мой аккаунт</b><small>Войти в аккаунт</small></span><ChevronDown size={16}/></button>
          {showProfile && <div className="profile-menu"><a href="/login"><LogOut size={15}/>Войти или зарегистрироваться</a><a href="/login"><Settings2 size={15}/>Настройки</a></div>}
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar"><div className="breadcrumbs">Рабочее пространство <span>/</span> <b>{active ? active.name : tab === "recent" ? "Недавние" : "Комнаты"}</b></div><div className="top-actions"><button className="icon-button" aria-label="Уведомления"><Bell size={18}/></button><span className="top-avatar">О</span></div></header>
        <div className="content">
          {active ? (
            <div className="call-view">
              <button className="back-link" onClick={() => setActive(null)}>← Все комнаты</button>
              <div className="call-heading"><div><div className="eyebrow"><span className="pulse"/>ГОЛОСОВАЯ КОМНАТА</div><h1>{active.name}</h1><p>Вы в комнате. Пригласите друзей, чтобы начать разговор.</p></div><button className="invite-button" onClick={copyInvite}>{copied ? <Check size={17}/> : <Link2 size={17}/>} {copied ? "Ссылка скопирована" : "Пригласить"}</button></div>
              <div className="call-stage"><div className="stage-glow"/><div className="stage-center"><div className="sound-orb"><AudioLines size={42}/></div><h2>Приятного общения</h2><p>Пока вы здесь одни</p><div className="participant-row"><span className="avatar large">О</span><span className="participant-name">Вы <small>Организатор</small></span><span className="you-speaking"><span/>Вы подключены</span></div></div><div className="call-controls"><button className={muted ? "control muted" : "control"} onClick={() => setMuted(!muted)}>{muted ? <MicOff size={20}/> : <Mic size={20}/>}<span>{muted ? "Включить микрофон" : "Выключить микрофон"}</span></button><button className="control"><Volume2 size={20}/><span>Звук</span></button><button className="control leave" onClick={() => setActive(null)}><LogOut size={20}/><span>Выйти</span></button></div></div>
              <div className="call-foot"><span><ShieldCheck size={16}/> Подключение защищено</span><span><Users size={16}/> {active.people} {active.people === 1 ? "участник" : "участника"}</span></div>
            </div>
          ) : (
            <>
              <div className="welcome-row"><div><div className="eyebrow"><Sparkles size={14}/> ВАШЕ ПРОСТРАНСТВО ДЛЯ ОБЩЕНИЯ</div><h1>Хорошо, что вы здесь.</h1><p className="welcome-sub">Создайте голосовую комнату и позовите тех, с кем хочется поговорить.</p></div><div className="welcome-art" aria-hidden="true"><div className="art-ring ring-one"/><div className="art-ring ring-two"/><div className="art-core"><AudioLines size={32}/></div><span className="art-dot dot-a"/><span className="art-dot dot-b"/><span className="art-dot dot-c"/></div></div>
              <div className="quick-actions"><button className="primary-button" onClick={() => setShowCreate(true)}><Plus size={18}/> Создать комнату</button><button className="secondary-button" onClick={() => setActive(rooms[0])}><Headphones size={18}/> Присоединиться к демо</button></div>
              <div className="section-heading"><div><h2>{tab === "recent" ? "Недавние комнаты" : "Ваши комнаты"}</h2><p>Все разговоры в одном месте</p></div><div className="search-box"><Search size={16}/><input placeholder="Найти комнату..." value={query} onChange={e => setQuery(e.target.value)}/></div></div>
              <div className="room-list">{visibleRooms.map((room, i) => <button className="room-card" key={room.id} onClick={() => setActive(room)}><span className={"room-symbol " + room.color}>{room.initials}</span><span className="room-info"><b>{room.name}</b><small>Создатель: {room.host}</small></span><span className="room-members"><Users size={15}/>{room.people}</span><span className="room-open">Открыть <span>→</span></span></button>)}
                {visibleRooms.length === 0 && <div className="empty-state">Комнат не найдено. Попробуйте изменить запрос.</div>}</div>
              <div className="bottom-note"><div className="note-icon"><ShieldCheck size={19}/></div><div><b>Ваши разговоры остаются приватными</b><p>Управляйте доступом к комнатам и приглашайте только тех, кого хотите видеть.</p></div></div>
            </>
          )}
        </div>
      </section>

      {showCreate && <div className="modal-backdrop" onMouseDown={e => {if (e.target === e.currentTarget) setShowCreate(false)}}><div className="modal"><button className="modal-close" onClick={() => setShowCreate(false)}><X size={19}/></button><div className="modal-icon"><AudioLines size={22}/></div><h2>Создать комнату</h2><p>Придумайте название. Ссылку-приглашение можно будет отправить друзьям.</p><label htmlFor="room-name">Название комнаты</label><input id="room-name" autoFocus placeholder="Например, Вечер с друзьями" value={roomName} onChange={e => setRoomName(e.target.value)} onKeyDown={e => {if(e.key === "Enter") createRoom()}}/><button className="primary-button modal-submit" disabled={!roomName.trim()} onClick={createRoom}>Создать комнату <span>→</span></button></div></div>}
    </main>
  );
}