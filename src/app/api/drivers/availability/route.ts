import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { ensureBootstrap } from "@/lib/bootstrap";
import { loadBookings, loadDrivers } from "@/lib/dispatch-service";
import { autoAssign, rankDrivers } from "@/lib/dispatch";

/**
 * Disponibilidad de la plantilla para una ventana concreta.
 * Alimenta el selector de conductor de la consola: quién está libre, quién
 * choca con otro servicio y a quién asignaría el sistema.
 */
export async function GET(req: Request) {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }

  await ensureBootstrap();

  const url = new URL(req.url);
  const atRaw = url.searchParams.get("at");
  const minutes = Number(url.searchParams.get("minutes") ?? "60");
  const requiredVehicle = url.searchParams.get("vehicle") ?? "Camión 3.5 t caja seca";
  const exclude = url.searchParams.get("exclude") ?? undefined;

  const startsAt = atRaw ? new Date(atRaw) : new Date();
  if (Number.isNaN(startsAt.getTime())) {
    return NextResponse.json({ error: "Fecha de servicio no válida." }, { status: 422 });
  }

  const endsAt = new Date(startsAt.getTime() + Math.max(30, minutes) * 60_000);

  const [drivers, bookings] = await Promise.all([loadDrivers(), loadBookings(startsAt, exclude)]);
  const options = rankDrivers(drivers, bookings, requiredVehicle, startsAt, endsAt);
  const suggested = autoAssign(options);

  return NextResponse.json({
    suggestedId: suggested?.driver.id ?? null,
    window: { startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() },
    drivers: options.map((option) => ({
      id: option.driver.id,
      name: option.driver.name,
      vehicle: option.driver.vehicle,
      plate: option.driver.plate,
      fits: option.fits,
      available: option.available,
      loadToday: option.loadToday,
      reason: option.reason,
      conflict: option.conflict
        ? {
            code: option.conflict.code,
            overlap: option.conflict.overlap,
            startsAt: option.conflict.startsAt.toISOString(),
            endsAt: option.conflict.endsAt.toISOString(),
          }
        : null,
    })),
  });
}

export const runtime = "nodejs";
