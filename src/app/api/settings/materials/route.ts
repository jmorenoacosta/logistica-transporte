import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { loadCustomMaterials, saveCustomMaterials } from "@/lib/settings";
import { BUILTIN_MATERIALS, type MaterialType } from "@/lib/planner";

function normalizeKeyword(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function listResponse(custom: MaterialType[]) {
  return NextResponse.json({
    materials: [
      ...BUILTIN_MATERIALS.map((item) => ({ ...item, custom: false })),
      ...custom.map((item) => ({ ...item, custom: true })),
    ],
  });
}

export async function GET() {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }
  return listResponse(await loadCustomMaterials());
}

export async function POST(req: Request) {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }

  let body: { label?: unknown; keywords?: unknown; ref?: unknown; heavy?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  const label = typeof body.label === "string" ? body.label.trim() : "";
  if (label.length < 3 || label.length > 60) {
    return NextResponse.json({ error: "El tipo de material necesita un nombre de 3 a 60 caracteres." }, { status: 422 });
  }

  let keywords: string[] = [];
  if (body.keywords !== undefined) {
    if (typeof body.keywords === "string") {
      keywords = body.keywords.split(",").map(normalizeKeyword).filter(Boolean);
    } else if (Array.isArray(body.keywords)) {
      keywords = body.keywords.filter((k): k is string => typeof k === "string").map(normalizeKeyword).filter(Boolean);
    }
    if (keywords.length > 12) {
      return NextResponse.json({ error: "Máximo 12 palabras clave por tipo de material." }, { status: 422 });
    }
    if (keywords.some((k) => k.length < 2 || k.length > 40)) {
      return NextResponse.json({ error: "Cada palabra clave debe tener entre 2 y 40 caracteres." }, { status: 422 });
    }
  }

  // Sin keywords explícitas, el propio nombre genera las palabras clave
  // para que el registro en un clic funcione de inmediato.
  if (keywords.length === 0) {
    keywords = label
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .split(/\s+/)
      .filter((word) => word.length >= 3)
      .slice(0, 6);
  }

  const custom = await loadCustomMaterials();
  const normLabel = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (BUILTIN_MATERIALS.some((item) => normLabel(item.label) === normLabel(label))) {
    return NextResponse.json({ error: "Ese tipo de material ya existe en el catálogo base." }, { status: 409 });
  }
  if (custom.some((item) => normLabel(item.label) === normLabel(label))) {
    return NextResponse.json({ error: "Ese tipo de material ya está registrado. Reutilízalo o elimínalo primero." }, { status: 409 });
  }

  const material: MaterialType = {
    label,
    keywords,
    ref: body.ref === true,
    heavy: body.heavy === true,
    custom: true,
  };
  await saveCustomMaterials([...custom, material]);
  return NextResponse.json({ materials: [...BUILTIN_MATERIALS.map((item) => ({ ...item, custom: false })), ...[...custom, material].map((item) => ({ ...item, custom: true }))] }, { status: 201 });
}

export async function DELETE(req: Request) {
  const me = await getSessionUser();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Acceso restringido: requiere perfil de administrador." }, { status: 401 });
  }

  let body: { label?: unknown };
  try {
    body = (await req.json()) as { label?: unknown };
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  const label = typeof body.label === "string" ? body.label.trim() : "";
  if (!label) return NextResponse.json({ error: "Indica el tipo de material a eliminar." }, { status: 422 });

  const custom = await loadCustomMaterials();
  const normLabel = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const next = custom.filter((item) => normLabel(item.label) !== normLabel(label));
  if (next.length === custom.length) {
    return NextResponse.json({ error: "Solo se pueden eliminar tipos de material personalizados." }, { status: 409 });
  }
  await saveCustomMaterials(next);
  return listResponse(next);
}

export const runtime = "nodejs";
