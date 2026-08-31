/**
 * Asignación de conductor.
 *
 * Elige automáticamente al operador más adecuado y garantiza que nadie quede
 * con dos servicios a la misma hora. La torre siempre puede cambiar la
 * asignación, pero el sistema avisa si el conductor elegido está ocupado.
 *
 * Módulo puro: recibe los datos ya consultados y devuelve el ranking.
 */

export interface DriverProfile {
  id: string;
  username: string;
  name: string;
  vehicle: string;
  plate: string;
}

/** Servicio ya comprometido por un conductor. */
export interface DriverBooking {
  id: string;
  code: string;
  driver: string;
  startsAt: Date;
  endsAt: Date;
}

export interface DriverConflict {
  code: string;
  startsAt: Date;
  endsAt: Date;
  /** true si se solapa; false si solo el margen de traslado es insuficiente. */
  overlap: boolean;
}

export interface DriverOption {
  driver: DriverProfile;
  /** El vehículo del operador sirve para la carga solicitada. */
  fits: boolean;
  /** Choque con otro servicio, si lo hay. */
  conflict: DriverConflict | null;
  /** Servicios ya asignados ese día. */
  loadToday: number;
  available: boolean;
  score: number;
  /** Motivo legible de la posición en el ranking. */
  reason: string;
}

/** Margen mínimo entre dos servicios del mismo conductor. */
export const TRANSFER_BUFFER_MIN = 30;

const MS_MIN = 60_000;

/** Capacidad relativa de cada unidad, para no mandar un tráiler a una caja. */
const VEHICLE_RANK: Record<string, number> = {
  "Sprinter de carga 1.5 t": 1,
  "Camión 3.5 t caja seca": 2,
  "Camión refrigerado 5 t": 3,
  "Tractocamión plataforma 32 t": 4,
};

function rankOf(vehicle: string): number {
  return VEHICLE_RANK[vehicle] ?? 2;
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  );
}

/**
 * ¿El vehículo del conductor sirve para lo que pide la operación?
 * El refrigerado es obligatorio si la carga lo exige; en el resto basta con
 * que la unidad tenga capacidad igual o mayor a la requerida.
 */
export function vehicleFits(driverVehicle: string, requiredVehicle: string): boolean {
  const needsCold = requiredVehicle.toLowerCase().includes("refrigerado");
  const hasCold = driverVehicle.toLowerCase().includes("refrigerado");
  if (needsCold) return hasCold;
  return rankOf(driverVehicle) >= rankOf(requiredVehicle);
}

/** Busca el choque de agenda de un conductor para la ventana solicitada. */
export function findConflict(
  bookings: DriverBooking[],
  driverName: string,
  startsAt: Date,
  endsAt: Date,
): DriverConflict | null {
  const from = startsAt.getTime();
  const to = endsAt.getTime();

  for (const booking of bookings) {
    if (booking.driver !== driverName) continue;

    const bStart = booking.startsAt.getTime();
    const bEnd = booking.endsAt.getTime();

    const overlap = from < bEnd && to > bStart;
    const tooTight =
      !overlap &&
      (Math.abs(from - bEnd) < TRANSFER_BUFFER_MIN * MS_MIN ||
        Math.abs(bStart - to) < TRANSFER_BUFFER_MIN * MS_MIN);

    if (overlap || tooTight) {
      return { code: booking.code, startsAt: booking.startsAt, endsAt: booking.endsAt, overlap };
    }
  }
  return null;
}

/**
 * Ordena a los conductores para la operación solicitada.
 * Prioriza: libre de conflictos → vehículo adecuado → menor carga del día →
 * unidad más ajustada a la necesidad (evita malgastar un tráiler).
 */
export function rankDrivers(
  drivers: DriverProfile[],
  bookings: DriverBooking[],
  requiredVehicle: string,
  startsAt: Date,
  endsAt: Date,
): DriverOption[] {
  const options = drivers.map((driver) => {
    const conflict = findConflict(bookings, driver.name, startsAt, endsAt);
    const fits = vehicleFits(driver.vehicle, requiredVehicle);
    const loadToday = bookings.filter(
      (b) => b.driver === driver.name && sameDay(b.startsAt, startsAt),
    ).length;

    let score = 0;
    if (!conflict) score += 1000;
    if (fits) score += 500;
    score -= loadToday * 40;
    // Penaliza el exceso de capacidad para reservar las unidades grandes.
    score -= Math.max(0, rankOf(driver.vehicle) - rankOf(requiredVehicle)) * 25;

    const reason = conflict
      ? conflict.overlap
        ? `Ocupado con ${conflict.code}`
        : `Margen insuficiente con ${conflict.code}`
      : !fits
        ? `Unidad no apta (${driver.vehicle})`
        : loadToday > 0
          ? `Disponible · ${loadToday} servicio${loadToday === 1 ? "" : "s"} ese día`
          : "Disponible · agenda libre";

    return { driver, fits, conflict, loadToday, available: !conflict && fits, score, reason };
  });

  return options.sort((a, b) => b.score - a.score || a.driver.name.localeCompare(b.driver.name));
}

/** Mejor conductor asignable; null si ninguno está libre y es apto. */
export function autoAssign(options: DriverOption[]): DriverOption | null {
  return options.find((option) => option.available) ?? null;
}
