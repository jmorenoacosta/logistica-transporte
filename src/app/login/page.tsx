import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";
import { IconRoute } from "@/components/icons";

export const metadata: Metadata = {
  title: "RUMBO · Acceso a la torre",
};

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) redirect(user.role === "admin" ? "/" : "/conductor");

  return (
    <div className="flex min-h-screen flex-col">
      <div className="hazard h-1.5" />

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_440px] lg:gap-12 lg:py-12">
        {/* panel de marca */}
        <div className="relative">
          <svg
            className="pointer-events-none absolute -right-6 -top-16 hidden h-64 w-64 text-ink-500 lg:block"
            viewBox="0 0 200 200"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="100" cy="100" r="88" stroke="currentColor" strokeWidth="1" strokeDasharray="3 7" />
            <circle cx="100" cy="100" r="58" stroke="currentColor" strokeWidth="1" strokeDasharray="3 7" />
            <circle cx="100" cy="100" r="28" stroke="currentColor" strokeWidth="1" />
            <path d="M100 100 L168 48" stroke="#ff7a1f" strokeWidth="1.5" className="routedash" />
            <circle cx="168" cy="48" r="4" fill="#ff7a1f" />
          </svg>

          <div className="flex items-center gap-3">
            <span className="flex size-12 items-center justify-center rounded-md bg-safety-500 text-3xl text-ink-950">
              <IconRoute strokeWidth={2} />
            </span>
            <span className="leading-none">
              <span className="block font-display text-4xl font-bold uppercase tracking-[0.04em] text-fog-100">
                Rumbo<span className="text-safety-500">.</span>
              </span>
              <span className="mt-1 block font-mono text-[10px] tracking-[0.28em] text-fog-500">
                DESPACHO INTELIGENTE DE RECOLECCIONES
              </span>
            </span>
          </div>

          <h1 className="mt-8 font-display text-6xl font-bold uppercase leading-[0.9] tracking-tight text-fog-100 sm:text-8xl">
            Acceso
            <br />
            a la
            <br />
            <span className="text-safety-500">torre.</span>
          </h1>

          <p className="mt-6 max-w-md text-[15px] leading-relaxed text-fog-400">
            Perímetro restringido. La torre de control planifica con IA, configura el motor y supervisa la red; los
            operadores acceden únicamente a su ruta asignada. Cada sesión expira en 12 horas.
          </p>

          <div className="hazard mt-8 h-1.5 w-40" />

          <ul className="mt-6 grid max-w-md gap-2 font-mono text-[11px] tracking-[0.14em] text-fog-500">
            <li className="flex items-center gap-2.5">
              <span className="dot-live inline-block size-1.5 rounded-full bg-go-400" /> MOTOR IA · EN LÍNEA
            </li>
            <li className="flex items-center gap-2.5">
              <span className="inline-block size-1.5 rounded-full bg-cyanx-400" /> RED NACIONAL · 24 PLAZAS CUBIERTAS
            </li>
            <li className="flex items-center gap-2.5">
              <span className="inline-block size-1.5 rotate-45 bg-safety-500" /> ROLES: ADMINISTRADOR / CONDUCTOR
            </li>
          </ul>
        </div>

        <LoginForm />
      </main>

      <footer className="border-t border-ink-600">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 sm:px-6">
          <span className="font-mono text-[10px] tracking-[0.16em] text-fog-500">
            RUMBO · SEGURIDAD DE PERÍMETRO · TODO ACCESO QUEDA REGISTRADO EN BITÁCORA
          </span>
          <span className="font-mono text-[10px] tracking-[0.16em] text-fog-500">CANAL 4 · 55 0184 2200</span>
        </div>
      </footer>
    </div>
  );
}
