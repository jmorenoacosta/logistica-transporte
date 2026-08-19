import type { Metadata } from "next";
import { SettingsPanel } from "@/components/SettingsPanel";
import { ProfileSwitch, SessionChip } from "@/components/ProfileSwitch";
import { Clock } from "@/components/Clock";
import { IconRoute } from "@/components/icons";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = {
  title: "RUMBO · Configuración del sistema",
};

export default async function ConfiguracionPage() {
  // Solo administradores: la configuración del motor y los accesos es de la torre.
  const user = await requireAdmin();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-ink-600 bg-ink-900/96 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <a href="/" className="flex items-center gap-2.5 sm:gap-3">
            <span className="flex size-9 items-center justify-center rounded-md bg-safety-500 text-xl text-white sm:size-10 sm:text-2xl">
              <IconRoute strokeWidth={2} />
            </span>
            <span className="leading-none">
              <span className="block font-display text-2xl font-semibold tracking-[0.04em] text-fog-100 sm:text-3xl">Rumbo</span>
              <span className="mt-0.5 block font-mono text-[9px] tracking-[0.18em] text-fog-500">CONFIGURACIÓN DEL SISTEMA</span>
            </span>
          </a>

          <div className="flex items-center gap-3">
            <SessionChip user={user} />
            <ProfileSwitch role="admin" />
            <div className="hidden sm:block">
              <Clock />
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1">
        <SettingsPanel />
      </div>

      <footer className="border-t border-ink-600">
        <div className="hazard h-1.5" />
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 sm:px-6">
          <span className="font-mono text-[10.5px] tracking-[0.16em] text-fog-500">
            RUMBO · LOS CAMBIOS DE PARÁMETROS APLICAN A CRONOGRAMAS NUEVOS
          </span>
          <span className="font-mono text-[10.5px] tracking-[0.16em] text-fog-500">
            SESIONES CON EXPIRACIÓN · 12 H · <span className="text-go-400">AUDITORÍA ACTIVA</span>
          </span>
        </div>
      </footer>
    </div>
  );
}
