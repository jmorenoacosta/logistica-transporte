"use client";

import { useEffect, useRef, useState } from "react";
import type { PlanResponse, ShipmentDTO } from "@/lib/types";
import { fmtDateTime, fmtDur, fmtMoney, hasDelivery } from "@/lib/format";
import { statusMeta } from "@/lib/status";
import { Timeline } from "./Timeline";
import { IconCheck, IconDoc } from "./icons";

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="mono-label">{label}</div>
      <div className="mt-0.5 break-words text-[13px] font-medium leading-snug text-fog-100">{value}</div>
    </div>
  );
}

function buildRouteSheet(s: ShipmentDTO): string {
  const L: string[] = [];
  const line = "─".repeat(52);
  L.push(`HOJA DE RUTA · ${s.code}`);
  L.push(line);
  L.push(`Destino    : ${s.originCompany ?? s.origin}`);
  if (s.originAddress) L.push(`Dirección  : ${s.originAddress}`);
  if (s.originDistrict) L.push(`Barrio     : ${s.originDistrict}`);
  if (hasDelivery(s)) L.push(`Entrega en : ${s.destination}`);
  L.push(line);
  if (s.items && s.items.length > 0) {
    L.push("Material   :");
    for (const item of s.items) L.push(`   · ${item.quantity} ${item.unit} de ${item.label}`);
  } else {
    L.push(`Material   : ${s.quantity} ${s.unit} de ${s.cargoLabel}`);
  }
  L.push(`Fecha      : ${fmtDateTime(s.pickupAt)}`);
  L.push(`Conductor  : ${s.driver} · ${s.vehicle} · ${s.plate}`);
  L.push(`Costo      : ${fmtMoney(s.costMxn, s.currency)} ${s.currency}`);
  L.push(line);
  L.push("CRONOGRAMA");
  for (const st of s.steps) {
    L.push(`  ${fmtDateTime(st.startsAt)} · ${st.title} (${fmtDur(st.durationMin)})`);
    L.push(`     ${st.location}`);
  }
  L.push(line);
  L.push(`Instrucción: "${s.phrase}"`);
  return L.join("\n");
}

function downloadRouteSheet(s: ShipmentDTO) {
  const blob = new Blob([buildRouteSheet(s)], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `RUMBO_${s.code}_hoja_de_ruta.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Confirmación de la tarea guardada.
 * Muestra lo que el despachador necesita verificar de un vistazo: a dónde va,
 * qué lleva, cuándo y quién la ejecuta.
 */
export function PlanPreview({ plan, onNew }: { plan: PlanResponse; onNew: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const [shipment, setShipment] = useState<ShipmentDTO>(plan.shipment);
  const [showSteps, setShowSteps] = useState(false);
  const s = shipment;
  const meta = statusMeta(s.status);

  // El plan llega como prop: se sincroniza sin encadenar renders extra.
  const [seen, setSeen] = useState(plan.shipment.id);
  if (seen !== plan.shipment.id) {
    setSeen(plan.shipment.id);
    setShipment(plan.shipment);
    setShowSteps(false);
  }

  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [plan.shipment.id]);

  return (
    <section ref={ref} className="scroll-mt-24">
      <div className="panel overflow-hidden">
        {/* confirmación */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-600 bg-ink-850/60 px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-go-600/15 text-go-400">
              <IconCheck strokeWidth={2.2} />
            </span>
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-fog-100">Tarea guardada</p>
              <p className="truncate font-mono text-[10.5px] text-fog-500">{s.code}</p>
            </div>
            <span className={`ml-1 shrink-0 rounded border px-2 py-0.5 font-mono text-[8.5px] font-semibold tracking-[0.1em] ${meta.badge}`}>
              {meta.short}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => downloadRouteSheet(s)}
              className="btn-press flex items-center gap-1.5 rounded-md border border-ink-500 px-3 py-1.5 font-mono text-[10px] font-semibold tracking-[0.1em] text-fog-200 hover:border-go-600 hover:text-go-400"
            >
              <IconDoc /> HOJA DE RUTA
            </button>
            <button
              onClick={onNew}
              className="btn-press rounded-md bg-safety-500 px-3.5 py-1.5 font-mono text-[10px] font-semibold tracking-[0.1em] text-white hover:bg-safety-400"
            >
              NUEVA TAREA
            </button>
          </div>
        </div>

        {/* datos de la tarea */}
        <div className="grid gap-4 px-4 py-4 sm:grid-cols-2 sm:px-5">
          <Field label="Destino" value={s.originCompany ?? s.origin} />
          <Field
            label="Dirección"
            value={
              <>
                {s.originAddress ?? "—"}
                {s.originDistrict && <span className="text-fog-400">{`, ${s.originDistrict}`}</span>}
              </>
            }
          />
          <Field
            label="Material"
            value={
              s.items && s.items.length > 0 ? (
                <ul className="space-y-0.5">
                  {s.items.map((item) => (
                    <li key={item.id}>
                      {item.quantity} {item.unit} de {item.label}
                    </li>
                  ))}
                </ul>
              ) : (
                `${s.quantity} ${s.unit} de ${s.cargoLabel}`
              )
            }
          />
          <Field label="Fecha" value={fmtDateTime(s.pickupAt)} />
          <Field
            label="Conductor"
            value={
              <>
                {s.driver}
                <span className="ml-1.5 font-mono text-[11px] font-normal text-fog-500">{s.plate}</span>
              </>
            }
          />
          <Field label="Costo estimado" value={`${fmtMoney(s.costMxn, s.currency)} ${s.currency}`} />
          {hasDelivery(s) && <Field label="Entregar en" value={s.destination} />}
        </div>

        {/* cronograma bajo demanda */}
        <div className="border-t border-ink-600 px-4 py-3 sm:px-5">
          <button
            onClick={() => setShowSteps((v) => !v)}
            className="font-mono text-[10px] font-semibold tracking-[0.1em] text-safety-300 hover:text-safety-200"
          >
            {showSteps ? "OCULTAR CRONOGRAMA" : `VER CRONOGRAMA · ${s.steps.length} ETAPAS`}
          </button>
          {showSteps && (
            <div className="mt-3">
              <Timeline steps={s.steps} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
