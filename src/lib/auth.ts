import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { ensureBootstrap } from "@/lib/bootstrap";

export const COOKIE_NAME = "rumbo_session";
export const SESSION_HOURS = 12;

/**
 * La preview pública corre en HTTPS dentro de vistas que pueden ser
 * cross-site para el navegador; SameSite=None + Secure garantiza que la
 * cookie se acepte en contextos embebidos (en local se usa Lax).
 */
export function sessionCookieOptions() {
  const production = process.env.NODE_ENV === "production";
  return production
    ? { httpOnly: true, sameSite: "none" as const, secure: true, path: "/", maxAge: SESSION_HOURS * 3600 }
    : { httpOnly: true, sameSite: "lax" as const, secure: false, path: "/", maxAge: SESSION_HOURS * 3600 };
}

export interface SessionUser {
  id: string;
  username: string;
  name: string;
  role: "admin" | "conductor";
}

export async function getSessionUser(): Promise<SessionUser | null> {
  await ensureBootstrap();
  const jar = await cookies();
  let token = jar.get(COOKIE_NAME)?.value;
  // Respaldo: navegadores que bloquean cookies en contextos embebidos.
  if (!token) {
    const auth = (await headers()).get("authorization");
    if (auth?.startsWith("Bearer ")) token = auth.slice(7);
  }
  if (!token) return null;

  const rows = await db
    .select({
      id: users.id,
      username: users.username,
      name: users.name,
      role: users.role,
      active: users.active,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.token, token), gt(sessions.expiresAt, new Date())))
    .limit(1);

  const u = rows[0];
  if (!u || !u.active) return null;
  return { id: u.id, username: u.username, name: u.name, role: u.role as "admin" | "conductor" };
}

/** Protección server-side: ninguna pantalla de administrador se sirve sin rol admin. */
export async function requireAdmin(): Promise<SessionUser> {
  const u = await getSessionUser();
  if (!u) redirect("/login");
  if (u.role !== "admin") redirect("/conductor");
  return u;
}

export async function requireAuth(): Promise<SessionUser> {
  const u = await getSessionUser();
  if (!u) redirect("/login");
  return u;
}
