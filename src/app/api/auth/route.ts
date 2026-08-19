import { NextResponse } from "next/server";
import crypto from "crypto";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { COOKIE_NAME, SESSION_HOURS, getSessionUser, sessionCookieOptions } from "@/lib/auth";
import { hashPin } from "@/lib/pin";
import { ensureBootstrap } from "@/lib/bootstrap";

/** GET → sesión actual (para el chip de usuario). */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ user: null }, { status: 401 });
  return NextResponse.json({ user });
}

/** POST → login con usuario + PIN; crea sesión y cookie httpOnly. */
export async function POST(req: Request) {
  await ensureBootstrap();
  let body: { username?: unknown; pin?: unknown };
  try {
    body = (await req.json()) as { username?: unknown; pin?: unknown };
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const pin = typeof body.pin === "string" ? body.pin.trim() : "";
  if (!username || !pin) {
    return NextResponse.json({ error: "Usuario y PIN son obligatorios." }, { status: 422 });
  }

  const [user] = await db.select().from(users).where(eq(users.username, username)).limit(1);
  if (!user || user.pinHash !== hashPin(pin, user.username)) {
    return NextResponse.json({ error: "Usuario o PIN incorrectos." }, { status: 401 });
  }
  if (!user.active) {
    return NextResponse.json({ error: "Usuario suspendido. Contacta a la torre de control." }, { status: 403 });
  }

  const token = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 3600 * 1000);
  await db.insert(sessions).values({ token, userId: user.id, expiresAt });

  const jar = await cookies();
  jar.set(COOKIE_NAME, token, sessionCookieOptions());

  return NextResponse.json({
    user: { id: user.id, username: user.username, name: user.name, role: user.role },
    home: user.role === "admin" ? "/" : "/conductor",
    token,
  });
}

/** DELETE → cierra la sesión actual. */
export async function DELETE() {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.token, token));
  jar.delete(COOKIE_NAME);
  return NextResponse.json({ ok: true });
}

export const runtime = "nodejs";
