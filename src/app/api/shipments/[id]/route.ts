import { NextResponse } from "next/server";
import { db } from "@/db";
import { scheduleSteps, shipmentItems, shipments } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { getSessionUser } from "@/lib/auth";
import { TASK_STATUSES, toTaskStatus, type TaskStatus } from "@/lib/status";

/**
 * Cambia el estado de una tarea: en camino, completado o cancelado.
 * Admin siempre; conductor solo en las asignadas a su nombre.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });

  const { id } = await params;
  const [sh] = await db.select().from(shipments).where(eq(shipments.id, id));
  if (!sh) return NextResponse.json({ error: "Tarea no encontrada." }, { status: 404 });

  if (me.role === "conductor" && sh.driver !== me.name) {
    return NextResponse.json({ error: "Solo puedes gestionar tareas asignadas a tu nombre." }, { status: 403 });
  }

  let body: { status?: unknown } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }

  const requested = typeof body.status === "string" ? body.status : null;
  if (requested && !TASK_STATUSES.includes(requested as TaskStatus)) {
    return NextResponse.json(
      { error: "Estado no válido. Usa: programada, en camino, completado o cancelado." },
      { status: 422 },
    );
  }

  // Sin estado explícito se cierra la tarea (atajo del panel de la torre).
  const status: TaskStatus = requested ? (requested as TaskStatus) : "completado";

  if (toTaskStatus(sh.status) === status) {
    return NextResponse.json({ error: "La tarea ya está en ese estado." }, { status: 409 });
  }

  await db.update(shipments).set({ status }).where(eq(shipments.id, id));

  // Las etapas siguen el estado de la tarea: completar cierra todas,
  // reabrir o cancelar las deja pendientes.
  await db
    .update(scheduleSteps)
    .set({ status: status === "completado" ? "completado" : "pendiente" })
    .where(eq(scheduleSteps.shipmentId, id));

  const [steps, items] = await Promise.all([
    db.select().from(scheduleSteps).where(eq(scheduleSteps.shipmentId, id)).orderBy(asc(scheduleSteps.orderIndex)),
    db.select().from(shipmentItems).where(eq(shipmentItems.shipmentId, id)).orderBy(asc(shipmentItems.orderIndex)),
  ]);

  return NextResponse.json({
    shipment: {
      ...sh,
      status,
      items,
      steps: steps.map((s) => ({ ...s, startsAt: s.startsAt.toISOString() })),
    },
  });
}

/** Solo la torre elimina tareas. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }

  const { id } = await params;
  const deleted = await db.delete(shipments).where(eq(shipments.id, id)).returning({ id: shipments.id });
  if (!deleted.length) return NextResponse.json({ error: "Tarea no encontrada." }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export const runtime = "nodejs";
