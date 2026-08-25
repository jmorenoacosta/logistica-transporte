import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";
import {
  COUNTRY_MARKETS,
  DEFAULT_PARAMS,
  getCountryMarket,
  isCountryCode,
  type CountryCode,
  type CountryMarket,
  type MaterialType,
  type PlanParams,
} from "@/lib/planner";

export interface OperationalSettings {
  params: PlanParams;
  market: CountryMarket;
}

async function loadRows() {
  return db.select().from(settings);
}

/** Carga parámetros y mercado activo desde la BD, con México como respaldo seguro. */
export async function loadOperationalSettings(): Promise<OperationalSettings> {
  const rows = await loadRows();
  const country = rows.find((r) => r.key === "country")?.value;
  const market = getCountryMarket(country);
  const out: PlanParams = { ...market.defaultParams };
  const sink = out as unknown as Record<string, number>;

  for (const r of rows) {
    const v = parseFloat(r.value);
    if (r.key in sink && Number.isFinite(v) && v > 0) sink[r.key] = v;
  }
  return { params: out, market };
}

/** Compatibilidad para consumidores existentes que solo requieren parámetros. */
export async function loadParams(): Promise<PlanParams> {
  return (await loadOperationalSettings()).params;
}

export async function loadMarket(): Promise<CountryMarket> {
  return (await loadOperationalSettings()).market;
}

export async function saveParams(params: PlanParams): Promise<void> {
  for (const [k, v] of Object.entries(params)) {
    await db
      .insert(settings)
      .values({ key: k, value: String(v) })
      .onConflictDoUpdate({ target: settings.key, set: { value: String(v), updatedAt: new Date() } });
  }
}

/**
 * Cambia el mercado operativo. Al solicitarlo, aplica el perfil de velocidad
 * y costos locales recomendado como nuevo punto de partida editable.
 */
export async function saveMarket(country: string, applyDefaults = false): Promise<OperationalSettings> {
  if (!isCountryCode(country)) throw new Error("País no soportado.");

  await db
    .insert(settings)
    .values({ key: "country", value: country })
    .onConflictDoUpdate({ target: settings.key, set: { value: country, updatedAt: new Date() } });

  if (applyDefaults) await saveParams(COUNTRY_MARKETS[country as CountryCode].defaultParams);
  return loadOperationalSettings();
}

/** Semilla de compatibilidad: México por defecto si nunca se configuró un país. */
export const DEFAULT_COUNTRY: CountryCode = "MX";
export const FALLBACK_PARAMS = DEFAULT_PARAMS;

const MATERIALS_KEY = "materialTypes";

/** Tipos de material agregados dinámicamente (además del catálogo base). */
export async function loadCustomMaterials(): Promise<MaterialType[]> {
  const row = (await loadRows()).find((r) => r.key === MATERIALS_KEY);
  if (!row?.value) return [];
  try {
    const parsed: unknown = JSON.parse(row.value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is MaterialType =>
        Boolean(item) && typeof (item as { label?: unknown }).label === "string" && Array.isArray((item as { keywords?: unknown }).keywords),
    );
  } catch {
    return [];
  }
}

export async function saveCustomMaterials(list: MaterialType[]): Promise<void> {
  const value = JSON.stringify(list);
  await db
    .insert(settings)
    .values({ key: MATERIALS_KEY, value })
    .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
}
