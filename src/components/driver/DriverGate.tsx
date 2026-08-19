"use client";

import type { DriverDTO } from "@/lib/types";
import { Reveal } from "@/components/Reveal";
import { IconArrow, IconRoute, IconScan, IconTruck } from "@/components/icons";

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function DriverGate({ drivers, onPick }: { drivers: DriverDTO[] | null; onPick: (name: string) => void }) {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:py-14">
      <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr]">
        {/* intro */}
        <Reveal>
          <div className="mono-label">Acceso de operadores</div>
          <h1 className="mt-3 font-display text-6xl font-bold uppercase leading-[0.92] tracking-tight text-fog-100 sm:text-7xl">
            ¿Quién
            <br />
            conduce
            <br />
            <span className="text-safety-500">hoy?</span>
          </h1>
          <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-fog-400">
            Selecciona tu nombre para abrir tu bitácora de ruta: la torre carga automáticamente tus recolecciones
            asignadas, el cronograma y el radar de navegación.
          </p>

          <ol className="mt-8 grid gap-3">
            {[
              { icon: IconScan, t: "Identifícate", d: "Elige tu perfil de operador." },
              { icon: IconRoute, t: "Revisa tu ruta", d: "Origen, destino, carga y horarios del día." },
              { icon: IconTruck, t: "Marca cada etapa", d: "La torre ve tu avance en tiempo real." },
            ].map((s, i) => {
              const Icon = s.icon;
              return (
                <li key={s.t} className="panel-inset flex items-center gap-4 px-4 py-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-safety-500/12 text-lg text-safety-400">
                    <Icon />
                  </span>
                  <div>
                    <div className="font-display text-lg font-semibold uppercase leading-none tracking-wide text-fog-100">
                      <span className="mr-1.5 font-mono text-[11px] text-fog-500">{i + 1}.</span>
                      {s.t}
                    </div>
                    <div className="mt-1 text-[12.5px] text-fog-500">{s.d}</div>
                  </div>
                </li>
              );
            })}
          </ol>

          <p className="mt-8 font-mono text-[10px] tracking-[0.18em] text-fog-500">
            ¿SIN ACCESO? REPORTE A TORRE · CANAL 4 · 55 0184 2200
          </p>
        </Reveal>

        {/* roster */}
        <Reveal delay={120}>
          <div className="mb-3 flex items-center justify-between">
            <span className="mono-label">Plantilla de operadores · {drivers?.length ?? "…"} registrados</span>
            <span className="flex items-center gap-1.5 font-mono text-[10px] tracking-[0.18em] text-go-400">
              <span className="dot-live inline-block size-1.5 rounded-full bg-go-400" /> TURNOS ACTIVOS
            </span>
          </div>

          {drivers === null ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="panel h-28 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {drivers.map((d) => (
                <button
                  key={d.driver}
                  onClick={() => onPick(d.driver)}
                  className="panel btn-press group p-4 text-left hover:border-safety-600/70"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex size-12 items-center justify-center rounded-lg bg-ink-700 font-display text-xl font-bold text-fog-100 transition-colors duration-200 group-hover:bg-safety-500 group-hover:text-ink-950">
                      {initials(d.driver)}
                    </span>
                    <IconArrow className="mt-1 text-fog-500 transition-transform duration-200 group-hover:translate-x-1 group-hover:text-safety-400" />
                  </div>
                  <div className="mt-3 font-display text-xl font-bold uppercase leading-none tracking-wide text-fog-100">
                    {d.driver}
                  </div>
                  <div className="mt-1.5 truncate font-mono text-[10.5px] tracking-wide text-fog-500">
                    {d.vehicle} · {d.plate}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {d.activas > 0 ? (
                      <span className="rounded-sm border border-safety-600/50 bg-safety-500/10 px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-[0.14em] text-safety-400">
                        {d.activas} {d.activas === 1 ? "RUTA ACTIVA" : "RUTAS ACTIVAS"}
                      </span>
                    ) : d.total > 0 ? (
                      <span className="rounded-sm border border-go-600/50 bg-go-600/10 px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-[0.14em] text-go-400">
                        AL DÍA
                      </span>
                    ) : (
                      <span className="rounded-sm border border-ink-500 px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-[0.14em] text-fog-500">
                        SIN ÓRDENES HOY
                      </span>
                    )}
                    {d.total > 0 && (
                      <span className="font-mono text-[9.5px] tracking-[0.14em] text-fog-500">{d.total} TOTALES</span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </Reveal>
      </div>
    </main>
  );
}
