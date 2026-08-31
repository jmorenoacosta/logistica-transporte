import { NextResponse } from "next/server";
import { db } from "@/db";
import { scheduleSteps, shipmentItems, shipments } from "@/db/schema";
import { desc, eq, inArray } from "drizzle-orm";
import { getSessionUser } from "@/lib/auth";

/**
 * Listado de operaciones con aislamiento por rol:
 * el administrador ve toda la red; el conductor solo sus asignaciones.
 */
export async function GET() {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });

  const rows =
    me.role === "admin"
      ? await db.select().from(shipments).orderBy(desc(shipments.createdAt))
      : await db.select().from(shipments).where(eq(shipments.driver, me.name)).orderBy(desc(shipments.createdAt));

  const steps = rows.length
    ? await db.select().from(scheduleSteps).where(inArray(scheduleSteps.shipmentId, rows.map((r) => r.id)))
    : [];

  const items = rows.length
    ? await db.select().from(shipmentItems).where(inArray(shipmentItems.shipmentId, rows.map((r) => r.id)))
    : [];

  const itemsByShipment = new Map<string, typeof items>();
  for (const it of items) {
    const list = itemsByShipment.get(it.shipmentId) ?? [];
    list.push(it);
    itemsByShipment.set(it.shipmentId, list);
  }
  for (const list of itemsByShipment.values()) list.sort((a, b) => a.orderIndex - b.orderIndex);

  const byShipment = new Map<string, typeof steps>();
  for (const s of steps) {
    const list = byShipment.get(s.shipmentId) ?? [];
    list.push(s);
    byShipment.set(s.shipmentId, list);
  }
  for (const list of byShipment.values()) list.sort((a, b) => a.orderIndex - b.orderIndex);

  const out = rows.map((r) => ({
    ...r,
    items: itemsByShipment.get(r.id) ?? [],
    steps: (byShipment.get(r.id) ?? []).map((s) => ({
      ...s,
      startsAt: s.startsAt.toISOString(),
    })),
  }));

  return NextResponse.json({ shipments: out });
}

export const runtime = "nodejs";
