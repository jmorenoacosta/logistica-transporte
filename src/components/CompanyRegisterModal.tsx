"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { CompanyLocation, CountryMarket } from "@/lib/planner";
import {
  looksLikeAddress,
  validateAddressInput,
  validateCompanyNameInput,
  validateDistrictInput,
} from "@/lib/extraction";
import { IconCheck, IconPin } from "./icons";

/** Normalización local para reconocer la ciudad escrita en la dirección. */
function normalizeForCity(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export interface CompanyDraft {
  name: string;
  /** Dirección detectada en la instrucción, para no reescribirla. */
  address?: string;
  /** Barrio detectado en la instrucción. */
  district?: string;
  cityCode?: string | null;
  role?: "origin" | "destination";
}

/**
 * Alta inmediata de la empresa detectada en la instrucción.
 * Aparece cuando el motor identifica un nombre que no existe en el directorio:
 * sin dirección asociada no es posible recoger la mercancía.
 */
export function CompanyRegisterModal({
  draft,
  market,
  continues = false,
  onClose,
  onSaved,
}: {
  draft: CompanyDraft;
  market: CountryMarket | null;
  /** true cuando el registro forma parte de la resolución guiada. */
  continues?: boolean;
  onClose: () => void;
  onSaved: (company: CompanyLocation, role?: "origin" | "destination") => void;
}) {
  const cities = useMemo(() => market?.cities ?? [], [market]);
  const [name, setName] = useState(draft.name);
  const [address, setAddress] = useState(draft.address ?? "");
  const [district, setDistrict] = useState(draft.district ?? "");
  /**
   * La ciudad nunca se adivina en silencio: se toma la detectada en la frase o
   * la que aparezca escrita en la dirección; si no hay ninguna, el usuario debe
   * elegirla. Antes se asignaba la primera del país y se guardaba mal el dato.
   */
  const [cityCode, setCityCode] = useState(draft.cityCode ?? "");
  const [touchedCity, setTouchedCity] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const addressRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    // El foco va al campo que falta completar.
    if (draft.address && !draft.name) nameRef.current?.focus();
    else addressRef.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving, draft.address, draft.name]);

  // Si la dirección menciona una ciudad del mercado, se propone sola.
  const cityFromText = useMemo(() => {
    if (!cities.length) return null;
    const haystack = normalizeForCity(`${address} ${district} ${draft.name}`);
    if (!haystack.trim()) return null;
    for (const city of cities) {
      for (const alias of [city.name, ...city.aliases]) {
        const needle = normalizeForCity(alias);
        if (needle.length < 3) continue;
        if (new RegExp(`(^|[^a-z0-9])${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(haystack)) {
          return city;
        }
      }
    }
    return null;
  }, [address, district, draft.name, cities]);

  useEffect(() => {
    if (touchedCity) return;
    const proposed = draft.cityCode ?? cityFromText?.code ?? "";
    if (proposed && proposed !== cityCode) setCityCode(proposed);
  }, [draft.cityCode, cityFromText, touchedCity, cityCode]);

  const nameIssue = name.trim() ? validateCompanyNameInput(name) : null;
  const addressIssue = address.trim() ? validateAddressInput(address) : null;
  const swapped = Boolean(name.trim() && address.trim() && looksLikeAddress(name) && !looksLikeAddress(address));

  async function save() {
    const found = [
      validateCompanyNameInput(name),
      validateAddressInput(address),
      validateDistrictInput(district),
      cityCode
        ? null
        : cities.length
          ? "Selecciona la ciudad de cobertura para agendar la recogida."
          : "No se pudo cargar la cobertura del país. Recarga la página e inténtalo de nuevo.",
    ].filter((item): item is string => Boolean(item));

    if (found.length > 0) {
      setErrors(found);
      return;
    }

    setErrors([]);
    setSaving(true);
    try {
      const response = await fetch("/api/companies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          address: address.trim(),
          district: district.trim(),
          city: cityCode,
          country: market?.code ?? "MX",
        }),
      });

      const text = await response.text();
      let payload: { company?: CompanyLocation; error?: string } = {};
      try {
        payload = text ? JSON.parse(text) : {};
      } catch {
        setErrors([`El servidor respondió en un formato inesperado (código ${response.status}).`]);
        return;
      }

      const company = payload.company ?? null;
      // Un 409 devuelve la ficha existente: se reutiliza en lugar de duplicar.
      if (!response.ok && !(response.status === 409 && company)) {
        setErrors([payload.error ?? "No se pudo registrar la empresa."]);
        return;
      }
      if (!company) {
        setErrors(["No se recibió la ficha de la empresa."]);
        return;
      }

      onSaved(company, draft.role);
    } catch {
      setErrors(["Sin conexión con el servidor. Inténtalo de nuevo."]);
    } finally {
      setSaving(false);
    }
  }

  const roleLabel = draft.role === "destination" ? "entrega" : draft.role === "origin" ? "recogida" : "operación";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={() => !saving && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="company-modal-title"
    >
      <div
        className="plan-in panel w-full max-w-lg rounded-t-lg p-5 sm:rounded-lg sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="mono-label flex items-center gap-1.5">
              <IconPin className="text-safety-300" /> Empresa no registrada
            </p>
            <h3 id="company-modal-title" className="mt-1 text-base font-semibold text-fog-100">
              Registra la dirección de {draft.name ? `«${draft.name}»` : "la empresa"}
            </h3>
            <p className="mt-1 text-[12.5px] leading-relaxed text-fog-500">
              Sin dirección física no se puede programar la {roleLabel}. Al guardarla queda en el
              directorio y el motor la reconocerá en próximas instrucciones.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="shrink-0 rounded-md px-2 py-1 text-[11px] text-fog-500 hover:text-fog-100 disabled:opacity-50"
          >
            Cerrar
          </button>
        </div>

        <div className="mt-4 grid gap-3">
          <label className="block">
            <span className="mono-label">Nombre comercial</span>
            <input
              ref={nameRef}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ej. Grupo Andino Logística"
              className="mt-1.5 w-full rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[13px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none"
            />
            {nameIssue && <span className="mt-1 block text-[11.5px] text-alarm-400">{nameIssue}</span>}
          </label>

          <label className="block">
            <span className="mono-label">Dirección física</span>
            <input
              ref={addressRef}
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="Ej. Av. Industria 120, parque logístico"
              className="mt-1.5 w-full rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[13px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none"
            />
            {addressIssue ? (
              <span className="mt-1 block text-[11.5px] text-alarm-400">{addressIssue}</span>
            ) : draft.address ? (
              <span className="mt-1 block text-[11.5px] text-go-400">Tomada de tu instrucción. Sólo falta el nombre de la empresa.</span>
            ) : (
              <span className="mt-1 block text-[11.5px] text-fog-500">Debe incluir calle y número para localizar la carga.</span>
            )}
          </label>

          <label className="block">
            <span className="mono-label">Barrio o colonia</span>
            <input
              value={district}
              onChange={(event) => setDistrict(event.target.value)}
              placeholder="Ej. Laureles"
              className="mt-1.5 w-full rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[13px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none"
            />
            {district.trim() && validateDistrictInput(district) ? (
              <span className="mt-1 block text-[11.5px] text-alarm-400">{validateDistrictInput(district)}</span>
            ) : draft.district && district === draft.district ? (
              <span className="mt-1 block text-[11.5px] text-go-400">Detectado en tu instrucción.</span>
            ) : (
              <span className="mt-1 block text-[11.5px] text-fog-500">
                Opcional, pero ayuda al conductor a ubicar el punto.
              </span>
            )}
          </label>

          <label className="block">
            <span className="mono-label">Ciudad de cobertura</span>
            <select
              value={cityCode}
              onChange={(event) => {
                setTouchedCity(true);
                setCityCode(event.target.value);
              }}
              className={`mt-1.5 w-full rounded-md border bg-ink-950 px-3 py-2 text-[13px] text-fog-100 focus:outline-none ${
                cityCode ? "border-ink-600 focus:border-safety-500" : "border-amberx-400/60"
              }`}
            >
              <option value="">— Selecciona la ciudad —</option>
              {cities.map((city) => (
                <option key={city.code} value={city.code}>
                  {city.name} · {city.code}
                </option>
              ))}
            </select>
            {cityCode ? (
              !touchedCity && cityFromText && !draft.cityCode ? (
                <span className="mt-1 block text-[11.5px] text-go-400">Detectada en la dirección que escribiste.</span>
              ) : null
            ) : (
              <span className="mt-1 block text-[11.5px] text-amberx-400">
                No se detectó ciudad en la instrucción: elígela para agendar la recogida.
              </span>
            )}
          </label>
        </div>

        {swapped && (
          <p className="mt-3 rounded-md border border-amberx-400/40 bg-amberx-400/10 px-3 py-2 text-[12px] text-amberx-400">
            Parece que el nombre y la dirección están intercambiados. Revisa los campos antes de guardar.
          </p>
        )}

        {continues && (
          <p className="mt-3 rounded-md border border-go-600/40 bg-go-600/8 px-3 py-2 text-[11.5px] text-go-400">
            Al guardar se retoma la orden automáticamente: si no falta nada más, el cronograma se genera solo.
          </p>
        )}

        {errors.length > 0 && (
          <ul className="mt-3 space-y-1 rounded-md border border-alarm-400/40 bg-alarm-400/10 px-3 py-2 text-[12px] text-alarm-400">
            {errors.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}

        <div className="mt-5 flex flex-col-reverse gap-2 border-t border-ink-700 pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="btn-press rounded-md border border-ink-600 px-4 py-2 font-mono text-[10px] font-semibold tracking-[0.12em] text-fog-200 hover:border-fog-500 disabled:opacity-50"
          >
            CANCELAR
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="btn-press flex items-center justify-center gap-2 rounded-md bg-safety-500 px-4 py-2 font-mono text-[10px] font-bold tracking-[0.12em] text-white hover:bg-safety-400 disabled:opacity-60"
          >
            {saving ? (
              <>
                <span className="size-3 animate-spin rounded-full border-2 border-white/30 border-t-white" /> GUARDANDO
              </>
            ) : (
              <>
                <IconCheck /> {continues ? "GUARDAR Y CONTINUAR" : "GUARDAR Y ASOCIAR"}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
