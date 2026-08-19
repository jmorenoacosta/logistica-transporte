"use client";

import { useState } from "react";
import type { CompanyDTO, ShipmentDTO } from "@/lib/types";
import { IconBox, IconCheck, IconPin } from "./icons";

type Role = "origin" | "destination";

export function CompanyLinker({ shipment, onLinked }: { shipment: ShipmentDTO; onLinked: (role: Role, company: CompanyDTO) => void }) {
  const [role, setRole] = useState<Role | null>(null);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const originLinked = Boolean(shipment.originCompany);
  const destinationLinked = Boolean(shipment.destinationCompany);
  const target = role === "origin"
    ? { label: "origen", city: shipment.origin, cityCode: shipment.originCode }
    : { label: "destino", city: shipment.destination, cityCode: shipment.destCode };

  async function save() {
    if (!role || saving) return;
    if (name.trim().length < 2 || address.trim().length < 4) {
      setMessage("Escribe el nombre comercial y una dirección completa.");
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/companies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          address: address.trim(),
          city: target.cityCode,
          country: shipment.country,
        }),
      });
      const payload = await res.json();
      const company = (payload.company ?? null) as CompanyDTO | null;
      // Si ya existía, se asocia la ficha existente en vez de forzar una duplicación.
      if (!res.ok && !(res.status === 409 && company)) throw new Error(payload.error ?? "No se pudo registrar la empresa.");
      if (!company) throw new Error("La empresa no pudo asociarse.");

      const link = await fetch(`/api/shipments/${shipment.id}/companies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId: company.id, role }),
      });
      const linked = await link.json();
      if (!link.ok) throw new Error(linked.error ?? "La empresa se creó, pero no pudo asociarse a la orden.");

      onLinked(role, company);
      setMessage(`${company.name} quedó asociada al ${target.label} y disponible para próximas operaciones.`);
      setRole(null);
      setName("");
      setAddress("");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Error al registrar la empresa.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="border-t border-ink-600 px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="mono-label">Directorio de empresas</p>
          <h3 className="mt-1 text-sm font-semibold text-fog-100">Asociación de puntos operativos</h3>
          <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-fog-500">
            Las empresas registradas se reconocen automáticamente por nombre en futuras instrucciones y aportan su dirección y ciudad a la ruta.
          </p>
        </div>
        <span className="rounded-md border border-ink-600 bg-ink-850 px-2.5 py-1 font-mono text-[9px] tracking-[0.1em] text-fog-400">
          {shipment.country} · {shipment.currency}
        </span>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          disabled={originLinked}
          onClick={() => {
            setRole("origin");
            setMessage(null);
          }}
          className={`btn-press flex min-w-0 items-center gap-3 rounded-md border px-3 py-3 text-left disabled:cursor-default ${
            originLinked ? "border-go-600/45 bg-go-600/10" : "border-ink-600 bg-ink-850 hover:border-safety-600"
          }`}
        >
          <span className={`flex size-8 shrink-0 items-center justify-center rounded-md ${originLinked ? "text-go-400" : "bg-safety-500/15 text-safety-300"}`}>
            {originLinked ? <IconCheck /> : <IconPin />}
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-fog-100">{originLinked ? shipment.originCompany : "Registrar empresa de origen"}</span>
            <span className="block truncate text-[11px] text-fog-500">{originLinked ? shipment.originAddress : `${shipment.origin} · ${shipment.originCode}`}</span>
          </span>
        </button>
        <button
          type="button"
          disabled={destinationLinked}
          onClick={() => {
            setRole("destination");
            setMessage(null);
          }}
          className={`btn-press flex min-w-0 items-center gap-3 rounded-md border px-3 py-3 text-left disabled:cursor-default ${
            destinationLinked ? "border-go-600/45 bg-go-600/10" : "border-ink-600 bg-ink-850 hover:border-safety-600"
          }`}
        >
          <span className={`flex size-8 shrink-0 items-center justify-center rounded-md ${destinationLinked ? "text-go-400" : "bg-safety-500/15 text-safety-300"}`}>
            {destinationLinked ? <IconCheck /> : <IconBox />}
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-fog-100">{destinationLinked ? shipment.destinationCompany : "Registrar empresa de destino"}</span>
            <span className="block truncate text-[11px] text-fog-500">{destinationLinked ? shipment.destinationAddress : `${shipment.destination} · ${shipment.destCode}`}</span>
          </span>
        </button>
      </div>

      {role && (
        <div className="plan-in mt-3 rounded-md border border-safety-600/50 bg-safety-500/5 p-3.5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-fog-100">Nueva empresa para {target.label}: {target.city}</span>
            <button type="button" onClick={() => setRole(null)} className="text-[11px] text-fog-500 hover:text-fog-100">Cancelar</button>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1.2fr_auto]">
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nombre comercial"
              className="min-w-0 rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[13px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none"
            />
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Dirección, número y referencia"
              className="min-w-0 rounded-md border border-ink-600 bg-ink-950 px-3 py-2 text-[13px] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className="btn-press rounded-md bg-safety-500 px-4 py-2 font-mono text-[10px] font-bold tracking-[0.12em] text-white disabled:opacity-60"
            >
              {saving ? "GUARDANDO…" : "REGISTRAR"}
            </button>
          </div>
        </div>
      )}

      {message && (
        <p className={`mt-3 text-[12px] leading-snug ${message.includes("asociada") ? "text-go-400" : "text-alarm-400"}`}>{message}</p>
      )}
    </section>
  );
}
