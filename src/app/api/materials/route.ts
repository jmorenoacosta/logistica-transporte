import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { materials } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { ensureBootstrap } from "@/lib/bootstrap";
import {
  normalizeMaterial,
  parseKeywords,
  validateMaterialKeywords,
  validateMaterialLabel,
} from "@/lib/materials";
import { toMaterialDTO } from "@/lib/materials-service";

/** Catálogo de tipos de material configurable por la torre. */
export async function GET(req: Request) {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }

  await ensureBootstrap();
  const url = new URL(req.url);
  const includeInactive = url.searchParams.get("includeInactive") === "1";
  const filters = includeInactive ? [] : [eq(materials.active, true)];

  const rows = await db
    .select()
    .from(materials)
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(asc(materials.sortIndex), asc(materials.label));

  return NextResponse.json({ materials: rows.map(toMaterialDTO) });
}

/** Alta dinámica: el material queda aprendido para próximas instrucciones. */
export async function POST(req: Request) {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }

  await ensureBootstrap();

  let body: { label?: unknown; keywords?: unknown; refrigerated?: unknown; heavy?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  const label = typeof body.label === "string" ? body.label.trim() : "";
  const labelError = validateMaterialLabel(label);
  if (labelError) {
    return NextResponse.json({ error: labelError, field: "label" }, { status: 422 });
  }

  // Sin palabras clave el motor no podría reconocerlo: se usa el propio nombre.
  const rawKeywords = typeof body.keywords === "string" || Array.isArray(body.keywords) ? body.keywords : "";
  const keywords = parseKeywords(rawKeywords as string | string[]);
  const normalizedLabel = normalizeMaterial(label);
  if (!keywords.includes(normalizedLabel) && normalizedLabel.length >= 3) keywords.unshift(normalizedLabel);

  const keywordsError = validateMaterialKeywords(keywords);
  if (keywordsError) {
    return NextResponse.json({ error: keywordsError, field: "keywords" }, { status: 422 });
  }

  const [existing] = await db
    .select()
    .from(materials)
    .where(eq(materials.normalizedLabel, normalizedLabel))
    .limit(1);

  if (existing) {
    // Si estaba desactivado se reactiva en lugar de duplicar el catálogo.
    if (!existing.active) {
      const [revived] = await db
        .update(materials)
        .set({ active: true, keywords: keywords.join(",") })
        .where(eq(materials.id, existing.id))
        .returning();
      return NextResponse.json({ material: toMaterialDTO(revived) }, { status: 200 });
    }
    return NextResponse.json(
      { error: "Ese tipo de material ya existe en el catálogo.", material: toMaterialDTO(existing) },
      { status: 409 },
    );
  }

  const [created] = await db
    .insert(materials)
    .values({
      label,
      normalizedLabel,
      keywords: keywords.join(","),
      refrigerated: body.refrigerated === true,
      heavy: body.heavy === true,
      sortIndex: 50,
      active: true,
    })
    .returning();

  return NextResponse.json({ material: toMaterialDTO(created) }, { status: 201 });
}

export const runtime = "nodejs";
