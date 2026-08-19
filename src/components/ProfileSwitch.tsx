"use client";

import "@/lib/clientApi";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconGauge, IconGear, IconLock, IconTruck } from "./icons";

const TABS = [
  { href: "/", label: "Torre", icon: IconGauge, roles: ["admin"] },
  { href: "/conductor", label: "Conductor", icon: IconTruck, roles: ["admin", "conductor"] },
  { href: "/configuracion", label: "Configuración", icon: IconGear, roles: ["admin"] },
];

export function ProfileSwitch({ role }: { role: "admin" | "conductor" }) {
  const pathname = usePathname() ?? "/";
  const items = TABS.filter((t) => t.roles.includes(role));

  return (
    <nav aria-label="Navegación principal" className="flex items-center gap-0.5 rounded-md border border-ink-600 bg-ink-850 p-1">
      {items.map((it) => {
        const active = it.href === "/" ? pathname === "/" : pathname.startsWith(it.href);
        const Icon = it.icon;
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? "page" : undefined}
            className={`btn-press flex items-center gap-1.5 rounded px-2.5 py-1.5 text-[11px] font-medium ${
              active ? "bg-safety-500 text-white" : "text-fog-400 hover:bg-ink-750 hover:text-fog-100"
            }`}
          >
            <Icon className="text-[13px]" />
            <span className="hidden sm:inline">{it.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function SessionChip({ user }: { user: { name: string; role: string } }) {
  const [leaving, setLeaving] = useState(false);
  const initials = user.name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

  async function logout() {
    setLeaving(true);
    try {
      await fetch("/api/auth", { method: "DELETE" });
    } finally {
      // cierra también la sesión de respaldo para evitar reingreso automático
      localStorage.removeItem("rumbo.token");
      sessionStorage.removeItem("rumbo.entered");
      window.location.href = "/login";
    }
  }

  const isAdmin = user.role === "admin";
  return (
    <div className="flex items-center gap-2 rounded-md border border-ink-600 bg-ink-850 py-1.5 pl-1.5 pr-1.5">
      <span
        className={`flex size-8 shrink-0 items-center justify-center rounded-md text-sm font-semibold ${
          isAdmin ? "bg-safety-500 text-white" : "border border-cyanx-400/40 bg-cyanx-400/15 text-cyanx-400"
        }`}
      >
        {initials}
      </span>
      <span className="hidden leading-tight md:block">
        <span className="block max-w-[120px] truncate text-xs font-semibold text-fog-100">{user.name}</span>
        <span className="block font-mono text-[8.5px] tracking-[0.2em] text-fog-500">
          {isAdmin ? "ADMINISTRADOR" : "CONDUCTOR"}
        </span>
      </span>
      <button
        onClick={logout}
        disabled={leaving}
        title="Cerrar sesión"
        className="btn-press flex items-center gap-1 rounded-md border border-ink-500 px-2 py-1.5 font-mono text-[9px] font-semibold tracking-[0.14em] text-fog-500 hover:border-alarm-400/60 hover:text-alarm-400"
      >
        <IconLock />
        <span className="hidden lg:inline">{leaving ? "SALE…" : "SALIR"}</span>
      </button>
    </div>
  );
}
