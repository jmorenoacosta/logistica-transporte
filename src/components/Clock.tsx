"use client";

import { useEffect, useState } from "react";

export function Clock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const time = new Intl.DateTimeFormat("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(now);
  const date = new Intl.DateTimeFormat("es-MX", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  })
    .format(now)
    .replace(/\./g, "")
    .toUpperCase();

  return (
    <div className="text-right leading-none">
      <div className="font-mono text-sm font-medium tracking-widest text-fog-100 tabular-nums">{time}</div>
      <div className="mt-1 font-mono text-[10px] tracking-[0.22em] text-fog-500">{date} · CDMX</div>
    </div>
  );
}
