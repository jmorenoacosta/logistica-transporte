"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { CountryMarket } from "@/lib/planner";
import type { CompanyDTO } from "@/lib/types";
import { IconBox, IconCheck, IconPin, IconTrash } from "./icons";

const emptyForm = { name: "", address: "", district: "", city: "", contactName: "", contactPhone: "" };

type FormData = typeof emptyForm;

export function CompanyDirectory({ market }: { market: CountryMarket | null }) {
  const [companies, setCompanies] = useState<CompanyDTO[] | null>(null);
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<FormData>(emptyForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [openForm, setOpenForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!market) return;
    try {
      const res = await fetch(`/api/companies?country=${encodeURIComponent(market.code)}&includeInactive=1`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se pudo cargar el directorio.");
      setCompanies(data.companies as CompanyDTO[]);
    } catch (err) {
      setCompanies([]);
      setMessage(err instanceof Error ? err.message : "No se pudo cargar el directorio.");
    }
  }, [market]);

  useEffect(() => {
    setCompanies(null);
    setQuery("");
    setOpenForm(false);
    setEditing(null);
    setForm(emptyForm);
    void load();
  }, [load]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return companies ?? [];
    return (companies ?? []).filter((company) => `${company.name} ${company.address} ${company.district ?? ""} ${company.city}`.toLowerCase().includes(needle));
  }, [companies, query]);

  function openCreate() {
    setEditing(null);
    setForm({ ...emptyForm, city: market?.cities[0]?.code ?? "" });
    setOpenForm(true);
    setMessage(null);
  }

  function openEdit(company: CompanyDTO) {
    setEditing(company.id);
    setForm({
      name: company.name,
      address: company.address,
      district: company.district ?? "",
      city: company.cityCode,
      contactName: company.contactName ?? "",
      contactPhone: company.contactPhone ?? "",
    });
    setOpenForm(true);
    setMessage(null);
  }

  async function save() {
    if (!market || saving) return;
    if (form.name.trim().length < 2 || form.address.trim().length < 4 || !form.city) {
      setMessage("Completa nombre comercial, dirección física y ciudad.");
      return;
    }
    setSaving(true);
    try {
      const endpoint = editing ? `/api/companies/${editing}` : "/api/companies";
      const res = await fetch(endpoint, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, country: market.code }),
      });
      const data = await res.json();
      if (!res.ok && !(res.status === 409 && data.company)) throw new Error(data.error ?? "No se pudo guardar la empresa.");
      const company = data.company as CompanyDTO;
      setCompanies((prev) => {
        const current = prev ?? [];
        const exists = current.some((item) => item.id === company.id);
        return exists ? current.map((item) => (item.id === company.id ? company : item)) : [company, ...current];
      });
      setOpenForm(false);
      setEditing(null);
      setForm(emptyForm);
      setMessage(editing ? "Empresa actualizada." : "Empresa registrada y disponible para planificación.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "No se pudo guardar la empresa.");
    } finally {
      setSaving(false);
    }
  }

  async function toggle(company: CompanyDTO) {
    try {
      const res = await fetch(`/api/companies/${company.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !company.active }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se pudo actualizar la empresa.");
      setCompanies((prev) => (prev ? prev.map((item) => (item.id === company.id ? (data.company as CompanyDTO) : item)) : prev));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "No se pudo actualizar la empresa.");
    }
  }

  return (
    <div className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-600 bg-ink-850/60 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-md bg-safety-500/15 text-safety-300"><IconBox /></span>
          <div>
            <p className="text-sm font-semibold text-fog-100">Directorio de puntos operativos</p>
            <p className="font-mono text-[9px] tracking-[0.12em] text-fog-500">{market ? `${market.flag} ${market.name.toUpperCase()} · ${market.currency}` : "CARGANDO MERCADO"}</p>
          </div>
        </div>
        <button onClick={openCreate} disabled={!market} className="btn-press rounded-md bg-safety-500 px-3.5 py-2 font-mono text-[10px] font-bold tracking-[0.12em] text-white disabled:opacity-50">
          + NUEVA EMPRESA
        </button>
      </div>

      <div className="border-b border-ink-700 px-4 py-3">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por empresa, dirección o ciudad" className="w-full rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[12px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none" />
      </div>

      {openForm && market && (
        <div className="plan-in border-b border-ink-600 bg-safety-500/5 px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-fog-100">{editing ? "Editar empresa" : "Registrar empresa y dirección"}</span>
            <button onClick={() => { setOpenForm(false); setEditing(null); }} className="text-[11px] text-fog-500 hover:text-fog-100">Cancelar</button>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <input value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} placeholder="Nombre comercial" className="rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[12px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none" />
            <select value={form.city} onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))} className="rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[12px] text-fog-100 focus:border-safety-500 focus:outline-none">
              <option value="">Seleccionar ciudad de cobertura</option>
              {market.cities.map((city) => <option key={city.code} value={city.code}>{city.name} · {city.code}</option>)}
            </select>
            <input value={form.address} onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))} placeholder="Dirección física, número y referencia" className="sm:col-span-2 rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[12px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none" />
            <input value={form.district} onChange={(e) => setForm((p) => ({ ...p, district: e.target.value }))} placeholder="Barrio o colonia" className="rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[12px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none" />
            <input value={form.contactName} onChange={(e) => setForm((p) => ({ ...p, contactName: e.target.value }))} placeholder="Contacto (opcional)" className="rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[12px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none" />
            <input value={form.contactPhone} onChange={(e) => setForm((p) => ({ ...p, contactPhone: e.target.value }))} placeholder="Teléfono (opcional)" className="rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[12px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none" />
          </div>
          <button onClick={() => void save()} disabled={saving} className="btn-press mt-3 rounded-md bg-safety-500 px-4 py-2 font-mono text-[10px] font-bold tracking-[0.12em] text-white disabled:opacity-60">
            {saving ? "GUARDANDO…" : editing ? "GUARDAR CAMBIOS" : "REGISTRAR EMPRESA"}
          </button>
        </div>
      )}

      {message && <p className={`border-b border-ink-700 px-4 py-2.5 text-[12px] ${message.includes("disponible") || message.includes("actualizada") ? "text-go-400" : "text-alarm-400"}`}>{message}</p>}

      {companies === null ? (
        <div className="grid gap-2 p-4">{[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-md bg-ink-700" />)}</div>
      ) : visible.length === 0 ? (
        <div className="px-4 py-10 text-center">
          <IconPin className="mx-auto text-2xl text-ink-500" />
          <p className="mt-3 text-sm font-medium text-fog-400">No hay empresas en este directorio</p>
          <p className="mt-1 text-[12px] text-fog-500">Registra una ficha para que la IA asocie nombre, ciudad y dirección en futuras rutas.</p>
        </div>
      ) : (
        <ul className="max-h-[380px] overflow-y-auto">
          {visible.map((company) => (
            <li key={company.id} className={`flex flex-wrap items-center gap-3 border-b border-ink-700 px-4 py-3 last:border-0 ${company.active ? "" : "opacity-55"}`}>
              <span className={`flex size-8 shrink-0 items-center justify-center rounded-md ${company.active ? "bg-go-600/10 text-go-400" : "bg-ink-750 text-fog-500"}`}>
                {company.active ? <IconCheck /> : <IconTrash />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-fog-100">{company.name}</p>
                <p className="mt-0.5 truncate text-[11px] text-fog-500">
                  {company.address}
                  {company.district && <span className="text-safety-300">{` · ${company.district}`}</span>}
                </p>
                <p className="mt-1 font-mono text-[9px] tracking-[0.1em] text-safety-300">{company.city} · {company.cityCode}{company.contactName ? ` · ${company.contactName}` : ""}</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => openEdit(company)} className="btn-press rounded-md border border-ink-600 px-2.5 py-1.5 font-mono text-[9px] font-semibold tracking-[0.1em] text-fog-400 hover:border-safety-600 hover:text-safety-300">EDITAR</button>
                <button onClick={() => void toggle(company)} className="btn-press rounded-md border border-ink-600 px-2.5 py-1.5 font-mono text-[9px] font-semibold tracking-[0.1em] text-fog-400 hover:border-alarm-400 hover:text-alarm-400">{company.active ? "SUSPENDER" : "ACTIVAR"}</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
