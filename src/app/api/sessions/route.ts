import { NextResponse } from "next/server";
import { desc, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }

  const rows = await db
    .select({
      token: sessions.token,
      name: users.name,
      role: users.role,
      createdAt: sessions.createdAt,
      expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(gt(sessions.expiresAt, new Date()))
    .orderBy(desc(sessions.createdAt));

  return NextResponse.json({
    sessions: rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      expiresAt: r.expiresAt.toISOString(),
    })),
  });
}

export async function DELETE(req: Request) {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }

  let body: { token?: unknown };
  try {
    body = (await req.json()) as { token?: unknown };
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }
  if (typeof body.token !== "string") {
    return NextResponse.json({ error: "Token requerido." }, { status: 422 });
  }

  await db.delete(sessions).where(eq(sessions.token, body.token));
  return NextResponse.json({ ok: true });
}

export const runtime = "nodejs";
