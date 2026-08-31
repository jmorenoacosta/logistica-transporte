/**
 * Catálogo de tipos de material.
 *
 * El motor de captura ya no depende de una lista fija en código: lee el
 * catálogo configurable de la base de datos. Este módulo define la semilla
 * inicial, la normalización de claves y el emparejamiento por palabras clave,
 * de modo que la consola y la API compartan exactamente la misma lógica.
 */

export interface MaterialRule {
  id?: string;
  label: string;
  /** Palabras clave normalizadas (sin acentos, minúsculas). */
  keywords: string[];
  refrigerated: boolean;
  heavy: boolean;
  sortIndex: number;
}

export const GENERIC_CARGO_LABEL = "Mercancía general";

const DIACRITICS = /[\u0300-\u036f]/g;

export function normalizeMaterial(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(DIACRITICS, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Convierte texto libre («cafe, grano verde») en claves limpias y únicas. */
export function parseKeywords(input: string | string[]): string[] {
  const list = Array.isArray(input) ? input : input.split(/[,;\n]/);
  const out: string[] = [];
  for (const raw of list) {
    const key = normalizeMaterial(raw);
    if (key.length >= 3 && !out.includes(key)) out.push(key);
  }
  return out;
}

/** Semilla del catálogo: cubre los rubros logísticos más frecuentes. */
export const DEFAULT_MATERIALS: MaterialRule[] = [
  { label: "Electrónicos", keywords: ["electronico", "electronica", "electrodomestico", "telefono", "computador", "laptop", "pantalla"], refrigerated: false, heavy: false, sortIndex: 10 },
  { label: "Alimentos perecederos", keywords: ["alimento", "perecedero", "comida", "fruta", "verdura", "lacteo", "carne", "pescado", "congelado"], refrigerated: true, heavy: false, sortIndex: 20 },
  { label: "Farma / medicamentos", keywords: ["medicamento", "farmaceutico", "farma", "vacuna", "medicina", "insumo medico"], refrigerated: true, heavy: false, sortIndex: 30 },
  { label: "Textil y confección", keywords: ["textil", "ropa", "tela", "prenda", "calzado", "confeccion"], refrigerated: false, heavy: false, sortIndex: 40 },
  { label: "Maquinaria industrial", keywords: ["maquinaria", "equipo pesado", "industrial", "torno", "generador"], refrigerated: false, heavy: true, sortIndex: 50 },
  { label: "Químicos controlados", keywords: ["quimico", "solvente", "pintura", "resina", "acido"], refrigerated: false, heavy: false, sortIndex: 60 },
  { label: "Muebles y madera", keywords: ["mueble", "madera", "colchon", "tablero"], refrigerated: false, heavy: false, sortIndex: 70 },
  { label: "Autopartes", keywords: ["autoparte", "repuesto", "refaccion", "motor", "llanta", "neumatico"], refrigerated: false, heavy: false, sortIndex: 80 },
  { label: "Bebidas", keywords: ["bebida", "refresco", "cerveza", "vino", "agua embotellada", "jugo"], refrigerated: false, heavy: false, sortIndex: 90 },
  { label: "Materiales de construcción", keywords: ["cemento", "acero", "construccion", "varilla", "ladrillo", "arena", "grava"], refrigerated: false, heavy: true, sortIndex: 100 },
  { label: "Granel agrícola", keywords: ["grano", "agricola", "semilla", "cafe", "maiz", "trigo", "fertilizante", "arroz"], refrigerated: false, heavy: false, sortIndex: 110 },
  { label: "Papel y empaque", keywords: ["papel", "carton", "empaque", "embalaje"], refrigerated: false, heavy: false, sortIndex: 120 },
  { label: "Plásticos", keywords: ["plastico", "polimero", "pvc"], refrigerated: false, heavy: false, sortIndex: 130 },
  { label: "Vidrio", keywords: ["vidrio", "cristal"], refrigerated: false, heavy: false, sortIndex: 140 },
  { label: "Documentos y paquetería", keywords: ["documento", "paqueteria", "sobre", "courier"], refrigerated: false, heavy: false, sortIndex: 150 },
  { label: "Flores y plantas", keywords: ["flor", "flores", "planta", "vivero"], refrigerated: true, heavy: false, sortIndex: 160 },
  { label: "Minerales", keywords: ["mineral", "carbon", "concentrado"], refrigerated: false, heavy: true, sortIndex: 170 },
  { label: "Combustible", keywords: ["combustible", "diesel", "gasolina", "gas lp"], refrigerated: false, heavy: true, sortIndex: 180 },
];

/**
 * Busca el material mencionado en la frase.
 * Gana la palabra clave más larga para evitar que «carne» opaque a «carne seca»
 * y para que un alta específica del usuario tenga prioridad sobre una genérica.
 */
export function matchMaterial(
  normalizedPhrase: string,
  catalog: MaterialRule[],
): { rule: MaterialRule; keyword: string } | null {
  let best: { rule: MaterialRule; keyword: string } | null = null;

  for (const rule of catalog) {
    for (const keyword of rule.keywords) {
      if (!keyword) continue;
      if (!normalizedPhrase.includes(keyword)) continue;
      if (
        !best ||
        keyword.length > best.keyword.length ||
        (keyword.length === best.keyword.length && rule.sortIndex < best.rule.sortIndex)
      ) {
        best = { rule, keyword };
      }
    }
  }

  return best;
}

/** Sugiere un nombre de material a partir de la frase, para precargar el alta. */
export function suggestMaterialName(phrase: string): string {
  const rx = /\b(?:de|con)\s+([a-zA-ZÁÉÍÓÚÜÑáéíóúüñ][\wÁÉÍÓÚÜÑáéíóúüñ]{2,}(?:\s+[a-zA-ZÁÉÍÓÚÜÑáéíóúüñ][\wÁÉÍÓÚÜÑáéíóúüñ]{2,})?)/g;
  const stop = new Set([
    "carga", "mercancia", "producto", "productos", "material", "materiales",
    "pallets", "pallet", "tarimas", "cajas", "toneladas", "kilos", "unidades",
    "bultos", "piezas", "sacos", "la", "el", "los", "las", "manana", "hoy",
  ]);

  for (const match of phrase.matchAll(rx)) {
    const candidate = match[1].replace(/\s+/g, " ").trim();
    const norm = normalizeMaterial(candidate);
    if (norm.length < 3) continue;
    if (norm.split(" ").every((word) => stop.has(word))) continue;
    if (stop.has(norm)) continue;
    return candidate.charAt(0).toUpperCase() + candidate.slice(1);
  }

  return "";
}

export function validateMaterialLabel(value: string): string | null {
  const raw = value.trim();
  if (raw.length < 3) return "El nombre del material debe tener al menos 3 caracteres.";
  if (raw.length > 60) return "El nombre del material es demasiado largo (máximo 60).";
  if (!/[a-zA-ZÁÉÍÓÚÜÑáéíóúüñ]/.test(raw)) return "El nombre del material debe contener letras.";
  return null;
}

export function validateMaterialKeywords(keywords: string[]): string | null {
  if (keywords.length === 0) {
    return "Agrega al menos una palabra clave para que el motor lo reconozca (ej. «cemento, mortero»).";
  }
  if (keywords.some((k) => k.length < 3)) {
    return "Cada palabra clave debe tener al menos 3 caracteres.";
  }
  if (keywords.length > 20) return "Máximo 20 palabras clave por material.";
  return null;
}
