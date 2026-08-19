"use client";

import { useEffect, useMemo, useState } from "react";
import type { DriverDTO } from "@/lib/types";
import { DRIVERS } from "@/lib/planner";
import { DriverGate } from "./DriverGate";
import { DriverDashboard } from "./DriverDashboard";

const STORAGE_KEY = "rumbo.driver";

export function DriverApp({ session }: { session: { name: string; role: string } }) {
  const isConductor = session.role === "conductor";
  const [hydrated, setHydrated] = useState(false);
  // El conductor autenticado entra directo a su ruta; el admin entra en modo supervisión.
  const [driverName, setDriverName] = useState<string | null>(isConductor ? session.name : null);
  const [drivers, setDrivers] = useState<DriverDTO[] | null>(null);

  useEffect(() => {
    if (!isConductor) {
      setDriverName(localStorage.getItem(STORAGE_KEY));
      fetch("/api/drivers")
        .then((r) => (r.ok ? r.json() : { drivers: [] }))
        .then((d) => setDrivers(d.drivers as DriverDTO[]))
        .catch(() => setDrivers([]));
    }
    setHydrated(true);
  }, [isConductor]);

  const roster = useMemo(() => {
    const found = drivers ?? [];
    return DRIVERS.map(
      (name) =>
        found.find((d) => d.driver === name) ?? {
          driver: name,
          plate: "SIN UNIDAD",
          vehicle: "Por asignar",
          total: 0,
          activas: 0,
        },
    );
  }, [drivers]);

  if (!hydrated) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
        <div className="h-10 w-64 animate-pulse rounded-md bg-ink-700" />
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="panel h-28 animate-pulse" />
          ))}
        </div>
      </main>
    );
  }

  if (!driverName) {
    return (
      <DriverGate
        drivers={roster}
        onPick={(name) => {
          if (!isConductor) localStorage.setItem(STORAGE_KEY, name);
          setDriverName(name);
        }}
      />
    );
  }

  return (
    <DriverDashboard
      driverName={driverName}
      canSwitch={!isConductor}
      onLogout={() => {
        localStorage.removeItem(STORAGE_KEY);
        setDriverName(null);
      }}
    />
  );
}
