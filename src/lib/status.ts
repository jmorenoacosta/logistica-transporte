/**
 * Estados de una tarea de transporte.
 *
 *   programada → creada y asignada, el conductor aún no sale
 *   en_camino  → el conductor ya va en ruta
 *   completado → se cumplió
 *   cancelado  → no se ejecutará
 */

export type TaskStatus = "programada" | "en_camino" | "completado" | "cancelado";

export const TASK_STATUSES: TaskStatus[] = ["programada", "en_camino", "completado", "cancelado"];

/** Estado con el que nace toda tarea. */
export const DEFAULT_STATUS: TaskStatus = "programada";

export interface StatusMeta {
  label: string;
  short: string;
  /** Clases del distintivo. */
  badge: string;
  /** Clases del botón cuando está activo. */
  active: string;
  dot: string;
}

export const STATUS_META: Record<TaskStatus, StatusMeta> = {
  programada: {
    label: "Programada",
    short: "PROGRAMADA",
    badge: "border-amberx-400/45 bg-amberx-400/10 text-amberx-400",
    active: "border-amberx-400 bg-amberx-400 text-ink-950",
    dot: "bg-amberx-400",
  },
  en_camino: {
    label: "En camino",
    short: "EN CAMINO",
    badge: "border-safety-600/45 bg-safety-500/10 text-safety-300",
    active: "border-safety-500 bg-safety-500 text-white",
    dot: "bg-safety-400",
  },
  completado: {
    label: "Completado",
    short: "COMPLETADO",
    badge: "border-go-600/50 bg-go-600/10 text-go-400",
    active: "border-go-600 bg-go-600 text-white",
    dot: "bg-go-400",
  },
  cancelado: {
    label: "Cancelado",
    short: "CANCELADO",
    badge: "border-alarm-400/45 bg-alarm-400/10 text-alarm-400",
    active: "border-alarm-400 bg-alarm-400 text-ink-950",
    dot: "bg-alarm-400",
  },
};

/** Normaliza estados antiguos (programado, en_ruta) al modelo actual. */
export function toTaskStatus(value: string | null | undefined): TaskStatus {
  if (value === "completado") return "completado";
  if (value === "cancelado") return "cancelado";
  if (value === "en_camino" || value === "en_ruta") return "en_camino";
  return "programada";
}

export function statusMeta(value: string | null | undefined): StatusMeta {
  return STATUS_META[toTaskStatus(value)];
}

/** Una tarea cancelada o completada ya no ocupa agenda ni al conductor. */
export function isOpen(value: string | null | undefined): boolean {
  const status = toTaskStatus(value);
  return status === "programada" || status === "en_camino";
}
