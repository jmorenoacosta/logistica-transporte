import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { materials } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import {
  parseKeywords,
  validateMaterialKeywords,
  validateMaterialLabel,
} from "@/lib/materials";
import { toMaterialDTO } from "@/lib/materials-service";

async function guard() {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }
  return null;
}

/** Edición del material: nombre, palabras clave, manejo y disponibilidad. */
export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const denied = await guard();
  if (denied) return denied;

  const { id } = await context.params;

  let body: { label?: unknown; keywords?: unknown; refrigerated?: unknown; heavy?: unknown; active?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  const [current] = await db.select().from(materials).where(eq(materials.id, id)).limit(1);
  if (!current) {
    return NextResponse.json({ error: "El material no existe." }, { status: 404 });
  }

  const patch: Partial<typeof materials.$inferInsert> = {};

  if (typeof body.label === "string") {
    const label = body.label.trim();
    const error = validateMaterialLabel(label);
    if (error) return NextResponse.json({ error, field: "label" }, { status: 422 });
    patch.label = label;
  }

  if (typeof body.keywords === "string" || Array.isArray(body.keywords)) {
    const keywords = parseKeywords(body.keywords as string | string[]);
    const error = validateMaterialKeywords(keywords);
    if (error) return NextResponse.json({ error, field: "keywords" }, { status: 422 });
    patch.keywords = keywords.join(",");
  }

  if (typeof body.refrigerated === "boolean") patch.refrigerated = body.refrigerated;
  if (typeof body.heavy === "boolean") patch.heavy = body.heavy;
  if (typeof body.active === "boolean") patch.active = body.active;

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "No hay cambios que aplicar." }, { status: 422 });
  }

  const [updated] = await db.update(materials).set(patch).where(eq(materials.id, id)).returning();
  return NextResponse.json({ material: toMaterialDTO(updated) });
}

/** Baja lógica: el histórico de envíos conserva la etiqueta usada. */
export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  const denied = await guard();
  if (denied) return denied;

  const { id } = await context.params;
  const [updated] = await db
    .update(materials)
    .set({ active: false })
    .where(eq(materials.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "El material no existe." }, { status: 404 });
  }

  return NextResponse.json({ material: toMaterialDTO(updated) });
}

export const runtime = "nodejs";
