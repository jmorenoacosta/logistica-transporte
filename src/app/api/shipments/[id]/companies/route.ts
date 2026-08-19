import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { companies, scheduleSteps, shipments } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";

/** Asocia una ficha del directorio a origen o destino de una orden existente. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }
  const { id } = await params;
  let body: { companyId?: unknown; role?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }
  if (typeof body.companyId !== "string" || (body.role !== "origin" && body.role !== "destination")) {
    return NextResponse.json({ error: "Empresa y rol de asociación son obligatorios." }, { status: 422 });
  }

  const [[shipment], [company]] = await Promise.all([
    db.select().from(shipments).where(eq(shipments.id, id)).limit(1),
    db.select().from(companies).where(eq(companies.id, body.companyId)).limit(1),
  ]);
  if (!shipment) return NextResponse.json({ error: "Operación no encontrada." }, { status: 404 });
  if (!company || !company.active) return NextResponse.json({ error: "Empresa no encontrada o suspendida." }, { status: 404 });
  if (company.country !== shipment.country) {
    return NextResponse.json({ error: "La empresa pertenece a un país distinto al de esta operación." }, { status: 422 });
  }

  const update = body.role === "origin"
    ? { originCompany: company.name, originAddress: company.address, origin: company.name, originCode: company.cityCode }
    : { destinationCompany: company.name, destinationAddress: company.address, destination: company.name, destCode: company.cityCode };
  const [updated] = await db.update(shipments).set(update).where(eq(shipments.id, id)).returning();
  const stepIndexes = body.role === "origin" ? [2, 3] : [5, 6];
  await db
    .update(scheduleSteps)
    .set({ location: `${company.name} · ${company.address}` })
    .where(and(eq(scheduleSteps.shipmentId, id), inArray(scheduleSteps.orderIndex, stepIndexes)));

  return NextResponse.json({ shipment: updated, company: { id: company.id, name: company.name, address: company.address, city: company.city, cityCode: company.cityCode, country: company.country } });
}

export const runtime = "nodejs";
