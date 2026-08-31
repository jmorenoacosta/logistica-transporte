import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { companies, scheduleSteps, shipmentItems, shipments } from "@/db/schema";
import { buildPlan, tryInterpret } from "@/lib/planner";
import { auditOrder, captureOrder } from "@/lib/extraction";
import { getSessionUser } from "@/lib/auth";
import { loadMaterialRules } from "@/lib/materials-service";
import { loadBookings, loadDrivers } from "@/lib/dispatch-service";
import { autoAssign, rankDrivers } from "@/lib/dispatch";
import { loadOperationalSettings } from "@/lib/settings";

/** Solo el administrador (torre) puede planificar nuevas órdenes. */
export async function POST(req: Request) {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: la planificación requiere perfil de administrador." }, { status: 401 });
  }

  let body: { phrase?: unknown; originCompanyId?: unknown; destinationCompanyId?: unknown; driverId?: unknown };
  try {
    body = (await req.json()) as {
      phrase?: unknown;
      originCompanyId?: unknown;
      destinationCompanyId?: unknown;
      driverId?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Cuerpo de solicitud inválido." }, { status: 400 });
  }

  const phrase = typeof body.phrase === "string" ? body.phrase.trim() : "";
  if (phrase.length < 12) {
    return NextResponse.json(
      { error: "Describe la recolección con más detalle: dónde se recoge, qué material y cuánto." },
      { status: 422 },
    );
  }

  const operational = await loadOperationalSettings();
  const materialRules = await loadMaterialRules();
  const companyRows = await db
    .select({
      id: companies.id,
      name: companies.name,
      address: companies.address,
      district: companies.district,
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

  /**
   * Puerta de calidad: sin los datos mínimos para recoger la mercancía
   * (dirección real, material y cantidad o peso) la operación NO se crea.
   * Se usa la misma auditoría que la consola muestra en vivo.
   */
  const capture = captureOrder(
    phrase,
    operational.market.cities,
    companyRows,
    { origin: originSelection ?? null, destination: destinationSelection ?? null },
    materialRules,
  );
  const audit = auditOrder(capture);

  if (!audit.ok) {
    return NextResponse.json(
      {
        error: "No se puede crear la operación: faltan datos mínimos para la recogida.",
        missing: audit.missing,
        requirements: audit.requirements,
        unknownCompanies: audit.unknownCompanies,
      },
      { status: 422 },
    );
  }

  const it = tryInterpret(
    phrase,
    operational.params,
    operational.market,
    companyRows,
    { origin: originSelection, destination: destinationSelection },
    materialRules,
  );
  if (!it) {
    return NextResponse.json(
      {
        error: `No detecté ubicaciones de ${operational.market.name} en la frase. Menciona el punto de recogida dentro del mercado activo, por ejemplo: «Recoger 6 pallets de electrónicos en ${operational.market.cities[0]?.name ?? "origen"} y entregar en ${operational.market.cities[1]?.name ?? "destino"} mañana a las 8 am».`,
        missing: ["Indica una ubicación válida del mercado activo."],
      },
      { status: 422 },
    );
  }

  // La dirección auditada manda: garantiza que el conductor reciba dónde recoger.
  const originAddress = capture.origin.company?.address ?? capture.origin.address ?? it.originAddress;
  const destinationAddress = capture.destination.company?.address ?? capture.destination.address ?? it.destinationAddress;
  // El barrio viaja con el punto: es lo que orienta al conductor en sitio.
  const originDistrict = capture.origin.company?.district || capture.origin.district || it.originDistrict || null;
  const destinationDistrict =
    capture.destination.company?.district || capture.destination.district || it.destinationDistrict || null;

  const enriched = {
    ...it,
    originCompany: capture.origin.company?.name ?? it.originCompany,
    originAddress,
    originDistrict: originDistrict ?? undefined,
    destinationCompany: capture.destination.company?.name ?? it.destinationCompany,
    destinationAddress,
    destinationDistrict: destinationDistrict ?? undefined,
  };

  const plan = buildPlan(enriched, phrase, operational.params, operational.market);

  /**
   * Asignación de conductor: automática por defecto, con posibilidad de
   * elegirlo a mano. En ambos casos se comprueba que no tenga otro servicio
   * a la misma hora.
   */
  const [drivers, bookings] = await Promise.all([
    loadDrivers(),
    loadBookings(plan.shipment.pickupAt),
  ]);

  if (drivers.length === 0) {
    return NextResponse.json(
      { error: "No hay conductores activos en la plantilla.", missing: ["Registra al menos un conductor activo."] },
      { status: 422 },
    );
  }

  const options = rankDrivers(
    drivers,
    bookings,
    plan.shipment.vehicle,
    plan.shipment.pickupAt,
    plan.shipment.deliveryAt,
  );

  const requestedId = typeof body.driverId === "string" ? body.driverId : null;
  let chosen = requestedId ? options.find((o) => o.driver.id === requestedId) ?? null : autoAssign(options);

  if (requestedId && !chosen) {
    return NextResponse.json({ error: "El conductor seleccionado no está activo." }, { status: 422 });
  }

  if (chosen?.conflict) {
    const c = chosen.conflict;
    const hhmm = (d: Date) =>
      new Intl.DateTimeFormat("es-MX", { hour: "2-digit", minute: "2-digit" }).format(d);
    return NextResponse.json(
      {
        error: `${chosen.driver.name} ya tiene el servicio ${c.code} de ${hhmm(c.startsAt)} a ${hhmm(c.endsAt)}. Elige otro conductor o cambia el horario.`,
        conflict: {
          driver: chosen.driver.name,
          code: c.code,
          overlap: c.overlap,
          startsAt: c.startsAt.toISOString(),
          endsAt: c.endsAt.toISOString(),
        },
        alternatives: options
          .filter((o) => o.available)
          .slice(0, 3)
          .map((o) => ({ id: o.driver.id, name: o.driver.name, vehicle: o.driver.vehicle })),
      },
      { status: 409 },
    );
  }

  if (!chosen) {
    // Nadie libre y apto: se avisa en lugar de crear una asignación imposible.
    const busy = options.filter((o) => o.conflict).length;
    return NextResponse.json(
      {
        error:
          busy === options.length
            ? "Todos los conductores tienen servicios a esa hora. Cambia el horario del servicio."
            : `Ningún conductor disponible con unidad apta (${plan.shipment.vehicle}).`,
        alternatives: [],
      },
      { status: 409 },
    );
  }

  // El operador aporta su unidad y placa reales.
  plan.shipment.driver = chosen.driver.name;
  plan.shipment.plate = chosen.driver.plate;
  plan.shipment.vehicle = chosen.driver.vehicle;
  for (const step of plan.steps) {
    step.detail = step.detail.replace(
      /^.*· operador .* · placa .*$/,
      `${chosen.driver.vehicle} · operador ${chosen.driver.name} · placa ${chosen.driver.plate}`,
    );
  }

  const [row] = await db
    .insert(shipments)
    .values({ ...plan.shipment, phrase })
    .returning();

  // Líneas de carga: una tarea puede mover varios productos.
  const itemRows = it.items.length
    ? await db
        .insert(shipmentItems)
        .values(
          it.items.map((item, index) => ({
            shipmentId: row.id,
            orderIndex: index + 1,
            label: item.label,
            quantity: item.quantity,
            unit: item.unit,
            refrigerated: item.refrigerated,
            heavy: item.heavy,
          })),
        )
        .returning()
    : [];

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
      shipment: {
        ...row,
        items: itemRows,
        steps: steps.map((s) => ({ ...s, startsAt: s.startsAt.toISOString() })),
      },
      confidence: it.confidence,
      detected: it.detected,
      assignment: {
        driverId: chosen.driver.id,
        name: chosen.driver.name,
        vehicle: chosen.driver.vehicle,
        plate: chosen.driver.plate,
        auto: !requestedId,
        reason: chosen.reason,
      },
    },
    { status: 201 },
  );
}

export const runtime = "nodejs";
