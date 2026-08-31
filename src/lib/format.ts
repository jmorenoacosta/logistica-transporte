export function fmtMoney(n: number, currency = "MXN", locale = "es-MX"): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "COP" ? 0 : 0,
  }).format(n);
}

export function fmtDate(d: Date | string): string {
  return new Intl.DateTimeFormat("es-MX", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  })
    .format(new Date(d))
    .replace(/\./g, "");
}

export function fmtTime(d: Date | string): string {
  return new Intl.DateTimeFormat("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(d));
}

export function fmtDateTime(d: Date | string): string {
  return `${fmtDate(d)} · ${fmtTime(d)} h`;
}

export function fmtDur(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function relTime(d: Date | string): string {
  const diff = Date.now() - new Date(d).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "ahora mismo";
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.floor(h / 24)} d`;
}

export function fmtNum(n: number): string {
  return new Intl.NumberFormat("es-MX").format(n);
}

/**
 * La aplicación agenda servicios de recogida: la entrega es opcional.
 * Cuando no se indicó destino, la orden es un servicio en un único punto.
 */
export function hasDelivery(s: { destination?: string | null }): boolean {
  return Boolean(s.destination && s.destination.trim());
}
