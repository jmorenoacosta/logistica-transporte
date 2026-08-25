"use client";

import { useState } from "react";
import type { MaterialType } from "@/lib/planner";
import { IconBox, IconCheck, IconSnow, IconZap } from "./icons";

export function MaterialModal({
  suggestedLabel = "",
  onSaved,
  onClose,
}: {
  suggestedLabel?: string;
  onSaved: (materials: MaterialType[]) => void;
  onClose: () => void;
}) {
  const [label, setLabel] = useState(suggestedLabel);
  const [keywords, setKeywords] = useState(
    suggestedLabel ? suggestedLabel.split(/\s+/).filter((word) => word.length >= 3).join(", ") : "",
  );
  const [refrigerated, setRefrigerated] = useState(false);
  const [heavy, setHeavy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (label.trim().length < 3) {
      setError("Escribe el nombre del tipo de material (mínimo 3 caracteres).");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const response = await fetch("/api/settings/materials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: label.trim(), keywords, ref: refrigerated, heavy }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "No se pudo registrar el tipo de material.");
      onSaved((data.materials as MaterialType[]) ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo registrar el tipo de material.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Registrar tipo de material"
      onClick={onClose}
    >
      <div
        className="plan-in w-full max-w-lg rounded-lg border border-cyanx-400/50 bg-ink-850 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-ink-600 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-md bg-cyanx-400/15 text-cyanx-400">
              <IconBox />
            </span>
            <div>
              <h3 className="font-display text-lg font-semibold uppercase tracking-wide text-fog-100">Registrar tipo de material</h3>
              <p className="text-[11px] text-fog-500">El motor lo reconocerá por nombre o palabras clave en las próximas órdenes.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="font-mono text-[10px] tracking-[0.12em] text-fog-500 hover:text-fog-100">
            CERRAR ✕
          </button>
        </div>

        <div className="grid gap-3 px-5 py-4">
          <label className="grid gap-1">
            <span className="mono-label">Tipo de material</span>
            <input
              autoFocus
              value={label}
              onChange={(e) => {
                setLabel(e.target.value);
                setError(null);
              }}
              placeholder="Ej. Excavadoras y maquinaria pesada"
              className="w-full rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[13px] text-fog-100 placeholder:text-fog-500 focus:border-cyanx-400 focus:outline-none"
            />
            {suggestedLabel ? (
              <p className="font-mono text-[10px] tracking-[0.1em] text-cyanx-400">
                SUGERIDO POR EL MOTOR A PARTIR DE LA FRASE · EDITA SI ES NECESARIO
              </p>
            ) : null}
          </label>
          <label className="grid gap-1">
            <span className="mono-label">Palabras clave (separadas por coma)</span>
            <input
              value={keywords}
              onChange={(e) => {
                setKeywords(e.target.value);
                setError(null);
              }}
              placeholder="Ej. excavadora, retroexcavadora, maquinaria pesada"
              className="w-full rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[13px] text-fog-100 placeholder:text-fog-500 focus:border-cyanx-400 focus:outline-none"
            />
          </label>
          <div className="flex flex-wrap gap-4">
            <label className="flex cursor-pointer items-center gap-2 text-[13px] text-fog-200">
              <input
                type="checkbox"
                checked={refrigerated}
                onChange={(e) => setRefrigerated(e.target.checked)}
                className="size-4 accent-cyanx-400"
              />
              <span className="flex items-center gap-1"><IconSnow className="text-cyanx-400" /> Cadena de frío</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-[13px] text-fog-200">
              <input
                type="checkbox"
                checked={heavy}
                onChange={(e) => setHeavy(e.target.checked)}
                className="size-4 accent-cyanx-400"
              />
              <span className="flex items-center gap-1"><IconZap className="text-amberx-400" /> Carga pesada</span>
            </label>
          </div>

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
            className="btn-press flex items-center gap-2 rounded-md bg-cyanx-400 px-4 py-2 font-mono text-[10px] font-bold tracking-[0.12em] text-ink-950 hover:brightness-110 disabled:opacity-60"
          >
            {saving ? (
              <span className="size-3 animate-spin rounded-full border-2 border-ink-950/30 border-t-ink-950" />
            ) : (
              <IconCheck className="text-xs" />
            )}
            {saving ? "GUARDANDO…" : "GUARDAR MATERIAL"}
          </button>
        </div>
      </div>
    </div>
  );
}
