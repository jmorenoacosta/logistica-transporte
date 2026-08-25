import { NextResponse } from "next/server";
import { and, asc, eq, ilike } from "drizzle-orm";
import { db } from "@/db";
import { companies } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { normalizeCompanyName, resolveCompanyCity } from "@/lib/company";
import { getCountryMarket, isCountryCode, matchCompanyByAddress } from "@/lib/planner";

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

  let body: { name?: unknown; address?: unknown; city?: unknown; country?: unknown; contactName?: unknown; contactPhone?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const address = typeof body.address === "string" ? body.address.trim() : "";
  const country = typeof body.country === "string" && isCountryCode(body.country) ? body.country : "MX";
  const cityRaw = typeof body.city === "string" ? body.city : "";
  const city = resolveCompanyCity(country, cityRaw);
  const normalizedName = normalizeCompanyName(name);

  if (name.length < 2 || normalizedName.length < 2) {
    return NextResponse.json({ error: "Indica el nombre comercial de la empresa." }, { status: 422 });
  }
  if (address.length < 4) {
    return NextResponse.json({ error: "Indica una dirección de al menos 4 caracteres." }, { status: 422 });
  }
  if (!city) {
    return NextResponse.json({ error: `La ciudad no pertenece a la cobertura de ${getCountryMarket(country).name}.` }, { status: 422 });
  }

  const [existing] = await db
    .select()
    .from(companies)
    .where(and(eq(companies.country, country), eq(companies.normalizedName, normalizedName)))
    .limit(1);
  if (existing) {
    return NextResponse.json({ error: "Esta empresa ya existe en el directorio.", company: toDTO(existing) }, { status: 409 });
  }

  // Validación por dirección: si la dirección ya pertenece a una empresa del
  // directorio, no se duplica — se reutiliza la ficha existente.
  const sameCountry = await db
    .select()
    .from(companies)
    .where(and(eq(companies.country, country), eq(companies.active, true)));
  const addressOwner = matchCompanyByAddress(
    address,
    sameCountry.map((row) => ({
      id: row.id,
      name: row.name,
      address: row.address,
      city: row.city,
      cityCode: row.cityCode,
      country: row.country,
    })),
  );
  if (addressOwner) {
    const ownerRow = sameCountry.find((row) => row.id === addressOwner.id);
    if (ownerRow) {
      return NextResponse.json(
        { error: `Esta dirección ya pertenece a «${ownerRow.name}». Se asocia la ficha existente.`, company: toDTO(ownerRow) },
        { status: 409 },
      );
    }
  }

  const [company] = await db
    .insert(companies)
    .values({
      name,
      normalizedName,
      address,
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
