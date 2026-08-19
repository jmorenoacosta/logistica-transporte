import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Barlow_Condensed, IBM_Plex_Mono, Instrument_Sans } from "next/font/google";
import "./globals.css";

const display = Barlow_Condensed({
  weight: ["500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const body = Instrument_Sans({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});

const mono = IBM_Plex_Mono({
  weight: ["400", "500", "600"],
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "RUMBO · Despacho inteligente de recolecciones",
  description:
    "Escribe una frase y la IA genera el cronograma completo de recolección: ruta, vehículo, operador, horarios y costos.",
  icons: {
    icon:
      "data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2024%2024'%3E%3Crect%20width='24'%20height='24'%20rx='5'%20fill='%23FF7A1F'/%3E%3Cpath%20d='M6.5%2017.5C11%2017.5%2013%206.5%2017.5%206.5'%20stroke='%23071019'%20stroke-width='2'%20fill='none'%20stroke-linecap='round'/%3E%3Ccircle%20cx='6.5'%20cy='17.5'%20r='2'%20fill='%23071019'/%3E%3Ccircle%20cx='17.5'%20cy='6.5'%20r='2'%20fill='%23071019'/%3E%3C/svg%3E",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
