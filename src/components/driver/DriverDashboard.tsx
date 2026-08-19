"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ShipmentDTO } from "@/lib/types";
import { fmtDateTime, fmtDur, fmtNum } from "@/lib/format";
import { RouteMap } from "@/components/RouteMap";
import { Timeline } from "@/components/Timeline";
import { Reveal } from "@/components/Reveal";
import {
  IconArrow,
  IconBox,
  IconCheck,
  IconLock,
  IconPin,
  IconRoute,
  IconSnow,
  IconTruck,
  IconZap,
} from "@/components/icons";

const STATUS_META: Record<string, { label: string; cls: string; dot: string }> = {
  programado: { label: "PROGRAMADO", cls: "border-amberx-400/40 bg-amberx-400/10 text-amberx-400", dot: "bg-amberx-400" },
  en_ruta: { label: "EN RUTA", cls: "border-cyanx-400/40 bg-cyanx-400/10 text-cyanx-400", dot: "bg-cyanx-400" },
  completado: { label: "ENTREGADO", cls: "border-go-600/50 bg-go-600/10 text-go-400", dot: "bg-go-400" },
};

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

function instructions(s: ShipmentDTO): string {
  if (s.refrigerated) return "Cadena de frío: mantén 2–8 °C y registra temperatura en cada parada.";
  if (s.priority === "urgente") return "Ventana crítica: confirma tu llegada al CDA 30 min antes por radio.";
  return "Confirma llegada al punto de carga por radio · canal 4 de la torre.";
}

export function DriverDashboard({
  driverName,
  onLogout,
  canSwitch = true,
}: {
  driverName: string;
  onLogout: () => void;
  canSwitch?: boolean;
}) {
  const [shipments, setShipments] = useState<ShipmentDTO[] | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/shipments");
      const data = await res.json();
      setShipments((data.shipments as ShipmentDTO[]).filter((s) => s.driver === driverName));
    } catch {
      setShipments([]);
    }
  }, [driverName]);

  useEffect(() => {
    load();
  }, [load]);

  const sorted = useMemo(() => {
    if (!shipments) return null;
    const rank = (s: ShipmentDTO) => (s.status === "en_ruta" ? 0 : s.status === "programado" ? 1 : 2);
    return [...shipments].sort(
      (a, b) => rank(a) - rank(b) || +new Date(a.pickupAt) - +new Date(b.pickupAt),
    );
  }, [shipments]);

  const focused =
    sorted?.find((s) => s.id === focusedId) ?? sorted?.find((s) => s.status !== "completado") ?? sorted?.[0] ?? null;
  const nextStep = focused?.steps.find((st) => st.status !== "completado") ?? null;
  const doneSteps = focused ? focused.steps.filter((st) => st.status === "completado").length : 0;

  const stats = useMemo(() => {
    const list = sorted ?? [];
    return {
      activas: list.filter((s) => s.status !== "completado").length,
      etapas: list.reduce((acc, s) => acc + s.steps.filter((st) => st.status === "completado").length, 0),
      km: list.filter((s) => s.status !== "completado").reduce((acc, s) => acc + s.distanceKm, 0),
      carga: list.filter((s) => s.status !== "completado").reduce((acc, s) => acc + s.quantity, 0),
    };
  }, [sorted]);

  async function advance() {
    if (!focused || !nextStep || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/shipments/${focused.id}`, { method: "PATCH" });
      const data = await res.json();
      if (res.ok) {
        setShipments((prev) => (prev ? prev.map((s) => (s.id === data.shipment.id ? (data.shipment as ShipmentDTO) : s)) : prev));
      }
    } finally {
      setBusy(false);
    }
  }

  const focusedMeta = focused ? STATUS_META[focused.status] ?? STATUS_META.programado : null;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-20 pt-8 sm:px-6">
      {/* saludo */}
      <Reveal>
        <div className="panel flex flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-4">
            <span className="flex size-14 items-center justify-center rounded-lg bg-safety-500 font-display text-2xl font-bold text-ink-950">
              {initials(driverName)}
            </span>
            <div>
              <div className="mono-label">Operador en turno</div>
              <h1 className="font-display text-3xl font-bold uppercase leading-none tracking-wide text-fog-100">
                {driverName}
              </h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[10.5px] tracking-wider text-fog-500">
                <span className="flex items-center gap-1 text-fog-400">
                  <IconTruck /> {focused?.vehicle ?? "Unidad por asignar"}
                </span>
                <span className="rounded-sm border border-ink-500 bg-ink-850 px-1.5 py-0.5">{focused?.plate ?? "—"}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-2 rounded-md border border-go-600/40 bg-go-600/10 px-3 py-1.5 font-mono text-[10px] font-semibold tracking-[0.18em] text-go-400 md:flex">
              <span className="dot-live inline-block size-1.5 rounded-full bg-go-400" /> EN SERVICIO
            </span>
            {canSwitch ? (
              <button
                onClick={onLogout}
                className="btn-press rounded-md border border-ink-500 px-4 py-2 font-mono text-[10.5px] font-semibold tracking-[0.14em] text-fog-400 hover:border-safety-600 hover:text-safety-400"
              >
                CAMBIAR DE CONDUCTOR
              </button>
            ) : (
              <span className="hidden items-center gap-1.5 font-mono text-[9.5px] tracking-[0.16em] text-fog-500 md:flex">
                <IconLock /> SESIÓN VINCULADA A TU PERFIL
              </span>
            )}
          </div>
        </div>
      </Reveal>

      {/* métricas del turno */}
      <Reveal delay={70}>
        <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {[
            { k: "Rutas por completar", v: sorted ? String(stats.activas) : "—", icon: IconRoute, hot: true },
            { k: "Etapas marcadas", v: sorted ? String(stats.etapas) : "—", icon: IconCheck, hot: false },
            { k: "Km pendientes", v: sorted ? fmtNum(stats.km) : "—", icon: IconPin, hot: false },
            { k: "Unidades de carga", v: sorted ? fmtNum(stats.carga) : "—", icon: IconBox, hot: false },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <div key={m.k} className="panel flex items-center gap-3 px-4 py-3">
                <span
                  className={`flex size-9 shrink-0 items-center justify-center rounded-md border text-base ${
                    m.hot ? "border-safety-600/50 bg-safety-500/10 text-safety-400" : "border-ink-500 bg-ink-850 text-fog-400"
                  }`}
                >
                  <Icon />
                </span>
                <div className="min-w-0">
                  <div className="mono-label">{m.k}</div>
                  <div className="font-display text-2xl font-bold leading-none tracking-wide text-fog-100">{m.v}</div>
                </div>
              </div>
            );
          })}
        </div>
      </Reveal>

      {sorted === null ? (
        <div className="panel mt-5 h-72 animate-pulse" />
      ) : sorted.length === 0 ? (
        <Reveal delay={120}>
          <div className="panel mt-5 flex flex-col items-center gap-3 border-dashed px-6 py-16 text-center">
            <IconTruck className="text-4xl text-ink-500" />
            <p className="font-display text-2xl font-semibold uppercase tracking-wide text-fog-400">Sin órdenes asignadas</p>
            <p className="max-w-sm text-sm text-fog-500">
              La torre todavía no te asigna recolecciones, {driverName.split(" ")[0]}. Mantente en canal 4: cuando se
              planifique una orden con tu nombre aparecerá aquí al instante.
            </p>
          </div>
        </Reveal>
      ) : (
        <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_330px]">
          {/* ruta en foco */}
          <Reveal delay={120}>
            {focused && (
              <div className="panel overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-600 bg-ink-850/60 px-5 py-4">
                  <div>
                    <div className="mono-label">Ruta asignada · siguiente maniobra</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-sm font-bold tracking-wider text-safety-400">{focused.code}</span>
                      <span className={`rounded-sm border px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-[0.14em] ${focusedMeta!.cls}`}>
                        {focusedMeta!.label}
                      </span>
                      {focused.priority === "urgente" && (
                        <span className="flex items-center gap-1 font-mono text-[9.5px] font-semibold tracking-[0.14em] text-alarm-400">
                          <IconZap /> URGENTE
                        </span>
                      )}
                      <span className="font-mono text-[10px] text-fog-500">
                        {doneSteps}/{focused.steps.length} ETAPAS
                      </span>
                    </div>
                  </div>

                  {nextStep ? (
                    <button
                      onClick={advance}
                      disabled={busy}
                      className="btn-press flex w-full items-center justify-center gap-3 rounded-md bg-go-400 px-5 py-3.5 text-left text-ink-950 disabled:opacity-60 sm:w-auto"
                    >
                      {busy ? (
                        <span className="size-4 animate-spin rounded-full border-2 border-ink-950/30 border-t-ink-950" />
                      ) : (
                        <IconCheck strokeWidth={2.6} className="text-lg" />
                      )}
                      <span className="leading-tight">
                        <span className="block font-mono text-[9px] font-bold tracking-[0.2em] opacity-70">MARCAR COMPLETADA</span>
                        <span className="block font-display text-lg font-bold uppercase tracking-wide">
                          {busy ? "Registrando…" : nextStep.title}
                        </span>
                      </span>
                    </button>
                  ) : (
                    <span className="flex items-center gap-2 rounded-md border border-go-600/50 bg-go-600/15 px-4 py-3 font-display text-lg font-bold uppercase tracking-wide text-go-400">
                      <IconCheck strokeWidth={2.4} /> Orden entregada
                    </span>
                  )}
                </div>

                {/* progreso del cronograma */}
                <div className="h-1.5 w-full bg-ink-700">
                  <div
                    className="h-full bg-gradient-to-r from-safety-600 to-go-400 transition-all duration-700"
                    style={{ width: `${(doneSteps / focused.steps.length) * 100}%` }}
                  />
                </div>

                <div className="grid gap-4 px-5 py-5 xl:grid-cols-[1.15fr_0.85fr]">
                  <RouteMap s={focused} />
                  <div className="grid content-start gap-2.5">
                    {[
                      { k: "Recolección", v: fmtDateTime(focused.pickupAt) },
                      { k: "Entrega estimada", v: fmtDateTime(focused.deliveryAt) },
                      { k: "Distancia", v: `${focused.distanceKm} km · ${fmtDur(focused.transitMin)} de tránsito` },
                      { k: "Carga", v: `${focused.quantity} ${focused.unit} · ${focused.cargoLabel}` },
                    ].map((r) => (
                      <div key={r.k} className="panel-inset flex items-baseline justify-between gap-3 px-3.5 py-2.5">
                        <span className="mono-label shrink-0">{r.k}</span>
                        <span className="text-right text-[13px] font-semibold text-fog-100">{r.v}</span>
                      </div>
                    ))}
                    <div
                      className={`panel-inset flex items-start gap-2.5 px-3.5 py-3 ${
                        focused.refrigerated ? "border-cyanx-400/40" : "border-safety-600/40"
                      }`}
                    >
                      {focused.refrigerated ? (
                        <IconSnow className="mt-0.5 shrink-0 text-cyanx-400" />
                      ) : (
                        <IconZap className="mt-0.5 shrink-0 text-safety-400" />
                      )}
                      <div>
                        <div className="mono-label">Instrucciones de la torre</div>
                        <p className="mt-1 text-[12.5px] leading-snug text-fog-200">{instructions(focused)}</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="border-t border-ink-600 px-5 py-5">
                  <h3 className="mb-4 flex items-center gap-2 font-display text-xl font-bold uppercase tracking-wide text-fog-100">
                    <IconRoute className="text-safety-500" /> Tu cronograma
                  </h3>
                  <Timeline steps={focused.steps} />
                </div>
              </div>
            )}
          </Reveal>

          {/* cola de órdenes + soporte */}
          <div className="grid gap-5 lg:sticky lg:top-24">
            <Reveal delay={200}>
              <div className="panel overflow-hidden">
                <div className="flex items-center justify-between border-b border-ink-600 bg-ink-850/60 px-4 py-3">
                  <span className="font-display text-lg font-bold uppercase tracking-wide text-fog-100">Mis órdenes</span>
                  <span className="font-mono text-[10px] tracking-[0.16em] text-fog-500">{sorted.length} TOTALES</span>
                </div>
                <ul className="max-h-[380px] overflow-y-auto">
                  {sorted.map((s) => {
                    const meta = STATUS_META[s.status] ?? STATUS_META.programado;
                    const active = focused?.id === s.id;
                    return (
                      <li key={s.id}>
                        <button
                          onClick={() => setFocusedId(s.id)}
                          className={`block w-full border-l-2 px-4 py-3 text-left transition-colors ${
                            active
                              ? "border-safety-500 bg-safety-500/8 hover:bg-safety-500/12"
                              : "border-transparent hover:bg-ink-850/80"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className={`font-mono text-[11px] font-bold tracking-wider ${active ? "text-safety-400" : "text-fog-200"}`}>
                              {s.code}
                            </span>
                            <span className={`flex items-center gap-1.5 font-mono text-[9px] font-semibold tracking-[0.14em] ${meta.cls.split(" ").pop()}`}>
                              <span className={`size-1.5 rounded-full ${meta.dot}`} /> {meta.label}
                            </span>
                          </div>
                          <div className="mt-1 truncate text-[13px] font-semibold text-fog-100">
                            {s.origin} <IconArrow className="mx-0.5 inline text-[11px] text-safety-500" /> {s.destination}
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] text-fog-500">
                            {fmtDateTime(s.pickupAt)} h · {s.distanceKm} km · {s.quantity} {s.unit}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </Reveal>

            <Reveal delay={260}>
              <div className="panel px-4 py-4">
                <div className="mono-label">Apoyo en ruta</div>
                <div className="mt-2 flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-md bg-ink-700 text-lg text-safety-400">
                    <IconRoute />
                  </span>
                  <div>
                    <div className="font-display text-lg font-bold uppercase leading-none tracking-wide text-fog-100">
                      Torre Rumbo · Canal 4
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-fog-500">55 0184 2200 · 24/7 · GPS activo</div>
                  </div>
                </div>
                <p className="mt-3 border-t border-dashed border-ink-600 pt-3 text-[12px] leading-snug text-fog-500">
                  Cualquier incidente, desvío o retraso repórtalo de inmediato: la torre reoptimiza tu cronograma y avisa
                  al cliente.
                </p>
              </div>
            </Reveal>
          </div>
        </div>
      )}
    </main>
  );
}
