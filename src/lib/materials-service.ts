import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { materials } from "@/db/schema";
import { DEFAULT_MATERIALS, parseKeywords, type MaterialRule } from "@/lib/materials";

export interface MaterialDTO {
  id: string;
  label: string;
  keywords: string[];
  refrigerated: boolean;
  heavy: boolean;
  sortIndex: number;
  active: boolean;
}

export function toMaterialDTO(row: typeof materials.$inferSelect): MaterialDTO {
  return {
    id: row.id,
    label: row.label,
    keywords: parseKeywords(row.keywords),
    refrigerated: row.refrigerated,
    heavy: row.heavy,
    sortIndex: row.sortIndex,
    active: row.active,
  };
}

export function toRule(dto: MaterialDTO): MaterialRule {
  return {
    id: dto.id,
    label: dto.label,
    keywords: dto.keywords,
    refrigerated: dto.refrigerated,
    heavy: dto.heavy,
    sortIndex: dto.sortIndex,
  };
}

/**
 * Catálogo activo listo para el motor. Si la tabla estuviera vacía se usa la
 * semilla en memoria, de modo que la interpretación nunca se queda sin reglas.
 */
export async function loadMaterialRules(): Promise<MaterialRule[]> {
  const rows = await db
    .select()
    .from(materials)
    .where(eq(materials.active, true))
    .orderBy(asc(materials.sortIndex), asc(materials.label));

  if (rows.length === 0) return DEFAULT_MATERIALS;
  return rows.map((row) => toRule(toMaterialDTO(row)));
}
