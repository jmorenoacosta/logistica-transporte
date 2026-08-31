"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { PlanResponse, ShipmentDTO } from "@/lib/types";
import type { CompanyLocation, CountryMarket } from "@/lib/planner";
import { DEFAULT_MATERIALS, type MaterialRule } from "@/lib/materials";
import type { MaterialDTO } from "@/lib/materials-service";
import { fmtNum, fmtTime } from "@/lib/format";
import { Console } from "./Console";
import { PlanPreview } from "./PlanPreview";
import { Operations } from "./Operations";
import { Bitacora } from "./Bitacora";
import { Reveal } from "./Reveal";
import { IconBox, IconGauge, IconRoute, IconTruck } from "./icons";

function Stat({
  icon,
  label,
  value,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="panel flex min-w-0 items-center gap-3 px-4 py-3">
      <span
        className={`flex size-9 shrink-0 items-center justify-center rounded-md text-base ${
          accent ? "bg-safety-500/15 text-safety-300" : "bg-ink-750 text-fog-400"
        }`}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <div className="mono-label truncate">{label}</div>
        <div className="mt-0.5 truncate font-display text-2xl font-semibold leading-none tracking-wide text-fog-100">{value}</div>
      </div>
    </div>
  );
}

export function Dashboard() {
  const [shipments, setShipments] = useState<ShipmentDTO[] | null>(null);
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [loadedAt, setLoadedAt] = useState<string | null>(null);
  const [market, setMarket] = useState<CountryMarket | null>(null);
  const [companies, setCompanies] = useState<CompanyLocation[]>([]);
  const [materials, setMaterials] = useState<MaterialRule[]>(DEFAULT_MATERIALS);
  const [netError, setNetError] = useState(false);

  const load = useCallback(async () => {
    try {
      const [shipmentsRes, settingsRes] = await Promise.all([fetch("/api/shipments"), fetch("/api/settings")]);
      if (!shipmentsRes.ok || !settingsRes.ok) throw new Error("No se pudieron cargar los datos operativos.");
      const [data, settingsData] = await Promise.all([shipmentsRes.json(), settingsRes.json()]);
      const nextMarket = settingsData.market as CountryMarket;
      const [companiesRes, materialsRes] = await Promise.all([
        fetch(`/api/companies?country=${encodeURIComponent(nextMarket.code)}`),
        fetch("/api/materials"),
      ]);
      if (!companiesRes.ok) throw new Error("No se pudo cargar el directorio de empresas.");
      const companiesData = await companiesRes.json();

      // El catálogo de materiales alimenta la interpretación en vivo.
      if (materialsRes.ok) {
        const materialsData = await materialsRes.json();
        const list = (materialsData.materials as MaterialDTO[]).map((item) => ({
          id: item.id,
          label: item.label,
          keywords: item.keywords,
          refrigerated: item.refrigerated,
          heavy: item.heavy,
          sortIndex: item.sortIndex,
        }));
        if (list.length) setMaterials(list);
      }
      setShipments(data.shipments as ShipmentDTO[]);
      setMarket(nextMarket);
      setCompanies(companiesData.companies as CompanyLocation[]);
      setLoadedAt(new Date().toISOString());
      setNetError(false);
    } catch {
      setNetError(true);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(() => {
    const list = shipments ?? [];
    return {
      total: list.length,
      enRuta: list.filter((s) => s.status === "en_camino").length,
      km: list.reduce((acc, s) => acc + s.distanceKm, 0),
      completion: list.length ? Math.round((list.filter((s) => s.status === "completado").length / list.length) * 100) : 100,
    };
  }, [shipments]);

  return (
    <main className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6">
      {netError && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-alarm-400/40 bg-alarm-400/10 px-4 py-3">
          <p className="text-[13px] font-medium leading-snug text-alarm-400">
            Sin conexión con la torre. Verifica el servicio antes de continuar con la operación.
          </p>
          <button
            onClick={() => void load()}
            className="btn-press rounded-md border border-alarm-400/60 px-3.5 py-2 font-mono text-[10px] font-bold tracking-[0.14em] text-alarm-400 hover:bg-alarm-400/15"
          >
            RECONECTAR
          </button>
        </div>
      )}

      <Reveal className="mt-8">
        <section className="flex flex-col gap-5 border-b border-ink-600 pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="mono-label">Resumen operativo</p>
            <h1 className="mt-1 font-display text-4xl font-semibold tracking-wide text-fog-100 sm:text-5xl">Torre de control</h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-fog-400">
              Planifica recolecciones, consulta el avance de las unidades y gestiona las incidencias de la red desde un solo lugar.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-md border border-ink-600 bg-ink-850 px-3 py-2 font-mono text-[10px] tracking-[0.12em] text-fog-400">
            <span className="inline-block size-1.5 rounded-full bg-go-400" />
            {market ? `${market.flag} ${market.name.toUpperCase()} · ${market.currency}` : loadedAt ? `ACTUALIZADO ${fmtTime(loadedAt)} H` : "CARGANDO OPERACIÓN"}
          </div>
        </section>
      </Reveal>

      <Reveal className="mt-5" delay={50}>
        <section aria-label="Indicadores operativos" className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <Stat icon={<IconBox />} label="Operaciones" value={shipments ? String(stats.total) : "—"} />
          <Stat icon={<IconTruck />} label="En ruta" value={shipments ? String(stats.enRuta) : "—"} accent />
          <Stat icon={<IconRoute />} label="Km planificados" value={shipments ? fmtNum(stats.km) : "—"} />
          <Stat icon={<IconGauge />} label="Cumplimiento" value={`${stats.completion}%`} />
        </section>
      </Reveal>

      <Reveal className="mt-9" delay={90}>
        <section aria-labelledby="planificacion-title">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="mono-label">Nueva operación</p>
              <h2 id="planificacion-title" className="mt-1 font-display text-3xl font-semibold tracking-wide text-fog-100">
                Programación de recolección
              </h2>
            </div>
            <span className="text-xs text-fog-500">Interpreta instrucciones logísticas en lenguaje natural</span>
          </div>
          <Console
            market={market}
            companies={companies}
            materials={materials}
            onMaterialCreated={(material) =>
              setMaterials((prev) =>
                prev.some((item) => item.id === material.id) ? prev : [...prev, material],
              )
            }
            onCompanyCreated={(company) => setCompanies((prev) => (prev.some((item) => item.id === company.id) ? prev : [...prev, company]))}
            onPlanned={(p) => {
              setPlan(p);
              load();
            }}
          />
        </section>
      </Reveal>

      {plan && (
        <div className="mt-6">
          <PlanPreview plan={plan} onNew={() => setPlan(null)} />
        </div>
      )}

      <section id="operaciones" className="mt-14 scroll-mt-10">
        <Reveal>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="mono-label">Seguimiento de la red</p>
              <h2 className="mt-1 font-display text-3xl font-semibold tracking-wide text-fog-100 sm:text-4xl">Operaciones activas</h2>
              <p className="mt-2 text-sm text-fog-400">Consulta el cronograma de cada orden y registra el avance de sus etapas.</p>
            </div>
            <span className="rounded-md border border-ink-600 bg-ink-850 px-3 py-2 font-mono text-[10px] tracking-[0.12em] text-fog-500">
              {shipments ? `${shipments.length} REGISTROS` : "CARGANDO"}
            </span>
          </div>
        </Reveal>
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <Reveal delay={80}>
            <Operations
              shipments={shipments}
              onUpdate={(updated) =>
                setShipments((prev) => (prev ? prev.map((s) => (s.id === updated.id ? updated : s)) : prev))
              }
              onRemove={async (id) => {
                setShipments((prev) => (prev ? prev.filter((s) => s.id !== id) : prev));
                await fetch(`/api/shipments/${id}`, { method: "DELETE" });
              }}
            />
          </Reveal>
          <Reveal delay={140} className="lg:sticky lg:top-24">
            <Bitacora shipments={shipments} />
          </Reveal>
        </div>
      </section>
    </main>
  );
}
