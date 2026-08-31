import { NextResponse } from "next/server";
import { and, asc, eq, ilike } from "drizzle-orm";
import { db } from "@/db";
import { companies } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { inferCityFromText, normalizeCompanyName, resolveCompanyCity } from "@/lib/company";
import { extractDistrict, validateAddressInput, validateCompanyNameInput, validateDistrictInput } from "@/lib/extraction";
import { getCountryMarket, isCountryCode } from "@/lib/planner";

function toDTO(row: typeof companies.$inferSelect) {
  return { ...row, createdAt: row.createdAt.toISOString() };
}

/** Directorio de empresas del mercado elegido. Solo administración. */
export async function GET(req: Request) {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }
  const url = new URL(req.url);
  const countryParam = url.searchParams.get("country") ?? "MX";
  const country = isCountryCode(countryParam) ? countryParam : "MX";
  const query = url.searchParams.get("q")?.trim() ?? "";
  const includeInactive = url.searchParams.get("includeInactive") === "1";
  const filters = [eq(companies.country, country)];
  if (!includeInactive) filters.push(eq(companies.active, true));
  if (query) filters.push(ilike(companies.name, `%${query}%`));

  const rows = await db.select().from(companies).where(and(...filters)).orderBy(asc(companies.name));

  return NextResponse.json({ companies: rows.map(toDTO), market: getCountryMarket(country) });
}

/** Alta inmediata de una empresa para reutilizarla en futuras operaciones. */
export async function POST(req: Request) {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }

  let body: {
    name?: unknown;
    address?: unknown;
    district?: unknown;
    city?: unknown;
    country?: unknown;
    contactName?: unknown;
    contactPhone?: unknown;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const address = typeof body.address === "string" ? body.address.trim() : "";
  const country = typeof body.country === "string" && isCountryCode(body.country) ? body.country : "MX";
  const districtRaw = typeof body.district === "string" ? body.district.trim() : "";
  // Si no se envía barrio, se intenta leer de la propia dirección.
  const district = districtRaw || extractDistrict(address) || "";
  const cityRaw = typeof body.city === "string" ? body.city : "";
  // Si no llega el código de ciudad se deduce de la dirección escrita.
  const city = resolveCompanyCity(country, cityRaw) ?? inferCityFromText(country, `${cityRaw} ${address}`);
  const normalizedName = normalizeCompanyName(name);

  // Mismas reglas que aplica la consola: el nombre no puede ser una dirección
  // y la dirección debe ser localizable (incluir número).
  const nameError = validateCompanyNameInput(name) ?? (normalizedName.length < 2 ? "Indica el nombre comercial de la empresa." : null);
  if (nameError) {
    return NextResponse.json({ error: nameError, field: "name" }, { status: 422 });
  }
  const addressError = validateAddressInput(address);
  if (addressError) {
    return NextResponse.json({ error: addressError, field: "address" }, { status: 422 });
  }
  const districtError = validateDistrictInput(district);
  if (districtError) {
    return NextResponse.json({ error: districtError, field: "district" }, { status: 422 });
  }
  if (!city) {
    return NextResponse.json(
      {
        error: `No se identificó la ciudad. Selecciona una con cobertura en ${getCountryMarket(country).name} o inclúyela en la dirección.`,
        field: "city",
      },
      { status: 422 },
    );
  }

  const [existing] = await db
    .select()
    .from(companies)
    .where(and(eq(companies.country, country), eq(companies.normalizedName, normalizedName)))
    .limit(1);
  if (existing) {
    return NextResponse.json({ error: "Esta empresa ya existe en el directorio.", company: toDTO(existing) }, { status: 409 });
  }

  const [company] = await db
    .insert(companies)
    .values({
      name,
      normalizedName,
      address,
      district,
      city: city.name,
      cityCode: city.code,
      country,
      contactName: typeof body.contactName === "string" && body.contactName.trim() ? body.contactName.trim() : null,
      contactPhone: typeof body.contactPhone === "string" && body.contactPhone.trim() ? body.contactPhone.trim() : null,
      active: true,
    })
    .returning();

  return NextResponse.json({ company: toDTO(company) }, { status: 201 });
}

export const runtime = "nodejs";
