import { NextResponse } from "next/server";
import { db } from "@/db";
import { scheduleSteps, shipments } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { getSessionUser } from "@/lib/auth";

/** Avanza la siguiente etapa. Admin siempre; conductor solo en su propia orden. */
export async function PATCH(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });

  const { id } = await params;
  const [sh] = await db.select().from(shipments).where(eq(shipments.id, id));
  if (!sh) return NextResponse.json({ error: "Operación no encontrada." }, { status: 404 });

  if (me.role === "conductor" && sh.driver !== me.name) {
    return NextResponse.json({ error: "Solo puedes gestionar órdenes asignadas a tu nombre." }, { status: 403 });
  }
  if (sh.status === "completado") {
    return NextResponse.json({ error: "La operación ya fue entregada." }, { status: 409 });
  }

  const steps = await db.select().from(scheduleSteps).where(eq(scheduleSteps.shipmentId, id)).orderBy(asc(scheduleSteps.orderIndex));
  const next = steps.find((s) => s.status !== "completado");
  if (next) {
    await db.update(scheduleSteps).set({ status: "completado" }).where(eq(scheduleSteps.id, next.id));
    next.status = "completado";
  }

  const pending = steps.filter((s) => s.status !== "completado").length;
  const status = pending === 0 ? "completado" : "en_ruta";
  await db.update(shipments).set({ status }).where(eq(shipments.id, id));

  return NextResponse.json({
    shipment: {
      ...sh,
      status,
      steps: steps.map((s) => ({ ...s, startsAt: s.startsAt.toISOString() })),
    },
  });
}

/** Solo la torre elimina operaciones. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }

  const { id } = await params;
  const deleted = await db.delete(shipments).where(eq(shipments.id, id)).returning({ id: shipments.id });
  if (!deleted.length) return NextResponse.json({ error: "Operación no encontrada." }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export const runtime = "nodejs";
