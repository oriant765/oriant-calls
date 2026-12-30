"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AudioLines, ArrowLeft, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";

export default function RegisterPage() {
  const router = useRouter();
  const [email,setEmail]=useState("");
  const [username,setUsername]=useState("");
  const [password,setPassword]=useState("");
  const [repeat,setRepeat]=useState("");
  const [show,setShow]=useState(false);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (password.length < 10) { setError("Пароль должен содержать минимум 10 символов."); return; }
    if (password !== repeat) { setError("Пароли не совпадают."); return; }
    setLoading(true);
    try {
      const response = await fetch("/api/auth/register", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({email,password,username}) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось создать аккаунт.");
      router.replace("/"); router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Ошибка соединения."); }
    finally { setLoading(false); }
  }

  return <main className="auth-page"><Link href="/" className="auth-back"><ArrowLeft size={16}/> На главную</Link><section className="auth-card"><Link href="/" className="brand auth-brand"><span className="brand-mark"><AudioLines size={21}/></span><span>oriant<span className="brand-light">calls</span></span></Link><h1>Создайте аккаунт.</h1><p className="auth-sub">Пара полей, и вы сможете начать разговор.</p><form onSubmit={submit}><label htmlFor="username">Никнейм</label><div className="auth-input"><input id="username" autoComplete="username" placeholder="Например, Oriant_765" value={username} onChange={e=>setUsername(e.target.value.replace(/[^A-Za-z0-9_]/g, ""))} minLength={3} maxLength={24} required/></div><small className="auth-hint">3–24 символа: латинские буквы, цифры и нижнее подчёркивание. Ник уникален.</small><label htmlFor="email">Электронная почта</label><div className="auth-input"><Mail size={17}/><input id="email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={e=>setEmail(e.target.value)} required/></div><label htmlFor="password">Пароль</label><div className="auth-input"><LockKeyhole size={17}/><input id="password" type={show?"text":"password"} autoComplete="new-password" placeholder="Минимум 10 символов" value={password} onChange={e=>setPassword(e.target.value)} minLength={10} required/><button type="button" onClick={()=>setShow(!show)} aria-label="Показать пароль">{show?<EyeOff size={17}/>:<Eye size={17}/>}</button></div><label htmlFor="repeat">Повторите пароль</label><div className="auth-input"><LockKeyhole size={17}/><input id="repeat" type={show?"text":"password"} autoComplete="new-password" placeholder="Введите пароль ещё раз" value={repeat} onChange={e=>setRepeat(e.target.value)} required/></div>{error&&<div className="auth-error" role="alert">{error}</div>}<button className="primary-button auth-submit" type="submit" disabled={loading||!email||username.length<3||!password||password!==repeat}>{loading?"Создаём аккаунт…":"Создать аккаунт"} <span>→</span></button></form><p className="auth-switch">Уже есть аккаунт? <Link href="/login">Войти</Link></p><div className="auth-security">Без подтверждения почты и одноразовых кодов.</div></section><div className="auth-footer">Oriant Calls · Пространство для разговоров</div></main>;
}
