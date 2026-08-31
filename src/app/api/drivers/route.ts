import { NextResponse } from "next/server";
import { db } from "@/db";
import { shipments } from "@/db/schema";
import { count, desc, sql } from "drizzle-orm";
import { getSessionUser } from "@/lib/auth";

/** Estadísticas por operador. Solo admin (la torre supervisa la plantilla). */
export async function GET() {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }

  const rows = await db
    .select({
      driver: shipments.driver,
      plate: sql<string>`max(${shipments.plate})`,
      vehicle: sql<string>`max(${shipments.vehicle})`,
      total: count(),
      activas: sql<number>`count(*) filter (where ${shipments.status} in ('programada', 'en_camino'))::int`,
    })
    .from(shipments)
    .groupBy(shipments.driver)
    .orderBy(desc(count()));

  return NextResponse.json({ drivers: rows });
}

export const runtime = "nodejs";
