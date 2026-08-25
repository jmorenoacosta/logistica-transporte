import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { companies, scheduleSteps, shipments } from "@/db/schema";
import { analyzePhrase, buildPlan, tryInterpret } from "@/lib/planner";
import { getSessionUser } from "@/lib/auth";
import { loadCustomMaterials, loadOperationalSettings } from "@/lib/settings";

/** Solo el administrador (torre) puede planificar nuevas órdenes. */
export async function POST(req: Request) {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: la planificación requiere perfil de administrador." }, { status: 401 });
  }

  let body: { phrase?: unknown; originCompanyId?: unknown; destinationCompanyId?: unknown };
  try {
    body = (await req.json()) as { phrase?: unknown; originCompanyId?: unknown; destinationCompanyId?: unknown };
  } catch {
    return NextResponse.json({ error: "Cuerpo de solicitud inválido." }, { status: 400 });
  }

  const phrase = typeof body.phrase === "string" ? body.phrase.trim() : "";
  if (phrase.length < 12) {
    return NextResponse.json(
      { error: "Describe la recolección con más detalle: origen, destino y qué se transporta." },
      { status: 422 },
    );
  }

  const [operational, customMaterials] = await Promise.all([
    loadOperationalSettings(),
    loadCustomMaterials(),
  ]);
  const companyRows = await db
    .select({
      id: companies.id,
      name: companies.name,
      address: companies.address,
      city: companies.city,
      cityCode: companies.cityCode,
      country: companies.country,
    })
    .from(companies)
    .where(and(eq(companies.country, operational.market.code), eq(companies.active, true)));

  const findSelected = (value: unknown) =>
    typeof value === "string" ? companyRows.find((company) => company.id === value) : undefined;
  const originSelection = findSelected(body.originCompanyId);
  const destinationSelection = findSelected(body.destinationCompanyId);
  if (typeof body.originCompanyId === "string" && !originSelection) {
    return NextResponse.json({ error: "La empresa de origen no está activa o no pertenece al país operativo." }, { status: 422 });
  }
  if (typeof body.destinationCompanyId === "string" && !destinationSelection) {
    return NextResponse.json({ error: "La empresa de destino no está activa o no pertenece al país operativo." }, { status: 422 });
  }

  const it = tryInterpret(phrase, operational.params, operational.market, companyRows, {
    origin: originSelection,
    destination: destinationSelection,
  }, customMaterials);
  if (!it) {
    return NextResponse.json(
      {
        error: `No detecté ubicaciones de ${operational.market.name} en la frase. Menciona origen y destino dentro del mercado activo, por ejemplo: «Recoger 6 pallets en ${operational.market.cities[0]?.name ?? "origen"} y entregar en ${operational.market.cities[1]?.name ?? "destino"} mañana a las 8 am».`,
      },
      { status: 422 },
    );
  }

  // Validación de datos mínimos: sin punto de recogida, material y cantidad/peso
  // no se crea la operación.
  const analysis = analyzePhrase(phrase, companyRows, operational.market, {
    origin: originSelection,
    destination: destinationSelection,
  }, customMaterials);
  if (analysis.missing.length > 0) {
    return NextResponse.json(
      {
        error: "No se puede crear la operación: faltan datos mínimos de recogida.",
        missing: analysis.missing,
      },
      { status: 422 },
    );
  }

  const plan = buildPlan(it, phrase, operational.params, operational.market);

  const [row] = await db
    .insert(shipments)
    .values({ ...plan.shipment, phrase })
    .returning();

  const steps = await db
    .insert(scheduleSteps)
    .values(
      plan.steps.map((s) => ({
        shipmentId: row.id,
        orderIndex: s.orderIndex,
        title: s.title,
        detail: s.detail,
        location: s.location,
        startsAt: s.startsAt,
        durationMin: s.durationMin,
        icon: s.icon,
        status: "pendiente",
      })),
    )
    .returning();

  steps.sort((a, b) => a.orderIndex - b.orderIndex);

  return NextResponse.json(
    {
      shipment: { ...row, steps: steps.map((s) => ({ ...s, startsAt: s.startsAt.toISOString() })) },
      confidence: it.confidence,
      detected: it.detected,
    },
    { status: 201 },
  );
}

export const runtime = "nodejs";
