"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { CountryMarket, MaterialType, PlanParams } from "@/lib/planner";
import { COUNTRY_MARKETS, DEFAULT_PARAMS, getCitiesForCountry } from "@/lib/planner";
import type { SessionAdminDTO, ShipmentDTO, UserAdminDTO } from "@/lib/types";
import { fmtDateTime, fmtNum } from "@/lib/format";
import { randomPin } from "@/lib/pin";
import { Reveal } from "./Reveal";
import { CompanyDirectory } from "./CompanyDirectory";
import {
  IconBox,
  IconGear,
  IconLock,
  IconRoute,
  IconTrash,
  IconTruck,
  IconUsers,
  IconZap,
} from "./icons";

const FIELDS: { key: keyof PlanParams; label: string; unit: string; hint: string }[] = [
  { key: "avgSpeed", label: "Velocidad media en carretera", unit: "km/h", hint: "Define el tiempo de tránsito interurbano." },
  { key: "urbanSpeed", label: "Velocidad media urbana", unit: "km/h", hint: "Rutas menores a 55 km se tratan como urbanas." },
  { key: "baseCost", label: "Costo base por orden", unit: "MONEDA", hint: "Cargo fijo de despacho y administración." },
  { key: "costPerKm", label: "Costo por kilómetro", unit: "MONEDA", hint: "Combustible, peajes y desgaste por km." },
  { key: "unitCost", label: "Costo por pallet / caja", unit: "MONEDA", hint: "Maniobra de carga por unidad ligera." },
  { key: "tonCost", label: "Costo por tonelada", unit: "MONEDA", hint: "Maniobra de carga pesada." },
  { key: "urgentMult", label: "Multiplicador de urgencia", unit: "×", hint: "Recargo sobre el total en órdenes urgentes (≥ 1)." },
  { key: "approachKm", label: "Traslado en vacío", unit: "km", hint: "Distancia base de la unidad al punto de recolección." },
];

const NAV = [
  { id: "pais", label: "País de operación", icon: IconRoute },
  { id: "empresas", label: "Empresas y direcciones", icon: IconBox },
  { id: "materiales", label: "Tipos de material", icon: IconBox },
  { id: "motor", label: "Motor IA", icon: IconGear },
  { id: "usuarios", label: "Usuarios y accesos", icon: IconUsers },
  { id: "sesiones", label: "Sesiones activas", icon: IconLock },
  { id: "red", label: "Red y cobertura", icon: IconRoute },
  { id: "peligro", label: "Mantenimiento", icon: IconZap },
];

function SectionTitle({ id, icon, title, desc }: { id: string; icon: React.ReactNode; title: string; desc: string }) {
  return (
    <div id={id} className="mb-4 scroll-mt-24">
      <div className="hazard mb-2.5 h-1 w-16" />
      <h2 className="flex items-center gap-2.5 font-display text-3xl font-bold uppercase leading-none tracking-wide text-fog-100">
        <span className="text-safety-500">{icon}</span> {title}
      </h2>
      <p className="mt-1.5 max-w-lg text-[13px] text-fog-500">{desc}</p>
    </div>
  );
}

export function SettingsPanel() {
  const [form, setForm] = useState<Record<string, string> | null>(null);
  const [market, setMarket] = useState<CountryMarket | null>(null);
  const [changingMarket, setChangingMarket] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [users, setUsers] = useState<UserAdminDTO[] | null>(null);
  const [sessions, setSessions] = useState<SessionAdminDTO[] | null>(null);
  const [shipments, setShipments] = useState<ShipmentDTO[] | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pinShown, setPinShown] = useState<{ id: string; pin: string } | null>(null);
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [materials, setMaterials] = useState<MaterialType[] | null>(null);
  const [materialLabel, setMaterialLabel] = useState("");
  const [materialKeywords, setMaterialKeywords] = useState("");
  const [materialRef, setMaterialRef] = useState(false);
  const [materialHeavy, setMaterialHeavy] = useState(false);
  const [savingMaterial, setSavingMaterial] = useState(false);
  const [materialError, setMaterialError] = useState<string | null>(null);

  const loadMaterials = useCallback(async () => {
    try {
      const response = await fetch("/api/settings/materials", { cache: "no-store" });
      const data = await response.json();
      if (response.ok && Array.isArray(data.materials)) setMaterials(data.materials as MaterialType[]);
    } catch {
      setMaterials([]);
    }
  }, []);

  async function addMaterial() {
    if (savingMaterial) return;
    setMaterialError(null);
    setSavingMaterial(true);
    try {
      const response = await fetch("/api/settings/materials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: materialLabel, keywords: materialKeywords, ref: materialRef, heavy: materialHeavy }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "No se pudo registrar el tipo de material.");
      setMaterials(data.materials as MaterialType[]);
      setMaterialLabel("");
      setMaterialKeywords("");
      setMaterialRef(false);
      setMaterialHeavy(false);
      showFlash("MATERIAL REGISTRADO · EL MOTOR YA LO RECONOCE");
    } catch (err) {
      setMaterialError(err instanceof Error ? err.message : "No se pudo registrar el tipo de material.");
    } finally {
      setSavingMaterial(false);
    }
  }

  async function removeMaterial(label: string) {
    try {
      const response = await fetch("/api/settings/materials", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "No se pudo eliminar el tipo de material.");
      setMaterials(data.materials as MaterialType[]);
      showFlash("MATERIAL ELIMINADO");
    } catch (err) {
      setMaterialError(err instanceof Error ? err.message : "No se pudo eliminar el tipo de material.");
    }
  }

  const loadConfiguration = useCallback(async () => {
    try {
      const responses = await Promise.all([
        fetch("/api/settings", { cache: "no-store" }),
        fetch("/api/users", { cache: "no-store" }),
        fetch("/api/sessions", { cache: "no-store" }),
        fetch("/api/shipments", { cache: "no-store" }),
      ]);
      if (responses.some((response) => !response.ok)) throw new Error("No se pudieron cargar todos los recursos.");

      const [s, u, se, sh] = await Promise.all(responses.map((response) => response.json()));
      if (!s || typeof s !== "object" || !s.settings || !s.market || !Array.isArray(u.users) || !Array.isArray(se.sessions) || !Array.isArray(sh.shipments)) {
        throw new Error("La torre devolvió una configuración incompleta.");
      }

      const p = s.settings as PlanParams;
      const next: Record<string, string> = {};
      for (const f of FIELDS) {
        if (typeof p[f.key] !== "number") throw new Error(`Falta el parámetro ${f.key}.`);
        next[f.key] = String(p[f.key]);
      }
      setForm(next);
      setMarket(s.market as CountryMarket);
      setUsers(u.users as UserAdminDTO[]);
      setSessions(se.sessions as SessionAdminDTO[]);
      setShipments(sh.shipments as ShipmentDTO[]);
      setLoadError(false);
    } catch {
      // Mantiene el panel utilizable y expone una recuperación visible.
      const fallback: Record<string, string> = {};
      for (const f of FIELDS) fallback[f.key] = String(DEFAULT_PARAMS[f.key]);
      setForm(fallback);
      setMarket(COUNTRY_MARKETS.MX);
      setUsers([]);
      setSessions([]);
      setShipments([]);
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    void loadConfiguration();
    void loadMaterials();
  }, [loadConfiguration, loadMaterials]);

  function showFlash(msg: string) {
    setFlash(msg);
    setTimeout(() => setFlash(null), 2400);
  }

  async function saveSettings() {
    if (!form || saving) return;
    setSaving(true);
    try {
      const body: Record<string, number> = {};
      for (const f of FIELDS) body[f.key] = parseFloat(form[f.key].replace(",", "."));
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se pudo guardar.");
      showFlash("PARÁMETROS GUARDADOS · EL MOTOR YA LOS USA");
    } catch (e) {
      showFlash(e instanceof Error ? e.message.toUpperCase() : "ERROR AL GUARDAR");
    } finally {
      setSaving(false);
    }
  }

  async function changeMarket(country: string) {
    if (changingMarket || country === market?.code) return;
    setChangingMarket(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ country, applyCountryDefaults: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se pudo actualizar el país.");
      const nextMarket = data.market as CountryMarket;
      const nextParams = data.settings as PlanParams;
      const nextForm: Record<string, string> = {};
      for (const f of FIELDS) nextForm[f.key] = String(nextParams[f.key]);
      setMarket(nextMarket);
      setForm(nextForm);
      showFlash(`MERCADO ACTUALIZADO · ${nextMarket.name.toUpperCase()} · PARÁMETROS LOCALES APLICADOS`);
    } catch (e) {
      showFlash(e instanceof Error ? e.message.toUpperCase() : "ERROR AL CAMBIAR DE PAÍS");
    } finally {
      setChangingMarket(false);
    }
  }

  async function patchUser(id: string, patch: Record<string, unknown>) {
    const res = await fetch(`/api/users/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (res.ok) {
      setUsers((prev) => (prev ? prev.map((u) => (u.id === id ? (data.user as UserAdminDTO) : u)) : prev));
      return data.user as UserAdminDTO;
    }
    return null;
  }

  async function resetPin(u: UserAdminDTO) {
    const pin = randomPin();
    const ok = await patchUser(u.id, { pin });
    if (ok) {
      setPinShown({ id: u.id, pin });
      setTimeout(() => setPinShown((p) => (p?.id === u.id ? null : p)), 8000);
    }
  }

  async function revoke(token: string) {
    await fetch("/api/sessions", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    setSessions((prev) => (prev ? prev.filter((s) => s.token !== token) : prev));
    showFlash("SESIÓN REVOCADA");
  }

  async function purge() {
    const res = await fetch("/api/admin/reset", { method: "POST" });
    const data = await res.json();
    if (res.ok) {
      setShipments([]);
      setConfirmPurge(false);
      showFlash(`OPERACIONES PURGADAS (${data.deleted})`);
    }
  }

  const network = useMemo(() => {
    const counts = new Map<string, { ops: number; km: number }>();
    for (const s of (shipments ?? []).filter((item) => item.country === (market?.code ?? "MX"))) {
      for (const code of [s.originCode, s.destCode]) {
        const c = counts.get(code) ?? { ops: 0, km: 0 };
        c.ops += 1;
        counts.set(code, c);
      }
      const o = counts.get(s.originCode)!;
      o.km += s.distanceKm;
    }
    return counts;
  }, [shipments, market]);

  const totals = useMemo(() => {
    const list = (shipments ?? []).filter((item) => item.country === (market?.code ?? "MX"));
    return { ops: list.length, km: list.reduce((a, s) => a + s.distanceKm, 0), done: list.filter((s) => s.status === "completado").length };
  }, [shipments, market]);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-20 pt-8 sm:px-6">
      {loadError && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amberx-400/45 bg-amberx-400/10 px-4 py-3">
          <p className="text-[13px] leading-snug text-amberx-400">
            No fue posible cargar todos los datos de Configuración. Se muestran valores de respaldo; vuelve a intentar antes de realizar cambios.
          </p>
          <button
            onClick={() => void loadConfiguration()}
            className="btn-press rounded-md border border-amberx-400/60 px-3.5 py-2 font-mono text-[10px] font-bold tracking-[0.14em] text-amberx-400 hover:bg-amberx-400/15"
          >
            RECARGAR DATOS
          </button>
        </div>
      )}
      <div className="grid items-start gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
        {/* navegación lateral */}
        <Reveal>
          <nav className="flex gap-1.5 overflow-x-auto pb-2 lg:sticky lg:top-24 lg:grid lg:overflow-visible lg:pb-0">
            <span className="mono-label mb-1">Configuración del sistema</span>
            {NAV.map((n) => {
              const Icon = n.icon;
              return (
                <a
                  key={n.id}
                  href={`#${n.id}`}
                  className="btn-press flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-md border border-transparent px-3 py-2 font-mono text-[10.5px] font-semibold tracking-[0.14em] text-fog-400 hover:border-ink-500 hover:bg-ink-850 hover:text-fog-100 lg:shrink"
                >
                  <Icon className="text-safety-500" /> {n.label.toUpperCase()}
                </a>
              );
            })}
            {flash && (
              <div className="plan-in mt-2 rounded-md border border-go-600/50 bg-go-600/10 px-3 py-2.5 font-mono text-[9.5px] font-semibold leading-relaxed tracking-[0.12em] text-go-400">
                {flash}
              </div>
            )}
          </nav>
        </Reveal>

        <div className="grid gap-12">
          {/* país de operación */}
          <Reveal>
            <section>
              <SectionTitle
                id="pais"
                icon={<IconRoute />}
                title="País de operación"
                desc="Define el mercado desde el que se planifican las nuevas órdenes. Cada mercado utiliza su catálogo de ciudades, moneda, locale y perfil operativo recomendado."
              />
              <div className="panel p-5">
                {market === null ? (
                  <div className="h-32 animate-pulse rounded-lg bg-ink-700" />
                ) : (
                  <>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                      {Object.values(COUNTRY_MARKETS).map((option) => {
                        const selected = option.code === market.code;
                        return (
                          <button
                            key={option.code}
                            onClick={() => void changeMarket(option.code)}
                            disabled={changingMarket || selected}
                            className={`btn-press rounded-lg border p-4 text-left disabled:cursor-default ${
                              selected
                                ? "border-safety-500 bg-safety-500/10"
                                : "border-ink-600 bg-ink-850 hover:border-safety-600 hover:bg-ink-750"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xl">{option.flag}</span>
                              {selected && <span className="rounded bg-safety-500 px-1.5 py-0.5 font-mono text-[8px] font-bold tracking-[0.12em] text-white">ACTIVO</span>}
                            </div>
                            <div className="mt-3 text-sm font-semibold text-fog-100">{option.name}</div>
                            <div className="mt-1 font-mono text-[10px] tracking-[0.1em] text-fog-500">
                              {option.currency} · {option.cities.length} PLAZAS
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-ink-600 bg-ink-950 px-4 py-3">
                      <p className="text-[12.5px] leading-relaxed text-fog-400">
                        Mercado activo: <span className="font-semibold text-fog-100">{market.flag} {market.name}</span> · moneda de cotización{" "}
                        <span className="font-mono text-safety-300">{market.currency}</span> · {market.cities.length} ciudades habilitadas.
                      </p>
                      {changingMarket && <span className="font-mono text-[10px] tracking-[0.12em] text-safety-300">ACTUALIZANDO…</span>}
                    </div>
                    <p className="mt-3 text-[11px] leading-relaxed text-fog-500">
                      Al cambiar de país se aplican los parámetros recomendados para ese mercado a las órdenes nuevas. Las operaciones históricas conservan su país, moneda y costo original.
                    </p>
                  </>
                )}
              </div>
            </section>
          </Reveal>

          {/* directorio de empresas */}
          <Reveal>
            <section>
              <SectionTitle
                id="empresas"
                icon={<IconBox />}
                title="Empresas y direcciones"
                desc="Administra los puntos operativos de clientes, proveedores y centros de distribución. La IA usará estas fichas para reconocer nombres y asociar la dirección física al plan antes de generar una orden."
              />
              <CompanyDirectory market={market} />
            </section>
          </Reveal>

          {/* tipos de material */}
          <Reveal>
            <section>
              <SectionTitle
                id="materiales"
                icon={<IconBox />}
                title="Tipos de material"
                desc="Catálogo que el motor usa para reconocer la mercancía de cada orden. Los tipos base son fijos; puedes agregar tipos personalizados con palabras clave y eliminarlos cuando ya no los uses."
              />
              <div className="panel overflow-hidden">
                <div className="border-b border-ink-600 bg-ink-850/60 px-4 py-3">
                  <span className="mono-label">Nuevo tipo de material</span>
                </div>
                <div className="grid gap-2.5 p-4 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_auto]">
                  <input
                    value={materialLabel}
                    onChange={(e) => {
                      setMaterialLabel(e.target.value);
                      setMaterialError(null);
                    }}
                    placeholder="Tipo de material (ej. Excavadoras)"
                    className="min-w-0 rounded-md border border-ink-500 bg-ink-950/70 px-3 py-2 text-[13px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none"
                  />
                  <input
                    value={materialKeywords}
                    onChange={(e) => {
                      setMaterialKeywords(e.target.value);
                      setMaterialError(null);
                    }}
                    placeholder="Palabras clave, separadas por coma"
                    className="min-w-0 rounded-md border border-ink-500 bg-ink-950/70 px-3 py-2 text-[13px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none"
                  />
                  <button
                    onClick={() => void addMaterial()}
                    disabled={savingMaterial}
                    className="btn-press rounded-md bg-safety-500 px-4 py-2 font-mono text-[10px] font-bold tracking-[0.14em] text-ink-950 hover:bg-safety-400 disabled:opacity-60"
                  >
                    {savingMaterial ? "GUARDANDO…" : "AGREGAR"}
                  </button>
                </div>
                <div className="flex flex-wrap gap-4 px-4 pb-3">
                  <label className="flex cursor-pointer items-center gap-2 text-[12px] text-fog-300">
                    <input type="checkbox" checked={materialRef} onChange={(e) => setMaterialRef(e.target.checked)} className="size-4 accent-safety-500" />
                    Cadena de frío (refrigerado)
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-[12px] text-fog-300">
                    <input type="checkbox" checked={materialHeavy} onChange={(e) => setMaterialHeavy(e.target.checked)} className="size-4 accent-safety-500" />
                    Carga pesada
                  </label>
                </div>
                {materialError && (
                  <div className="mx-4 mb-4 rounded-md border border-alarm-400/40 bg-alarm-400/10 px-3 py-2 text-[12.5px] text-alarm-400">{materialError}</div>
                )}

                <div className="border-t border-ink-600">
                  {materials === null ? (
                    <div className="grid gap-2 p-4">
                      {[0, 1, 2].map((i) => (
                        <div key={i} className="h-12 animate-pulse rounded-lg bg-ink-700" />
                      ))}
                    </div>
                  ) : (
                    <ul>
                      {materials.map((item) => (
                        <li key={item.label} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-ink-700 px-4 py-3 last:border-0">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-fog-100">{item.label}</span>
                            {item.keywords.length > 0 ? (
                              <span className="block truncate font-mono text-[10.5px] text-fog-500">reconoce: {item.keywords.join(", ")}</span>
                            ) : null}
                          </span>
                          {item.ref && (
                            <span className="rounded-sm border border-cyanx-400/40 bg-cyanx-400/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-[0.12em] text-cyanx-400">FRÍO</span>
                          )}
                          {item.heavy && (
                            <span className="rounded-sm border border-amberx-400/40 bg-amberx-400/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-[0.12em] text-amberx-400">PESADO</span>
                          )}
                          <span className="rounded-sm border border-ink-500 px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-[0.12em] text-fog-500">
                            {item.custom ? "PERSONALIZADO" : "CATÁLOGO BASE"}
                          </span>
                          {item.custom ? (
                            <button
                              onClick={() => void removeMaterial(item.label)}
                              className="btn-press flex items-center gap-1 rounded-md border border-ink-500 px-2 py-1 font-mono text-[9px] font-semibold tracking-[0.12em] text-fog-500 hover:border-alarm-400/60 hover:text-alarm-400"
                            >
                              <IconTrash /> ELIMINAR
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </section>
          </Reveal>

          {/* motor IA */}
          <Reveal>
            <section>
              <SectionTitle
                id="motor"
                icon={<IconGear />}
                title="Motor IA"
                desc="Parámetros operativos que el planificador aplica a cada frase interpretada: velocidades de tránsito, estructura de costos y recargos. Los cambios impactan los cronogramas nuevos de inmediato."
              />
              <div className="panel p-5">
                {form === null ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {FIELDS.map((f) => (
                      <div key={f.key} className="h-20 animate-pulse rounded-lg bg-ink-700" />
                    ))}
                  </div>
                ) : (
                  <>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {FIELDS.map((f) => (
                        <label key={f.key} className="panel-inset grid gap-1.5 px-3.5 py-3 focus-within:border-safety-600/60">
                          <span className="flex items-baseline justify-between">
                            <span className="mono-label">{f.label}</span>
                            <span className="font-mono text-[10px] text-safety-400">{f.unit === "MONEDA" ? (market?.currency ?? "MXN") : f.unit}</span>
                          </span>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={form[f.key]}
                            onChange={(e) => setForm((prev) => (prev ? { ...prev, [f.key]: e.target.value } : prev))}
                            className="w-full rounded-md border border-ink-500 bg-ink-950/70 px-3 py-2 font-mono text-sm font-semibold text-fog-100 focus:border-safety-500 focus:outline-none"
                          />
                          <span className="text-[11px] leading-snug text-fog-500">{f.hint}</span>
                        </label>
                      ))}
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <button
                        onClick={saveSettings}
                        disabled={saving}
                        className="btn-press flex items-center gap-2 rounded-md bg-safety-500 px-5 py-2.5 font-mono text-[11px] font-bold tracking-[0.16em] text-ink-950 hover:bg-safety-400 disabled:opacity-60"
                      >
                        {saving && <span className="size-3 animate-spin rounded-full border-2 border-ink-950/30 border-t-ink-950" />}
                        GUARDAR PARÁMETROS
                      </button>
                      <button
                        onClick={() => {
                          const next: Record<string, string> = {};
                          for (const f of FIELDS) next[f.key] = String(DEFAULT_PARAMS[f.key]);
                          setForm(next);
                          showFlash("VALORES BASE CARGADOS · FALTA GUARDAR");
                        }}
                        className="btn-press rounded-md border border-ink-500 px-5 py-2.5 font-mono text-[11px] font-semibold tracking-[0.16em] text-fog-400 hover:border-fog-500 hover:text-fog-100"
                      >
                        RESTAURAR BASE
                      </button>
                      <span className="font-mono text-[10px] tracking-[0.14em] text-fog-500">
                        APLICADO EN: /API/PLAN · CRONOGRAMAS NUEVOS
                      </span>
                    </div>
                  </>
                )}
              </div>
            </section>
          </Reveal>

          {/* usuarios */}
          <Reveal>
            <section>
              <SectionTitle
                id="usuarios"
                icon={<IconUsers />}
                title="Usuarios y accesos"
                desc="Plantilla del sistema: administra suspensiones y restablece PINs. Un usuario suspendido pierde todas sus sesiones de inmediato."
              />
              <div className="panel overflow-hidden">
                {users === null ? (
                  <div className="grid gap-2 p-4">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="h-14 animate-pulse rounded-lg bg-ink-700" />
                    ))}
                  </div>
                ) : (
                  <ul>
                    {users.map((u) => (
                      <li
                        key={u.id}
                        className={`flex flex-wrap items-center gap-3 border-b border-ink-600 px-4 py-3 last:border-0 ${u.active ? "" : "opacity-55"}`}
                      >
                        <span
                          className={`flex size-10 shrink-0 items-center justify-center rounded-md font-display text-base font-bold ${
                            u.role === "admin" ? "bg-safety-500 text-ink-950" : "border border-cyanx-400/40 bg-cyanx-400/15 text-cyanx-400"
                          }`}
                        >
                          {u.name.split(" ").slice(0, 2).map((p) => p[0]).join("").toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-fog-100">{u.name}</span>
                            <span
                              className={`rounded-sm border px-1.5 py-px font-mono text-[9px] font-semibold tracking-[0.14em] ${
                                u.role === "admin"
                                  ? "border-safety-600/50 bg-safety-500/10 text-safety-400"
                                  : "border-cyanx-400/40 bg-cyanx-400/10 text-cyanx-400"
                              }`}
                            >
                              {u.role === "admin" ? "ADMINISTRADOR" : "CONDUCTOR"}
                            </span>
                            {!u.active && (
                              <span className="rounded-sm border border-alarm-400/40 bg-alarm-400/10 px-1.5 py-px font-mono text-[9px] font-semibold tracking-[0.14em] text-alarm-400">
                                SUSPENDIDO
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 truncate font-mono text-[10.5px] text-fog-500">
                            @{u.username} · {u.vehicle ?? "Sin unidad"} · {u.plate ?? "—"}
                          </div>
                        </div>
                        {pinShown?.id === u.id && (
                          <span className="plan-in rounded-md border border-go-600/50 bg-go-600/10 px-2.5 py-1 font-mono text-[11px] font-bold text-go-400">
                            NUEVO PIN: {pinShown.pin}
                          </span>
                        )}
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => resetPin(u)}
                            className="btn-press rounded-md border border-ink-500 px-3 py-1.5 font-mono text-[9.5px] font-semibold tracking-[0.14em] text-fog-400 hover:border-safety-600 hover:text-safety-400"
                          >
                            NUEVO PIN
                          </button>
                          <button
                            role="switch"
                            aria-checked={u.active}
                            onClick={() => patchUser(u.id, { active: !u.active })}
                            className={`btn-press relative h-6 w-11 rounded-full border transition-colors ${
                              u.active ? "border-go-600/60 bg-go-600/25" : "border-ink-500 bg-ink-700"
                            }`}
                            title={u.active ? "Suspender usuario" : "Reactivar usuario"}
                          >
                            <span
                              className={`absolute top-0.5 size-4.5 rounded-full transition-all duration-200 ${
                                u.active ? "left-[22px] bg-go-400" : "left-0.5 bg-fog-500"
                              }`}
                            />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </Reveal>

          {/* sesiones */}
          <Reveal>
            <section>
              <SectionTitle
                id="sesiones"
                icon={<IconLock />}
                title="Sesiones activas"
                desc="Todo acceso autenticado queda registrado. Revoca cualquier sesión sospechosa: el dispositivo sale del sistema al instante."
              />
              <div className="panel overflow-hidden">
                {sessions === null ? (
                  <div className="p-4">
                    <div className="h-14 animate-pulse rounded-lg bg-ink-700" />
                  </div>
                ) : sessions.length === 0 ? (
                  <p className="px-4 py-8 text-center text-[13px] text-fog-500">No hay sesiones activas en este momento.</p>
                ) : (
                  <ul>
                    {sessions.map((s) => (
                      <li key={s.token} className="flex flex-wrap items-center gap-3 border-b border-ink-600 px-4 py-3 last:border-0">
                        <span
                          className={`flex size-2.5 shrink-0 rounded-full ${s.role === "admin" ? "bg-safety-500" : "bg-cyanx-400"}`}
                        />
                        <div className="min-w-0 flex-1">
                          <span className="text-sm font-bold text-fog-100">{s.name}</span>
                          <span className="ml-2 font-mono text-[10px] tracking-[0.14em] text-fog-500">
                            {s.role === "admin" ? "ADMINISTRADOR" : "CONDUCTOR"}
                          </span>
                          <div className="mt-0.5 font-mono text-[10.5px] text-fog-500">
                            inicio {fmtDateTime(s.createdAt)} h · expira {fmtDateTime(s.expiresAt)} h
                          </div>
                        </div>
                        <button
                          onClick={() => revoke(s.token)}
                          className="btn-press flex items-center gap-1.5 rounded-md border border-ink-500 px-3 py-1.5 font-mono text-[9.5px] font-semibold tracking-[0.14em] text-fog-400 hover:border-alarm-400/60 hover:text-alarm-400"
                        >
                          <IconLock /> REVOCAR
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </Reveal>

          {/* red */}
          <Reveal>
            <section>
              <SectionTitle
                id="red"
                icon={<IconRoute />}
                title="Red y cobertura"
                desc={`Actividad por plaza en ${market?.name ?? "el mercado activo"}. Totales: ${totals.ops} operaciones · ${fmtNum(totals.km)} km · ${totals.done} entregadas.`}
              />
              <div className="panel overflow-hidden">
                <div className="max-h-[360px] overflow-auto">
                  <table className="w-full text-left">
                    <thead className="sticky top-0 bg-ink-850">
                      <tr className="mono-label">
                        <th className="px-4 py-2.5 font-medium">Código</th>
                        <th className="px-2 py-2.5 font-medium">Plaza</th>
                        <th className="px-2 py-2.5 text-right font-medium">Operaciones</th>
                        <th className="hidden px-4 py-2.5 text-right font-medium sm:table-cell">Km vinculados</th>
                      </tr>
                    </thead>
                    <tbody>
                      {getCitiesForCountry(market?.code).map((c) => {
                        const n = network.get(c.code);
                        return (
                          <tr key={c.code} className="border-t border-ink-700 transition-colors hover:bg-ink-850/70">
                            <td className="px-4 py-2 font-mono text-[11px] font-bold text-safety-400">{c.code}</td>
                            <td className="px-2 py-2 text-[13px] font-semibold text-fog-100">{c.name}</td>
                            <td className="px-2 py-2 text-right font-mono text-[12px] text-fog-200">{n?.ops ?? 0}</td>
                            <td className="hidden px-4 py-2 text-right font-mono text-[12px] text-fog-400 sm:table-cell">
                              {n?.km ? fmtNum(n.km) : "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </Reveal>

          {/* mantenimiento */}
          <Reveal>
            <section>
              <SectionTitle
                id="peligro"
                icon={<IconZap />}
                title="Mantenimiento"
                desc="Zona de riesgo: acciones irreversibles sobre la base de operaciones. Usuarios, sesiones y parámetros no se tocan."
              />
              <div className="panel border-alarm-400/30 p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-md border border-alarm-400/40 bg-alarm-400/10 text-lg text-alarm-400">
                      <IconTrash />
                    </span>
                    <div>
                      <div className="text-sm font-bold text-fog-100">Purgar todas las operaciones</div>
                      <div className="text-[12px] text-fog-500">
                        Elimina {totals.ops} operaciones y sus cronogramas. La red queda en ceros.
                      </div>
                    </div>
                  </div>
                  {confirmPurge ? (
                    <div className="flex gap-2">
                      <button
                        onClick={purge}
                        className="btn-press rounded-md bg-alarm-400 px-4 py-2.5 font-mono text-[10.5px] font-bold tracking-[0.14em] text-ink-950 hover:brightness-110"
                      >
                        SÍ, PURGAR TODO
                      </button>
                      <button
                        onClick={() => setConfirmPurge(false)}
                        className="btn-press rounded-md border border-ink-500 px-4 py-2.5 font-mono text-[10.5px] font-semibold tracking-[0.14em] text-fog-400 hover:text-fog-100"
                      >
                        CANCELAR
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmPurge(true)}
                      className="btn-press rounded-md border border-alarm-400/50 px-4 py-2.5 font-mono text-[10.5px] font-semibold tracking-[0.14em] text-alarm-400 hover:bg-alarm-400/10"
                    >
                      INICIAR PURGA
                    </button>
                  )}
                </div>
                <p className="mt-4 flex items-center gap-2 border-t border-dashed border-ink-600 pt-3 font-mono text-[10px] tracking-[0.14em] text-fog-500">
                  <IconTruck className="text-safety-500" /> LOS CONDUCTORES VERÁN SU TABLERO VACÍO HASTA LA PRÓXIMA PLANIFICACIÓN
                </p>
              </div>
            </section>
          </Reveal>
        </div>
      </div>
    </main>
  );
}
