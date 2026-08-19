import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { hashPin } from "@/lib/pin";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }

  const { id } = await params;
  let body: { active?: unknown; pin?: unknown; vehicle?: unknown; plate?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!user) return NextResponse.json({ error: "Usuario no encontrado." }, { status: 404 });

  const set: Partial<typeof users.$inferInsert> = {};
  if (typeof body.active === "boolean") set.active = body.active;
  if (typeof body.vehicle === "string") set.vehicle = body.vehicle;
  if (typeof body.plate === "string") set.plate = body.plate;
  if (typeof body.pin === "string" && body.pin.trim()) set.pinHash = hashPin(body.pin.trim(), user.username);

  if (!Object.keys(set).length) {
    return NextResponse.json({ error: "No hay cambios solicitados." }, { status: 422 });
  }

  await db.update(users).set(set).where(eq(users.id, id));
  const [updated] = await db
    .select({
      id: users.id,
      username: users.username,
      name: users.name,
      role: users.role,
      plate: users.plate,
      vehicle: users.vehicle,
      active: users.active,
    })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);

  return NextResponse.json({ user: updated });
}

export const runtime = "nodejs";
