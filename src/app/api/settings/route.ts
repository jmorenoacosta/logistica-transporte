import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { loadOperationalSettings, saveMarket, saveParams } from "@/lib/settings";
import { DEFAULT_PARAMS, getCountryMarket, isCountryCode, type PlanParams } from "@/lib/planner";

export async function GET() {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }
  const operational = await loadOperationalSettings();
  return NextResponse.json({ settings: operational.params, market: operational.market });
}

export async function POST(req: Request) {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }

  let body: Partial<Record<keyof PlanParams, unknown>> & { country?: unknown; applyCountryDefaults?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  let current = await loadOperationalSettings();
  if (body.country !== undefined) {
    if (typeof body.country !== "string" || !isCountryCode(body.country)) {
      return NextResponse.json({ error: "País no soportado. Selecciona uno de los mercados habilitados." }, { status: 422 });
    }
    current = await saveMarket(body.country, body.applyCountryDefaults === true);
  }

  const next: PlanParams = { ...current.params };
  for (const key of Object.keys(DEFAULT_PARAMS) as (keyof PlanParams)[]) {
    const raw = body[key];
    if (raw === undefined) continue;
    const v = typeof raw === "number" ? raw : parseFloat(String(raw));
    if (!Number.isFinite(v) || v <= 0) {
      return NextResponse.json({ error: `Valor inválido para ${key}: debe ser un número positivo.` }, { status: 422 });
    }
    if (key === "urgentMult" && v < 1) {
      return NextResponse.json({ error: "El multiplicador de urgencia debe ser ≥ 1." }, { status: 422 });
    }
    next[key] = v;
  }

  await saveParams(next);
  const market = getCountryMarket(typeof body.country === "string" ? body.country : current.market.code);
  return NextResponse.json({ settings: next, market });
}

export const runtime = "nodejs";
