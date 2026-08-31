"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { PlanResponse } from "@/lib/types";
import type { CompanyLocation, CountryMarket } from "@/lib/planner";
import { tryInterpret } from "@/lib/planner";
import {
  auditOrder,
  captureOrder,
  detectTaskKind,
  type CaptureResult,
  type OrderAudit,
  type PointRole,
} from "@/lib/extraction";
import { suggestMaterialName, type MaterialRule } from "@/lib/materials";
import type { MaterialDTO } from "@/lib/materials-service";
import { fmtDateTime } from "@/lib/format";
import { CompanyRegisterModal, type CompanyDraft } from "./CompanyRegisterModal";
import { MaterialRegisterModal } from "./MaterialRegisterModal";
import { IconBox, IconCheck, IconPin, IconSpark, IconTruck } from "./icons";

const SAMPLES = [
  {
    tag: "Electrónicos",
    text: "Recoger 6 pallets de electrónicos en Av. Industria 120, Querétaro y entregar en Monterrey mañana a las 8 am, urgente",
  },
  {
    tag: "Medicamentos",
    text: "Recolectar 12 cajas de medicamentos en Calz. de Guadalupe 45, CDMX para entregar en Puebla pasado mañana por la mañana",
  },
  {
    tag: "Maquinaria",
    text: "Necesito recoger 2 toneladas de maquinaria en Av. Vallarta 3200, Guadalajara y llevarla a Tijuana el viernes a las 10",
  },
  {
    tag: "Varios productos",
    text: "Recoger 6 pallets de electrónicos y 12 cajas de medicamentos en Av. Industria 120, Querétaro mañana a las 9 am",
  },
];

/** Atajos para completar la carga sin volver a redactar la instrucción. */
const QUANTITY_HINTS = ["6 pallets", "12 cajas", "1 tonelada", "500 kg"];

interface DriverOptionDTO {
  id: string;
  name: string;
  vehicle: string;
  plate: string;
  fits: boolean;
  available: boolean;
  loadToday: number;
  reason: string;
  conflict: { code: string; overlap: boolean; startsAt: string; endsAt: string } | null;
}

type Pending =
  | { kind: "company"; name: string; address?: string; district?: string; cityCode: string | null; role: PointRole }
  | { kind: "material"; name: string }
  | { kind: "quantity" }
  | { kind: "pickup" };

function Entity({ label, value, warn }: { label: string; value: React.ReactNode; warn?: boolean }) {
  return (
    <div className="grid grid-cols-[108px_minmax(0,1fr)] gap-3 border-b border-ink-700 py-2.5 last:border-0">
      <span className="mono-label pt-0.5">{label}</span>
      <span className={`min-w-0 truncate text-right text-[13px] font-medium ${warn ? "text-amberx-400" : "text-fog-100"}`}>{value}</span>
    </div>
  );
}

function pointLabel(role: PointRole) {
  return role === "origin" ? "destino" : "entrega";
}

/**
 * Determina el siguiente dato que impide crear la operación, en el orden en que
 * conviene resolverlo. Es la base de la resolución guiada: registrar empresa →
 * registrar material → completar la carga.
 */
function nextPending(audit: OrderAudit | null, capture: CaptureResult | null, phrase: string): Pending | null {
  if (!audit || !capture || audit.ok) return null;

  if (audit.unknownCompanies.length > 0) {
    const item = audit.unknownCompanies[0];
    const point = item.role === "origin" ? capture.origin : capture.destination;
    return {
      kind: "company",
      name: item.name,
      address: point.address ?? undefined,
      district: point.district ?? undefined,
      cityCode: item.cityCode,
      role: item.role,
    };
  }
  // Dirección escrita que todavía no pertenece a ninguna empresa del directorio.
  if (!capture.origin.company && capture.origin.address) {
    return {
      kind: "company",
      name: "",
      address: capture.origin.address,
      district: capture.origin.district ?? undefined,
      cityCode: capture.origin.city?.code ?? null,
      role: "origin",
    };
  }
  if (!capture.cargo.explicit) {
    return { kind: "material", name: capture.unknownMaterial ?? suggestMaterialName(phrase) };
  }
  if (!capture.quantity.explicit) return { kind: "quantity" };
  return { kind: "pickup" };
}

export function Console({
  onPlanned,
  onCompanyCreated,
  onMaterialCreated,
  market,
  companies,
  materials,
}: {
  onPlanned: (p: PlanResponse) => void;
  onCompanyCreated: (company: CompanyLocation) => void;
  onMaterialCreated: (material: MaterialRule) => void;
  market: CountryMarket | null;
  companies: CompanyLocation[];
  materials: MaterialRule[];
}) {
  const [phrase, setPhrase] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blocking, setBlocking] = useState<string[]>([]);
  const [originCompany, setOriginCompany] = useState<CompanyLocation | null>(null);
  const [destinationCompany, setDestinationCompany] = useState<CompanyLocation | null>(null);
  const [companyMessage, setCompanyMessage] = useState<string | null>(null);
  const [draft, setDraft] = useState<CompanyDraft | null>(null);
  const [materialDraft, setMaterialDraft] = useState<string | null>(null);
  /** Al resolver un pendiente se continúa solo con el siguiente y, si ya no
   *  queda ninguno, la orden se genera sin pedir otro clic. */
  const [guided, setGuided] = useState(false);
  const [driverOptions, setDriverOptions] = useState<DriverOptionDTO[]>([]);
  const [suggestedId, setSuggestedId] = useState<string | null>(null);
  const [driverId, setDriverId] = useState<string | null>(null);
  /** Ventana a la que pertenecen las opciones cargadas; evita mostrar datos viejos. */
  const [optionsKey, setOptionsKey] = useState<string | null>(null);
  const [driverNote, setDriverNote] = useState<string | null>(null);
  /** Fuerza un recálculo de disponibilidad sin cambiar la instrucción. */
  const [driverRefresh, setDriverRefresh] = useState(0);

  const boxRef = useRef<HTMLTextAreaElement>(null);

  /**
   * Rendimiento: el análisis es puro y local (sin llamadas de red por tecla).
   * `useDeferredValue` deja que la escritura se pinte primero y el análisis
   * se recalcule en una actualización de menor prioridad.
   */
  const deferredPhrase = useDeferredValue(phrase);
  const analyzing = deferredPhrase !== phrase;

  const cities = useMemo(() => market?.cities ?? [], [market]);
  const selections = useMemo(
    () => ({ origin: originCompany, destination: destinationCompany }),
    [originCompany, destinationCompany],
  );

  const capture = useMemo(
    () =>
      deferredPhrase.trim().length >= 6
        ? captureOrder(deferredPhrase, cities, companies, selections, materials)
        : null,
    [deferredPhrase, cities, companies, selections, materials],
  );

  const audit = useMemo(() => (capture ? auditOrder(capture) : null), [capture]);

  const live = useMemo(
    () =>
      deferredPhrase.trim().length >= 8
        ? tryInterpret(
            deferredPhrase,
            undefined,
            market ?? undefined,
            companies,
            { origin: originCompany ?? undefined, destination: destinationCompany ?? undefined },
            materials,
          )
        : null,
    [deferredPhrase, market, companies, originCompany, destinationCompany, materials],
  );

  const busy = saving;
  const pendingCompanies = audit?.unknownCompanies ?? [];

  /**
   * Disponibilidad de la plantilla para la ventana detectada.
   * Se recalcula al cambiar la hora o el tipo de unidad requerida.
   */
  const windowKey = live ? `${live.pickupAt.toISOString()}|${live.vehicle}|${live.transitMin}` : null;

  useEffect(() => {
    // La ventana cambió: la asignación anterior deja de ser válida al instante.
    setDriverOptions([]);
    setSuggestedId(null);
    setOptionsKey(null);

    if (!windowKey || !live) {
      setDriverId(null);
      setDriverNote(null);
      return;
    }

    const controller = new AbortController();
    const minutes = live.transitMin > 0 ? 45 + live.transitMin + 35 : 60;
    const url = `/api/drivers/availability?at=${encodeURIComponent(live.pickupAt.toISOString())}&minutes=${minutes}&vehicle=${encodeURIComponent(live.vehicle)}`;

    fetch(url, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        const list = data.drivers as DriverOptionDTO[];
        setDriverOptions(list);
        setSuggestedId((data.suggestedId as string | null) ?? null);
        setOptionsKey(windowKey);

        // Una elección manual solo sobrevive si sigue siendo viable.
        setDriverId((current) => {
          if (!current) return null;
          const still = list.find((option) => option.id === current);
          if (still?.available) return current;
          setDriverNote(
            still
              ? `${still.name} ya no está disponible en este horario: se reasignó automáticamente.`
              : "El conductor elegido no aplica a este servicio: se reasignó automáticamente.",
          );
          return null;
        });
      })
      .catch(() => undefined);

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [windowKey, driverRefresh]);

  const taskKind = detectTaskKind(phrase);
  const optionsFresh = Boolean(windowKey) && optionsKey === windowKey;
  const effectiveDriverId = optionsFresh ? driverId ?? suggestedId : null;
  const chosenDriver = optionsFresh
    ? driverOptions.find((d) => d.id === effectiveDriverId) ?? null
    : null;
  const pending = nextPending(audit, capture, phrase);

  function setSelected(role: PointRole, company: CompanyLocation | null) {
    if (role === "origin") setOriginCompany(company);
    else setDestinationCompany(company);
  }

  function focusBox() {
    boxRef.current?.focus();
    const end = boxRef.current?.value.length ?? 0;
    boxRef.current?.setSelectionRange(end, end);
  }

  /** Añade la cantidad a la instrucción sin obligar a reescribirla. */
  function applyQuantity(text: string) {
    setPhrase((current) => {
      const base = current.trimEnd();
      const insert = /\b(recoger|recolectar|retirar|pickup|cargar)\b/i.test(base)
        ? base.replace(/\b(recoger|recolectar|retirar|pickup|cargar)\b/i, (verb) => `${verb} ${text} de`)
        : `${base} · ${text}`;
      return insert;
    });
    setBlocking([]);
    setError(null);
    focusBox();
  }

  /**
   * Abre el registro que corresponda. Si el dato no se puede registrar
   * (cantidad o dirección) se guía al usuario al cuadro de instrucción.
   */
  function openPending(item: Pending | null, chain: boolean) {
    if (!item) return;
    setGuided(chain);

    if (item.kind === "company") {
      setDraft({ name: item.name, address: item.address, district: item.district, cityCode: item.cityCode, role: item.role });
      return;
    }
    if (item.kind === "material") {
      setMaterialDraft(item.name);
      return;
    }

    setGuided(false);
    setBlocking(
      item.kind === "quantity"
        ? ["Indica la cantidad o el peso de la carga; puedes usar los atajos de abajo."]
        : ["Escribe la dirección de recogida con número, o registra la empresa de origen."],
    );
    focusBox();
  }

  /**
   * Tras registrar algo, recalcula con los datos frescos: si queda otro
   * pendiente lo abre, y si ya está todo listo genera la orden.
   */
  function continueGuided(nextCompanies: CompanyLocation[], nextMaterials: MaterialRule[], nextSelections: typeof selections) {
    const text = phrase.trim();
    if (text.length < 6) return;

    const freshCapture = captureOrder(text, cities, nextCompanies, nextSelections, nextMaterials);
    const freshAudit = auditOrder(freshCapture);

    if (freshAudit.ok) {
      setBlocking([]);
      setGuided(false);
      void run({ companies: nextCompanies, materials: nextMaterials, selections: nextSelections });
      return;
    }

    const item = nextPending(freshAudit, freshCapture, text);
    if (item && (item.kind === "company" || item.kind === "material")) {
      openPending(item, true);
      return;
    }

    setGuided(false);
    setBlocking(freshAudit.missing);
  }

  function handleCompanySaved(company: CompanyLocation, role?: PointRole) {
    onCompanyCreated(company);
    if (role) setSelected(role, company);
    setDraft(null);
    setCompanyMessage(`${company.name} quedó registrada en ${company.city}${role ? ` y asociada como ${pointLabel(role)}` : ""}.`);

    const nextCompanies = companies.some((item) => item.id === company.id) ? companies : [...companies, company];
    const nextSelections = {
      origin: role === "origin" ? company : originCompany,
      destination: role === "destination" ? company : destinationCompany,
    };

    if (guided) continueGuided(nextCompanies, materials, nextSelections);
    else setBlocking([]);
  }

  function handleMaterialSaved(material: MaterialDTO) {
    const rule: MaterialRule = {
      id: material.id,
      label: material.label,
      keywords: material.keywords,
      refrigerated: material.refrigerated,
      heavy: material.heavy,
      sortIndex: material.sortIndex,
    };
    onMaterialCreated(rule);
    setMaterialDraft(null);
    setCompanyMessage(`«${material.label}» se agregó al catálogo de materiales.`);

    const nextMaterials = materials.some((item) => item.id === rule.id) ? materials : [...materials, rule];
    if (guided) continueGuided(companies, nextMaterials, selections);
    else setBlocking([]);
  }

  async function run(override?: {
    companies?: CompanyLocation[];
    materials?: MaterialRule[];
    selections?: typeof selections;
  }) {
    const text = phrase.trim();
    if (busy) return;

    if (text.length < 12) {
      setError("Describe la recolección: dónde se recoge, qué material y cuánto.");
      return;
    }

    const useCompanies = override?.companies ?? companies;
    const useMaterials = override?.materials ?? materials;
    const useSelections = override?.selections ?? selections;

    // Puerta de calidad local: si falta algo, se resuelve guiado en vez de
    // devolver un error seco.
    const localCapture = captureOrder(text, cities, useCompanies, useSelections, useMaterials);
    const localAudit = auditOrder(localCapture);
    if (!localAudit.ok) {
      setBlocking(localAudit.missing);
      openPending(nextPending(localAudit, localCapture, text), true);
      return;
    }

    setError(null);
    setBlocking([]);
    setSaving(true);
    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phrase: text,
          originCompanyId: useSelections.origin?.id,
          destinationCompanyId: useSelections.destination?.id,
          driverId: driverId ?? undefined,
        }),
      });

      const raw = await res.text();
      let data: { error?: string; missing?: string[] } & Partial<PlanResponse> = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        throw new Error(`El servidor respondió en un formato inesperado (código ${res.status}).`);
      }

      if (!res.ok) {
        setBlocking(Array.isArray(data.missing) ? data.missing : []);
        // Conflicto de agenda: la asignación queda obsoleta, se recalcula sola.
        if (res.status === 409) {
          setDriverId(null);
          setDriverNote("La asignación se recalculó porque el conductor dejó de estar libre.");
          setDriverRefresh((n) => n + 1);
        }
        throw new Error(data.error ?? "No se pudo generar el cronograma.");
      }

      onPlanned(data as PlanResponse);
      setPhrase("");
      setOriginCompany(null);
      setDestinationCompany(null);
      setCompanyMessage(null);
      setDriverId(null);
      setDriverOptions([]);
      setSuggestedId(null);
      setOptionsKey(null);
      setDriverNote(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado al planificar.");
    } finally {
      setSaving(false);
    }
  }

  function renderCompanyPoint(role: PointRole) {
    if (!capture) return null;
    const point = role === "origin" ? capture.origin : capture.destination;
    const selected = role === "origin" ? originCompany : destinationCompany;
    const known = selected ?? point.company;
    const cityCode = point.city?.code ?? null;
    const isPickup = role === "origin";
    const resolved = Boolean(known?.address || point.address);
    const tone = resolved ? "border-go-600/45 bg-go-600/8" : isPickup ? "border-alarm-400/40 bg-alarm-400/5" : "border-ink-600 bg-ink-850";

    return (
      <div className={`rounded-md border p-3 ${tone}`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              {isPickup ? <IconPin className="text-safety-300" /> : <IconBox className="text-safety-300" />}
              <span className="mono-label">{isPickup ? "Destino" : "Segundo punto"}</span>
              <span className={`rounded px-1.5 py-0.5 font-mono text-[8.5px] tracking-[0.1em] ${isPickup ? "bg-ink-750 text-fog-400" : "bg-ink-800 text-fog-500"}`}>
                {isPickup ? "OBLIGATORIO" : "OPCIONAL"}
              </span>
            </div>

            {known ? (
              <>
                <p className="mt-1 truncate text-[13px] font-semibold text-fog-100">{known.name}</p>
                <p className="mt-0.5 truncate text-[11px] text-fog-500">
                  <span className="font-mono text-[9px] tracking-[0.1em] text-go-400">
                    {point.matchedBy === "address" ? "EMPRESA · POR DIRECCIÓN" : "EMPRESA"}
                  </span>{" "}
                  · {known.address}
                  {(known.district || point.district) && `, ${known.district || point.district}`}
                </p>
              </>
            ) : point.address ? (
              <>
                <p className="mt-1 truncate text-[13px] font-semibold text-fog-100">
                  {point.address}
                  {point.district && `, ${point.district}`}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-fog-500">
                  <span className="font-mono text-[9px] tracking-[0.1em] text-safety-300">DIRECCIÓN LIBRE</span>
                  {point.city ? ` · ${point.city.name}` : " · ciudad no identificada"}
                </p>
                <p className="mt-0.5 text-[11px] text-fog-500">No corresponde a ninguna empresa del directorio.</p>
              </>
            ) : point.unknownCompany ? (
              <>
                <p className="mt-1 truncate text-[13px] font-semibold text-amberx-400">{point.unknownCompany}</p>
                <p className="mt-0.5 text-[11px] text-fog-500">Nombre detectado sin ficha en el directorio.</p>
              </>
            ) : point.city ? (
              <>
                <p className="mt-1 truncate text-[13px] font-semibold text-fog-100">{point.city.name}</p>
                <p className="mt-0.5 text-[11px] text-fog-500">
                  {isPickup ? "Falta la dirección exacta para recoger." : "Sólo ciudad, sin dirección."}
                </p>
              </>
            ) : (
              <p className="mt-1 text-[12px] text-fog-400">
                {isPickup ? "Sin destino identificado." : "Sin segundo punto."}
              </p>
            )}
          </div>
          {resolved && <IconCheck className="shrink-0 text-go-400" />}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {companies.length > 0 && (
            <select
              value={selected?.id ?? ""}
              onChange={(event) => {
                setSelected(role, companies.find((item) => item.id === event.target.value) ?? null);
                setCompanyMessage(null);
                setBlocking([]);
              }}
              className="min-w-0 max-w-full rounded-md border border-ink-600 bg-ink-950 px-2 py-1.5 text-[11px] text-fog-200 focus:border-safety-500 focus:outline-none"
            >
              <option value="">Usar lo detectado en la frase</option>
              {companies
                .filter((company) => !cityCode || company.cityCode === cityCode)
                .map((company) => (
                  <option key={company.id} value={company.id}>{company.name}</option>
                ))}
            </select>
          )}
          <button
            type="button"
            onClick={() =>
              openPending(
                {
                  kind: "company",
                  name: point.unknownCompany ?? "",
                  address: point.address ?? undefined,
                  district: point.district ?? undefined,
                  cityCode,
                  role,
                },
                false,
              )
            }
            className="btn-press rounded-md border border-safety-600/60 px-2.5 py-1.5 font-mono text-[9.5px] font-semibold tracking-[0.1em] text-safety-300 hover:bg-safety-500/10"
          >
            {known ? "CAMBIAR / EDITAR" : point.address ? "+ ASOCIAR EMPRESA A ESTA DIRECCIÓN" : "+ REGISTRAR EMPRESA"}
          </button>
        </div>
      </div>
    );
  }

  /** Acción directa asociada a cada requisito incumplido. */
  function requirementAction(id: string) {
    if (!capture || !audit) return null;

    if (id === "companies" && pendingCompanies.length === 0 && capture.origin.address && !capture.origin.company) {
      return (
        <button
          type="button"
          onClick={() =>
            openPending(
              {
                kind: "company",
                name: "",
                address: capture.origin.address ?? undefined,
                district: capture.origin.district ?? undefined,
                cityCode: capture.origin.city?.code ?? null,
                role: "origin",
              },
              true,
            )
          }
          className="btn-press shrink-0 rounded border border-safety-600/60 px-2 py-0.5 font-mono text-[8.5px] font-semibold tracking-[0.08em] text-safety-300 hover:bg-safety-500/10"
        >
          ASOCIAR
        </button>
      );
    }
    if (id === "companies" && pendingCompanies.length > 0) {
      const item = pendingCompanies[0];
      const itemPoint = item.role === "origin" ? capture.origin : capture.destination;
      return (
        <button
          type="button"
          onClick={() =>
            openPending(
              {
                kind: "company",
                name: item.name,
                address: itemPoint.address ?? undefined,
                district: itemPoint.district ?? undefined,
                cityCode: item.cityCode,
                role: item.role,
              },
              true,
            )
          }
          className="btn-press shrink-0 rounded border border-amberx-400/50 px-2 py-0.5 font-mono text-[8.5px] font-semibold tracking-[0.08em] text-amberx-400 hover:bg-amberx-400/10"
        >
          REGISTRAR
        </button>
      );
    }
    if (id === "cargo" && !capture.cargo.explicit) {
      return (
        <button
          type="button"
          onClick={() => openPending({ kind: "material", name: capture.unknownMaterial ?? suggestMaterialName(phrase) }, true)}
          className="btn-press shrink-0 rounded border border-safety-600/60 px-2 py-0.5 font-mono text-[8.5px] font-semibold tracking-[0.08em] text-safety-300 hover:bg-safety-500/10"
        >
          REGISTRAR
        </button>
      );
    }
    if (id === "pickup" && !audit.requirements.find((r) => r.id === "pickup")?.ok) {
      return (
        <button
          type="button"
          onClick={() =>
            openPending(
              {
                kind: "company",
                name: capture.origin.unknownCompany ?? "",
                address: capture.origin.address ?? undefined,
                district: capture.origin.district ?? undefined,
                cityCode: capture.origin.city?.code ?? null,
                role: "origin",
              },
              true,
            )
          }
          className="btn-press shrink-0 rounded border border-alarm-400/50 px-2 py-0.5 font-mono text-[8.5px] font-semibold tracking-[0.08em] text-alarm-400 hover:bg-alarm-400/10"
        >
          RESOLVER
        </button>
      );
    }
    return null;
  }

  const canSubmit = !busy && phrase.trim().length >= 12;
  const readyToPlan = Boolean(audit?.ok);
  const missingCount = audit ? audit.requirements.filter((r) => !r.ok).length : 0;

  return (
    <>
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
              ref={boxRef}
              value={phrase}
              onChange={(e) => {
                setPhrase(e.target.value);
                setError(null);
                setBlocking([]);
                setCompanyMessage(null);
              }}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  void run();
                }
              }}
              rows={4}
              placeholder="Ejemplo: Recoger 6 pallets de electrónicos en Grupo Andino, Av. Industria 120, Querétaro y entregar en Monterrey mañana a las 8 am."
              className="w-full resize-none rounded-md border border-ink-600 bg-ink-950 px-4 py-3 text-[14px] leading-relaxed text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none focus:ring-2 focus:ring-safety-500/20"
            />
          </label>

          {capture && !busy && (
            <section className="mt-4 border-t border-ink-700 pt-4" aria-label="Destino del servicio">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="mono-label">Destino del servicio</p>
                  <p className="mt-1 text-[12px] text-fog-400">
                    Punto al que va el conductor. Debe ser una empresa registrada o una dirección con número.
                  </p>
                </div>
                <span className="rounded bg-ink-750 px-2 py-1 font-mono text-[9px] tracking-[0.1em] text-fog-400">
                  {companies.length} EN DIRECTORIO
                </span>
              </div>
              <div className="mt-3">{renderCompanyPoint("origin")}</div>
              {companyMessage && <p className="mt-2 text-[12px] text-go-400">{companyMessage}</p>}
            </section>
          )}

          {pendingCompanies.length > 0 && !busy && (
            <section className="mt-4 rounded-md border border-amberx-400/45 bg-amberx-400/8 p-3.5" aria-label="Empresas sin registrar">
              <p className="text-[12.5px] font-semibold text-amberx-400">
                {pendingCompanies.length === 1 ? "Empresa detectada sin dirección registrada" : "Empresas detectadas sin dirección registrada"}
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-fog-400">
                Regístrala con un clic: se guarda su dirección, se asocia a esta orden y el motor continúa solo.
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {pendingCompanies.map((item) => (
                  <button
                    key={`${item.name}-${item.role}`}
                    type="button"
                    onClick={() =>
                      openPending(
                        {
                          kind: "company",
                          name: item.name,
                          address: (item.role === "origin" ? capture?.origin.address : capture?.destination.address) ?? undefined,
                          district: (item.role === "origin" ? capture?.origin.district : capture?.destination.district) ?? undefined,
                          cityCode: item.cityCode,
                          role: item.role,
                        },
                        true,
                      )
                    }
                    className="btn-press flex min-w-0 items-center gap-2 rounded-md border border-amberx-400/50 bg-ink-950 px-3 py-1.5 text-left hover:bg-amberx-400/10"
                  >
                    <IconPin className="shrink-0 text-amberx-400" />
                    <span className="min-w-0">
                      <span className="block truncate text-[12px] font-semibold text-fog-100">{item.name}</span>
                      <span className="block font-mono text-[9px] tracking-[0.1em] text-fog-500">
                        REGISTRAR DIRECCIÓN · {pointLabel(item.role).toUpperCase()}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {capture && !capture.cargo.explicit && !busy && (
            <section className="mt-4 rounded-md border border-safety-600/45 bg-safety-500/8 p-3.5" aria-label="Material no reconocido">
              <p className="text-[12.5px] font-semibold text-safety-300">
                {(() => {
                  const pend = capture.items.filter((i) => !i.known);
                  if (pend.length > 1) return `${pend.length} materiales de la carga no están en el catálogo`;
                  return capture.unknownMaterial
                    ? `«${capture.unknownMaterial}» no está en el catálogo de materiales`
                    : "Tipo de material no reconocido";
                })()}
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-fog-400">
                {capture.unknownMaterial
                  ? "El motor lo identificó como la mercancía a transportar, no como una empresa. Regístralo y la orden continúa sin perder lo escrito."
                  : `El catálogo tiene ${materials.length} tipos configurados y ninguno coincide con la instrucción.`}
              </p>
              <button
                type="button"
                onClick={() => openPending({ kind: "material", name: capture.unknownMaterial ?? suggestMaterialName(phrase) }, true)}
                className="btn-press mt-2.5 flex items-center gap-2 rounded-md border border-safety-600/60 bg-ink-950 px-3 py-1.5 hover:bg-safety-500/10"
              >
                <IconBox className="shrink-0 text-safety-300" />
                <span className="font-mono text-[9.5px] font-semibold tracking-[0.1em] text-safety-300">
                  + REGISTRAR TIPO DE MATERIAL
                </span>
              </button>
            </section>
          )}

          {capture && !capture.quantity.explicit && !busy && (
            <section className="mt-4 rounded-md border border-ink-600 bg-ink-850 p-3.5" aria-label="Cantidad pendiente">
              <p className="text-[12.5px] font-semibold text-fog-100">Falta la cantidad o el peso</p>
              <p className="mt-1 text-[12px] text-fog-400">Añádela con un atajo y se inserta en la instrucción.</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {QUANTITY_HINTS.map((hint) => (
                  <button
                    key={hint}
                    type="button"
                    onClick={() => applyQuantity(hint)}
                    className="btn-press rounded-md border border-ink-600 bg-ink-950 px-3 py-1.5 font-mono text-[10px] tracking-[0.08em] text-fog-300 hover:border-safety-600 hover:text-safety-300"
                  >
                    + {hint.toUpperCase()}
                  </button>
                ))}
              </div>
            </section>
          )}

          {live && !busy && (
            <section className="mt-4 border-t border-ink-700 pt-4" aria-label="Conductor asignado">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="mono-label">Conductor asignado</p>
                  <p className="mt-1 text-[12px] text-fog-400">
                    Se asigna automáticamente al operador libre con la unidad adecuada. Puedes cambiarlo.
                  </p>
                </div>
                {!optionsFresh ? (
                  <span className="rounded bg-ink-750 px-2 py-0.5 font-mono text-[9px] font-semibold tracking-[0.1em] text-fog-400">
                    RECALCULANDO
                  </span>
                ) : (chosenDriver && (
                  <span
                    className={`rounded px-2 py-0.5 font-mono text-[9px] font-semibold tracking-[0.1em] ${
                      chosenDriver.available
                        ? "bg-go-600/15 text-go-400"
                        : "bg-alarm-400/10 text-alarm-400"
                    }`}
                  >
                    {driverId ? "MANUAL" : "AUTOMÁTICO"}
                  </span>
                ))}
              </div>

              {!optionsFresh ? (
                <div className="mt-3 flex items-center gap-2.5 rounded-md border border-ink-600 bg-ink-850 p-3">
                  <span className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-safety-500/40 border-t-safety-400" />
                  <p className="min-w-0 text-[12.5px] text-fog-400">
                    Buscando conductor disponible para la nueva ventana…
                  </p>
                </div>
              ) : (
              <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div
                  className={`min-w-0 rounded-md border p-3 ${
                    chosenDriver?.available
                      ? "border-go-600/45 bg-go-600/8"
                      : "border-alarm-400/45 bg-alarm-400/5"
                  }`}
                >
                  {chosenDriver ? (
                    <>
                      <p className="truncate text-[13px] font-semibold text-fog-100">{chosenDriver.name}</p>
                      <p className="mt-0.5 truncate text-[11px] text-fog-500">
                        {chosenDriver.vehicle} · {chosenDriver.plate}
                      </p>
                      <p
                        className={`mt-1 truncate font-mono text-[9.5px] tracking-[0.08em] ${
                          chosenDriver.available ? "text-go-400" : "text-alarm-400"
                        }`}
                      >
                        {chosenDriver.reason.toUpperCase()}
                      </p>
                    </>
                  ) : (
                    <p className="text-[12.5px] text-alarm-400">
                      Ningún conductor libre con unidad apta para esta hora.
                    </p>
                  )}
                </div>

                <select
                  value={effectiveDriverId ?? ""}
                  onChange={(event) => {
                    setDriverId(event.target.value || null);
                    setDriverNote(null);
                    setBlocking([]);
                  }}
                  className="min-w-0 rounded-md border border-ink-600 bg-ink-950 px-2.5 py-2 text-[11.5px] text-fog-200 focus:border-safety-500 focus:outline-none sm:w-64"
                >
                  {driverOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.available ? "● " : "○ "}
                      {option.name} · {option.reason}
                    </option>
                  ))}
                </select>
              </div>
              )}

              {driverNote && (
                <p className="mt-2 rounded-md border border-amberx-400/40 bg-amberx-400/8 px-3 py-2 text-[11.5px] text-amberx-400">
                  {driverNote}
                </p>
              )}

              {optionsFresh && (
                <button
                  type="button"
                  onClick={() => {
                    setDriverId(null);
                    setDriverNote(null);
                    setDriverRefresh((n) => n + 1);
                  }}
                  className="btn-press mt-2 mr-2 rounded-md border border-ink-600 px-2.5 py-1 font-mono text-[9.5px] tracking-[0.1em] text-fog-400 hover:border-safety-600 hover:text-safety-300"
                >
                  RECALCULAR DISPONIBILIDAD
                </button>
              )}

              {optionsFresh && driverId && suggestedId && driverId !== suggestedId && (
                <button
                  type="button"
                  onClick={() => {
                    setDriverId(null);
                    setDriverNote(null);
                  }}
                  className="btn-press mt-2 rounded-md border border-ink-600 px-2.5 py-1 font-mono text-[9.5px] tracking-[0.1em] text-fog-400 hover:border-safety-600 hover:text-safety-300"
                >
                  VOLVER A LA ASIGNACIÓN AUTOMÁTICA
                </button>
              )}
            </section>
          )}

          {audit && !busy && (
            <section className="mt-4 border-t border-ink-700 pt-4" aria-label="Requisitos mínimos">
              <div className="flex items-center justify-between gap-2">
                <p className="mono-label">Requisitos mínimos para crear la operación</p>
                <span className={`rounded px-2 py-0.5 font-mono text-[9px] font-semibold tracking-[0.1em] ${audit.ok ? "bg-go-600/15 text-go-400" : "bg-alarm-400/10 text-alarm-400"}`}>
                  {audit.requirements.filter((r) => r.ok).length}/{audit.requirements.length} OK
                </span>
              </div>
              <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {audit.requirements.map((req) => (
                  <li key={req.id} className="flex min-w-0 items-start gap-2">
                    <span className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${req.ok ? "bg-go-600/20 text-go-400" : "bg-alarm-400/15 text-alarm-400"}`}>
                      {req.ok ? "✓" : "!"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-[12px] font-medium ${req.ok ? "text-fog-200" : "text-alarm-400"}`}>{req.label}</span>
                      <span className="block truncate text-[11px] text-fog-500" title={req.detail}>{req.detail}</span>
                    </span>
                    {!req.ok && requirementAction(req.id)}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {blocking.length > 0 && (
            <div className="mt-3 rounded-md border border-alarm-400/40 bg-alarm-400/10 px-3.5 py-2.5">
              <p className="text-[12.5px] font-semibold text-alarm-400">Faltan datos para crear la operación</p>
              <ul className="mt-1 space-y-1 text-[12px] leading-relaxed text-alarm-400/90">
                {blocking.map((item) => (
                  <li key={item}>· {item}</li>
                ))}
              </ul>
            </div>
          )}

          {error && blocking.length === 0 && (
            <div className="mt-3 rounded-md border border-alarm-400/40 bg-alarm-400/10 px-3.5 py-2.5 text-[13px] font-medium text-alarm-400">{error}</div>
          )}

          <div className="mt-4 border-t border-ink-700 pt-4">
            <p className="mono-label">Ejemplos rápidos</p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SAMPLES.map((sample, i) => (
                <button
                  key={sample.tag}
                  type="button"
                  onClick={() => {
                    setPhrase(sample.text);
                    setError(null);
                    setBlocking([]);
                  }}
                  className="btn-press min-w-0 rounded-md border border-ink-600 bg-ink-850 px-2.5 py-2 text-left text-[11px] text-fog-400 hover:border-safety-600 hover:text-fog-100"
                  title={sample.text}
                >
                  <span className="block font-mono text-[9px] tracking-[0.1em] text-safety-300">EJEMPLO {i + 1}</span>
                  <span className="mt-0.5 block truncate">{sample.tag}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-3 border-t border-ink-700 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="font-mono text-[10px] tracking-[0.1em] text-fog-500">
              {!phrase.trim() ? (
                "PENDIENTE DE INSTRUCCIÓN"
              ) : readyToPlan ? (
                <span className="text-go-400">LISTO PARA PROGRAMAR</span>
              ) : pending ? (
                <span className="text-amberx-400">
                  {missingCount} PENDIENTE{missingCount === 1 ? "" : "S"} · SIGUIENTE:{" "}
                  {pending.kind === "company"
                    ? `REGISTRAR ${(pending.name || "EMPRESA").toUpperCase()}`
                    : pending.kind === "material"
                      ? `REGISTRAR ${(pending.name || "MATERIAL").toUpperCase()}`
                      : pending.kind === "quantity"
                        ? "AÑADIR CANTIDAD"
                        : "DIRECCIÓN DE RECOGIDA"}
                </span>
              ) : (
                `${phrase.trim().length} CARACTERES`
              )}
              <span className="ml-3 hidden sm:inline">CTRL + ENTER</span>
            </div>
            <button
              type="submit"
              disabled={!canSubmit}
              title={readyToPlan ? "Generar cronograma" : "Resolveremos juntos lo que falte"}
              className={`btn-press flex w-full items-center justify-center gap-2 rounded-md px-5 py-2.5 font-mono text-[11px] font-bold tracking-[0.12em] text-white disabled:cursor-not-allowed disabled:bg-ink-700 disabled:text-fog-500 sm:w-auto ${
                readyToPlan ? "bg-safety-500 hover:bg-safety-400" : "bg-amberx-400/90 text-ink-950 hover:bg-amberx-400"
              }`}
            >
              {busy ? (
                <><span className="size-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" /> GUARDANDO</>
              ) : readyToPlan ? (
                <><IconSpark /> GENERAR CRONOGRAMA</>
              ) : (
                <><IconSpark /> COMPLETAR Y GENERAR</>
              )}
            </button>
          </div>
        </form>

        <aside className="panel min-w-0 p-5 sm:p-6" aria-live="polite">
          <div className="flex items-center justify-between border-b border-ink-700 pb-3">
            <div>
              <p className="mono-label">
                {taskKind === "llevar" ? "Tarea · llevar material" : "Tarea · recoger material"}
              </p>
              <h3 className="mt-1 text-sm font-semibold text-fog-100">Datos capturados</h3>
            </div>
            {analyzing ? (
              <span className="font-mono text-[9px] tracking-[0.1em] text-fog-500">ANALIZANDO…</span>
            ) : (
              live && !busy && <span className="rounded-md bg-go-600/10 px-2 py-1 font-mono text-[9px] font-semibold tracking-[0.1em] text-go-400">{Math.round(live.confidence * 100)}% CONFIANZA</span>
            )}
          </div>

          {busy ? (
            <div className="flex items-center gap-2.5 py-8">
              <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-safety-500/40 border-t-safety-400" />
              <p className="text-[13px] text-fog-400">Guardando la tarea…</p>
            </div>
          ) : capture && live ? (
            <div className="pt-2">
              {/* Empresa: registrada (por nombre o dirección) o pendiente de alta. */}
              {capture.origin.company ? (
                <>
                  <Entity label="Empresa" value={capture.origin.company.name} />
                  <Entity
                    label="Identificada por"
                    value={
                      <span className="text-go-400">
                        {capture.origin.matchedBy === "address" ? "Dirección registrada" : "Nombre registrado"}
                      </span>
                    }
                  />
                </>
              ) : capture.origin.unknownCompany ? (
                <div className="border-b border-ink-700 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="mono-label">Empresa</span>
                      <p className="mt-0.5 truncate text-[13px] font-medium text-amberx-400">
                        {capture.origin.unknownCompany}
                      </p>
                      <p className="text-[11px] text-fog-500">Sin registrar en el directorio</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        openPending(
                          {
                            kind: "company",
                            name: capture.origin.unknownCompany ?? "",
                            address: capture.origin.address ?? undefined,
                            district: capture.origin.district ?? undefined,
                            cityCode: capture.origin.city?.code ?? null,
                            role: "origin",
                          },
                          false,
                        )
                      }
                      className="btn-press shrink-0 rounded border border-amberx-400/50 px-2 py-1 font-mono text-[9px] font-semibold tracking-[0.08em] text-amberx-400 hover:bg-amberx-400/10"
                    >
                      REGISTRAR
                    </button>
                  </div>
                </div>
              ) : null}

              <Entity
                label="Dirección"
                value={capture.origin.company?.address ?? capture.origin.address ?? "Falta dirección"}
                warn={!capture.origin.company?.address && !capture.origin.address}
              />

              {/* Dirección escrita que aún no pertenece a ninguna empresa. */}
              {!capture.origin.company && !capture.origin.unknownCompany && capture.origin.address && (
                <div className="border-b border-ink-700 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="mono-label">Empresa</span>
                      <p className="mt-0.5 text-[12px] text-fog-400">
                        Esta dirección no está asociada a ninguna empresa.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        openPending(
                          {
                            kind: "company",
                            name: "",
                            address: capture.origin.address ?? undefined,
                            district: capture.origin.district ?? undefined,
                            cityCode: capture.origin.city?.code ?? null,
                            role: "origin",
                          },
                          false,
                        )
                      }
                      className="btn-press shrink-0 rounded border border-safety-600/60 px-2 py-1 font-mono text-[9px] font-semibold tracking-[0.08em] text-safety-300 hover:bg-safety-500/10"
                    >
                      ASOCIAR
                    </button>
                  </div>
                </div>
              )}
              {(capture.origin.company?.district || capture.origin.district) && (
                <Entity label="Barrio" value={capture.origin.company?.district || capture.origin.district} />
              )}
              {capture.items.length > 1 ? (
                <div className="border-b border-ink-700 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="mono-label">Material</span>
                    <span className="font-mono text-[9.5px] tracking-[0.1em] text-safety-300">
                      {capture.items.length} LÍNEAS
                    </span>
                  </div>
                  <ul className="mt-1.5 space-y-1">
                    {capture.items.map((item, index) => (
                      <li key={`${item.label}-${index}`} className="flex min-w-0 items-baseline justify-between gap-2 text-[12.5px]">
                        <span className={`min-w-0 truncate ${item.known ? "text-fog-100" : "text-amberx-400"}`}>
                          {item.label}
                          {!item.known && " · sin registrar"}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-fog-400">
                          {item.quantity} {item.unit}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <>
                  <Entity
                    label="Material"
                    value={
                      capture.cargo.explicit
                        ? capture.cargo.label
                        : capture.unknownMaterial
                          ? `${capture.unknownMaterial} · sin registrar`
                          : "No identificado"
                    }
                    warn={!capture.cargo.explicit}
                  />
                  <Entity
                    label={capture.quantity.isWeight ? "Peso" : "Cantidad"}
                    value={capture.quantity.explicit ? `${capture.quantity.value} ${capture.quantity.unit}` : "No identificada"}
                    warn={!capture.quantity.explicit}
                  />
                </>
              )}
              <Entity
                label={taskKind === "llevar" ? "Fecha de entrega" : "Fecha de recolección"}
                value={fmtDateTime(live.pickupAt)}
                warn={!live.explicitDate}
              />
            </div>
          ) : (
            <div className="flex min-h-[285px] flex-col justify-center py-6">
              <div className="flex size-10 items-center justify-center rounded-md bg-ink-750 text-safety-300"><IconTruck className="text-xl" /></div>
              <h4 className="mt-4 text-sm font-semibold text-fog-100">Esperando una instrucción</h4>
              <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-fog-500">
                Escribe la orden como la dirías en voz alta. Si falta una empresa o un material, se registra sobre la marcha sin perder lo escrito.
              </p>
            </div>
          )}
        </aside>
      </div>

      {draft && (
        <CompanyRegisterModal
          draft={draft}
          market={market}
          continues={guided}
          onClose={() => {
            setDraft(null);
            setGuided(false);
          }}
          onSaved={handleCompanySaved}
        />
      )}

      {materialDraft !== null && (
        <MaterialRegisterModal
          suggestion={materialDraft}
          phrase={phrase}
          continues={guided}
          onClose={() => {
            setMaterialDraft(null);
            setGuided(false);
          }}
          onSaved={handleMaterialSaved}
        />
      )}
    </>
  );
}
