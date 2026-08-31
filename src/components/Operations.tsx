"use client";

import { useState } from "react";
import type { ShipmentDTO } from "@/lib/types";
import { fmtDateTime, fmtMoney, relTime } from "@/lib/format";
import { hasDelivery } from "@/lib/format";
import { Timeline } from "./Timeline";
import { STATUS_META, TASK_STATUSES, statusMeta, toTaskStatus, type TaskStatus } from "@/lib/status";
import { IconArrow, IconBox, IconChevron, IconTrash, IconTruck, IconZap } from "./icons";

function Skeleton() {
  return (
    <div className="grid gap-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="panel h-20 animate-pulse px-5 py-4" style={{ animationDelay: `${i * 150}ms` }} />
      ))}
    </div>
  );
}

export function Operations({
  shipments,
  onUpdate,
  onRemove,
}: {
  shipments: ShipmentDTO[] | null;
  onUpdate: (s: ShipmentDTO) => void;
  onRemove: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (shipments === null) return <Skeleton />;

  if (!shipments.length) {
    return (
      <div className="panel flex flex-col items-center gap-3 border-dashed px-6 py-14 text-center">
        <IconTruck className="text-4xl text-ink-500" />
        <p className="font-display text-2xl font-semibold uppercase tracking-wide text-fog-400">Sin operaciones activas</p>
        <p className="max-w-sm text-sm text-fog-500">
          Genera tu primer cronograma desde la consola de despacho: cada orden planificada aparece aquí con su línea de
          tiempo y estado.
        </p>
      </div>
    );
  }

  /** La torre también puede cerrar o cancelar una tarea. */
  async function changeStatus(id: string, status: TaskStatus) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/shipments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (res.ok) onUpdate(data.shipment as ShipmentDTO);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="grid gap-3">
      {shipments.map((s) => {
        const meta = statusMeta(s.status);
        const done = s.steps.filter((st) => st.status === "completado").length;
        const progress = s.steps.length ? Math.round((done / s.steps.length) * 100) : 0;
        const open = expanded === s.id;

        return (
          <article key={s.id} className={`panel overflow-hidden transition-colors ${open ? "border-ink-500" : "hover:border-ink-500"}`}>
            {/* fila principal */}
            <button
              className="grid w-full grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 px-5 py-4 text-left md:grid-cols-[minmax(0,1.5fr)_auto_auto_auto_auto]"
              onClick={() => setExpanded(open ? null : s.id)}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-sm font-bold tracking-wider text-safety-400">{s.code}</span>
                  <span className={`rounded-sm border px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-[0.14em] ${meta.badge}`}>
                    {meta.label}
                  </span>
                  {s.priority === "urgente" && (
                    <span className="flex items-center gap-1 font-mono text-[9.5px] font-semibold tracking-[0.14em] text-alarm-400">
                      <IconZap /> URGENTE
                    </span>
                  )}
                </div>
                <div className="mt-1 flex min-w-0 items-center gap-2 font-display text-lg font-semibold tracking-wide text-fog-100">
                  <span className="min-w-0 truncate">
                    {s.items && s.items.length > 1 && (
                      <span className="mr-1.5 rounded bg-safety-500/15 px-1.5 py-0.5 font-mono text-[8.5px] tracking-[0.08em] text-safety-300">
                        {s.items.length} MATERIALES
                      </span>
                    )}
                    {s.origin}
                    {hasDelivery(s) ? (
                      <>
                        {" "}
                        <IconArrow className="mx-1 inline text-safety-500" /> {s.destination}
                      </>
                    ) : (
                      <span className="ml-1 font-mono text-[10px] tracking-[0.1em] text-fog-500">· SOLO RECOGIDA</span>
                    )}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2 font-mono text-[10.5px] text-fog-500">
                  <IconBox className="text-[12px]" />
                  <span className="min-w-0 truncate">
                    {s.quantity} {s.unit} · {s.cargoLabel} · creada {relTime(s.createdAt)}
                  </span>
                </div>
                {/* meta compacta solo móvil */}
                <div className="mt-2.5 flex items-center gap-3 md:hidden">
                  <span className="whitespace-nowrap font-mono text-[10px] text-fog-400">{fmtDateTime(s.pickupAt)} h</span>
                  <span className="whitespace-nowrap font-mono text-[10px] font-semibold text-fog-100">{fmtMoney(s.costMxn)}</span>
                  <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-ink-700">
                    <span className={`block h-full rounded-full ${meta.dot}`} style={{ width: `${progress}%` }} />
                  </span>
                </div>
              </div>

              <div className="hidden text-right md:block">
                <div className="mono-label">Recolección</div>
                <div className="mt-0.5 font-mono text-xs font-medium text-fog-200">{fmtDateTime(s.pickupAt)}</div>
              </div>

              <div className="hidden text-right md:block">
                <div className="mono-label">Costo</div>
                <div className="mt-0.5 font-mono text-xs font-semibold text-fog-100">{fmtMoney(s.costMxn, s.currency)}</div>
              </div>

              <div className="hidden w-36 md:block">
                <div className="flex items-center justify-between">
                  <span className="mono-label">Avance</span>
                  <span className="font-mono text-[10px] text-fog-400">
                    {done}/{s.steps.length}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink-700">
                  <div className={`h-full rounded-full ${meta.dot} transition-all duration-500`} style={{ width: `${progress}%` }} />
                </div>
              </div>

              <IconChevron className={`text-lg text-fog-500 transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
            </button>

            {/* detalle expandido */}
            <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
              <div className="overflow-hidden">
                <div className="border-t border-ink-600 bg-ink-950/40 px-5 py-5">
                  <blockquote className="mb-5 border-l-2 border-safety-600 pl-3 text-[13px] italic text-fog-400">
                    “{s.phrase}”
                  </blockquote>
                  <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
                    <div className="grid content-start gap-2.5 text-sm">
                      <div className="flex justify-between gap-3 border-b border-dashed border-ink-600 pb-2">
                        <span className="mono-label">Vehículo</span>
                        <span className="text-right font-semibold text-fog-100">{s.vehicle}</span>
                      </div>
                      <div className="flex justify-between gap-3 border-b border-dashed border-ink-600 pb-2">
                        <span className="mono-label">Operador</span>
                        <span className="text-right font-semibold text-fog-100">
                          {s.driver} <span className="font-mono text-[11px] font-normal text-fog-500">{s.plate}</span>
                        </span>
                      </div>
                      <div className="flex justify-between gap-3 border-b border-dashed border-ink-600 pb-2">
                        <span className="mono-label">Distancia</span>
                        <span className="font-mono text-fog-100">{s.distanceKm} km</span>
                      </div>
                      <div className="flex justify-between gap-3 border-b border-dashed border-ink-600 pb-2">
                        <span className="mono-label">Entrega estimada</span>
                        <span className="font-mono text-fog-100">{fmtDateTime(s.deliveryAt)}</span>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        {TASK_STATUSES.filter((option) => option !== toTaskStatus(s.status)).map((option) => (
                          <button
                            key={option}
                            onClick={() => changeStatus(s.id, option)}
                            disabled={busyId === s.id}
                            className="btn-press rounded-md border border-ink-500 px-3.5 py-2 font-mono text-[10px] font-bold tracking-[0.12em] text-fog-200 hover:border-safety-600 hover:text-safety-300 disabled:opacity-60"
                          >
                            {STATUS_META[option].short}
                          </button>
                        ))}
                        {confirming === s.id ? (
                          <button
                            onClick={() => {
                              onRemove(s.id);
                              setConfirming(null);
                            }}
                            className="btn-press rounded-md border border-alarm-400 bg-alarm-400/15 px-4 py-2.5 font-mono text-[11px] font-bold tracking-[0.14em] text-alarm-400"
                          >
                            ¿CONFIRMAR BORRADO?
                          </button>
                        ) : (
                          <button
                            onClick={() => setConfirming(s.id)}
                            onMouseLeave={() => setConfirming(null)}
                            className="btn-press flex items-center gap-1.5 rounded-md border border-ink-500 px-4 py-2.5 font-mono text-[11px] font-semibold tracking-[0.14em] text-fog-500 hover:border-alarm-400/60 hover:text-alarm-400"
                          >
                            <IconTrash /> ELIMINAR
                          </button>
                        )}
                      </div>
                    </div>

                    <Timeline steps={s.steps} />
                  </div>
                </div>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
