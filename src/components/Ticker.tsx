"use client";

export function Ticker({ events }: { events: string[] }) {
  const items = events.length
    ? events
    : ["Red RUMBO en línea", "20 plazas con cobertura", "Franja de descarga CDA 06–22 h"];
  const loop = [...items, ...items];

  return (
    <div className="relative overflow-hidden border-y border-ink-600 bg-ink-950/70">
      <div className="ticker-track flex w-max items-center gap-10 py-2 pr-10">
        {loop.map((e, i) => (
          <span key={i} className="flex items-center gap-2.5 whitespace-nowrap font-mono text-[11px] tracking-wide text-fog-400">
            <span className="inline-block size-1.5 rotate-45 bg-safety-500" />
            {e}
          </span>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-ink-900 to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-ink-900 to-transparent" />
    </div>
  );
}
