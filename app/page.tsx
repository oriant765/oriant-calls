"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AudioLines, Bell, Check, ChevronDown, CircleHelp, Headphones, LayoutGrid,
  Link2, LogOut, Mic, MicOff, Plus, Search, Settings2, ShieldCheck,
  Sparkles, Users, Volume2, Waves, X
} from "lucide-react";

type User = { id: string; email: string; display_name: string };
type Room = { id: string; invite_code: string; title: string; people: number; status: string; created_at: string; max_participants: number };

export default function Home() {
  const router = useRouter();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<Room | null>(null);
  const [muted, setMuted] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [roomName, setRoomName] = useState("");
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const sessionResponse = await fetch("/api/auth/me", { cache: "no-store" });
        const session = await sessionResponse.json();
        if (!alive) return;
        setUser(session.user);
        if (session.user) {
          const roomResponse = await fetch("/api/rooms", { cache: "no-store" });
          const data = await roomResponse.json();
          if (!roomResponse.ok) throw new Error(data.error || "Не удалось загрузить комнаты.");
          if (alive) setRooms(data.rooms || []);
        }
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Не удалось загрузить данные.");
      } finally { if (alive) setLoading(false); }
    }
    load();
    return () => { alive = false; };
  }, []);

  const visibleRooms = useMemo(() => rooms.filter(r => r.title.toLowerCase().includes(query.toLowerCase())), [rooms, query]);

  async function createRoom() {
    const title = roomName.trim();
    if (!title) return;
    if (!user) { router.push("/login"); return; }
    setError("");
    try {
      const response = await fetch("/api/rooms", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({title}) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось создать комнату.");
      setRooms(current => [data.room, ...current]);
      setRoomName(""); setShowCreate(false);
      router.push("/room/" + data.room.invite_code);
    } catch (e) { setError(e instanceof Error ? e.message : "Ошибка создания комнаты."); }
  }

  async function copyInvite() {
    if (!active) return;
    try {
      await navigator.clipboard.writeText(window.location.origin + "/room/" + active.invite_code);
      setCopied(true); window.setTimeout(() => setCopied(false), 1800);
    } catch { setError("Не удалось скопировать ссылку."); }
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method:"POST" });
    setUser(null); setRooms([]); setShowProfile(false); router.refresh();
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <Link className="brand" href="/"><span className="brand-mark"><AudioLines size={21}/></span><span>oriant<span className="brand-light">calls</span></span></Link>
        <div className="side-label">Рабочее пространство</div>
        <button className="nav-item selected" onClick={() => setActive(null)}><LayoutGrid size={18}/>Комнаты<span className="nav-count">{rooms.length}</span></button>
        <button className="nav-item" onClick={() => setActive(null)}><Waves size={18}/>Недавние</button>
        <div className="side-divider"/>
        <div className="side-label side-label-row">Ваши комнаты <button className="icon-button tiny" onClick={() => user ? setShowCreate(true) : router.push("/login")} aria-label="Создать комнату"><Plus size={16}/></button></div>
        <div className="side-rooms">{rooms.slice(0,4).map(room => <button key={room.id} className="side-room" onClick={() => router.push("/room/" + room.invite_code)}><span className="room-dot lavender"/><span>{room.title}</span></button>)}</div>
        <div className="sidebar-bottom">
          <div className="help-card"><span className="help-icon"><CircleHelp size={17}/></span><div><b>Нужна помощь?</b><small>Как пользоваться Oriant Calls</small></div><ChevronDown size={15}/></div>
          <button className="profile" onClick={() => setShowProfile(!showProfile)}><span className="avatar">{user ? (user.display_name || user.email).slice(0,1).toUpperCase() : "?"}</span><span className="profile-copy"><b>{user ? user.display_name || user.email : "Мой аккаунт"}</b><small>{user ? user.email : "Войти в аккаунт"}</small></span><ChevronDown size={16}/></button>
          {showProfile && <div className="profile-menu">{user ? <><Link href="/settings"><Settings2 size={15}/>Настройки</Link><button onClick={signOut}><LogOut size={15}/>Выйти</button></> : <><Link href="/login"><LogOut size={15}/>Войти</Link><Link href="/register"><Plus size={15}/>Создать аккаунт</Link></>}</div>}
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar"><div className="breadcrumbs">Рабочее пространство <span>/</span> <b>{active ? active.title : "Комнаты"}</b></div><div className="top-actions"><button className="icon-button" aria-label="Уведомления"><Bell size={18}/></button><span className="top-avatar">{user ? (user.display_name || user.email).slice(0,1).toUpperCase() : "?"}</span></div></header>
        <div className="content">
          {active ? (
            <div className="call-view">
              <button className="back-link" onClick={() => setActive(null)}>← Все комнаты</button>
              <div className="call-heading"><div><div className="eyebrow"><span className="pulse"/>КОМНАТА</div><h1>{active.title}</h1><p>Комната создана. Поделитесь приглашением, чтобы позвать участников.</p></div><button className="invite-button" onClick={copyInvite}>{copied ? <Check size={17}/> : <Link2 size={17}/>} {copied ? "Ссылка скопирована" : "Пригласить"}</button></div>
              <div className="call-stage"><div className="stage-glow"/><div className="stage-center"><div className="sound-orb"><AudioLines size={42}/></div><h2>Комната готова</h2><p>Голосовая передача ещё не подключена</p><div className="participant-row"><span className="avatar large">{user ? (user.display_name || user.email).slice(0,1).toUpperCase() : "?"}</span><span className="participant-name">{user?.display_name || user?.email || "Вы"}<small>Организатор</small></span><span className="you-speaking"><span/>Комната создана</span></div></div><div className="call-controls"><button className={muted ? "control muted" : "control"} onClick={() => setMuted(!muted)}>{muted ? <MicOff size={20}/> : <Mic size={20}/>}<span>{muted ? "Включить микрофон" : "Микрофон"}</span></button><button className="control"><Volume2 size={20}/><span>Звук</span></button><button className="control leave" onClick={() => setActive(null)}><LogOut size={20}/><span>Закрыть</span></button></div></div>
              <div className="call-foot"><span><ShieldCheck size={16}/> Доступ по уникальной ссылке</span><span><Users size={16}/> {active.people} участников</span></div>
            </div>
          ) : (
            <>
              <div className="welcome-row"><div><div className="eyebrow"><Sparkles size={14}/> ВАШЕ ПРОСТРАНСТВО ДЛЯ ОБЩЕНИЯ</div><h1>Хорошо, что вы здесь.</h1><p className="welcome-sub">Создайте голосовую комнату и позовите тех, с кем хочется поговорить.</p></div><div className="welcome-art" aria-hidden="true"><div className="art-ring ring-one"/><div className="art-ring ring-two"/><div className="art-core"><AudioLines size={32}/></div><span className="art-dot dot-a"/><span className="art-dot dot-b"/><span className="art-dot dot-c"/></div></div>
              <div className="quick-actions"><button className="primary-button" onClick={() => user ? setShowCreate(true) : router.push("/login")}><Plus size={18}/> Создать комнату</button>{!user && <button className="secondary-button" onClick={() => router.push("/register")}>Создать аккаунт <span>→</span></button>}</div>
              <div className="section-heading"><div><h2>Ваши комнаты</h2><p>{user ? "Все ваши разговоры в одном месте" : "Войдите, чтобы сохранять и создавать комнаты"}</p></div><div className="search-box"><Search size={16}/><input placeholder="Найти комнату..." value={query} onChange={e => setQuery(e.target.value)}/></div></div>
              {error && <div className="auth-error" role="alert">{error}</div>}
              {loading ? <div className="empty-state">Загружаем ваши комнаты…</div> : !user ? <div className="empty-state">Войдите в аккаунт или зарегистрируйтесь, чтобы начать.</div> : <div className="room-list">{visibleRooms.map(room => <button className="room-card" key={room.id} onClick={() => router.push("/room/" + room.invite_code)}><span className="room-symbol lavender">{room.title.slice(0,2).toUpperCase()}</span><span className="room-info"><b>{room.title}</b><small>{new Date(room.created_at).toLocaleDateString("ru-RU")} · до {room.max_participants} участников</small></span><span className="room-members"><Users size={15}/>{room.people}</span><span className="room-open">Открыть <span>→</span></span></button>)}{visibleRooms.length===0&&<div className="empty-state">Комнат пока нет. Создайте первую.</div>}</div>}
              <div className="bottom-note"><div className="note-icon"><ShieldCheck size={19}/></div><div><b>Ваши разговоры остаются приватными</b><p>Управляйте доступом к комнатам и приглашайте только тех, кого хотите видеть.</p></div></div>
            </>
          )}
        </div>
      </section>

      {showCreate && <div className="modal-backdrop" onMouseDown={e => {if (e.target === e.currentTarget) setShowCreate(false)}}><div className="modal"><button className="modal-close" onClick={() => setShowCreate(false)}><X size={19}/></button><div className="modal-icon"><AudioLines size={22}/></div><h2>Создать комнату</h2><p>Придумайте название. Ссылку-приглашение можно будет отправить друзьям.</p><label htmlFor="room-name">Название комнаты</label><input id="room-name" autoFocus maxLength={80} placeholder="Например, Вечер с друзьями" value={roomName} onChange={e => setRoomName(e.target.value)} onKeyDown={e => {if(e.key==="Enter") void createRoom()}}/><button className="primary-button modal-submit" disabled={!roomName.trim()} onClick={() => void createRoom()}>Создать комнату <span>→</span></button></div></div>}
    </main>
  );
}
