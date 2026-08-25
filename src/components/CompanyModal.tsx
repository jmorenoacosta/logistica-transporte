"use client";

import { useState } from "react";
import type { CompanyLocation, CountryMarket } from "@/lib/planner";
import { isAddressLike } from "@/lib/planner";
import { IconBox, IconCheck } from "./icons";

export function CompanyModal({
  suggestedName,
  suggestedCity = "",
  suggestedAddress = "",
  market,
  onClose,
  onSaved,
}: {
  suggestedName: string;
  suggestedCity?: string;
  suggestedAddress?: string;
  market: CountryMarket | null;
  onClose: () => void;
  onSaved: (company: CompanyLocation) => void;
}) {
  const [name, setName] = useState(suggestedName);
  const [address, setAddress] = useState(suggestedAddress);
  const [city, setCity] = useState(suggestedCity);
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const cities = market?.cities ?? [];

  function validate(): string | null {
    const trimmedName = name.trim();
    const trimmedAddress = address.trim();
    if (trimmedName.length < 2) return "El nombre de la empresa es obligatorio.";
    if (isAddressLike(trimmedName)) return "El nombre parece una dirección. Escríbelo en el campo de dirección.";
    if (trimmedAddress.length < 6) return "La dirección física es obligatoria (calle, número y referencia).";
    if (!/\d/.test(trimmedAddress)) return "La dirección debe incluir un número (ej. Av. Reforma 123).";
    if (!city) return "Selecciona la ciudad de la empresa.";
    return null;
  }

  async function save() {
    const localError = validate();
    if (localError) {
      setError(localError);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const response = await fetch("/api/companies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          address: address.trim(),
          city,
          country: market?.code ?? "MX",
          contactName: contactName.trim() || undefined,
          contactPhone: contactPhone.trim() || undefined,
        }),
      });
      const data = await response.json();
      const company = (data.company ?? null) as CompanyLocation | null;
      // Un 409 devuelve la ficha existente: se reutiliza en vez de duplicarla.
      if (!response.ok && !(response.status === 409 && company)) throw new Error(data.error ?? "No se pudo guardar la empresa.");
      if (!company) throw new Error("No se recibió la ficha de la empresa.");
      onSaved(company);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo registrar la empresa.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Registrar empresa"
      onClick={onClose}
    >
      <div
        className="plan-in w-full max-w-lg rounded-lg border border-safety-600/50 bg-ink-850 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-ink-600 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-md bg-safety-500/15 text-safety-300">
              <IconBox />
            </span>
            <div>
              <h3 className="font-display text-lg font-semibold uppercase tracking-wide text-fog-100">Registrar empresa</h3>
              <p className="text-[11px] text-fog-500">Quedará asociada a su dirección para esta y futuras operaciones.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="font-mono text-[10px] tracking-[0.12em] text-fog-500 hover:text-fog-100">
            CERRAR ✕
          </button>
        </div>

        <div className="grid gap-3 px-5 py-4">
          <label className="grid gap-1">
            <span className="mono-label">Nombre de la empresa</span>
            <input
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              placeholder="Ej. Grupo Andina Logística"
              className="w-full rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[13px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none"
            />
          </label>
          <label className="grid gap-1">
            <span className="mono-label">Dirección física</span>
            <input
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                setError(null);
              }}
              placeholder="Ej. Av. Industria 120, Parque Tecnológico"
              className="w-full rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[13px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1">
              <span className="mono-label">Ciudad</span>
              <select
                value={city}
                onChange={(e) => {
                  setCity(e.target.value);
                  setError(null);
                }}
                className="w-full rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[13px] text-fog-100 focus:border-safety-500 focus:outline-none"
              >
                <option value="">Selecciona…</option>
                {cities.map((item) => (
                  <option key={item.code} value={item.name}>{item.name} · {item.code}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-1">
              <span className="mono-label">Contacto (opcional)</span>
              <input
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Nombre del contacto"
                className="w-full rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[13px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none"
              />
            </label>
          </div>
          <label className="grid gap-1">
            <span className="mono-label">Teléfono (opcional)</span>
            <input
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="Ej. 442 123 4567"
              className="w-full rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[13px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none"
            />
          </label>

          {error && (
            <div className="rounded-md border border-alarm-400/40 bg-alarm-400/10 px-3 py-2 text-[12.5px] font-medium text-alarm-400">{error}</div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-ink-600 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="btn-press rounded-md border border-ink-500 px-4 py-2 font-mono text-[10px] font-semibold tracking-[0.12em] text-fog-400 hover:text-fog-100"
          >
            CANCELAR
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="btn-press flex items-center gap-2 rounded-md bg-safety-500 px-4 py-2 font-mono text-[10px] font-bold tracking-[0.12em] text-white hover:bg-safety-400 disabled:opacity-60"
          >
            {saving ? (
              <span className="size-3 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            ) : (
              <IconCheck className="text-xs" />
            )}
            {saving ? "GUARDANDO…" : "GUARDAR EMPRESA"}
          </button>
        </div>
      </div>
    </div>
  );
}
