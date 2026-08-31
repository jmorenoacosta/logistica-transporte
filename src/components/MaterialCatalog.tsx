"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { MaterialDTO } from "@/lib/materials-service";
import { parseKeywords, validateMaterialKeywords, validateMaterialLabel } from "@/lib/materials";
import { IconBox, IconCheck, IconSnow, IconTrash } from "./icons";

const emptyForm = { label: "", keywords: "", refrigerated: false, heavy: false };

type FormState = typeof emptyForm;

/** Configuración del catálogo de tipos de material que reconoce el motor. */
export function MaterialCatalog() {
  const [materials, setMaterials] = useState<MaterialDTO[] | null>(null);
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [openForm, setOpenForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/materials?includeInactive=1", { cache: "no-store" });
      if (!res.ok) throw new Error("No se pudo cargar el catálogo de materiales.");
      const data = await res.json();
      setMaterials(data.materials as MaterialDTO[]);
    } catch (err) {
      setIsError(true);
      setMessage(err instanceof Error ? err.message : "Error al cargar materiales.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const list = materials ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) => item.label.toLowerCase().includes(q) || item.keywords.some((k) => k.includes(q)),
    );
  }, [materials, query]);

  function reset() {
    setForm(emptyForm);
    setEditing(null);
    setOpenForm(false);
  }

  function startEdit(material: MaterialDTO) {
    setEditing(material.id);
    setOpenForm(true);
    setMessage(null);
    setForm({
      label: material.label,
      keywords: material.keywords.join(", "),
      refrigerated: material.refrigerated,
      heavy: material.heavy,
    });
  }

  async function save() {
    if (saving) return;

    const keywords = parseKeywords(form.keywords);
    const normLabel = parseKeywords(form.label)[0];
    if (normLabel && !keywords.includes(normLabel)) keywords.unshift(normLabel);

    const issue = validateMaterialLabel(form.label) ?? validateMaterialKeywords(keywords);
    if (issue) {
      setIsError(true);
      setMessage(issue);
      return;
    }

    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(editing ? `/api/materials/${editing}` : "/api/materials", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: form.label.trim(),
          keywords,
          refrigerated: form.refrigerated,
          heavy: form.heavy,
        }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error ?? "No se pudo guardar el material.");

      setIsError(false);
      setMessage(editing ? "Material actualizado." : `«${form.label.trim()}» se agregó al catálogo.`);
      reset();
      await load();
    } catch (err) {
      setIsError(true);
      setMessage(err instanceof Error ? err.message : "Error al guardar el material.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(material: MaterialDTO) {
    try {
      const res = await fetch(`/api/materials/${material.id}`, {
        method: material.active ? "DELETE" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: material.active ? undefined : JSON.stringify({ active: true }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error ?? "No se pudo actualizar el material.");
      setIsError(false);
      setMessage(material.active ? `«${material.label}» se desactivó.` : `«${material.label}» está activo de nuevo.`);
      await load();
    } catch (err) {
      setIsError(true);
      setMessage(err instanceof Error ? err.message : "Error al actualizar.");
    }
  }

  const activeCount = (materials ?? []).filter((item) => item.active).length;

  return (
    <div className="panel p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="mono-label">Catálogo del motor</p>
          <h3 className="mt-1 text-lg font-semibold text-fog-100">Tipos de material</h3>
          <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-fog-500">
            El motor reconoce estos tipos al interpretar una instrucción. Si aparece un material
            nuevo, puede registrarse aquí o directamente desde la consola sin perder la orden.
          </p>
        </div>
        <span className="rounded-md border border-ink-600 bg-ink-850 px-2.5 py-1 font-mono text-[9px] tracking-[0.1em] text-fog-400">
          {activeCount} ACTIVOS
        </span>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar por nombre o palabra clave…"
          className="min-w-0 flex-1 rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[13px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => {
            if (openForm && !editing) reset();
            else {
              setForm(emptyForm);
              setEditing(null);
              setOpenForm(true);
              setMessage(null);
            }
          }}
          className="btn-press rounded-md bg-safety-500 px-4 py-2 font-mono text-[10px] font-bold tracking-[0.12em] text-white hover:bg-safety-400"
        >
          {openForm && !editing ? "CERRAR" : "+ NUEVO MATERIAL"}
        </button>
      </div>

      {openForm && (
        <div className="plan-in mt-3 rounded-md border border-safety-600/50 bg-safety-500/5 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-fog-100">
              {editing ? "Editar material" : "Nuevo tipo de material"}
            </span>
            <button type="button" onClick={reset} className="text-[11px] text-fog-500 hover:text-fog-100">
              Cancelar
            </button>
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <label className="block">
              <span className="mono-label">Nombre</span>
              <input
                value={form.label}
                onChange={(event) => setForm({ ...form, label: event.target.value })}
                placeholder="Ej. Baterías de litio"
                className="mt-1.5 w-full rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[13px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mono-label">Palabras clave (separadas por coma)</span>
              <input
                value={form.keywords}
                onChange={(event) => setForm({ ...form, keywords: event.target.value })}
                placeholder="bateria, litio, celda"
                className="mt-1.5 w-full rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[13px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none"
              />
            </label>
          </div>

          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setForm({ ...form, refrigerated: !form.refrigerated })}
              className={`btn-press flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[11.5px] ${
                form.refrigerated ? "border-cyanx-400/60 bg-cyanx-400/10 text-cyanx-400" : "border-ink-600 bg-ink-850 text-fog-400"
              }`}
            >
              <IconSnow /> Cadena de frío
            </button>
            <button
              type="button"
              onClick={() => setForm({ ...form, heavy: !form.heavy })}
              className={`btn-press flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[11.5px] ${
                form.heavy ? "border-amberx-400/60 bg-amberx-400/10 text-amberx-400" : "border-ink-600 bg-ink-850 text-fog-400"
              }`}
            >
              <IconBox /> Carga pesada
            </button>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className="btn-press ml-auto rounded-md bg-safety-500 px-4 py-1.5 font-mono text-[10px] font-bold tracking-[0.12em] text-white disabled:opacity-60"
            >
              {saving ? "GUARDANDO…" : editing ? "ACTUALIZAR" : "GUARDAR"}
            </button>
          </div>
        </div>
      )}

      {message && (
        <p className={`mt-3 text-[12px] ${isError ? "text-alarm-400" : "text-go-400"}`}>{message}</p>
      )}

      <div className="mt-4 grid gap-2">
        {materials === null ? (
          <p className="text-[12.5px] text-fog-500">Cargando catálogo…</p>
        ) : filtered.length === 0 ? (
          <p className="text-[12.5px] text-fog-500">Sin materiales que coincidan con la búsqueda.</p>
        ) : (
          filtered.map((material) => (
            <div
              key={material.id}
              className={`flex min-w-0 flex-wrap items-start justify-between gap-3 rounded-md border px-3 py-2.5 ${
                material.active ? "border-ink-600 bg-ink-850" : "border-ink-700 bg-ink-900 opacity-60"
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-[13px] font-semibold text-fog-100">{material.label}</span>
                  {material.refrigerated && (
                    <span className="inline-flex items-center gap-1 rounded bg-cyanx-400/10 px-1.5 py-0.5 font-mono text-[8.5px] tracking-[0.08em] text-cyanx-400">
                      <IconSnow /> FRÍO
                    </span>
                  )}
                  {material.heavy && (
                    <span className="rounded bg-amberx-400/10 px-1.5 py-0.5 font-mono text-[8.5px] tracking-[0.08em] text-amberx-400">
                      PESADA
                    </span>
                  )}
                  {!material.active && (
                    <span className="rounded bg-ink-750 px-1.5 py-0.5 font-mono text-[8.5px] tracking-[0.08em] text-fog-500">
                      INACTIVO
                    </span>
                  )}
                </div>
                <p className="mt-1 truncate font-mono text-[10.5px] text-fog-500" title={material.keywords.join(", ")}>
                  {material.keywords.join(" · ")}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => startEdit(material)}
                  className="btn-press rounded-md border border-ink-600 px-2.5 py-1 font-mono text-[9px] tracking-[0.1em] text-fog-400 hover:border-safety-600 hover:text-safety-300"
                >
                  EDITAR
                </button>
                <button
                  type="button"
                  onClick={() => void toggleActive(material)}
                  title={material.active ? "Desactivar" : "Reactivar"}
                  className={`btn-press rounded-md border px-2.5 py-1 ${
                    material.active
                      ? "border-ink-600 text-fog-500 hover:border-alarm-400/60 hover:text-alarm-400"
                      : "border-go-600/50 text-go-400"
                  }`}
                >
                  {material.active ? <IconTrash /> : <IconCheck />}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
