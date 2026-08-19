import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { COOKIE_NAME, sessionCookieOptions } from "@/lib/auth";
import { ensureBootstrap } from "@/lib/bootstrap";

/**
 * Puente de autenticación: se navega aquí tras el login.
 * Establece la cookie de sesión en una respuesta de navegación de documento
 * (más fiable que el Set-Cookie de un fetch en navegadores restrictivos)
 * y redirige a la pantalla correspondiente del perfil.
 */

const ALLOWED_TARGETS = ["/", "/conductor", "/configuracion"];

export async function GET(req: Request) {
  await ensureBootstrap();
  const url = new URL(req.url);
  const token = url.searchParams.get("token") ?? "";
  const to = url.searchParams.get("to") ?? "";

  // La app corre detrás de un proxy: el Location debe usar el host externo,
  // no la dirección interna del servidor (0.0.0.0:3000).
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
  // El proxy interno reporta http, pero la preview pública siempre es HTTPS
  // (necesario para que la cookie Secure viaje en las siguientes peticiones).
  const proto = host.includes("e2b.app") || req.headers.get("x-forwarded-proto") === "https" ? "https" : "http";
  const base = `${proto}://${host}`;

  const fail = () => NextResponse.redirect(new URL("/login?retry=1", base));
  if (!token) return fail();

  const rows = await db
    .select({ role: users.role, active: users.active })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.token, token), gt(sessions.expiresAt, new Date())))
    .limit(1);

  const row = rows[0];
  if (!row || !row.active) return fail();

  const dest = ALLOWED_TARGETS.includes(to) ? to : row.role === "admin" ? "/" : "/conductor";

  const jar = await cookies();
  jar.set(COOKIE_NAME, token, sessionCookieOptions());

  return NextResponse.redirect(new URL(dest, base));
}

export const runtime = "nodejs";
