"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ShipmentDTO, ShipmentItemDTO } from "@/lib/types";
import { fmtNum, fmtTime, hasDelivery } from "@/lib/format";
import {
  buildAgenda,
  defaultDayKey,
  formatDuration,
  gapLabel,
  nextActionable,
  type AgendaDay,
  type AgendaStop,
} from "@/lib/agenda";
import { Timeline } from "@/components/Timeline";
import { STATUS_META, TASK_STATUSES, isOpen, toTaskStatus, type TaskStatus } from "@/lib/status";
import { Reveal } from "@/components/Reveal";
import {
  IconArrow,
  IconBox,
  IconCalendar,
  IconCheck,
  IconClock,
  IconPin,
  IconRoute,
  IconSnow,
  IconSpark,
  IconTruck,
  IconZap,
} from "@/components/icons";

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

/** Dirección con barrio, tal como el conductor la necesita en sitio. */
function fullAddress(address?: string | null, district?: string | null): string {
  if (!address) return "";
  return district ? `${address}, ${district}` : address;
}

/** Resumen corto de la carga: soporta varios productos por tarea. */
function cargoSummary(s: ShipmentDTO): string {
  if (s.items && s.items.length > 1) {
    const total = s.items.reduce((acc, i) => acc + i.quantity, 0);
    return `${s.items.length} MATERIALES · ${fmtNum(total)} BULTOS`;
  }
  const only = s.items?.[0];
  const qty = only ? only.quantity : s.quantity;
  const unit = only ? only.unit : s.unit;
  const label = only ? only.label : s.cargoLabel;
  return `${fmtNum(qty)} ${unit.toUpperCase()} · ${label.toUpperCase()}`;
}

function ItemList({ items }: { items: ShipmentItemDTO[] }) {
  return (
    <ul className="grid gap-1.5">
      {items.map((item, index) => (
        <li
          key={item.id}
          className="flex min-w-0 items-center gap-2.5 rounded-md border border-ink-600 bg-ink-850 px-3 py-2"
        >
          <span className="flex size-6 shrink-0 items-center justify-center rounded bg-ink-750 font-mono text-[10px] text-fog-400">
            {index + 1}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12.5px] font-medium text-fog-100">{item.label}</span>
            {(item.refrigerated || item.heavy) && (
              <span className="mt-0.5 flex items-center gap-1.5 font-mono text-[9px] tracking-[0.08em]">
                {item.refrigerated && <span className="text-cyanx-400">CADENA DE FRÍO</span>}
                {item.heavy && <span className="text-amberx-400">CARGA PESADA</span>}
              </span>
            )}
          </span>
          <span className="shrink-0 font-mono text-[11.5px] font-semibold text-safety-300">
            {fmtNum(item.quantity)} {item.unit}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-md border border-ink-600 bg-ink-850 px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-fog-500">
        {icon}
        <span className="mono-label truncate">{label}</span>
      </div>
      <p className="mt-1 truncate font-display text-xl font-semibold tracking-wide text-fog-100">{value}</p>
    </div>
  );
}

/** Tarjeta de una parada dentro de la jornada. */
function StopCard({
  stop,
  index,
  expanded,
  busy,
  error,
  onToggle,
  onStatus,
}: {
  stop: AgendaStop;
  index: number;
  expanded: boolean;
  busy: boolean;
  error: string | null;
  onToggle: () => void;
  onStatus: (next: TaskStatus) => void;
}) {
  const s = stop.shipment;
  const status = toTaskStatus(s.status);
  const meta = STATUS_META[status];
  const closed = status === "completado" || status === "cancelado";

  return (
    <li>
      <article
        className={`overflow-hidden rounded-md border ${
          closed ? "border-ink-600 bg-ink-900/60" : "border-ink-600 bg-ink-850"
        }`}
      >
        <button
          type="button"
          onClick={onToggle}
          className="flex w-full items-start gap-3 px-3.5 py-3 text-left hover:bg-ink-800/60 sm:px-4"
        >
          <div className="w-12 shrink-0 text-center">
            <p className={`font-display text-lg font-bold leading-none ${closed ? "text-fog-500" : "text-fog-100"}`}>
              {fmtTime(stop.startsAt)}
            </p>
            <p className="mt-1 font-mono text-[9px] tracking-[0.1em] text-fog-500">{index + 1}</p>
          </div>

          <div className="min-w-0 flex-1">
            <p className={`truncate text-[13.5px] font-semibold ${closed ? "text-fog-400" : "text-fog-100"}`}>
              {s.originCompany ?? s.origin}
            </p>
            {s.originAddress && (
              <p className="mt-0.5 truncate text-[11.5px] text-fog-500">
                {s.originAddress}
                {s.originDistrict && <span className="text-safety-300">{`, ${s.originDistrict}`}</span>}
              </p>
            )}
            <p className="mt-1 truncate font-mono text-[10px] tracking-[0.08em] text-fog-500">
              {cargoSummary(s)}
            </p>
          </div>

          <span className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[8.5px] font-semibold tracking-[0.1em] ${meta.badge}`}>
            {meta.short}
          </span>
        </button>

        <div className="border-t border-ink-700 px-3.5 py-3 sm:px-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {TASK_STATUSES.map((option) => {
              const active = status === option;
              return (
                <button
                  key={option}
                  type="button"
                  disabled={busy || active}
                  onClick={() => onStatus(option)}
                  className={`btn-press rounded-md border px-2 py-2 font-mono text-[10px] font-semibold tracking-[0.08em] transition disabled:cursor-default ${
                    active
                      ? STATUS_META[option].active
                      : "border-ink-600 bg-ink-950 text-fog-400 hover:border-safety-600 hover:text-safety-300"
                  }`}
                >
                  {STATUS_META[option].short}
                </button>
              );
            })}
          </div>

          {error && (
            <p className="mt-2 rounded-md border border-amberx-400/40 bg-amberx-400/10 px-3 py-2 text-[11.5px] text-amberx-400">
              {error}
            </p>
          )}
        </div>

        {expanded && (
          <div className="border-t border-ink-700 px-3.5 py-3.5 sm:px-4">
            {s.items && s.items.length > 0 && (
              <>
                <p className="mono-label mb-2">Productos</p>
                <ItemList items={s.items} />
              </>
            )}

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Stat icon={<IconClock />} label="En el punto" value={formatDuration(stop.durationMin)} />
              <Stat icon={<IconTruck />} label="Unidad" value={s.plate} />
            </div>

            <div className="mt-3.5">
              <p className="mono-label mb-2">Cronograma de referencia</p>
              <Timeline steps={s.steps} />
            </div>
          </div>
        )}
      </article>
    </li>
  );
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
  const [activeDay, setActiveDay] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/shipments", { cache: "no-store" });
      const data = await res.json();
      setShipments((data.shipments as ShipmentDTO[]).filter((s) => s.driver === driverName));
    } catch {
      setShipments([]);
    }
  }, [driverName]);

  useEffect(() => {
    load();
  }, [load]);

  const days = useMemo(() => buildAgenda(shipments ?? []), [shipments]);

  // El día activo se fija una vez cargada la agenda y se respeta la elección.
  const currentKey = activeDay ?? defaultDayKey(days);
  const day: AgendaDay | null = days.find((d) => d.key === currentKey) ?? days[0] ?? null;
  const next = useMemo(() => nextActionable(days), [days]);

  // La primera parada pendiente del día se abre sola: es la acción inmediata.
  useEffect(() => {
    if (!day) return;
    const pending = day.stops.find((stop) => isOpen(stop.shipment.status));
    setExpandedId((current) => current ?? pending?.shipment.id ?? null);
  }, [day]);

  function applyShipment(next: ShipmentDTO) {
    setShipments((prev) => (prev ? prev.map((s) => (s.id === next.id ? next : s)) : prev));
  }

  /** Cambia el estado de la tarea: en camino, completado o cancelado. */
  async function changeStatus(id: string, status: TaskStatus) {
    if (busyId) return;
    setBusyId(id);
    setStatusError(null);
    try {
      const res = await fetch(`/api/shipments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (res.ok) applyShipment(data.shipment as ShipmentDTO);
      else setStatusError(data.error ?? "No se pudo actualizar el estado.");
    } catch {
      setStatusError("Sin conexión. Inténtalo de nuevo.");
    } finally {
      setBusyId(null);
    }
  }

  const totalPendientes = days.reduce((acc, d) => acc + d.totals.pendientes, 0);

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-20 pt-6 sm:px-6 sm:pt-8">
      {/* cabecera del operador */}
      <Reveal>
        <div className="panel flex flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-safety-500 font-display text-xl font-bold text-ink-950 sm:size-14 sm:text-2xl">
              {initials(driverName)}
            </span>
            <div className="min-w-0">
              <div className="mono-label">Operador en turno</div>
              <h1 className="truncate font-display text-2xl font-bold uppercase leading-none tracking-wide text-fog-100 sm:text-3xl">
                {driverName}
              </h1>
              <p className="mt-1.5 font-mono text-[10.5px] tracking-wider text-fog-500">
                {totalPendientes > 0
                  ? `${totalPendientes} SERVICIO${totalPendientes === 1 ? "" : "S"} PENDIENTE${totalPendientes === 1 ? "" : "S"}`
                  : "AGENDA AL DÍA"}
              </p>
            </div>
          </div>
          {canSwitch && (
            <button
              onClick={onLogout}
              className="btn-press rounded-md border border-ink-500 px-3.5 py-2 font-mono text-[10px] font-semibold tracking-[0.14em] text-fog-400 hover:border-safety-600 hover:text-safety-400"
            >
              CAMBIAR DE CONDUCTOR
            </button>
          )}
        </div>
      </Reveal>

      {/* próxima acción */}
      {next && (
        <Reveal>
          <div className="panel mt-4 border-safety-600/45 bg-safety-500/[0.06] px-4 py-4 sm:px-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="mono-label flex items-center gap-1.5 text-safety-300">
                  <IconSpark /> Tu próxima parada
                </p>
                <p className="mt-1.5 truncate font-display text-xl font-semibold tracking-wide text-fog-100">
                  {next.shipment.originCompany ?? next.shipment.origin}
                </p>
                <p className="mt-0.5 truncate text-[12px] text-fog-400">
                  {fullAddress(next.shipment.originAddress, next.shipment.originDistrict) || next.shipment.origin}
                </p>
                <p className="mt-1.5 font-mono text-[10.5px] tracking-[0.1em] text-fog-500">
                  {new Intl.DateTimeFormat("es-MX", { weekday: "short", day: "2-digit", month: "short" })
                    .format(next.startsAt)
                    .toUpperCase()}{" "}
                  · {fmtTime(next.startsAt)} · {next.nextStep?.title ?? "Etapa pendiente"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const owner = days.find((d) => d.stops.some((st) => st.shipment.id === next.shipment.id));
                  if (owner) setActiveDay(owner.key);
                  setExpandedId(next.shipment.id);
                }}
                className="btn-press shrink-0 rounded-md border border-safety-600/60 px-3.5 py-2 font-mono text-[10px] font-semibold tracking-[0.12em] text-safety-300 hover:bg-safety-500/10"
              >
                VER PARADA
              </button>
            </div>
          </div>
        </Reveal>
      )}

      {/* selector de días */}
      {days.length > 0 && (
        <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
          {days.map((d) => {
            const active = d.key === currentKey;
            const complete = d.totals.pendientes === 0;
            return (
              <button
                key={d.key}
                type="button"
                onClick={() => {
                  setActiveDay(d.key);
                  setExpandedId(null);
                }}
                className={`btn-press min-w-[92px] shrink-0 rounded-md border px-3 py-2 text-left ${
                  active
                    ? "border-safety-500 bg-safety-500/10"
                    : d.isPast
                      ? "border-ink-700 bg-ink-900/60"
                      : "border-ink-600 bg-ink-850 hover:border-safety-600"
                }`}
              >
                <span className={`block text-[12.5px] font-semibold ${active ? "text-safety-300" : "text-fog-200"}`}>
                  {d.label}
                </span>
                <span className="mt-0.5 block font-mono text-[9.5px] tracking-[0.08em] text-fog-500">
                  {d.shortLabel.toUpperCase()}
                </span>
                <span
                  className={`mt-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[8.5px] font-semibold tracking-[0.08em] ${
                    complete ? "bg-go-600/15 text-go-400" : "bg-ink-750 text-fog-400"
                  }`}
                >
                  {complete ? <IconCheck /> : null}
                  {complete ? "LISTO" : `${d.totals.pendientes} PENDIENTE${d.totals.pendientes === 1 ? "" : "S"}`}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* jornada */}
      {shipments === null ? (
        <p className="panel mt-4 px-5 py-10 text-center text-[13px] text-fog-500">Cargando tu agenda…</p>
      ) : !day ? (
        <div className="panel mt-4 px-5 py-12 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-md bg-ink-750 text-safety-300">
            <IconCalendar />
          </span>
          <h2 className="mt-3 font-display text-xl font-semibold tracking-wide text-fog-100">Sin servicios asignados</h2>
          <p className="mt-1 text-[13px] text-fog-500">
            Cuando la torre programe una recolección a tu nombre aparecerá aquí, ordenada por hora.
          </p>
        </div>
      ) : (
        <>
          <Reveal>
            <div className="panel mt-4 px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="mono-label">Resumen de la jornada</p>
                  <h2 className="mt-1 font-display text-2xl font-semibold tracking-wide text-fog-100">
                    {day.label}
                    <span className="ml-2 font-mono text-[11px] tracking-[0.1em] text-fog-500">{day.shortLabel.toUpperCase()}</span>
                  </h2>
                </div>
                {day.totals.desde && day.totals.hasta && (
                  <span className="rounded-md border border-ink-600 bg-ink-850 px-2.5 py-1 font-mono text-[10px] tracking-[0.1em] text-fog-400">
                    {fmtTime(day.totals.desde)} — {fmtTime(day.totals.hasta)}
                  </span>
                )}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat icon={<IconBox />} label="Servicios" value={String(day.totals.servicios)} />
                <Stat icon={<IconCheck />} label="Completados" value={`${day.totals.completados}/${day.totals.servicios}`} />
                <Stat icon={<IconClock />} label="Jornada" value={formatDuration(day.totals.minutos)} />
                <Stat icon={<IconRoute />} label="Recorrido" value={`${fmtNum(day.totals.km)} km`} />
              </div>

              {day.alerts.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {day.alerts.map((alert) => (
                    <li
                      key={alert}
                      className="flex items-start gap-2 rounded-md border border-amberx-400/35 bg-amberx-400/8 px-3 py-2 text-[12px] leading-relaxed text-amberx-400"
                    >
                      <IconZap className="mt-0.5 shrink-0" />
                      <span className="min-w-0">{alert}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Reveal>

          {day.stops.length === 0 ? (
            <p className="panel mt-4 px-5 py-10 text-center text-[13px] text-fog-500">
              Sin paradas programadas para este día.
            </p>
          ) : (
            <ol className="mt-4 space-y-3">
              {day.stops.map((stop, index) => (
                <StopCard
                  key={stop.shipment.id}
                  stop={stop}
                  index={index}
                  expanded={expandedId === stop.shipment.id}
                  busy={busyId === stop.shipment.id}
                  error={busyId === null && statusError ? statusError : null}
                  onToggle={() => {
                    setStatusError(null);
                    setExpandedId((current) => (current === stop.shipment.id ? null : stop.shipment.id));
                  }}
                  onStatus={(next) => void changeStatus(stop.shipment.id, next)}
                />
              ))}
            </ol>
          )}

          {day.totals.pendientes === 0 && day.stops.length > 0 && (
            <div className="panel mt-4 flex items-center gap-3 border-go-600/40 bg-go-600/[0.06] px-4 py-3.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-go-600/15 text-go-400">
                <IconCheck />
              </span>
              <p className="min-w-0 text-[13px] text-fog-200">
                Jornada completada. {day.totals.servicios} servicio{day.totals.servicios === 1 ? "" : "s"} cerrado
                {day.totals.servicios === 1 ? "" : "s"} con evidencia.
              </p>
            </div>
          )}
        </>
      )}

      {/* pie de navegación rápida */}
      {days.length > 1 && (
        <div className="mt-6 flex items-center justify-between gap-2">
          {(() => {
            const idx = days.findIndex((d) => d.key === currentKey);
            const prev = idx > 0 ? days[idx - 1] : null;
            const nextDay = idx >= 0 && idx < days.length - 1 ? days[idx + 1] : null;
            return (
              <>
                <button
                  type="button"
                  disabled={!prev}
                  onClick={() => prev && (setActiveDay(prev.key), setExpandedId(null))}
                  className="btn-press flex items-center gap-1.5 rounded-md border border-ink-600 px-3 py-2 font-mono text-[10px] tracking-[0.1em] text-fog-400 hover:border-safety-600 hover:text-safety-300 disabled:opacity-40"
                >
                  <IconArrow className="rotate-180" /> {prev ? prev.label.toUpperCase() : "INICIO"}
                </button>
                <button
                  type="button"
                  disabled={!nextDay}
                  onClick={() => nextDay && (setActiveDay(nextDay.key), setExpandedId(null))}
                  className="btn-press flex items-center gap-1.5 rounded-md border border-ink-600 px-3 py-2 font-mono text-[10px] tracking-[0.1em] text-fog-400 hover:border-safety-600 hover:text-safety-300 disabled:opacity-40"
                >
                  {nextDay ? nextDay.label.toUpperCase() : "FINAL"} <IconArrow />
                </button>
              </>
            );
          })()}
        </div>
      )}
    </main>
  );
}
