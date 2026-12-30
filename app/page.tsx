"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AudioLines, Check, ChevronDown, CircleHelp, Headphones, LayoutGrid,
  Link2, LogOut, Mic, MicOff, Plus, Search, Settings2, ShieldCheck,
  Sparkles, Users, Volume2, Waves, X, UserRound
} from "lucide-react";

type User = { id: string; email: string; display_name: string; username: string | null };
type Room = { id: string; invite_code: string; title: string; people: number; status: string; created_at: string; max_participants: number; host_name?: string };
type SocialData = { friends: {id:string;username:string|null;display_name:string}[]; incoming:{id:string;username:string|null;display_name:string;email:string}[]; outgoing:{id:string;username:string|null;display_name:string}[]; rooms:Room[] };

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
  const [showRecent, setShowRecent] = useState(false);
  const [error, setError] = useState("");
  const [social, setSocial] = useState<SocialData>({friends:[],incoming:[],outgoing:[],rooms:[]});
  const [friendIdentifier, setFriendIdentifier] = useState("");
  const [friendMessage, setFriendMessage] = useState("");
  const [friendBusy, setFriendBusy] = useState(false);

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
          const socialResponse = await fetch("/api/friends", { cache: "no-store" });
          const socialData = await socialResponse.json();
          if (alive && socialResponse.ok) setSocial(socialData);
        }
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Не удалось загрузить данные.");
      } finally { if (alive) setLoading(false); }
    }
    load();
    const refresh = window.setInterval(async () => {
      if (!alive) return;
      try {
        const [roomResponse, socialResponse] = await Promise.all([
          fetch("/api/rooms", {cache:"no-store"}),
          fetch("/api/friends", {cache:"no-store"})
        ]);
        const [roomData, socialData] = await Promise.all([roomResponse.json(), socialResponse.json()]);
        if (alive && roomResponse.ok) setRooms(roomData.rooms || []);
        if (alive && socialResponse.ok) setSocial(socialData);
      } catch {}
    }, 12000);
    return () => { alive = false; window.clearInterval(refresh); };
  }, []);

  const visibleRooms = useMemo(() => {
    const filtered = rooms.filter(r => r.title.toLowerCase().includes(query.toLowerCase()));
    return showRecent ? [...filtered].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 8) : filtered;
  }, [rooms, query, showRecent]);

  async function refreshSocial() {
    const response = await fetch("/api/friends", {cache:"no-store"});
    const data = await response.json();
    if (response.ok) setSocial(data);
  }

  async function sendFriendRequest() {
    if (!friendIdentifier.trim()) return;
    setFriendBusy(true); setFriendMessage("");
    try {
      const response = await fetch("/api/friends", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({identifier:friendIdentifier.trim()})});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось отправить заявку.");
      setFriendMessage(data.message || "Заявка отправлена.");
      setFriendIdentifier("");
      await refreshSocial();
    } catch (e) { setFriendMessage(e instanceof Error ? e.message : "Ошибка."); }
    finally { setFriendBusy(false); }
  }

  async function answerFriendRequest(requestId:string, action:"accept"|"decline") {
    try {
      const response = await fetch("/api/friends", {method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({requestId,action})});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось обработать заявку.");
      await refreshSocial();
    } catch (e) { setFriendMessage(e instanceof Error ? e.message : "Ошибка."); }
  }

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
        <button className={`nav-item ${!showRecent ? "selected" : ""}`} onClick={() => {setActive(null);setShowRecent(false)}}><LayoutGrid size={18}/>Комнаты<span className="nav-count">{rooms.length}</span></button>
        <button className={`nav-item ${showRecent ? "selected" : ""}`} onClick={() => {setActive(null);setShowRecent(true)}}><Waves size={18}/>Недавние</button>
        <div className="side-divider"/>
        <div className="side-label side-label-row">Ваши комнаты <button className="icon-button tiny" onClick={() => user ? setShowCreate(true) : router.push("/login")} aria-label="Создать комнату"><Plus size={16}/></button></div>
        <div className="side-rooms">{rooms.slice(0,4).map(room => <button key={room.id} className="side-room" onClick={() => router.push("/room/" + room.invite_code)}><span className="room-dot lavender"/><span>{room.title}</span></button>)}</div>
        <div className="sidebar-bottom">
          <button className="profile" onClick={() => setShowProfile(!showProfile)}><span className="avatar">{user ? (user.username || user.display_name || user.email).slice(0,1).toUpperCase() : "?"}</span><span className="profile-copy"><b>{user ? user.username || user.display_name || user.email : "Мой аккаунт"}</b><small>{user ? user.email : "Войти в аккаунт"}</small></span><ChevronDown size={16}/></button>
          {showProfile && <div className="profile-menu">{user ? <><Link href="/settings"><Settings2 size={15}/>Настройки</Link><button onClick={signOut}><LogOut size={15}/>Выйти</button></> : <><Link href="/login"><LogOut size={15}/>Войти</Link><Link href="/register"><Plus size={15}/>Создать аккаунт</Link></>}</div>}
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar"><div className="breadcrumbs">{active ? active.title : ""}</div></header>
        <div className="content">
          {active ? (
            <div className="call-view">
              <button className="back-link" onClick={() => setActive(null)}>← Все комнаты</button>
              <div className="call-heading"><div><div className="eyebrow"><span className="pulse"/>КОМНАТА</div><h1>{active.title}</h1><p>Комната создана. Поделитесь приглашением, чтобы позвать участников.</p></div><button className="invite-button" onClick={copyInvite}>{copied ? <Check size={17}/> : <Link2 size={17}/>} {copied ? "Ссылка скопирована" : "Пригласить"}</button></div>
              <div className="call-stage"><div className="stage-glow"/><div className="stage-center"><div className="sound-orb"><AudioLines size={42}/></div><h2>Комната готова</h2><p>Голосовая передача ещё не подключена</p><div className="participant-row"><span className="avatar large">{user ? (user.display_name || user.email).slice(0,1).toUpperCase() : "?"}</span><span className="participant-name">{user?.username || user?.display_name || user?.email || "Вы"}<small>Организатор</small></span><span className="you-speaking"><span/>Комната создана</span></div></div><div className="call-controls"><button className={muted ? "control muted" : "control"} onClick={() => setMuted(!muted)}>{muted ? <MicOff size={20}/> : <Mic size={20}/>}<span>{muted ? "Включить микрофон" : "Микрофон"}</span></button><button className="control"><Volume2 size={20}/><span>Звук</span></button><button className="control leave" onClick={() => setActive(null)}><LogOut size={20}/><span>Закрыть</span></button></div></div>
              <div className="call-foot"><span><ShieldCheck size={16}/> Доступ по уникальной ссылке</span><span><Users size={16}/> {active.people} участников</span></div>
            </div>
          ) : (
            <>
              <section className="dashboard-hero"><div className="hero-copy"><span className="hero-kicker"><span className="hero-kicker-dot"/>Пространство для общения</span><h1>{user ? `Привет, ${user.username || user.display_name || user.email}` : "Разговоры начинаются здесь."}</h1><p>Создавай комнаты, приглашай друзей и оставайся на связи.</p><div className="quick-actions"><button className="primary-button" onClick={() => user ? setShowCreate(true) : router.push("/login")}><Plus size={18}/> Создать комнату</button>{!user && <button className="secondary-button" onClick={() => router.push("/register")}>Создать аккаунт <span>→</span></button>}</div></div><div className="hero-visual" aria-hidden="true"><div className="hero-visual-orbit orbit-a"/><div className="hero-visual-orbit orbit-b"/><div className="hero-visual-core"><AudioLines size={39}/></div><span className="hero-visual-wave wave-a"/><span className="hero-visual-wave wave-b"/><span className="hero-visual-star star-a"/><span className="hero-visual-star star-b"/></div></section>
              <div className="section-heading rooms-section-heading"><div><h2>{showRecent ? "Недавние комнаты" : "Ваши комнаты"}</h2><p>{showRecent ? "Последние созданные комнаты" : user ? "Все ваши разговоры в одном месте" : "Войдите, чтобы сохранять и создавать комнаты"}</p></div><div className="search-box"><Search size={16}/><input placeholder="Найти комнату..." value={query} onChange={e => setQuery(e.target.value)}/></div></div>
              {error && <div className="auth-error" role="alert">{error}</div>}
              {loading ? <div className="empty-state">Загружаем ваши комнаты…</div> : !user ? <div className="empty-state">Войдите в аккаунт или зарегистрируйтесь, чтобы начать.</div> : <div className="room-list">{visibleRooms.map(room => <button className="room-card" key={room.id} onClick={() => router.push("/room/" + room.invite_code)}><span className="room-symbol lavender">{room.title.slice(0,2).toUpperCase()}</span><span className="room-info"><b>{room.title}</b><small>{new Date(room.created_at).toLocaleDateString("ru-RU")} · до {room.max_participants} участников</small></span><span className="room-members"><Users size={15}/>{room.people}</span><span className="room-open">Открыть <span>→</span></span></button>)}{visibleRooms.length===0&&<div className="empty-state">Комнат пока нет. Создайте первую.</div>}</div>}
          {user && !active && <section className="friends-panel">
            <div className="friends-head"><div><div className="eyebrow">ВАШЕ ОКРУЖЕНИЕ</div><h2>Друзья</h2><p>Добавляйте людей по нику или почте и заходите в их комнаты.</p></div><span className="friends-total">{social.friends.length} друзей</span></div>
            <div className="friend-add-row"><input aria-label="Никнейм или почта" placeholder="Введите никнейм или почту" value={friendIdentifier} onChange={e=>setFriendIdentifier(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")void sendFriendRequest()}}/><button className="primary-button" disabled={!friendIdentifier.trim()||friendBusy} onClick={()=>void sendFriendRequest()}>{friendBusy?"Отправляем…":"Добавить друга"}</button></div>
            {friendMessage && <div className="friend-feedback">{friendMessage}</div>}
            {social.incoming.length>0 && <div className="friend-subsection"><b>Входящие заявки</b>{social.incoming.map(item=><div className="friend-row" key={item.id}><span className="avatar">{(item.username||item.display_name).slice(0,1).toUpperCase()}</span><span className="friend-name"><b>{item.username||item.display_name}</b><small>{item.email}</small></span><button className="friend-accept" onClick={()=>void answerFriendRequest(item.id,"accept")}>Принять</button><button className="friend-decline" onClick={()=>void answerFriendRequest(item.id,"decline")}>Отклонить</button></div>)}</div>}
            {social.outgoing.length>0 && <div className="friend-subsection"><b>Отправленные заявки</b>{social.outgoing.map(item=><div className="friend-row" key={item.id}><span className="avatar">{(item.username||item.display_name).slice(0,1).toUpperCase()}</span><span className="friend-name"><b>{item.username||item.display_name}</b><small>Ожидает подтверждения</small></span></div>)}</div>}
            {social.friends.length>0 && <div className="friend-chips">{social.friends.map(item=><span className="friend-chip" key={item.id}><span className="friend-online-dot"/>{item.username||item.display_name}</span>)}</div>}
            {social.rooms.length>0 && <div className="friend-subsection"><b>Комнаты друзей</b><div className="room-list">{social.rooms.map(room=><button className="room-card" key={room.id} onClick={()=>router.push("/room/"+room.invite_code)}><span className="room-symbol mint">{room.title.slice(0,2).toUpperCase()}</span><span className="room-info"><b>{room.title}</b><small>{room.host_name} · до {room.max_participants} участников</small></span><span className="room-members"><Users size={15}/>{room.people}</span><span className="room-open">Войти <span>→</span></span></button>)}</div></div>}
            {social.friends.length===0&&social.incoming.length===0&&social.outgoing.length===0&&<div className="friends-empty">Пока нет друзей. Отправьте первую заявку по никнейму или почте.</div>}
          </section>}
            </>
          )}
        </div>
      </section>

      <nav className="mobile-nav" aria-label="Основная навигация">
        <button className={!showRecent ? "mobile-nav-item selected" : "mobile-nav-item"} onClick={() => {setActive(null);setShowRecent(false)}}><LayoutGrid size={19}/><span>Комнаты</span></button>
        <button className={showRecent ? "mobile-nav-item selected" : "mobile-nav-item"} onClick={() => {setActive(null);setShowRecent(true)}}><Waves size={19}/><span>Недавние</span></button>
        <button className="mobile-nav-item mobile-create" onClick={() => user ? setShowCreate(true) : router.push("/login")}><Plus size={21}/><span>Создать</span></button>
        <div className="mobile-profile-wrap">
          {showProfile && <div className="profile-menu mobile-profile-menu">{user ? <><Link href="/settings" onClick={()=>setShowProfile(false)}><Settings2 size={15}/>Настройки</Link><button onClick={signOut}><LogOut size={15}/>Выйти</button></> : <><Link href="/login" onClick={()=>setShowProfile(false)}><LogOut size={15}/>Войти</Link><Link href="/register" onClick={()=>setShowProfile(false)}><Plus size={15}/>Создать аккаунт</Link></>}</div>}
          <button className={showProfile ? "mobile-nav-item selected" : "mobile-nav-item"} onClick={() => setShowProfile(v=>!v)}><span className="mobile-account-avatar">{user ? (user.username || user.display_name || user.email).slice(0,1).toUpperCase() : <UserRound size={18}/>}</span><span>Аккаунт</span></button>
        </div>
      </nav>
      {showCreate && <div className="modal-backdrop" onMouseDown={e => {if (e.target === e.currentTarget) setShowCreate(false)}}><div className="modal"><button className="modal-close" onClick={() => setShowCreate(false)}><X size={19}/></button><div className="modal-icon"><AudioLines size={22}/></div><h2>Создать комнату</h2><p>Придумайте название. Ссылку-приглашение можно будет отправить друзьям.</p><label htmlFor="room-name">Название комнаты</label><input id="room-name" autoFocus maxLength={80} placeholder="Например, Вечер с друзьями" value={roomName} onChange={e => setRoomName(e.target.value)} onKeyDown={e => {if(e.key==="Enter") void createRoom()}}/><button className="primary-button modal-submit" disabled={!roomName.trim()} onClick={() => void createRoom()}>Создать комнату <span>→</span></button></div></div>}
    </main>
  );
}
