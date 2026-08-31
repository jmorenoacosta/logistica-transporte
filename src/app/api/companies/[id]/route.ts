import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { companies } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { normalizeCompanyName, resolveCompanyCity } from "@/lib/company";
import { validateDistrictInput } from "@/lib/extraction";

function toDTO(row: typeof companies.$inferSelect) {
  return { ...row, createdAt: row.createdAt.toISOString() };
}

/** Actualiza datos de contacto, dirección, ciudad o disponibilidad de una empresa. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }
  const { id } = await params;
  let body: {
    name?: unknown;
    address?: unknown;
    district?: unknown;
    city?: unknown;
    contactName?: unknown;
    contactPhone?: unknown;
    active?: unknown;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  const [existing] = await db.select().from(companies).where(eq(companies.id, id)).limit(1);
  if (!existing) return NextResponse.json({ error: "Empresa no encontrada." }, { status: 404 });

  const update: Partial<typeof companies.$inferInsert> = {};
  if (typeof body.name === "string" && body.name.trim().length >= 2) {
    update.name = body.name.trim();
    update.normalizedName = normalizeCompanyName(body.name);
  }
  if (typeof body.address === "string" && body.address.trim().length >= 4) update.address = body.address.trim();
  if (typeof body.district === "string") {
    const districtError = validateDistrictInput(body.district);
    if (districtError) return NextResponse.json({ error: districtError, field: "district" }, { status: 422 });
    update.district = body.district.trim();
  }
  if (typeof body.contactName === "string") update.contactName = body.contactName.trim() || null;
  if (typeof body.contactPhone === "string") update.contactPhone = body.contactPhone.trim() || null;
  if (typeof body.active === "boolean") update.active = body.active;
  if (typeof body.city === "string") {
    const city = resolveCompanyCity(existing.country, body.city);
    if (!city) return NextResponse.json({ error: "La ciudad no pertenece al mercado de esta empresa." }, { status: 422 });
    update.city = city.name;
    update.cityCode = city.code;
  }

  if (!Object.keys(update).length) return NextResponse.json({ error: "No hay cambios válidos para guardar." }, { status: 422 });
  const [company] = await db.update(companies).set(update).where(eq(companies.id, id)).returning();
  return NextResponse.json({ company: toDTO(company) });
}

export const runtime = "nodejs";
