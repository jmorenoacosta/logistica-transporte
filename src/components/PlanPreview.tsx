"use client";

import { useEffect, useRef, useState } from "react";
import type { CompanyDTO, PlanResponse, ShipmentDTO } from "@/lib/types";
import { fmtDateTime, fmtDur, fmtMoney } from "@/lib/format";
import { Timeline } from "./Timeline";
import { RouteMap } from "./RouteMap";
import { CompanyLinker } from "./CompanyLinker";
import { IconArrow, IconCheck, IconDoc, IconRoute, IconSnow, IconZap } from "./icons";

function Meta({ label, value, accent }: { label: string; value: React.ReactNode; accent?: boolean }) {
  return (
    <div className="panel-inset px-3.5 py-3">
      <div className="mono-label">{label}</div>
      <div className={`mt-1 break-words text-[13px] font-semibold leading-snug sm:text-sm ${accent ? "text-safety-400" : "text-fog-100"}`}>
        {value}
      </div>
    </div>
  );
}

function buildRouteSheet(s: ShipmentDTO): string {
  const L: string[] = [];
  const line = "═".repeat(56);
  L.push(line);
  L.push(`  RUMBO · HOJA DE RUTA ${s.code}`);
  L.push(`  Despacho inteligente de recolecciones`);
  L.push(line);
  L.push(`  FRASE     : ${s.phrase}`);
  L.push(`  ORIGEN    : ${s.origin} [${s.originCode}]`);
  L.push(`  DESTINO   : ${s.destination} [${s.destCode}]`);
  L.push(`  CARGA     : ${s.quantity} ${s.unit} · ${s.cargoLabel}${s.refrigerated ? " · CADENA DE FRÍO" : ""}`);
  L.push(`  VEHÍCULO  : ${s.vehicle} · ${s.plate}`);
  L.push(`  OPERADOR  : ${s.driver}`);
  L.push(`  DISTANCIA : ${s.distanceKm} km · tránsito ${fmtDur(s.transitMin)}`);
  L.push(`  COSTO     : ${fmtMoney(s.costMxn)} MXN · prioridad ${s.priority.toUpperCase()}`);
  L.push("─".repeat(56));
  L.push("  CRONOGRAMA");
  L.push("─".repeat(56));
  for (const st of s.steps) {
    L.push(`  [${fmtDateTime(st.startsAt)} h] ${st.title}`);
    L.push(`      ${st.detail}`);
    L.push(`      ↳ ${st.location} · ${fmtDur(st.durationMin)}`);
    L.push("");
  }
  L.push(line);
  L.push("  Generado por el motor IA de RUMBO · uso operativo interno");
  L.push(line);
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

export function PlanPreview({ plan, onNew }: { plan: PlanResponse; onNew: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const [shipment, setShipment] = useState<ShipmentDTO>(plan.shipment);
  const s = shipment;

  useEffect(() => {
    setShipment(plan.shipment);
    ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [plan]);

  function handleCompanyLinked(role: "origin" | "destination", company: CompanyDTO) {
    const location = `${company.name} · ${company.address}`;
    setShipment((prev) =>
      role === "origin"
        ? {
            ...prev,
            origin: company.name,
            originCompany: company.name,
            originAddress: company.address,
            originCode: company.cityCode,
            steps: prev.steps.map((step) => (step.orderIndex === 2 || step.orderIndex === 3 ? { ...step, location } : step)),
          }
        : {
            ...prev,
            destination: company.name,
            destinationCompany: company.name,
            destinationAddress: company.address,
            destCode: company.cityCode,
            steps: prev.steps.map((step) => (step.orderIndex === 5 || step.orderIndex === 6 ? { ...step, location } : step)),
          },
    );
  }

  return (
    <section ref={ref} className="plan-in scroll-mt-24">
      <div className="panel overflow-hidden">
        {/* cabecera */}
        <div className="flex flex-col gap-3 border-b border-ink-600 bg-ink-850/60 px-4 py-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-go-600/15 text-go-400">
              <IconCheck strokeWidth={2.2} />
            </span>
            <div className="min-w-0">
              <div className="font-display text-xl font-bold uppercase leading-none tracking-wide text-fog-100 sm:text-2xl">
                Cronograma generado
              </div>
              <div className="mt-1 truncate font-mono text-[10px] text-fog-500 sm:text-[11px]">
                Orden <span className="font-semibold text-safety-400">{s.code}</span> · confianza{" "}
                <span className="text-go-400">{Math.round(plan.confidence * 100)}%</span>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
            <button
              onClick={() => downloadRouteSheet(s)}
              className="btn-press flex items-center justify-center gap-1.5 rounded-md border border-ink-500 px-3 py-2 font-mono text-[9.5px] font-semibold tracking-[0.12em] text-fog-200 hover:border-go-600 hover:text-go-400 sm:px-4 sm:text-[11px] sm:tracking-[0.14em]"
            >
              <IconDoc className="hidden sm:block" /> HOJA DE RUTA
            </button>
            <a
              href="#operaciones"
              className="btn-press flex items-center justify-center rounded-md border border-ink-500 px-3 py-2 font-mono text-[9.5px] font-semibold tracking-[0.12em] text-fog-200 hover:border-fog-500 sm:px-4 sm:text-[11px] sm:tracking-[0.14em]"
            >
              OPERACIONES
            </a>
            <button
              onClick={onNew}
              className="btn-press flex items-center justify-center rounded-md bg-safety-500 px-3 py-2 font-mono text-[9.5px] font-semibold tracking-[0.12em] text-ink-950 hover:bg-safety-400 sm:px-4 sm:text-[11px] sm:tracking-[0.14em]"
            >
              NUEVA ORDEN
            </button>
          </div>
        </div>

        {/* franja de ruta */}
        <div className="border-b border-ink-600 px-4 py-5 sm:px-5">
          <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:gap-6">
            <div className="min-w-0 sm:w-56">
              <div className="mono-label">Recolección</div>
              <div className="mt-1 flex min-w-0 items-center gap-2">
                <span className="shrink-0 rounded-md border border-safety-600/50 bg-safety-500/10 px-2 py-0.5 font-mono text-sm font-bold text-safety-400">
                  {s.originCode}
                </span>
                <span className="truncate font-display text-lg font-semibold tracking-wide text-fog-100 sm:text-xl">{s.origin}</span>
              </div>
              {s.originAddress && <p className="mt-1 truncate text-[11px] text-fog-500">{s.originAddress}</p>}
            </div>

            <div className="relative h-8 flex-1 sm:h-10">
              <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox="0 0 100 10">
                <line x1="0" y1="5" x2="100" y2="5" stroke="#33456b" strokeWidth="1" />
                <line x1="0" y1="5" x2="100" y2="5" stroke="#ff7a1f" strokeWidth="1.6" className="routedash" />
              </svg>
              <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-sm bg-ink-900 px-2 py-0.5 font-mono text-[9px] tracking-widest text-fog-400 sm:text-[10px]">
                {s.distanceKm} KM · {fmtDur(s.transitMin)}
              </span>
            </div>

            <div className="min-w-0 text-left sm:w-56 sm:text-right">
              <div className="mono-label">Entrega</div>
              <div className="mt-1 flex min-w-0 items-center gap-2 sm:justify-end">
                <span className="shrink-0 rounded-md border border-go-600/50 bg-go-600/10 px-2 py-0.5 font-mono text-sm font-bold text-go-400">
                  {s.destCode}
                </span>
                <span className="truncate font-display text-lg font-semibold tracking-wide text-fog-100 sm:text-xl">
                  {s.destination}
                </span>
              </div>
              {s.destinationAddress && <p className="mt-1 truncate text-[11px] text-fog-500 sm:text-right">{s.destinationAddress}</p>}
            </div>
          </div>
        </div>

        {/* radar + datos */}
        <div className="grid gap-3 border-b border-ink-600 px-4 py-4 sm:gap-4 sm:px-5 sm:py-5 lg:grid-cols-[1.15fr_0.85fr]">
          <RouteMap s={s} />
          <div className="grid grid-cols-2 content-start gap-2 sm:gap-2.5">
            <Meta label="Recolección" value={fmtDateTime(s.pickupAt)} />
            <Meta label="Entrega estimada" value={fmtDateTime(s.deliveryAt)} />
            <Meta label="Vehículo" value={s.vehicle} />
            <Meta
              label="Operador"
              value={
                <span>
                  {s.driver} <span className="font-mono text-[10px] font-normal text-fog-500 sm:text-[11px]">{s.plate}</span>
                </span>
              }
            />
            <Meta label="Carga" value={`${s.quantity} ${s.unit} · ${s.cargoLabel}`} />
            <Meta
              label="Prioridad"
              value={
                s.priority === "urgente" ? (
                  <span className="flex items-center gap-1.5 text-alarm-400">
                    <IconZap /> URGENTE
                  </span>
                ) : (
                  "Estándar"
                )
              }
            />
            <Meta
              label="Equipamiento"
              value={
                s.refrigerated ? (
                  <span className="flex items-center gap-1.5 text-cyanx-400">
                    <IconSnow /> Cadena de frío
                  </span>
                ) : (
                  "Caja seca"
                )
              }
            />
            <Meta label="Costo estimado" value={<span className="text-base sm:text-lg">{fmtMoney(s.costMxn, s.currency)} {s.currency}</span>} accent />
          </div>
        </div>

        <CompanyLinker shipment={s} onLinked={handleCompanyLinked} />

        {/* cronograma */}
        <div className="px-4 py-4 sm:px-5 sm:py-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide text-fog-100 sm:text-xl">
              <IconRoute className="text-safety-500" /> Cronograma de recolección
            </h3>
            <span className="font-mono text-[10px] text-fog-500 sm:text-[11px]">6 etapas · {fmtDur(s.transitMin + 155)} totales</span>
          </div>
          <Timeline steps={s.steps} />
        </div>

        <div className="flex items-center gap-2 border-t border-ink-600 bg-ink-850/60 px-4 py-3 font-mono text-[10px] text-fog-500 sm:px-5 sm:text-[11px]">
          <IconArrow className="shrink-0 text-safety-500" />
          <span className="min-w-0 truncate">
            Frase interpretada: <span className="italic text-fog-400">“{s.phrase}”</span>
          </span>
        </div>
      </div>
    </section>
  );
}
