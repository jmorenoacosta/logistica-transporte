"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { PlanResponse } from "@/lib/types";
import type { CompanyLocation, CountryMarket, MaterialType } from "@/lib/planner";
import { analyzePhrase, tryInterpret } from "@/lib/planner";
import { fmtDateTime } from "@/lib/format";
import { CompanyModal } from "./CompanyModal";
import { MaterialModal } from "./MaterialModal";
import { IconBox, IconCheck, IconPin, IconSnow, IconSpark, IconTruck, IconZap } from "./icons";

const STAGES = ["Interpretando instrucción", "Validando ubicaciones", "Asignando recursos", "Construyendo cronograma"];

const SAMPLES = [
  "Recoger 6 pallets de electrónicos en Querétaro y entregar en Monterrey mañana a las 8 am, urgente",
  "Recolectar 12 cajas de medicamentos en CDMX para entregar en Puebla pasado mañana por la mañana",
  "Necesito recoger 2 toneladas de maquinaria en Guadalajara y llevarla a Tijuana el viernes a las 10",
  "Pickup de 8 tarimas de alimentos refrigerados en Mérida, entregar en Cancún hoy a las 16:00",
];

type PointRole = "origin" | "destination";

function Entity({ label, value, warn }: { label: string; value: React.ReactNode; warn?: boolean }) {
  return (
    <div className="grid grid-cols-[108px_minmax(0,1fr)] gap-3 border-b border-ink-700 py-2.5 last:border-0">
      <span className="mono-label pt-0.5">{label}</span>
      <span className={`min-w-0 truncate text-right text-[13px] font-medium ${warn ? "text-amberx-400" : "text-fog-100"}`}>{value}</span>
    </div>
  );
}

function pointLabel(role: PointRole) {
  return role === "origin" ? "origen" : "destino";
}

/** Propone el nombre comercial escrito antes de la ciudad detectada. */
function guessCompanyName(phrase: string, role: PointRole, cityCode: string | undefined, market: CountryMarket | null): string {
  if (!market || !cityCode) return "";
  const city = market.cities.find((item) => item.code === cityCode);
  if (!city) return "";
  const normalizedPhrase = phrase
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const aliases = [city.name, ...city.aliases]
    .map((value) => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""))
    .sort((a, b) => b.length - a.length);
  const positions = aliases.map((alias) => normalizedPhrase.lastIndexOf(alias)).filter((index) => index >= 0);
  const cityIndex = role === "origin" ? Math.min(...positions) : Math.max(...positions);
  if (!Number.isFinite(cityIndex)) return "";

  const beforeCity = phrase.slice(0, cityIndex);
  const commands = role === "origin"
    ? /\b(?:recoger|recolectar|retirar|pickup|cargar)\b/gi
    : /\b(?:entregar|entrega|llevar|destino|trasladar)\b/gi;
  const matches = [...beforeCity.matchAll(commands)];
  const start = matches.length ? (matches[matches.length - 1].index ?? 0) + matches[matches.length - 1][0].length : 0;
  let candidate = beforeCity.slice(start)
    .replace(/^\s*(?:en|a|de)\s+/i, "")
    .replace(/^\s*\d+(?:[.,]\d+)?\s*(?:pallets?|tarimas?|cajas?|toneladas?|tons?|kg|kilos|piezas?|unidades?|bultos?)\s*(?:de\s+)?/i, "")
    .replace(/^\s*(?:mercanc[ií]a\s+)?de\s+/i, "")
    .replace(/\s+(?:en|a)\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (/\b(?:entregar|llevar|destino)\b/i.test(candidate) || candidate.length < 3 || candidate.length > 70) return "";
  return candidate;
}

export function Console({
  onPlanned,
  onCompanyCreated,
  market,
  companies,
}: {
  onPlanned: (p: PlanResponse) => void;
  onCompanyCreated: (company: CompanyLocation) => void;
  market: CountryMarket | null;
  companies: CompanyLocation[];
}) {
  const [phrase, setPhrase] = useState("");
  const [stage, setStage] = useState(-1);
  const [error, setError] = useState<string | null>(null);
  const [originCompany, setOriginCompany] = useState<CompanyLocation | null>(null);
  const [destinationCompany, setDestinationCompany] = useState<CompanyLocation | null>(null);
  const [editingPoint, setEditingPoint] = useState<PointRole | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [companyAddress, setCompanyAddress] = useState("");
  const [savingCompany, setSavingCompany] = useState(false);
  const [companyMessage, setCompanyMessage] = useState<string | null>(null);
  const [modalFor, setModalFor] = useState<{ name: string; address: string; city: string } | null>(null);
  const [materialModal, setMaterialModal] = useState<{ label: string } | null>(null);
  const [successFlash, setSuccessFlash] = useState<string | null>(null);
  const [extraMaterials, setExtraMaterials] = useState<MaterialType[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  // Materiales personalizados: se cargan una vez y se refuerzan al registrar nuevos.
  const loadMaterials = useCallback(() => {
    fetch("/api/settings/materials")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const list = (data?.materials ?? []) as MaterialType[];
        setExtraMaterials(list.filter((item) => item.custom));
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    loadMaterials();
  }, [loadMaterials]);

  const live = useMemo(
    () => (phrase.trim().length >= 8 ? tryInterpret(phrase, undefined, market ?? undefined, companies, { origin: originCompany ?? undefined, destination: destinationCompany ?? undefined }, extraMaterials) : null),
    [phrase, market, companies, originCompany, destinationCompany, extraMaterials],
  );
  const busy = stage >= 0;

  // Análisis local y síncrono (sin red): máximo rendimiento mientras escribes.
  const analysis = useMemo(
    () => (phrase.trim().length >= 8 ? analyzePhrase(phrase, companies, market ?? undefined, { origin: originCompany ?? undefined, destination: destinationCompany ?? undefined }, extraMaterials) : null),
    [phrase, companies, market, originCompany, destinationCompany, extraMaterials],
  );
  const blocked = Boolean(analysis && analysis.missing.length > 0);

  // Ciudad única en la frase → preseleccionada al registrar una empresa.
  const phraseCity = useMemo(() => {
    if (!live || !market) return "";
    const codes = new Set([live.originCode, live.destCode]);
    if (codes.size !== 1) return "";
    return market.cities.find((city) => city.code === [...codes][0])?.name ?? "";
  }, [live, market]);

  // Para cada empresa no registrada: ciudad más cercana al nombre en la frase.
  const cityNearIndex = useCallback(
    (index: number): string => {
      if (!market) return "";
      const tail = phrase.slice(index, index + 80).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      for (const city of market.cities) {
        for (const alias of [city.name, ...city.aliases]) {
          const a = alias.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          if (a.length >= 3 && tail.includes(a)) return city.name;
        }
      }
      return phraseCity;
    },
    [market, phrase, phraseCity],
  );

  // Dirección más cercana al nombre de la empresa en la frase.
  const addressNearIndex = useCallback(
    (index: number): string => {
      const spans = analysis?.addressSpans ?? [];
      if (spans.length === 0) return "";
      let best = "";
      let bestDistance = Number.POSITIVE_INFINITY;
      for (const span of spans) {
        const distance = Math.abs(span.start - index);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = span.text;
        }
      }
      return best;
    },
    [analysis?.addressSpans],
  );

  const detectedOrigin = useMemo(
    () => (live?.originCompany ? companies.find((company) => company.name === live.originCompany) ?? null : null),
    [live?.originCompany, companies],
  );
  const detectedDestination = useMemo(
    () => (live?.destinationCompany ? companies.find((company) => company.name === live.destinationCompany) ?? null : null),
    [live?.destinationCompany, companies],
  );

  function selectedFor(role: PointRole) {
    return role === "origin" ? originCompany : destinationCompany;
  }

  function setSelected(role: PointRole, company: CompanyLocation | null) {
    if (role === "origin") setOriginCompany(company);
    else setDestinationCompany(company);
  }

  function openCompanyForm(role: PointRole) {
    const selected = selectedFor(role);
    const location = role === "origin" ? live?.origin : live?.destination;
    const city = role === "origin" ? live?.originCode : live?.destCode;
    const suggestion = guessCompanyName(phrase, role, city, market);
    setEditingPoint(role);
    setCompanyName((selected?.name ?? suggestion) || (location && location !== city ? location : ""));
    setCompanyAddress(selected?.address ?? "");
    setCompanyMessage(null);
  }

  async function saveCompany() {
    if (!editingPoint || !live || savingCompany) return;
    const city = editingPoint === "origin" ? live.originCode : live.destCode;
    if (companyName.trim().length < 2 || companyAddress.trim().length < 4) {
      setCompanyMessage("Indica nombre comercial y una dirección física completa.");
      return;
    }

    setSavingCompany(true);
    setCompanyMessage(null);
    try {
      const response = await fetch("/api/companies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: companyName.trim(), address: companyAddress.trim(), city, country: market?.code ?? "MX" }),
      });
      const data = await response.json();
      const company = (data.company ?? null) as CompanyLocation | null;
      // Un 409 devuelve la empresa existente; se reutiliza en vez de duplicarla.
      if (!response.ok && !(response.status === 409 && company)) throw new Error(data.error ?? "No se pudo guardar la empresa.");
      if (!company) throw new Error("No se recibió la ficha de empresa.");

      setSelected(editingPoint, company);
      onCompanyCreated(company);
      setCompanyMessage(`${company.name} se guardó y se usará como ${pointLabel(editingPoint)} en esta orden.`);
      setEditingPoint(null);
    } catch (err) {
      setCompanyMessage(err instanceof Error ? err.message : "No se pudo registrar la empresa.");
    } finally {
      setSavingCompany(false);
    }
  }

  async function run() {
    const text = phrase.trim();
    if (busy) return;
    if (text.length < 12) {
      setError("Describe la carga, el origen y el destino para generar el cronograma.");
      return;
    }
    if (!live) {
      setError("No se pudo identificar la ruta. Revisa las ciudades o registra el punto operativo.");
      return;
    }
    if (blocked && analysis) {
      setError(`No se puede crear la operación. ${analysis.missing.join(" ")}`);
      return;
    }

    setError(null);
    setStage(0);
    timers.current = STAGES.map((_, i) => setTimeout(() => setStage(i), i * 380));
    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phrase: text,
          originCompanyId: originCompany?.id,
          destinationCompanyId: destinationCompany?.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se pudo generar el cronograma.");
      await new Promise((resolve) => setTimeout(resolve, 240));
      onPlanned(data as PlanResponse);
      setPhrase("");
      setOriginCompany(null);
      setDestinationCompany(null);
      setCompanyMessage(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado al planificar.");
    } finally {
      timers.current.forEach(clearTimeout);
      setStage(-1);
    }
  }

  function renderCompanyPoint(role: PointRole) {
    if (!live) return null;
    const selected = selectedFor(role);
    const detected = role === "origin" ? detectedOrigin : detectedDestination;
    const city = role === "origin" ? live.originCode : live.destCode;
    const location = role === "origin" ? live.origin : live.destination;
    const known = selected ?? detected;

    return (
      <div className={`rounded-md border p-3 ${known ? "border-go-600/45 bg-go-600/8" : "border-ink-600 bg-ink-850"}`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              {role === "origin" ? <IconPin className="text-safety-300" /> : <IconBox className="text-safety-300" />}
              <span className="mono-label">Empresa de {pointLabel(role)}</span>
            </div>
            {known ? (
              <>
                <p className="mt-1 truncate text-[13px] font-semibold text-fog-100">{known.name}</p>
                <p className="mt-0.5 truncate text-[11px] text-fog-500">{known.address}</p>
              </>
            ) : (
              <>
                <p className="mt-1 text-[12px] text-fog-200">Sin empresa asociada · {location} ({city})</p>
                <p className="mt-0.5 text-[11px] leading-snug text-fog-500">Puedes continuar con la ciudad o guardar la empresa ahora para reutilizar su dirección.</p>
              </>
            )}
          </div>
          {known && <IconCheck className="shrink-0 text-go-400" />}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {companies.length > 0 && (
            <select
              value={selected?.id ?? ""}
              onChange={(event) => {
                const company = companies.find((item) => item.id === event.target.value) ?? null;
                setSelected(role, company);
                setCompanyMessage(null);
              }}
              className="min-w-0 max-w-full rounded-md border border-ink-600 bg-ink-950 px-2 py-1.5 text-[11px] text-fog-200 focus:border-safety-500 focus:outline-none"
            >
              <option value="">Usar empresa detectada / sin asociar</option>
              {companies.filter((company) => company.cityCode === city).map((company) => (
                <option key={company.id} value={company.id}>{company.name}</option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => openCompanyForm(role)}
            className="btn-press rounded-md border border-safety-600/60 px-2.5 py-1.5 font-mono text-[9.5px] font-semibold tracking-[0.1em] text-safety-300 hover:bg-safety-500/10"
          >
            {known ? "CAMBIAR / EDITAR" : "+ REGISTRAR EMPRESA"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void run();
        }}
        className="panel flex min-w-0 flex-col p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="mono-label">Instrucción logística</p>
            <h3 className="mt-1 text-lg font-semibold text-fog-100">Describe la recolección que necesitas programar</h3>
          </div>
          <span className="flex items-center gap-1.5 rounded-md border border-go-600/40 bg-go-600/10 px-2.5 py-1 font-mono text-[9px] font-semibold tracking-[0.12em] text-go-400">
            <span className="size-1.5 rounded-full bg-go-400" /> {market ? `${market.flag} ${market.currency}` : "MOTOR DISPONIBLE"}
          </span>
        </div>

        <label className="mt-5 block">
          <span className="sr-only">Orden de recolección</span>
          <textarea
            value={phrase}
            onChange={(e) => {
              setPhrase(e.target.value);
              setError(null);
              setCompanyMessage(null);
              setSuccessFlash(null);
            }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                void run();
              }
            }}
            rows={4}
            placeholder="Ejemplo: Recoger 6 pallets de Grupo Andina Logística en Querétaro y entregar en Monterrey mañana a las 8 am."
            className="w-full resize-none rounded-md border border-ink-600 bg-ink-950 px-4 py-3 text-[14px] leading-relaxed text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none focus:ring-2 focus:ring-safety-500/20"
          />
        </label>

        {live && !busy && (
          <section className="mt-4 border-t border-ink-700 pt-4" aria-label="Empresas asociadas antes de generar">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="mono-label">Puntos operativos</p>
                <p className="mt-1 text-[12px] text-fog-400">Asocia empresas y direcciones antes de generar la orden. Quedarán guardadas para futuras operaciones.</p>
              </div>
              <span className="rounded bg-ink-750 px-2 py-1 font-mono text-[9px] tracking-[0.1em] text-fog-400">{companies.length} EN DIRECTORIO</span>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {renderCompanyPoint("origin")}
              {renderCompanyPoint("destination")}
            </div>

            {editingPoint && (
              <div className="plan-in mt-3 rounded-md border border-safety-600/50 bg-safety-500/5 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-fog-100">Registrar empresa de {pointLabel(editingPoint)} · {editingPoint === "origin" ? live.originCode : live.destCode}</span>
                  <button type="button" onClick={() => setEditingPoint(null)} className="text-[11px] text-fog-500 hover:text-fog-100">Cancelar</button>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1.2fr_auto]">
                  <input autoFocus value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Nombre de empresa" className="min-w-0 rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[13px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none" />
                  <input value={companyAddress} onChange={(e) => setCompanyAddress(e.target.value)} placeholder="Dirección física, número y referencia" className="min-w-0 rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[13px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none" />
                  <button type="button" onClick={() => void saveCompany()} disabled={savingCompany} className="btn-press rounded-md bg-safety-500 px-4 py-2 font-mono text-[10px] font-bold tracking-[0.12em] text-white disabled:opacity-60">
                    {savingCompany ? "GUARDANDO…" : "GUARDAR"}
                  </button>
                </div>
              </div>
            )}
            {companyMessage && <p className={`mt-2 text-[12px] ${companyMessage.includes("guardó") ? "text-go-400" : "text-alarm-400"}`}>{companyMessage}</p>}
          </section>
        )}

        {analysis && analysis.unknownCompanies.length > 0 && !busy && (
          <section className="mt-4 rounded-md border border-amberx-400/40 bg-amberx-400/5 p-4" aria-label="Empresas por registrar">
            <p className="mono-label text-amberx-400">Empresas detectadas sin dirección</p>
            <p className="mt-1 text-[12px] leading-snug text-fog-400">
              El motor distinguió estos nombres de empresa del resto de la frase. Si la frase ya incluye dirección o ciudad, el
              formulario llega prellenado: revisa y guarda con un clic para crear la operación y reutilizarla después.
            </p>
            <div className="mt-3 grid gap-2">
              {analysis.unknownCompanies.map((candidate) => {
                const detail = analysis.unknownCompanyDetails.find((item) => item.name === candidate);
                const prefilledAddress = detail ? addressNearIndex(detail.index) : "";
                const prefilledCity = detail ? cityNearIndex(detail.index) : phraseCity;
                const prefilled = Boolean(prefilledAddress || prefilledCity);
                return (
                  <div key={candidate} className="flex min-w-0 flex-col gap-2 rounded-md border border-ink-600 bg-ink-950 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <span className="min-w-0 truncate text-[13px] font-semibold text-fog-100">{candidate}</span>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {prefilled && (
                        <span className="font-mono text-[9px] tracking-[0.12em] text-go-400">
                          {prefilledAddress && prefilledCity ? "TODO PRELLENADO" : "PARCIALMENTE PRELLENADO"}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setModalFor({ name: candidate, address: prefilledAddress, city: prefilledCity })}
                        className="btn-press rounded-md bg-amberx-400 px-3.5 py-1.5 font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink-950 hover:brightness-110"
                      >
                        {prefilled ? "REVISAR Y REGISTRAR" : "REGISTRAR CON DIRECCIÓN"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {analysis && !analysis.cargoLabel && !busy && (
          <section className="mt-4 rounded-md border border-cyanx-400/40 bg-cyanx-400/5 p-4" aria-label="Material no reconocido">
            <p className="mono-label text-cyanx-400">Tipo de material no reconocido</p>
            {analysis.materialSuggestion ? (
              <>
                <p className="mt-1 text-[12px] leading-snug text-fog-400">
                  El motor cree que <strong className="text-fog-100">«{analysis.materialSuggestion}»</strong> es el material de esta orden.
                  Regístralo con un clic y quedará disponible para esta y futuras operaciones.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setMaterialModal({ label: analysis.materialSuggestion ?? "" })}
                    className="btn-press rounded-md bg-cyanx-400 px-3.5 py-1.5 font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink-950 hover:brightness-110"
                  >
                    SÍ, REGISTRAR «{analysis.materialSuggestion.toUpperCase()}»
                  </button>
                  <button
                    type="button"
                    onClick={() => setMaterialModal({ label: "" })}
                    className="btn-press rounded-md border border-cyanx-400/50 px-3.5 py-1.5 font-mono text-[9.5px] font-semibold tracking-[0.12em] text-cyanx-400 hover:bg-cyanx-400/10"
                  >
                    NO, ES OTRO MATERIAL
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="mt-1 text-[12px] leading-snug text-fog-400">
                  El catálogo del motor no reconoce la mercancía descrita. Regístrala con palabras clave y quedará disponible para esta y futuras operaciones.
                </p>
                <button
                  type="button"
                  onClick={() => setMaterialModal({ label: "" })}
                  className="btn-press mt-3 rounded-md bg-cyanx-400 px-3.5 py-1.5 font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink-950 hover:brightness-110"
                >
                  + AGREGAR TIPO DE MATERIAL
                </button>
              </>
            )}
          </section>
        )}

        {analysis && analysis.missing.length > 0 && !busy && (
          <div className="mt-4 rounded-md border border-alarm-400/40 bg-alarm-400/10 px-3.5 py-3" role="alert">
            <p className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-alarm-400">OPERACIÓN BLOQUEADA · DATOS MÍNIMOS PENDIENTES</p>
            <ul className="mt-1.5 grid gap-1 text-[12.5px] leading-snug text-alarm-400">
              {analysis.missing.map((item) => (
                <li key={item}>• {item}</li>
              ))}
            </ul>
          </div>
        )}

        {error && <div className="mt-3 rounded-md border border-alarm-400/40 bg-alarm-400/10 px-3.5 py-2.5 text-[13px] font-medium text-alarm-400">{error}</div>}

        {successFlash && (
          <div className="plan-in mt-3 flex items-center gap-2 rounded-md border border-go-600/50 bg-go-600/10 px-3.5 py-2.5 text-[12.5px] font-medium text-go-400" role="status">
            <IconCheck className="shrink-0" /> {successFlash}
          </div>
        )}

        <div className="mt-4 border-t border-ink-700 pt-4">
          <p className="mono-label">Ejemplos rápidos</p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {SAMPLES.map((sample, i) => (
              <button key={sample} type="button" onClick={() => { setPhrase(sample); setError(null); }} className="btn-press min-w-0 rounded-md border border-ink-600 bg-ink-850 px-2.5 py-2 text-left text-[11px] text-fog-400 hover:border-safety-600 hover:text-fog-100" title={sample}>
                <span className="block font-mono text-[9px] tracking-[0.1em] text-safety-300">EJEMPLO {i + 1}</span>
                <span className="mt-0.5 block truncate">{["Electrónicos", "Medicamentos", "Maquinaria", "Refrigerado"][i]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-3 border-t border-ink-700 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="font-mono text-[10px] tracking-[0.1em] text-fog-500">
            {phrase.trim() ? `${phrase.trim().length} CARACTERES` : "PENDIENTE DE INSTRUCCIÓN"}
            <span className="ml-3 hidden sm:inline">CTRL + ENTER PARA PROGRAMAR</span>
          </div>
          <button
            type="submit"
            disabled={busy || blocked}
            title={blocked && analysis ? analysis.missing.join(" ") : undefined}
            className="btn-press flex w-full items-center justify-center gap-2 rounded-md bg-safety-500 px-5 py-2.5 font-mono text-[11px] font-bold tracking-[0.12em] text-white hover:bg-safety-400 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            {busy ? (
              <><span className="size-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" /> GENERANDO</>
            ) : blocked ? (
              <><IconZap /> COMPLETA LOS DATOS MÍNIMOS</>
            ) : (
              <><IconSpark /> GENERAR CRONOGRAMA</>
            )}
          </button>
        </div>
      </form>

      <aside className={`panel min-w-0 p-5 sm:p-6 ${busy ? "scanwrap" : ""}`} aria-live="polite">
        <div className="flex items-center justify-between border-b border-ink-700 pb-3">
          <div>
            <p className="mono-label">Validación previa</p>
            <h3 className="mt-1 text-sm font-semibold text-fog-100">Datos detectados</h3>
          </div>
          {live && !busy && <span className="rounded-md bg-go-600/10 px-2 py-1 font-mono text-[9px] font-semibold tracking-[0.1em] text-go-400">{Math.round(live.confidence * 100)}% CONFIANZA</span>}
        </div>

        {busy ? (
          <div className="grid gap-3 py-6">
            {STAGES.map((label, i) => (
              <div key={label} className="flex items-center gap-3">
                <span className={`flex size-5 items-center justify-center rounded-full border font-mono text-[9px] ${i < stage ? "border-go-600 bg-go-600/10 text-go-400" : i === stage ? "border-safety-500 bg-safety-500/10 text-safety-300" : "border-ink-600 text-fog-500"}`}>{i < stage ? <IconCheck className="text-[10px]" /> : i + 1}</span>
                <span className={`text-[13px] ${i <= stage ? "text-fog-100" : "text-fog-500"}`}>{label}</span>
              </div>
            ))}
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-ink-700"><div className="progress-anim h-full bg-safety-500" style={{ width: `${((stage + 1) / STAGES.length) * 100}%` }} /></div>
          </div>
        ) : live ? (
          <div className="pt-2">
            <Entity label="Origen" value={live.origin} />
            {live.originAddress && <Entity label="Dirección origen" value={live.originAddress} />}
            <Entity label="Destino" value={live.destination} />
            {live.destinationAddress && <Entity label="Dirección destino" value={live.destinationAddress} />}
            {analysis && analysis.addresses.length > 0 && (
              <Entity label="Direcciones" value={analysis.addresses.join(" · ")} />
            )}
            {analysis && analysis.matchedByAddress.length > 0 && (
              <Entity
                label="Empresa por dirección"
                value={<span className="inline-flex items-center gap-1.5 text-go-400"><IconCheck className="text-xs" /> {analysis.matchedByAddress.map((item) => item.company.name).join(", ")}</span>}
              />
            )}
            <Entity label="Recolección" value={fmtDateTime(live.pickupAt)} warn={!live.explicitDate} />
            <Entity label="Material" value={analysis?.cargoLabel ?? live.cargoLabel} warn={!analysis?.cargoLabel} />
            <Entity label="Cantidad / peso" value={analysis?.quantityText ?? `${live.quantity} ${live.unit}`} warn={!analysis?.quantityText} />
            <Entity label="Unidad" value={<span className="inline-flex items-center gap-1.5"><IconTruck className="text-safety-300" /> {live.vehicle}</span>} />
            {live.priority === "urgente" && <Entity label="Prioridad" value={<span className="inline-flex items-center gap-1 text-alarm-400"><IconZap /> Urgente</span>} />}
            {live.refrigerated && <Entity label="Control térmico" value={<span className="inline-flex items-center gap-1 text-cyanx-400"><IconSnow /> Cadena de frío</span>} />}

            {analysis && (
              <div className="mt-3 rounded-md border border-ink-600 bg-ink-950 p-3">
                <p className="mono-label">Requisitos mínimos de la operación</p>
                <ul className="mt-2 grid gap-1.5">
                  {[
                    { ok: Boolean(analysis.originCompany || analysis.addresses.length > 0), label: "Punto de recogida (empresa o dirección)" },
                    { ok: analysis.unknownCompanies.length === 0, label: "Empresas registradas" },
                    { ok: Boolean(analysis.cargoLabel), label: "Tipo de material" },
                    { ok: Boolean(analysis.quantityText), label: "Cantidad o peso" },
                  ].map((row) => (
                    <li key={row.label} className="flex items-center gap-2 text-[12px]">
                      <span className={`flex size-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${row.ok ? "bg-go-600/20 text-go-400" : "bg-alarm-400/15 text-alarm-400"}`}>
                        {row.ok ? "✓" : "!"}
                      </span>
                      <span className={row.ok ? "text-fog-200" : "text-alarm-400"}>{row.label}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <div className="flex min-h-[285px] flex-col justify-center py-6">
            <div className="flex size-10 items-center justify-center rounded-md bg-ink-750 text-safety-300"><IconTruck className="text-xl" /></div>
            <h4 className="mt-4 text-sm font-semibold text-fog-100">Esperando una instrucción</h4>
            <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-fog-500">Escribe una orden para revisar la ruta y, antes de generar, asociar las empresas y direcciones físicas de cada punto.</p>
          </div>
        )}
      </aside>

      {modalFor && (
        <CompanyModal
          suggestedName={modalFor.name}
          suggestedCity={modalFor.city}
          suggestedAddress={modalFor.address}
          market={market}
          onClose={() => setModalFor(null)}
          onSaved={(company) => {
            onCompanyCreated(company);
            setModalFor(null);
            setError(null);
            setSuccessFlash(`«${company.name}» registrada con su dirección: la operación ya puede generarse.`);
          }}
        />
      )}

      {materialModal && (
        <MaterialModal
          suggestedLabel={materialModal.label}
          onClose={() => setMaterialModal(null)}
          onSaved={(materials) => {
            setExtraMaterials(materials.filter((item) => item.custom));
            setMaterialModal(null);
            setError(null);
            if (materialModal.label) {
              setSuccessFlash(`«${materialModal.label}» registrado como tipo de material: la operación ya puede generarse.`);
            }
          }}
        />
      )}
    </div>
  );
}
