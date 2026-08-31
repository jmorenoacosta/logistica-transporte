"use client";

import { useEffect, useRef, useState } from "react";
import type { MaterialDTO } from "@/lib/materials-service";
import { parseKeywords, validateMaterialKeywords, validateMaterialLabel } from "@/lib/materials";
import { IconBox, IconCheck, IconSnow } from "./icons";

/**
 * Alta inmediata de un tipo de material que el motor no reconoció.
 * Al guardarlo queda en el catálogo y se aprende para próximas instrucciones.
 */
export function MaterialRegisterModal({
  suggestion,
  phrase,
  continues = false,
  onClose,
  onSaved,
}: {
  suggestion: string;
  phrase: string;
  /** true cuando el alta forma parte de la resolución guiada. */
  continues?: boolean;
  onClose: () => void;
  onSaved: (material: MaterialDTO) => void;
}) {
  const [label, setLabel] = useState(suggestion);
  const [keywords, setKeywords] = useState(suggestion);
  const [refrigerated, setRefrigerated] = useState(false);
  const [heavy, setHeavy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const labelRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    labelRef.current?.focus();
    labelRef.current?.select();
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  const parsed = parseKeywords(keywords);
  const labelIssue = label.trim() ? validateMaterialLabel(label) : null;

  async function save() {
    const merged = parsed.slice();
    const normLabel = parseKeywords(label)[0];
    if (normLabel && !merged.includes(normLabel)) merged.unshift(normLabel);

    const found = [validateMaterialLabel(label), validateMaterialKeywords(merged)].filter(
      (item): item is string => Boolean(item),
    );
    if (found.length > 0) {
      setErrors(found);
      return;
    }

    setErrors([]);
    setSaving(true);
    try {
      const response = await fetch("/api/materials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: label.trim(), keywords: merged, refrigerated, heavy }),
      });

      const text = await response.text();
      let payload: { material?: MaterialDTO; error?: string } = {};
      try {
        payload = text ? JSON.parse(text) : {};
      } catch {
        setErrors([`El servidor respondió en un formato inesperado (código ${response.status}).`]);
        return;
      }

      const material = payload.material ?? null;
      // Un 409 devuelve el material existente: se reutiliza sin duplicar.
      if (!response.ok && !(response.status === 409 && material)) {
        setErrors([payload.error ?? "No se pudo registrar el material."]);
        return;
      }
      if (!material) {
        setErrors(["No se recibió la ficha del material."]);
        return;
      }

      onSaved(material);
    } catch {
      setErrors(["Sin conexión con el servidor. Inténtalo de nuevo."]);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={() => !saving && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="material-modal-title"
    >
      <div
        className="plan-in panel w-full max-w-lg rounded-t-lg p-5 sm:rounded-lg sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="mono-label flex items-center gap-1.5">
              <IconBox className="text-safety-300" /> Material no reconocido
            </p>
            <h3 id="material-modal-title" className="mt-1 text-base font-semibold text-fog-100">
              Registra el tipo de material
            </h3>
            <p className="mt-1 text-[12.5px] leading-relaxed text-fog-500">
              El motor no identificó qué se transporta. Añádelo al catálogo y quedará disponible
              para reconocerlo automáticamente en próximas instrucciones.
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

        {phrase.trim() && (
          <p className="mt-3 truncate rounded-md border border-ink-600 bg-ink-950 px-3 py-2 font-mono text-[10.5px] text-fog-400" title={phrase}>
            {phrase.trim()}
          </p>
        )}

        <div className="mt-4 grid gap-3">
          <label className="block">
            <span className="mono-label">Nombre del material</span>
            <input
              ref={labelRef}
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="Ej. Baterías de litio"
              className="mt-1.5 w-full rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[13px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none"
            />
            {labelIssue && <span className="mt-1 block text-[11.5px] text-alarm-400">{labelIssue}</span>}
          </label>

          <label className="block">
            <span className="mono-label">Palabras clave para reconocerlo</span>
            <input
              value={keywords}
              onChange={(event) => setKeywords(event.target.value)}
              placeholder="Ej. bateria, litio, celda"
              className="mt-1.5 w-full rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[13px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none"
            />
            <span className="mt-1 block text-[11.5px] text-fog-500">
              Sepáralas por coma. El motor buscará estas palabras en la instrucción.
            </span>
            {parsed.length > 0 && (
              <span className="mt-1.5 flex flex-wrap gap-1">
                {parsed.map((key) => (
                  <span key={key} className="rounded bg-ink-750 px-1.5 py-0.5 font-mono text-[9.5px] tracking-[0.08em] text-safety-300">
                    {key}
                  </span>
                ))}
              </span>
            )}
          </label>

          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setRefrigerated((value) => !value)}
              className={`btn-press flex items-center gap-2 rounded-md border px-3 py-2 text-left text-[12px] ${
                refrigerated ? "border-cyanx-400/60 bg-cyanx-400/10 text-cyanx-400" : "border-ink-600 bg-ink-850 text-fog-400"
              }`}
            >
              <IconSnow /> Requiere cadena de frío
            </button>
            <button
              type="button"
              onClick={() => setHeavy((value) => !value)}
              className={`btn-press flex items-center gap-2 rounded-md border px-3 py-2 text-left text-[12px] ${
                heavy ? "border-amberx-400/60 bg-amberx-400/10 text-amberx-400" : "border-ink-600 bg-ink-850 text-fog-400"
              }`}
            >
              <IconBox /> Carga pesada
            </button>
          </div>
        </div>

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
              <><span className="size-3 animate-spin rounded-full border-2 border-white/30 border-t-white" /> GUARDANDO</>
            ) : (
              <><IconCheck /> {continues ? "GUARDAR Y CONTINUAR" : "GUARDAR MATERIAL"}</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
