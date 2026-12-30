import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Oriant Calls",
  description: "Голосовые комнаты и разговоры по ссылке.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ru"><head><script dangerouslySetInnerHTML={{__html: `try { if (localStorage.getItem("oriant-calls-theme") === "dark") document.documentElement.classList.add("dark"); } catch {}`}} /></head><body>{children}</body></html>;
}