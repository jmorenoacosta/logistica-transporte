"use client";

import { useMemo } from "react";
import type { ShipmentDTO } from "@/lib/types";
import { CITIES, getCitiesForCountry, resolveCityCoords } from "@/lib/planner";
import { fmtDur, hasDelivery } from "@/lib/format";
import { IconPin } from "./icons";

// ── proyección ─────────────────────────────────────────────────
const W = 620;
const H = 390;
const LNG_MIN = -117.7;
const LNG_MAX = -86.3;
const LAT_MIN = 14.1;
const LAT_MAX = 33.1;

const px = (lng: number) => ((lng - LNG_MIN) / (LNG_MAX - LNG_MIN)) * W;
const py = (lat: number) => ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * H;
const pt = ([lng, lat]: [number, number]) => `${px(lng).toFixed(1)},${py(lat).toFixed(1)}`;

// Silueta simplificada del territorio (territorio continental + península de Baja California)
const MAINLAND: [number, number][] = [
  [-117.1, 32.5], [-114.8, 32.6], [-111.0, 31.3], [-108.7, 31.3], [-106.4, 31.7],
  [-104.5, 29.6], [-103.2, 28.9], [-101.4, 29.8], [-99.5, 27.5], [-97.4, 25.9],
  [-97.8, 24.2], [-97.8, 22.4], [-96.7, 20.4], [-96.1, 19.2], [-95.0, 18.4],
  [-94.4, 18.1], [-93.2, 18.5], [-92.0, 18.6], [-91.2, 18.9], [-90.5, 19.6],
  [-90.4, 20.9], [-89.8, 21.3], [-88.2, 21.5], [-86.8, 21.2], [-86.9, 20.1],
  [-88.3, 18.5], [-89.15, 17.8], [-90.5, 17.7], [-91.0, 17.2], [-91.5, 17.4],
  [-92.1, 15.1], [-92.24, 14.6], [-92.7, 15.1], [-93.9, 16.0], [-95.1, 16.1],
  [-96.5, 15.7], [-97.8, 16.1], [-98.6, 16.4], [-99.9, 16.9], [-101.5, 17.6],
  [-102.9, 18.0], [-104.3, 19.1], [-105.2, 20.6], [-106.4, 23.2], [-108.0, 24.9],
  [-109.4, 25.7], [-110.9, 27.9], [-112.2, 29.1], [-113.5, 30.6], [-114.4, 31.8],
  [-114.8, 32.4],
];

const BAJA: [number, number][] = [
  [-117.1, 32.5], [-116.6, 31.8], [-115.9, 30.4], [-115.0, 29.4], [-114.0, 28.0],
  [-113.1, 27.0], [-112.3, 26.0], [-111.6, 25.0], [-111.0, 24.1], [-110.3, 23.4],
  [-109.9, 22.9], [-110.1, 23.5], [-110.3, 24.15], [-111.0, 25.2], [-111.3, 26.0],
  [-112.1, 27.2], [-113.0, 28.5], [-114.1, 30.1], [-114.7, 31.3], [-114.85, 31.8],
  [-115.7, 32.4], [-116.6, 32.6],
];

interface Endpoint {
  x: number;
  y: number;
  code: string;
  name: string;
  approx: boolean;
}

function resolveEndpoint(name: string, code: string, fallback: [number, number], country = "MX"): Endpoint {
  const city = resolveCityCoords(name, country) ?? getCitiesForCountry(country).find((item) => item.code === code);
  if (city) return { x: px(city.lng), y: py(city.lat), code: city.code, name: city.name, approx: false };
  return { x: px(fallback[0]), y: py(fallback[1]), code, name, approx: true };
}

function MexicoRouteMap({ s }: { s: ShipmentDTO }) {
  const geo = useMemo(() => {
    const o = resolveEndpoint(s.origin, s.originCode, [-102.5, 23.5], s.country);
    const d = resolveEndpoint(s.destination, s.destCode, [-98.0, 19.5], s.country);
    // si ambos caen en el mismo punto (desconocidos), separar para que la ruta sea visible
    if (Math.abs(o.x - d.x) < 14 && Math.abs(o.y - d.y) < 14) {
      o.x -= 46;
      o.y += 12;
      d.x += 46;
      d.y -= 12;
    }
    const mx = (o.x + d.x) / 2;
    const my = (o.y + d.y) / 2;
    const dx = d.x - o.x;
    const dy = d.y - o.y;
    const len = Math.hypot(dx, dy) || 1;
    const k = Math.min(56, len * 0.22);
    const cx = mx - (dy / len) * k;
    const cy = my + (dx / len) * k;
    const path = `M ${o.x.toFixed(1)} ${o.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${d.x.toFixed(1)} ${d.y.toFixed(1)}`;
    return { o, d, path };
  }, [s]);

  const { o, d, path } = geo;
  const gridLng = [-115, -110, -105, -100, -95, -90];
  const gridLat = [16, 20, 24, 28, 32];

  const labelO = o.y > H - 56;
  const labelD = d.y > H - 56;

  return (
    <div className="panel-inset relative min-w-0 overflow-hidden">
      {/* esquinas de mira */}
      <span className="pointer-events-none absolute left-2 top-2 z-10 size-4 border-l-2 border-t-2 border-safety-500/70" />
      <span className="pointer-events-none absolute right-2 top-2 z-10 size-4 border-r-2 border-t-2 border-safety-500/70" />
      <span className="pointer-events-none absolute bottom-2 left-2 z-10 size-4 border-b-2 border-l-2 border-safety-500/70" />
      <span className="pointer-events-none absolute bottom-2 right-2 z-10 size-4 border-b-2 border-r-2 border-safety-500/70" />

      <div className="flex items-center justify-between px-4 pt-3">
        <span className="mono-label">Radar de ruta · Red nacional</span>
        <span className="flex items-center gap-1.5 font-mono text-[10px] tracking-[0.18em] text-go-400">
          <span className="dot-live inline-block size-1.5 rounded-full bg-go-400" /> GPS FIJO
        </span>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 block w-full" role="img" aria-label={`Ruta de ${s.origin} a ${s.destination}`}>
        <defs>
          <radialGradient id="mapglow" cx="50%" cy="42%" r="70%">
            <stop offset="0%" stopColor="#1b2740" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#0b111e" stopOpacity="0" />
          </radialGradient>
          <filter id="soft" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>

        <rect width={W} height={H} fill="url(#mapglow)" />

        {/* retícula */}
        {gridLng.map((lng) => (
          <g key={`g${lng}`}>
            <line x1={px(lng)} y1={0} x2={px(lng)} y2={H} stroke="#253452" strokeWidth="0.6" strokeDasharray="2 6" />
            <text x={px(lng) + 3} y={12} fontSize="8" fill="#33456b" fontFamily="IBM Plex Mono, monospace">
              {lng}°
            </text>
          </g>
        ))}
        {gridLat.map((lat) => (
          <g key={`p${lat}`}>
            <line x1={0} y1={py(lat)} x2={W} y2={py(lat)} stroke="#253452" strokeWidth="0.6" strokeDasharray="2 6" />
            <text x={4} y={py(lat) - 3} fontSize="8" fill="#33456b" fontFamily="IBM Plex Mono, monospace">
              {lat}°N
            </text>
          </g>
        ))}

        {/* territorio */}
        <polygon points={MAINLAND.map(pt).join(" ")} fill="#16203a" fillOpacity="0.75" stroke="#33456b" strokeWidth="1.2" strokeLinejoin="round" />
        <polygon points={BAJA.map(pt).join(" ")} fill="#16203a" fillOpacity="0.75" stroke="#33456b" strokeWidth="1.2" strokeLinejoin="round" />

        {/* cobertura: todas las plazas */}
        {CITIES.map((c) => (
          <circle key={c.code} cx={px(c.lng)} cy={py(c.lat)} r="2" fill="#33456b" />
        ))}

        {/* halo de ruta */}
        <path d={path} stroke="#377ee9" strokeWidth="7" strokeOpacity="0.14" fill="none" filter="url(#soft)" />
        <path d={path} stroke="#3b4a5f" strokeWidth="1.4" fill="none" />
        <path d={path} stroke="#5b9cff" strokeWidth="1.8" fill="none" className="routedash" />

        {/* unidad en movimiento */}
        <g>
          <circle r="7" fill="#377ee9" opacity="0.22" />
          <circle r="3.6" fill="#5b9cff" stroke="#0b0f16" strokeWidth="1.2" />
          <animateMotion dur="5.5s" repeatCount="indefinite" path={path} />
        </g>

        {/* origen */}
        <g>
          <circle cx={o.x} cy={o.y} r="5" fill="none" stroke="#5b9cff" strokeWidth="1.5">
            <animate attributeName="r" values="4;13" dur="1.9s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.9;0" dur="1.9s" repeatCount="indefinite" />
          </circle>
          {o.approx ? (
            <rect x={o.x - 4} y={o.y - 4} width="8" height="8" transform={`rotate(45 ${o.x} ${o.y})`} fill="#0b0f16" stroke="#5b9cff" strokeWidth="1.6" />
          ) : (
            <circle cx={o.x} cy={o.y} r="4" fill="#5b9cff" stroke="#0b0f16" strokeWidth="1.4" />
          )}
          <text
            x={o.x}
            y={labelO ? o.y - 12 : o.y + 20}
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill="#8ab8ff"
            fontFamily="IBM Plex Mono, monospace"
            letterSpacing="1"
          >
            {o.code}
          </text>
          <text
            x={o.x}
            y={labelO ? o.y - 24 : o.y + 32}
            textAnchor="middle"
            fontSize="8.5"
            fill="#93a1bc"
            fontFamily="IBM Plex Mono, monospace"
          >
            {o.name.length > 20 ? `${o.name.slice(0, 20)}…` : o.name}
            {o.approx ? " · APROX" : ""}
          </text>
        </g>

        {/* destino */}
        <g>
          <circle cx={d.x} cy={d.y} r="5" fill="none" stroke="#3ed584" strokeWidth="1.5">
            <animate attributeName="r" values="4;13" dur="1.9s" begin="0.6s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.9;0" dur="1.9s" begin="0.6s" repeatCount="indefinite" />
          </circle>
          {d.approx ? (
            <rect x={d.x - 4} y={d.y - 4} width="8" height="8" transform={`rotate(45 ${d.x} ${d.y})`} fill="#0b111e" stroke="#3ed584" strokeWidth="1.6" />
          ) : (
            <circle cx={d.x} cy={d.y} r="4" fill="#3ed584" stroke="#0b111e" strokeWidth="1.4" />
          )}
          <text
            x={d.x}
            y={labelD ? d.y - 12 : d.y + 20}
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill="#3ed584"
            fontFamily="IBM Plex Mono, monospace"
            letterSpacing="1"
          >
            {d.code}
          </text>
          <text
            x={d.x}
            y={labelD ? d.y - 24 : d.y + 32}
            textAnchor="middle"
            fontSize="8.5"
            fill="#93a1bc"
            fontFamily="IBM Plex Mono, monospace"
          >
            {d.name.length > 20 ? `${d.name.slice(0, 20)}…` : d.name}
            {d.approx ? " · APROX" : ""}
          </text>
        </g>
      </svg>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-600 px-4 py-2.5">
        <span className="font-mono text-[10.5px] tracking-wider text-fog-500">
          {s.originCode} <span className="text-safety-500">→</span> {s.destCode} · {s.distanceKm} KM · {fmtDur(s.transitMin)} DE TRÁNSITO
        </span>
        <span className="font-mono text-[10px] tracking-[0.16em] text-fog-500">UNIDAD EN SIMULACIÓN ▸ 78 KM/H</span>
      </div>
    </div>
  );
}

function RegionalRouteMap({ s }: { s: ShipmentDTO }) {
  const marketLabel: Record<string, string> = { CO: "Colombia", ES: "España", US: "Estados Unidos" };
  const country = s.country ?? "MX";

  return (
    <div className="panel-inset min-w-0 overflow-hidden">
      <div className="flex items-center justify-between border-b border-ink-600 px-4 py-3">
        <span className="mono-label">Ruta regional · {marketLabel[country] ?? country}</span>
        <span className="flex items-center gap-1.5 font-mono text-[10px] tracking-[0.12em] text-go-400">
          <span className="inline-block size-1.5 rounded-full bg-go-400" /> SEGUIMIENTO ACTIVO
        </span>
      </div>
      <svg viewBox="0 0 620 240" className="block w-full" role="img" aria-label={`Ruta de ${s.origin} a ${s.destination}`}>
        <defs>
          <linearGradient id="regionalRoute" x1="0" x2="1">
            <stop offset="0" stopColor="#5b9cff" />
            <stop offset="1" stopColor="#4ac184" />
          </linearGradient>
        </defs>
        <rect width="620" height="240" fill="#101722" />
        {[50, 105, 160, 215].map((y) => <line key={y} x1="0" y1={y} x2="620" y2={y} stroke="#2a3749" strokeWidth="1" />)}
        {[80, 180, 280, 380, 480, 580].map((x) => <line key={x} x1={x} y1="0" x2={x} y2="240" stroke="#2a3749" strokeWidth="1" />)}
        <path d="M 112 150 C 235 42, 390 198, 510 88" stroke="#377ee9" strokeOpacity="0.18" strokeWidth="9" fill="none" />
        <path d="M 112 150 C 235 42, 390 198, 510 88" stroke="url(#regionalRoute)" strokeWidth="2" fill="none" className="routedash" />
        <circle cx="112" cy="150" r="8" fill="#5b9cff" stroke="#101722" strokeWidth="3" />
        <circle cx="510" cy="88" r="8" fill="#4ac184" stroke="#101722" strokeWidth="3" />
        <g>
          <circle r="7" fill="#377ee9" opacity="0.22" />
          <circle r="3.5" fill="#5b9cff" stroke="#101722" strokeWidth="1.2" />
          <animateMotion dur="5.5s" repeatCount="indefinite" path="M 112 150 C 235 42, 390 198, 510 88" />
        </g>
        <text x="112" y="181" textAnchor="middle" fontSize="12" fontWeight="700" fill="#8ab8ff" fontFamily="IBM Plex Mono, monospace">{s.originCode}</text>
        <text x="112" y="198" textAnchor="middle" fontSize="10" fill="#9cabbf" fontFamily="IBM Plex Mono, monospace">{s.origin.length > 18 ? `${s.origin.slice(0, 18)}…` : s.origin}</text>
        <text x="510" y="119" textAnchor="middle" fontSize="12" fontWeight="700" fill="#4ac184" fontFamily="IBM Plex Mono, monospace">{s.destCode}</text>
        <text x="510" y="136" textAnchor="middle" fontSize="10" fill="#9cabbf" fontFamily="IBM Plex Mono, monospace">{s.destination.length > 18 ? `${s.destination.slice(0, 18)}…` : s.destination}</text>
        <text x="310" y="125" textAnchor="middle" fontSize="11" fill="#d6deea" fontFamily="IBM Plex Mono, monospace">{s.distanceKm} KM · {fmtDur(s.transitMin)}</text>
      </svg>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-600 px-4 py-2.5">
        <span className="font-mono text-[10.5px] tracking-wider text-fog-500">{s.originCode} <span className="text-safety-300">→</span> {s.destCode} · {s.country} · {s.currency}</span>
        <span className="font-mono text-[10px] tracking-[0.12em] text-fog-500">DIAGRAMA DE RUTA</span>
      </div>
    </div>
  );
}

/** Servicio en un solo punto: no hay ruta que dibujar, sí una parada que ubicar. */
function SinglePointCard({ s }: { s: ShipmentDTO }) {
  return (
    <div className="overflow-hidden rounded-md border border-ink-600 bg-ink-900">
      <div className="flex items-center justify-between gap-2 border-b border-ink-600 px-4 py-2.5">
        <span className="mono-label">Punto de servicio</span>
        <span className="rounded border border-safety-600/50 bg-safety-500/10 px-2 py-0.5 font-mono text-[9px] font-semibold tracking-[0.1em] text-safety-300">
          SOLO RECOGIDA
        </span>
      </div>

      <div className="flex items-start gap-3 px-4 py-5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-safety-500/15 text-safety-300">
          <IconPin />
        </span>
        <div className="min-w-0">
          <p className="truncate font-display text-xl font-semibold tracking-wide text-fog-100">
            {s.originCompany ?? s.origin}
          </p>
          {s.originAddress && (
            <p className="mt-0.5 truncate text-[12px] text-fog-400">
              {s.originAddress}
              {s.originDistrict && `, ${s.originDistrict}`}
            </p>
          )}
          <p className="mt-1 font-mono text-[10.5px] tracking-[0.1em] text-fog-500">
            {s.originCode} · {s.country} · {s.currency}
          </p>
        </div>
      </div>

      <div className="border-t border-ink-600 px-4 py-2.5">
        <span className="font-mono text-[10.5px] tracking-wider text-fog-500">
          {s.quantity} {s.unit.toUpperCase()} · {s.cargoLabel.toUpperCase()} · SIN ENTREGA PROGRAMADA
        </span>
      </div>
    </div>
  );
}

export function RouteMap({ s }: { s: ShipmentDTO }) {
  if (!hasDelivery(s)) return <SinglePointCard s={s} />;
  return s.country && s.country !== "MX" ? <RegionalRouteMap s={s} /> : <MexicoRouteMap s={s} />;
}
