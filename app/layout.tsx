import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Oriant Calls",
  description: "Голосовые комнаты и разговоры по ссылке.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ru"><body>{children}</body></html>;
}