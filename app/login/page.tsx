"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AudioLines, ArrowLeft, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [show,setShow]=useState(false);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setLoading(true);
    try {
      const response = await fetch("/api/auth/login", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({email,password}) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось выполнить вход.");
      router.replace("/"); router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Ошибка соединения."); }
    finally { setLoading(false); }
  }

  return <main className="auth-page"><Link href="/" className="auth-back"><ArrowLeft size={16}/> На главную</Link><section className="auth-card"><Link href="/" className="brand auth-brand"><span className="brand-mark"><AudioLines size={21}/></span><span>oriant<span className="brand-light">calls</span></span></Link><h1>С возвращением.</h1><p className="auth-sub">Войдите, чтобы продолжить общение.</p><form onSubmit={submit}><label htmlFor="email">Электронная почта</label><div className="auth-input"><Mail size={17}/><input id="email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={e=>setEmail(e.target.value)} required/></div><label htmlFor="password">Пароль</label><div className="auth-input"><LockKeyhole size={17}/><input id="password" type={show?"text":"password"} autoComplete="current-password" placeholder="Введите пароль" value={password} onChange={e=>setPassword(e.target.value)} required/><button type="button" onClick={()=>setShow(!show)} aria-label="Показать пароль">{show?<EyeOff size={17}/>:<Eye size={17}/>}</button></div>{error&&<div className="auth-error" role="alert">{error}</div>}<button className="primary-button auth-submit" type="submit" disabled={loading}>{loading?"Входим…":"Войти"} <span>→</span></button></form><p className="auth-switch">Ещё нет аккаунта? <Link href="/register">Создать аккаунт</Link></p><div className="auth-security">Пароль хранится в защищённом виде. Подтверждение почты не требуется.</div></section><div className="auth-footer">Oriant Calls · Пространство для разговоров</div></main>;
}
