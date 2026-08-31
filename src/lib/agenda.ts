/**
 * Inteligencia de agenda para el conductor.
 *
 * Convierte la lista plana de órdenes en una jornada navegable por día:
 * ordena las paradas por hora, detecta solapes y traslados imposibles,
 * calcula huecos muertos y resume la carga de trabajo.
 *
 * Módulo puro: no depende de React ni del servidor.
 */

import type { ShipmentDTO, StepDTO } from "@/lib/types";
import { isOpen } from "@/lib/status";

export interface AgendaStop {
  shipment: ShipmentDTO;
  /** Momento en que el conductor debe estar en el punto. */
  startsAt: Date;
  /** Fin estimado del servicio (incluye maniobra y, si aplica, entrega). */
  endsAt: Date;
  /** Minutos totales comprometidos. */
  durationMin: number;
  /** Siguiente etapa pendiente del cronograma. */
  nextStep: StepDTO | null;
  doneSteps: number;
  totalSteps: number;
  /** Minutos libres desde la parada anterior; null si es la primera. */
  gapMin: number | null;
  /** Se solapa con la parada anterior. */
  overlaps: boolean;
  /** El margen es demasiado corto para el traslado previsto. */
  tightTransfer: boolean;
}

export interface AgendaDay {
  /** Clave estable AAAA-MM-DD en horario local. */
  key: string;
  date: Date;
  label: string;
  shortLabel: string;
  isToday: boolean;
  isPast: boolean;
  stops: AgendaStop[];
  /** Resumen de la jornada. */
  totals: {
    servicios: number;
    pendientes: number;
    completados: number;
    km: number;
    carga: number;
    minutos: number;
    /** Primera y última hora comprometidas. */
    desde: Date | null;
    hasta: Date | null;
  };
  /** Avisos accionables detectados por el motor. */
  alerts: string[];
}

const MS_MIN = 60_000;

export function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function diffDays(a: Date, b: Date): number {
  return Math.round((startOfDay(a).getTime() - startOfDay(b).getTime()) / 86_400_000);
}

/** Etiqueta humana: Hoy, Mañana, Ayer o el día de la semana. */
function labelFor(date: Date, today: Date): { label: string; shortLabel: string } {
  const delta = diffDays(date, today);
  const weekday = new Intl.DateTimeFormat("es-MX", { weekday: "long" }).format(date);
  const short = new Intl.DateTimeFormat("es-MX", { day: "2-digit", month: "short" }).format(date);

  if (delta === 0) return { label: "Hoy", shortLabel: short };
  if (delta === 1) return { label: "Mañana", shortLabel: short };
  if (delta === -1) return { label: "Ayer", shortLabel: short };

  const capitalized = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  return { label: capitalized, shortLabel: short };
}

/**
 * Duración comprometida de una orden: maniobra de carga y, cuando hay entrega,
 * el tránsito más la descarga. Se apoya en el propio cronograma cuando existe.
 */
function serviceMinutes(s: ShipmentDTO): number {
  if (s.steps.length > 0) {
    const first = new Date(s.steps[0].startsAt).getTime();
    const last = s.steps.reduce((acc, step) => {
      const end = new Date(step.startsAt).getTime() + step.durationMin * MS_MIN;
      return Math.max(acc, end);
    }, first);
    const pickup = new Date(s.pickupAt).getTime();
    // Solo cuenta desde la llegada al punto: el alistamiento previo no ocupa
    // la agenda visible del conductor.
    return Math.max(30, Math.round((last - Math.max(first, pickup)) / MS_MIN));
  }
  return s.transitMin > 0 ? 45 + s.transitMin + 35 : 60;
}

/** Minutos de traslado necesarios entre dos paradas consecutivas. */
function transferMinutes(prev: ShipmentDTO, next: ShipmentDTO): number {
  const sameCity = prev.destCode
    ? prev.destCode === next.originCode
    : prev.originCode === next.originCode;
  return sameCity ? 25 : 90;
}

export function buildAgenda(shipments: ShipmentDTO[], now: Date = new Date()): AgendaDay[] {
  const groups = new Map<string, ShipmentDTO[]>();

  for (const shipment of shipments) {
    const date = new Date(shipment.pickupAt);
    if (Number.isNaN(date.getTime())) continue;
    const key = dayKey(date);
    const list = groups.get(key);
    if (list) list.push(shipment);
    else groups.set(key, [shipment]);
  }

  const days: AgendaDay[] = [];

  for (const [key, list] of groups) {
    const ordered = [...list].sort((a, b) => +new Date(a.pickupAt) - +new Date(b.pickupAt));
    const date = startOfDay(new Date(ordered[0].pickupAt));
    const { label, shortLabel } = labelFor(date, now);

    const stops: AgendaStop[] = [];
    const alerts: string[] = [];

    ordered.forEach((shipment, index) => {
      const startsAt = new Date(shipment.pickupAt);
      const durationMin = serviceMinutes(shipment);
      const endsAt = new Date(startsAt.getTime() + durationMin * MS_MIN);

      const previous = stops[index - 1];
      let gapMin: number | null = null;
      let overlaps = false;
      let tightTransfer = false;

      if (previous) {
        gapMin = Math.round((startsAt.getTime() - previous.endsAt.getTime()) / MS_MIN);
        const needed = transferMinutes(previous.shipment, shipment);
        overlaps = gapMin < 0;
        tightTransfer = !overlaps && gapMin < needed;

        if (overlaps && shipment.status !== "completado") {
          alerts.push(
            `${shipment.code} se cruza con ${previous.shipment.code}: coordina con la torre antes de salir.`,
          );
        } else if (tightTransfer && isOpen(shipment.status)) {
          alerts.push(
            `Margen ajustado entre ${previous.shipment.code} y ${shipment.code}: ${gapMin} min para un traslado de ~${needed} min.`,
          );
        }
      }

      const sortedSteps = [...shipment.steps].sort((a, b) => a.orderIndex - b.orderIndex);

      stops.push({
        shipment,
        startsAt,
        endsAt,
        durationMin,
        nextStep: sortedSteps.find((step) => step.status !== "completado") ?? null,
        doneSteps: sortedSteps.filter((step) => step.status === "completado").length,
        totalSteps: sortedSteps.length,
        gapMin,
        overlaps,
        tightTransfer,
      });
    });

    const pendientes = stops.filter((stop) => isOpen(stop.shipment.status));
    const refrigerated = pendientes.filter((stop) => stop.shipment.refrigerated).length;
    const urgentes = pendientes.filter((stop) => stop.shipment.priority === "urgente").length;

    if (refrigerated > 0) {
      alerts.push(`${refrigerated} servicio${refrigerated === 1 ? "" : "s"} con cadena de frío: verifica termógrafo antes de cargar.`);
    }
    if (urgentes > 0) {
      alerts.push(`${urgentes} servicio${urgentes === 1 ? "" : "s"} urgente${urgentes === 1 ? "" : "s"} en la jornada: prioriza su ventana.`);
    }

    const minutos = stops.reduce((acc, stop) => acc + stop.durationMin, 0);
    if (minutos > 600) {
      alerts.push(`Jornada de ${Math.round(minutos / 60)} h comprometidas: revisa tiempos de descanso.`);
    }

    days.push({
      key,
      date,
      label,
      shortLabel,
      isToday: diffDays(date, now) === 0,
      isPast: diffDays(date, now) < 0,
      stops,
      totals: {
        servicios: stops.length,
        pendientes: pendientes.length,
        completados: stops.length - pendientes.length,
        km: stops.reduce((acc, stop) => acc + stop.shipment.distanceKm, 0),
        carga: stops.reduce((acc, stop) => acc + stop.shipment.quantity, 0),
        minutos,
        desde: stops[0]?.startsAt ?? null,
        hasta: stops.length ? stops[stops.length - 1].endsAt : null,
      },
      alerts,
    });
  }

  return days.sort((a, b) => +a.date - +b.date);
}

/** Día que conviene mostrar al abrir: hoy, o el próximo con trabajo pendiente. */
export function defaultDayKey(days: AgendaDay[], now: Date = new Date()): string | null {
  if (days.length === 0) return null;
  const today = days.find((day) => day.key === dayKey(now));
  if (today && today.totals.pendientes > 0) return today.key;
  const upcoming = days.find((day) => !day.isPast && day.totals.pendientes > 0);
  return upcoming?.key ?? today?.key ?? days[days.length - 1].key;
}

/** Siguiente parada accionable de toda la agenda. */
export function nextActionable(days: AgendaDay[]): AgendaStop | null {
  for (const day of days) {
    for (const stop of day.stops) {
      if (isOpen(stop.shipment.status)) return stop;
    }
  }
  return null;
}

export function formatDuration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Texto del margen entre paradas, ya interpretado. */
export function gapLabel(stop: AgendaStop): string | null {
  if (stop.gapMin === null) return null;
  if (stop.overlaps) return `Cruce de ${formatDuration(Math.abs(stop.gapMin))} con la parada anterior`;
  if (stop.gapMin === 0) return "Enlaza directo con la parada anterior";
  return `${formatDuration(stop.gapMin)} libres desde la parada anterior`;
}
