"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AudioLines, ArrowLeft, LogOut, Moon, Settings2, Sun, UserRound } from "lucide-react";

type User = { id: string; email: string; display_name: string };

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [darkMode, setDarkMode] = useState(false);

  useEffect(() => {
    setDarkMode(document.documentElement.classList.contains("dark"));
  }, []);

  function toggleTheme() {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem("oriant-calls-theme", next ? "dark" : "light"); } catch {}
  }

  useEffect(() => {
    let alive = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(response => response.json())
      .then(data => {
        if (!alive) return;
        if (!data.user) router.replace("/login");
        else setUser(data.user);
      })
      .catch(() => { if (alive) router.replace("/login"); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [router]);

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <main className="auth-page">
      <Link href="/" className="auth-back"><ArrowLeft size={15}/> Вернуться к комнатам</Link>
      <section className="auth-card">
        <Link className="brand auth-brand" href="/"><span className="brand-mark"><AudioLines size={21}/></span><span>oriant<span className="brand-light">calls</span></span></Link>
        <div className="modal-icon"><Settings2 size={22}/></div>
        <h1>Настройки</h1>
        <p className="auth-sub">Параметры вашего аккаунта.</p>
        {loading ? <p className="auth-sub">Загружаем данные…</p> : user ? (
          <div style={{display:"grid",gap:14}}>
            <div className="settings-account-row" style={{display:"flex",alignItems:"center",gap:12,padding:"14px",border:"1px solid #ececf2",borderRadius:10}}>
              <span className="avatar"><UserRound size={17}/></span>
              <span style={{display:"grid",gap:4,minWidth:0}}>
                <b style={{fontSize:13}}>{user.display_name || "Пользователь"}</b>
                <small style={{fontSize:11,color:"#9296a2",overflowWrap:"anywhere"}}>{user.email}</small>
              </span>
            </div>
            <div className="settings-theme-row" style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,padding:"14px",border:"1px solid #ececf2",borderRadius:10}}><span style={{display:"flex",alignItems:"center",gap:10,fontSize:13,fontWeight:600}}>{darkMode ? <Moon size={18}/> : <Sun size={18}/>} Тёмная тема</span><button type="button" className={darkMode ? "primary-button" : "secondary-button"} style={{height:36,padding:"0 13px"}} onClick={toggleTheme}>{darkMode ? "Включена" : "Выключена"}</button></div>
            <button className="secondary-button" style={{width:"100%"}} onClick={signOut}><LogOut size={16}/> Выйти из аккаунта</button>
          </div>
        ) : <p className="auth-sub">Перенаправляем на вход…</p>}
      </section>
    </main>
  );
}
