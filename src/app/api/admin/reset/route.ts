import { NextResponse } from "next/server";
import { db } from "@/db";
import { shipments } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";

/** Purga todas las operaciones (las etapas se eliminan en cascada). Solo admin. */
export async function POST() {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }

  const deleted = await db.delete(shipments).returning({ id: shipments.id });
  return NextResponse.json({ ok: true, deleted: deleted.length });
}

export const runtime = "nodejs";
