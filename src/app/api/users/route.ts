import { NextResponse } from "next/server";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }

  const rows = await db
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
    .orderBy(asc(users.role), asc(users.name));

  return NextResponse.json({ users: rows });
}

export const runtime = "nodejs";
