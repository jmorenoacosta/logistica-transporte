"use client";

import "@/lib/clientApi";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { IconArrow, IconLock, IconScan } from "./icons";

const TOKEN_KEY = "rumbo.token";
const ENTERED_KEY = "rumbo.entered";

const DEMO = [
  { u: "admin", p: "1234", label: "Torre de control" },
  { u: "laura", p: "1001", label: "Laura Méndez" },
  { u: "carlos", p: "1002", label: "Carlos Ortiz" },
  { u: "anasofia", p: "1003", label: "Ana Sofía Reyes" },
  { u: "jorge", p: "1004", label: "Jorge Salinas" },
  { u: "marta", p: "1005", label: "Marta Fuentes" },
  { u: "ivan", p: "1006", label: "Iván Delgado" },
  { u: "paola", p: "1007", label: "Paola Cruz" },
  { u: "hector", p: "1008", label: "Héctor Zamora" },
];

type ServiceState = "probing" | "online" | "offline";

export function LoginForm() {
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("VERIFICANDO…");
  const [service, setService] = useState<ServiceState>("probing");
  const [retryNotice, setRetryNotice] = useState(false);
  const [staleSession, setStaleSession] = useState(false);

  const probe = useCallback(async (): Promise<boolean> => {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 6000);
      const res = await fetch("/api/health", { signal: ctl.signal, cache: "no-store" });
      clearTimeout(t);
      const ok = res.ok;
      setService(ok ? "online" : "offline");
      return ok;
    } catch {
      setService("offline");
      return false;
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isRetry = params.get("retry") === "1";
    setRetryNotice(isRetry);
    if (isRetry) sessionStorage.removeItem(ENTERED_KEY);

    // Si quedó un token de una autenticación previa, intenta restablecer la sesión
    // navegando por el puente /api/auth/enter (una sola vez por carga).
    const token = localStorage.getItem(TOKEN_KEY);
    if (token && !isRetry && !sessionStorage.getItem(ENTERED_KEY)) {
      sessionStorage.setItem(ENTERED_KEY, "1");
      const t = setTimeout(() => {
        window.location.assign(`/api/auth/enter?token=${encodeURIComponent(token)}`);
      }, 450);
      return () => clearTimeout(t);
    }
    if (token && sessionStorage.getItem(ENTERED_KEY)) {
      // Ya se intentó restaurar la sesión y regresamos al login: no quedó establecida.
      setStaleSession(true);
    }

    probe();
    const iv = setInterval(probe, 20000);
    return () => clearInterval(iv);
  }, [probe]);

  async function attemptLogin(
    u: string,
    p: string,
  ): Promise<{ error?: string; token?: string; home?: string; cookieOnly?: boolean }> {
    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Cache-Control": "no-cache" },
      credentials: "include",
      cache: "no-store",
      body: JSON.stringify({ username: u, pin: p }),
    });
    const data = await res.json().catch(() => null) as Record<string, unknown> | null;

    if (!res.ok) {
      const serverMessage = data && (typeof data.error === "string" ? data.error : typeof data.message === "string" ? data.message : null);
      if (res.status >= 500) {
        return { error: "La torre no está disponible en este momento. Recarga la página de vista previa y vuelve a intentar." };
      }
      return { error: serverMessage ?? `El servidor respondió ${res.status}. Intenta de nuevo.` };
    }

    // Normaliza respuesta actual y respuestas previas que solo traían user/role.
    const role = data?.user && typeof data.user === "object" && "role" in data.user && typeof data.user.role === "string"
      ? data.user.role
      : null;
    const home = typeof data?.home === "string" ? data.home : role === "conductor" ? "/conductor" : role === "admin" ? "/" : null;
    const token = typeof data?.token === "string" ? data.token : undefined;

    if (!home) return { error: "La respuesta de acceso no contiene un perfil válido. Recarga la vista e intenta de nuevo." };
    // Fallback para builds previos: la cookie ya fue emitida por /api/auth.
    return { token, home, cookieOnly: !token };
  }

  function goHome(token: string | undefined, home: string, cookieOnly = false) {
    sessionStorage.removeItem(ENTERED_KEY);
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
      // El puente establece la cookie en una navegación de documento y redirige al perfil.
      window.location.assign(`/api/auth/enter?token=${encodeURIComponent(token)}&to=${encodeURIComponent(home)}`);
      return;
    }
    // Compatibilidad con sesiones emitidas por un build anterior sin token.
    if (cookieOnly) window.location.assign(home);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;

    const fd = new FormData(e.currentTarget);
    const u = String(fd.get("username") ?? "").trim();
    const p = String(fd.get("pin") ?? "").trim();
    setUsername(u);
    setPin(p);

    if (!u || !p) {
      setError(!u ? "Escribe tu usuario para identificar tu perfil." : "Escribe tu PIN de operación.");
      return;
    }

    setBusy(true);
    setError(null);
    setRetryNotice(false);

    setBusyLabel("VERIFICANDO…");
    try {
      const r = await attemptLogin(u, p);
      if (r.error) {
        setError(r.error);
        setBusy(false);
        return;
      }
      setBusyLabel("ABRIENDO SESIÓN…");
      goHome(r.token, r.home!, r.cookieOnly);
      return;
    } catch {
      // fallo de red → la torre puede estar despertando: reintento automático visible
    }

    setBusyLabel("SIN RESPUESTA · REINTENTO 1/2…");
    const up = await probe();
    if (!up) {
      setBusyLabel("RECONECTANDO CON LA TORRE…");
      await new Promise((r) => setTimeout(r, 1600));
      await probe();
    }

    try {
      setBusyLabel("VERIFICANDO DE NUEVO…");
      const r = await attemptLogin(u, p);
      if (r.error) {
        setError(r.error);
      } else {
        setBusyLabel("ABRIENDO SESIÓN…");
        goHome(r.token, r.home!, r.cookieOnly);
        return;
      }
    } catch {
      setError(
        "La torre no responde en este momento (el entorno de demostración se suspende tras unos minutos de inactividad). Recarga la vista previa y reintenta: tus accesos siguen vigentes.",
      );
    } finally {
      setBusy(false);
      setBusyLabel("VERIFICANDO…");
    }
  }

  return (
    <div className="panel p-6 sm:p-7">
      <div className="flex items-center justify-between gap-3">
        <span className="mono-label">Credenciales de acceso</span>
        <span
          className={`flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[9px] font-semibold tracking-[0.14em] ${
            service === "online"
              ? "border-go-600/50 bg-go-600/10 text-go-400"
              : service === "offline"
                ? "border-alarm-400/50 bg-alarm-400/10 text-alarm-400"
                : "border-ink-500 bg-ink-850 text-fog-500"
          }`}
        >
          {service === "online" ? (
            <>
              <span className="dot-live inline-block size-1.5 rounded-full bg-go-400" /> SERVICIO EN LÍNEA
            </>
          ) : service === "offline" ? (
            <>
              <span className="inline-block size-1.5 rounded-full bg-alarm-400" /> SIN SERVICIO · RECARGA LA VISTA
            </>
          ) : (
            <>
              <IconScan className="text-[11px]" /> SONDEANDO TORRE…
            </>
          )}
        </span>
      </div>
      <h2 className="mt-2 font-display text-3xl font-bold uppercase leading-none tracking-wide text-fog-100">
        Identifícate
      </h2>

      <form onSubmit={submit} className="mt-5 grid gap-4" noValidate>
        {retryNotice && (
          <div role="status" className="plan-in rounded-md border border-amberx-400/40 bg-amberx-400/10 px-3.5 py-3 text-[12.5px] leading-snug text-amberx-400">
            Tu navegador no permitió conservar la sesión anterior (suele pasar en vistas embebidas con cookies
            bloqueadas). Vuelve a ingresar tus credenciales: el sistema usará un método de sesión alternativo.
          </div>
        )}

        {staleSession && (
          <div role="status" className="plan-in grid gap-2.5 rounded-md border border-amberx-400/40 bg-amberx-400/10 px-3.5 py-3">
            <p className="text-[12.5px] leading-snug text-amberx-400">
              Hay una autenticación previa que tu navegador no conservó en esta vista. Ingresa de nuevo con tus
              credenciales (o un acceso rápido): la aplicación seguirá funcionando con sesión alternativa.
            </p>
            <button
              type="button"
              onClick={() => {
                const token = localStorage.getItem(TOKEN_KEY);
                if (!token) return;
                sessionStorage.removeItem(ENTERED_KEY);
                window.location.assign(`/api/auth/enter?token=${encodeURIComponent(token)}`);
              }}
              className="btn-press flex w-max items-center gap-2 rounded-md border border-amberx-400/60 px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.16em] text-amberx-400 hover:bg-amberx-400/15"
            >
              RESTAURAR SESIÓN PREVIA <IconArrow />
            </button>
          </div>
        )}

        <label className="grid gap-1.5">
          <span className="mono-label">Usuario</span>
          <input
            name="username"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              setError(null);
            }}
            autoComplete="username"
            placeholder="admin"
            className="w-full rounded-lg border border-ink-500 bg-ink-950/70 px-4 py-3 font-mono text-sm text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none focus:ring-2 focus:ring-safety-500/25"
          />
        </label>
        <label className="grid gap-1.5">
          <span className="mono-label">PIN de operación</span>
          <input
            name="pin"
            type="password"
            inputMode="numeric"
            value={pin}
            onChange={(e) => {
              setPin(e.target.value);
              setError(null);
            }}
            autoComplete="current-password"
            placeholder="••••"
            className="w-full rounded-lg border border-ink-500 bg-ink-950/70 px-4 py-3 font-mono text-xl tracking-[0.5em] text-fog-100 placeholder:text-fog-500 focus:border-safety-500 focus:outline-none focus:ring-2 focus:ring-safety-500/25"
          />
        </label>

        {error && (
          <div role="alert" className="plan-in grid gap-2.5 rounded-md border border-alarm-400/40 bg-alarm-400/10 px-3.5 py-3">
            <p className="text-[13px] font-medium leading-snug text-alarm-400">{error}</p>
            <button
              type="submit"
              className="btn-press flex w-max items-center gap-2 rounded-md border border-alarm-400/60 px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.16em] text-alarm-400 hover:bg-alarm-400/15"
            >
              REINTENTAR ACCESO <IconArrow />
            </button>
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="btn-press mt-1 flex items-center justify-center gap-2.5 rounded-md bg-safety-500 px-6 py-3.5 font-mono text-xs font-bold tracking-[0.18em] text-ink-950 hover:bg-safety-400 disabled:cursor-wait disabled:opacity-70"
        >
          {busy ? (
            <>
              <span className="size-3.5 animate-spin rounded-full border-2 border-ink-950/30 border-t-ink-950" />
              {busyLabel}
            </>
          ) : (
            <>
              AUTENTICAR <IconArrow />
            </>
          )}
        </button>
      </form>

      <div className="mt-6 border-t border-dashed border-ink-600 pt-4">
        <div className="mono-label mb-2.5">Accesos de demostración · toca para llenar</div>
        <div className="flex flex-wrap gap-1.5">
          {DEMO.map((d) => (
            <button
              key={d.u}
              type="button"
              onClick={() => {
                setUsername(d.u);
                setPin(d.p);
                setError(null);
              }}
              className={`btn-press rounded-sm border px-2.5 py-1.5 font-mono text-[10px] tracking-wide ${
                d.u === "admin"
                  ? "border-safety-600/60 bg-safety-500/10 text-safety-300"
                  : "border-ink-500 bg-ink-850 text-fog-400 hover:border-fog-500 hover:text-fog-100"
              }`}
            >
              {d.u === "admin" ? "★ admin · 1234" : `${d.label.split(" ")[0].toLowerCase()} · ${d.p}`}
            </button>
          ))}
        </div>
        <p className="mt-3 text-[11px] leading-snug text-fog-500">
          El perfil <span className="text-safety-400">admin</span> entra a la torre y a configuración; cada conductor
          entra directo a su ruta asignada y no puede ver pantallas de administración.
        </p>
      </div>
    </div>
  );
}
