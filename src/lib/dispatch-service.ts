import { and, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { shipments, users } from "@/db/schema";
import type { DriverBooking, DriverProfile } from "@/lib/dispatch";
import { isOpen } from "@/lib/status";

/** Plantilla activa de conductores, con su unidad real. */
export async function loadDrivers(): Promise<DriverProfile[]> {
  const rows = await db
    .select({
      id: users.id,
      username: users.username,
      name: users.name,
      vehicle: users.vehicle,
      plate: users.plate,
    })
    .from(users)
    .where(and(eq(users.role, "conductor"), eq(users.active, true)));

  return rows
    .map((row) => ({
      id: row.id,
      username: row.username,
      name: row.name,
      vehicle: row.vehicle ?? "Camión 3.5 t caja seca",
      plate: row.plate ?? "—",
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Servicios comprometidos alrededor de una fecha.
 * Se consulta una ventana de ±1 día para cubrir operaciones que cruzan la
 * medianoche sin traer todo el histórico.
 */
export async function loadBookings(around: Date, excludeShipmentId?: string): Promise<DriverBooking[]> {
  const from = new Date(around.getTime() - 36 * 3600 * 1000);
  const to = new Date(around.getTime() + 36 * 3600 * 1000);

  const rows = await db
    .select({
      id: shipments.id,
      code: shipments.code,
      driver: shipments.driver,
      pickupAt: shipments.pickupAt,
      deliveryAt: shipments.deliveryAt,
      status: shipments.status,
    })
    .from(shipments)
    .where(and(gte(shipments.pickupAt, from), lte(shipments.pickupAt, to)));

  return rows
    .filter((row) => row.id !== excludeShipmentId && isOpen(row.status))
    .map((row) => ({
      id: row.id,
      code: row.code,
      driver: row.driver,
      startsAt: row.pickupAt,
      endsAt: row.deliveryAt,
    }));
}
