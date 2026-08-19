import { Dashboard } from "@/components/Dashboard";
import { Clock } from "@/components/Clock";
import { ProfileSwitch, SessionChip } from "@/components/ProfileSwitch";
import { IconRoute } from "@/components/icons";
import { requireAdmin } from "@/lib/auth";

export default async function Page() {
  // Protección server-side: sin sesión admin esta pantalla jamás se sirve.
  const user = await requireAdmin();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-ink-600 bg-ink-900/96 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <a href="#" className="flex items-center gap-2.5 sm:gap-3">
            <span className="flex size-9 items-center justify-center rounded-md bg-safety-500 text-xl text-white sm:size-10 sm:text-2xl">
              <IconRoute strokeWidth={2} />
            </span>
            <span className="leading-none">
              <span className="block font-display text-2xl font-semibold tracking-[0.04em] text-fog-100 sm:text-3xl">Rumbo</span>
              <span className="mt-0.5 block font-mono text-[9px] tracking-[0.18em] text-fog-500">TORRE DE CONTROL</span>
            </span>
          </a>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden items-center gap-2 rounded-md border border-go-600/40 bg-go-600/10 px-2.5 py-1.5 font-mono text-[9px] font-medium tracking-[0.12em] text-go-400 xl:flex">
              <span className="inline-block size-1.5 rounded-full bg-go-400" /> SERVICIO OPERATIVO
            </span>
            <ProfileSwitch role="admin" />
            <SessionChip user={user} />
            <div className="hidden md:block">
              <Clock />
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1">
        <Dashboard />
      </div>
    </div>
  );
}
