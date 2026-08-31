/**
 * Captura y auditoría de datos operativos a partir de lenguaje natural.
 *
 * Módulo puro: sin dependencias de servidor ni de React. Se ejecuta igual en la
 * consola mientras se escribe y en la API antes de crear la operación, de modo
 * que cliente y servidor comparten exactamente las mismas reglas de validación.
 *
 * Responsabilidades:
 *  1. Distinguir un NOMBRE DE EMPRESA de una DIRECCIÓN física.
 *  2. Extraer tipo de material y cantidad o peso, marcando si son explícitos.
 *  3. Auditar los requisitos mínimos y bloquear la creación si no se cumplen.
 */

import type { City, CompanyLocation } from "@/lib/planner";
import {
  DEFAULT_MATERIALS,
  GENERIC_CARGO_LABEL,
  matchMaterial,
  type MaterialRule,
} from "@/lib/materials";

export { GENERIC_CARGO_LABEL };

/* ────────────────────────────────────────────────────────────── */
/* Normalización                                                  */
/* ────────────────────────────────────────────────────────────── */

const DIACRITICS = /[\u0300-\u036f]/g;

export function normText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(DIACRITICS, "")
    .replace(/\s+/g, " ")
    .trim();
}

/* ────────────────────────────────────────────────────────────── */
/* Diccionarios                                                   */
/* ────────────────────────────────────────────────────────────── */

/**
 * El catálogo de materiales es configurable y vive en base de datos.
 * `DEFAULT_MATERIALS` sólo actúa como respaldo cuando aún no se ha cargado.
 */

/** Unidades de conteo y de peso. Cualquiera satisface el requisito. */
const COUNT_UNITS = [
  "pallet", "pallets", "tarima", "tarimas", "caja", "cajas", "pieza", "piezas",
  "unidad", "unidades", "bulto", "bultos", "bidon", "bidones", "bobina", "bobinas",
  "rollo", "rollos", "saco", "sacos", "contenedor", "contenedores", "tambor", "tambores",
  "huacal", "huacales", "paquete", "paquetes", "barril", "barriles",
];

const WEIGHT_UNITS = ["tonelada", "toneladas", "ton", "tons", "kg", "kilo", "kilos", "kilogramo", "kilogramos", "libra", "libras", "lb", "lbs"];

const VOLUME_UNITS = ["m3", "metros cubicos", "litro", "litros", "galon", "galones"];

const ALL_UNITS = [...COUNT_UNITS, ...WEIGHT_UNITS, ...VOLUME_UNITS];

/** Números escritos con letra de uso frecuente en despacho. */
const SPELLED: Record<string, number> = {
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7,
  ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14,
  quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veinticinco: 25, treinta: 30, cuarenta: 40, cincuenta: 50,
  sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100,
  doscientos: 200, trescientos: 300, quinientos: 500, mil: 1000,
};

/** Vías reconocidas en México, Colombia, España y Estados Unidos. */
const STREET_WORDS = [
  "av", "avda", "avenida", "calle", "calz", "calzada", "blvd", "bulevar", "boulevard",
  "cra", "carrera", "cll", "cl", "diagonal", "diag", "transversal", "transv",
  "carretera", "carr", "autopista", "periferico", "circuito", "eje", "prolongacion",
  "camino", "paseo", "pso", "ronda", "via", "vial", "jr", "jiron", "pasaje", "psje",
  "manzana", "mz", "lote", "lt", "km", "kilometro", "andador", "privada", "priv",
  "plaza", "plz", "rambla", "travesia", "poligono", "parque industrial", "street",
  "st", "road", "rd", "drive", "dr", "lane", "ln", "highway", "hwy", "suite",
];

const STREET_ALT = STREET_WORDS.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");

/** Una vía seguida de texto con al menos un número: "Av. Industria 120". */
const ADDRESS_RX = new RegExp(`\\b(?:${STREET_ALT})\\.?\\s+[^,;.\\n]{0,60}?\\d[\\w#°\\-\\/]*`, "i");
const ADDRESS_RX_G = new RegExp(ADDRESS_RX.source, "gi");
/** Formato anglosajón: "1200 Industrial Blvd". */
const ADDRESS_NUM_FIRST_RX = new RegExp(`\\b\\d{1,6}\\s+[A-Za-z][\\w.\\-]*(?:\\s+[A-Za-z][\\w.\\-]*){0,3}\\s+(?:${STREET_ALT})\\b`, "i");
/** Nomenclatura colombiana: "Cra 30 #10-20", "Cll 72 5-18". */
/**
 * Nomenclatura colombiana completa: «Cra 47 #71A - 22», «Cll 72 5-18».
 * El sufijo de placa admite letra y separador con espacios («#71A - 22»),
 * de lo contrario la dirección se truncaba a la mitad.
 */
const ADDRESS_CO_RX =
  /\b(?:cra|carrera|cll|cl|calle|dg|diagonal|tv|transversal)\.?\s*\d+[a-z]?\s*(?:#|no\.?|nro\.?|num\.?)?\s*\d+[a-z]?\s*(?:[-–]\s*\d+[a-z]?)?/i;

const VERB_PICK = /\b(?:recoger|recoge|recojo|recolectar|recolecta|colectar|retirar|retira|pickup|pick\s*up|cargar|levantar|recolecci[oó]n)\b/gi;
const VERB_DROP = /\b(?:entregar|entregarla|entregarlas|entregarlo|entregarlos|entrega|entregue|llevar|llevarla|llevarlo|trasladar|destino|dejar)\b/gi;

/** Palabras que nunca son nombre de empresa. */
const NOISE_WORDS = new Set([
  ...ALL_UNITS,
  "recoger", "recolectar", "colectar", "retirar", "pickup", "cargar", "levantar",
  "entregar", "entrega", "llevar", "trasladar", "destino", "dejar", "necesito",
  "quiero", "solicito", "programar", "favor", "porfavor", "urgente", "urgentemente",
  "prioridad", "express", "inmediato", "hoy", "manana", "pasado", "tarde", "noche",
  "temprano", "mediodia", "am", "pm", "lunes", "martes", "miercoles", "jueves",
  "viernes", "sabado", "domingo", "enero", "febrero", "marzo", "abril", "mayo",
  "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
  "mercancia", "carga", "producto", "productos", "material", "materiales", "pedido",
  "orden", "ruta", "bodega", "almacen", "planta", "centro", "sucursal", "cliente",
  "proveedor", "empresa", "zona", "metropolitana", "refrigerado", "refrigerada",
  "refrigerados", "congelado", "perecedero", "perecederos", "de", "del", "la", "el",
  "los", "las", "un", "una", "y", "e", "o", "a", "al", "en", "con", "para", "por",
  "desde", "hasta", "hacia", "sobre", "esta", "este", "estos", "las", "muy",
]);

/* ────────────────────────────────────────────────────────────── */
/* Clasificación: empresa vs dirección                            */
/* ────────────────────────────────────────────────────────────── */

/** ¿El texto tiene forma de dirección física? */
export function looksLikeAddress(value: string): boolean {
  const raw = value.trim();
  if (!raw) return false;
  if (ADDRESS_CO_RX.test(raw)) return true;
  if (ADDRESS_NUM_FIRST_RX.test(raw)) return true;
  if (ADDRESS_RX.test(raw)) return true;
  // "Industria 120" sin prefijo de vía: sólo si termina en número de portal.
  return /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][\wÁÉÍÓÚÜÑáéíóúüñ.\-\s]{2,40}\s+\d{1,6}[a-zA-Z]?$/.test(raw) && !/\b\d{4}\b/.test(raw);
}

/**
 * Clave canónica de una dirección para comparar dos escrituras del mismo lugar:
 * «Cra 47 #71A - 22», «cra 47 #71a-22» y «Carrera 47 71A 22» coinciden.
 */
export function addressKey(value: string): string {
  return normText(value)
    .replace(/\b(?:cra|carrera)\b/g, "cra")
    .replace(/\b(?:cll|calle|cl)\b/g, "cl")
    .replace(/\b(?:av|avda|avenida)\b/g, "av")
    .replace(/\b(?:no|nro|num|numero)\b/g, "")
    .replace(/[#°.,;:\-–/]/g, " ")
    .replace(/\s+/g, "")
    .trim();
}

/**
 * Busca la empresa registrada cuya dirección coincide con el texto dado.
 * Si varias comparten dirección, el barrio mencionado decide cuál es.
 */
export function findCompanyByAddress(
  value: string,
  registered: CompanyLocation[],
  district?: string | null,
): CompanyLocation | null {
  const key = addressKey(value);
  if (key.length < 5) return null;

  const matches = registered.filter((company) => {
    const companyKey = addressKey(company.address);
    if (companyKey.length < 5) return false;
    // Coincidencia exacta o contención: cubre que el usuario añada la ciudad.
    return companyKey === key || key.includes(companyKey) || companyKey.includes(key);
  });

  if (matches.length === 0) return null;
  if (matches.length === 1) return matches[0];

  const wanted = district ? normText(district) : "";
  if (wanted) {
    const exact = matches.find((company) => normText(company.district ?? "") === wanted);
    if (exact) return exact;
  }
  return matches[0];
}

/** Palabras que introducen el barrio: «barrio Laureles», «col. Del Valle». */
const DISTRICT_RX =
  /\b(?:barrio|bo\.|col\.|colonia|urbanizaci[oó]n|urb\.|sector|vereda|localidad|fraccionamiento|fracc\.)\s+([A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9][\wÁÉÍÓÚÜÑáéíóúüñ.]*(?:\s+(?:de|del|la|el|los|las)?\s*[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9][\wÁÉÍÓÚÜÑáéíóúüñ.]*){0,3})/i;

/** Extrae el barrio o colonia mencionado en un texto, si lo hay. */
export function extractDistrict(text: string): string | null {
  const match = DISTRICT_RX.exec(text);
  if (!match) return null;
  const raw = match[1]
    .replace(/\s+(?:y|para|en|con|manana|hoy|urgente)\b.*$/i, "")
    .replace(/[.,;:]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (raw.length < 3 || raw.length > 40) return null;
  return raw;
}

/** Extrae todas las direcciones literales presentes en el texto. */
export function extractAddresses(phrase: string): string[] {
  const found: string[] = [];
  const push = (value: string) => {
    const clean = value.replace(/\s+/g, " ").trim().replace(/[,;.]+$/, "");
    if (clean.length >= 5 && !found.some((item) => normText(item) === normText(clean))) found.push(clean);
  };

  const co = phrase.match(new RegExp(ADDRESS_CO_RX.source, "gi"));
  if (co) co.forEach(push);
  const generic = phrase.match(ADDRESS_RX_G);
  if (generic) generic.forEach(push);
  const numFirst = phrase.match(new RegExp(ADDRESS_NUM_FIRST_RX.source, "gi"));
  if (numFirst) numFirst.forEach(push);

  return found;
}

/* ────────────────────────────────────────────────────────────── */
/* Material y cantidad                                            */
/* ────────────────────────────────────────────────────────────── */

export interface CargoInfo {
  label: string;
  explicit: boolean;
  refrigerated: boolean;
  heavy: boolean;
}

export function detectCargo(phrase: string, catalog: MaterialRule[] = DEFAULT_MATERIALS): CargoInfo {
  const found = matchMaterial(normText(phrase), catalog.length ? catalog : DEFAULT_MATERIALS);
  if (found) {
    return {
      label: found.rule.label,
      explicit: true,
      refrigerated: found.rule.refrigerated,
      heavy: found.rule.heavy,
    };
  }
  return { label: GENERIC_CARGO_LABEL, explicit: false, refrigerated: false, heavy: false };
}

export interface QuantityInfo {
  value: number;
  unit: string;
  explicit: boolean;
  isWeight: boolean;
}

const UNIT_ALT = ALL_UNITS.map((u) => u.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).sort((a, b) => b.length - a.length).join("|");
const QTY_NUMERIC_RX = new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(${UNIT_ALT})\\b`, "i");
const QTY_SPELLED_RX = new RegExp(`\\b(${Object.keys(SPELLED).join("|")})\\s+(${UNIT_ALT})\\b`, "i");
const QTY_MEDIA_RX = new RegExp(`\\b(media|medio)\\s+(${UNIT_ALT})\\b`, "i");

function canonicalUnit(raw: string): { unit: string; isWeight: boolean } {
  const u = normText(raw);
  if (/^(pallet|tarima)/.test(u)) return { unit: "pallets", isWeight: false };
  if (/^caja/.test(u)) return { unit: "cajas", isWeight: false };
  if (/^(tonelada|ton)/.test(u)) return { unit: "toneladas", isWeight: true };
  if (/^(kg|kilo)/.test(u)) return { unit: "kg", isWeight: true };
  if (/^(libra|lb)/.test(u)) return { unit: "libras", isWeight: true };
  if (/^(pieza|unidad)/.test(u)) return { unit: "piezas", isWeight: false };
  if (/^bulto/.test(u)) return { unit: "bultos", isWeight: false };
  if (/^saco/.test(u)) return { unit: "sacos", isWeight: false };
  if (/^contenedor/.test(u)) return { unit: "contenedores", isWeight: false };
  if (/^(litro|galon)/.test(u)) return { unit: u.endsWith("s") ? u : `${u}s`, isWeight: false };
  return { unit: u.endsWith("s") ? u : `${u}s`, isWeight: false };
}

export function detectQuantity(phrase: string): QuantityInfo {
  const n = normText(phrase);

  const numeric = QTY_NUMERIC_RX.exec(n);
  if (numeric) {
    const { unit, isWeight } = canonicalUnit(numeric[2]);
    return { value: Math.max(1, Math.round(parseFloat(numeric[1].replace(",", ".")))), unit, explicit: true, isWeight };
  }

  const spelled = QTY_SPELLED_RX.exec(n);
  if (spelled) {
    const { unit, isWeight } = canonicalUnit(spelled[2]);
    return { value: SPELLED[spelled[1]] ?? 1, unit, explicit: true, isWeight };
  }

  const media = QTY_MEDIA_RX.exec(n);
  if (media) {
    const { unit, isWeight } = canonicalUnit(media[2]);
    return { value: 1, unit, explicit: true, isWeight };
  }

  return { value: 4, unit: "pallets", explicit: false, isWeight: false };
}

/* ────────────────────────────────────────────────────────────── */
/* Carga con varios materiales                                    */
/* ────────────────────────────────────────────────────────────── */

export interface CargoItem {
  /** Etiqueta del catálogo, o el texto escrito si aún no está registrado. */
  label: string;
  quantity: number;
  unit: string;
  isWeight: boolean;
  refrigerated: boolean;
  heavy: boolean;
  /** false cuando el material no existe en el catálogo. */
  known: boolean;
}

/** Cada aparición de «N unidad» con su posición, para partir la frase. */
const QTY_GLOBAL_RX = new RegExp(
  `(\\d+(?:[.,]\\d+)?|\\b(?:${Object.keys(SPELLED).join("|")})\\b|\\b(?:media|medio)\\b)\\s*(${UNIT_ALT})\\b`,
  "gi",
);

function amountFrom(raw: string): number {
  const n = normText(raw);
  if (n === "media" || n === "medio") return 1;
  if (SPELLED[n] !== undefined) return SPELLED[n];
  const parsed = parseFloat(n.replace(",", "."));
  return Number.isFinite(parsed) ? Math.max(1, Math.round(parsed)) : 1;
}

/**
 * Extrae todos los materiales de una instrucción.
 *
 * Una misma tarea puede mover varios productos:
 * «Recoger 6 pallets de electrónicos y 12 cajas de medicamentos en …».
 * Cada bloque «cantidad + unidad + material» se convierte en una línea de
 * carga independiente; el texto posterior al locativo se ignora porque ya
 * pertenece al punto de servicio.
 */
export function detectCargoItems(
  phrase: string,
  catalog: MaterialRule[] = DEFAULT_MATERIALS,
): CargoItem[] {
  const rules = catalog.length ? catalog : DEFAULT_MATERIALS;
  const matches = [...phrase.matchAll(QTY_GLOBAL_RX)];
  if (matches.length === 0) return [];

  const items: CargoItem[] = [];

  matches.forEach((match, index) => {
    const start = (match.index ?? 0) + match[0].length;
    const nextStart = index + 1 < matches.length ? matches[index + 1].index ?? phrase.length : phrase.length;
    let chunk = phrase.slice(start, nextStart);

    // El complemento de lugar cierra la descripción de esta línea de carga.
    const stop = chunk.search(/\b(?:en|desde|hasta|hacia|para|al|a)\b|[,;.]/i);
    if (stop >= 0) chunk = chunk.slice(0, stop);

    const cleaned = chunk
      .replace(/^\s*(?:de|del|con)\s+/i, "")
      .replace(/^\s*(?:la|el|los|las|un|una)\s+/i, "")
      .replace(/\s+(?:y|e|mas|más)\s*$/i, "")
      .replace(/\s+/g, " ")
      .trim();

    const { unit, isWeight } = canonicalUnit(match[2]);
    const quantity = amountFrom(match[1]);

    // Primero se busca en el texto propio de la línea; si no dice nada, se
    // usa el material global de la frase (ej. «6 pallets y 4 cajas de fruta»).
    const own = cleaned ? matchMaterial(normText(cleaned), rules) : null;
    const rule = own?.rule ?? null;

    if (rule) {
      items.push({
        label: rule.label,
        quantity,
        unit,
        isWeight,
        refrigerated: rule.refrigerated,
        heavy: rule.heavy,
        known: true,
      });
      return;
    }

    const fallbackName = cleaned && cleaned.length >= 3 && cleaned.length <= 40 ? cleaned : "";
    items.push({
      label: fallbackName || GENERIC_CARGO_LABEL,
      quantity,
      unit,
      isWeight,
      refrigerated: false,
      heavy: false,
      known: false,
    });
  });

  // Líneas sin material propio heredan el del resto de la frase.
  const global = matchMaterial(normText(phrase), rules);
  if (global) {
    for (const item of items) {
      if (item.known) continue;
      if (item.label !== GENERIC_CARGO_LABEL) continue;
      item.label = global.rule.label;
      item.refrigerated = global.rule.refrigerated;
      item.heavy = global.rule.heavy;
      item.known = true;
    }
  }

  // Se fusionan líneas idénticas (mismo material y unidad).
  const merged: CargoItem[] = [];
  for (const item of items) {
    const twin = merged.find(
      (m) => normText(m.label) === normText(item.label) && m.unit === item.unit && m.known === item.known,
    );
    if (twin) twin.quantity += item.quantity;
    else merged.push({ ...item });
  }

  return merged;
}

/** Resumen legible: «6 pallets de Electrónicos + 12 cajas de Medicamentos». */
export function describeItems(items: CargoItem[]): string {
  return items.map((i) => `${i.quantity} ${i.unit} de ${i.label}`).join(" + ");
}

/* ────────────────────────────────────────────────────────────── */
/* Segmentación por rol y detección de entidades                  */
/* ────────────────────────────────────────────────────────────── */

export type PointRole = "origin" | "destination";

/** Tipo de tarea: ir a recoger material o ir a llevarlo. */
export type TaskKind = "recoger" | "llevar";

const DELIVERY_FIRST_RX = /^\s*(?:favor\s+de\s+)?(?:entregar|llevar|trasladar|dejar|despachar|repartir)/i;

export function detectTaskKind(phrase: string): TaskKind {
  if (DELIVERY_FIRST_RX.test(phrase.trim())) return "llevar";
  return "recoger";
}
export type EntityKind = "company" | "address" | "city" | "none";

export interface PointCapture {
  role: PointRole;
  kind: EntityKind;
  /** Empresa registrada encontrada en el segmento. */
  company: CompanyLocation | null;
  /** Nombre detectado que NO existe en el directorio. */
  unknownCompany: string | null;
  /** Dirección literal escrita en la frase. */
  address: string | null;
  /** Ciudad detectada del mercado activo. */
  city: City | null;
  /** Texto del hueco de carga que no coincide con el catálogo de materiales. */
  materialCandidate: string | null;
  /** Cómo se resolvió la empresa: por nombre escrito o por su dirección. */
  matchedBy: "name" | "address" | null;
  /** Barrio detectado en el texto o heredado de la empresa. */
  district: string | null;
  /** Texto del segmento analizado (para depurar y mostrar contexto). */
  segment: string;
}

function firstIndexOf(regex: RegExp, text: string): number {
  const rx = new RegExp(regex.source, regex.flags.includes("g") ? regex.flags : `${regex.flags}g`);
  const match = rx.exec(text);
  return match ? match.index : -1;
}

/** Divide la frase en el tramo de recogida y el de entrega. */
export function splitSegments(phrase: string): { origin: string; destination: string } {
  const pickIdx = firstIndexOf(VERB_PICK, phrase);
  const dropIdx = firstIndexOf(VERB_DROP, phrase);

  if (pickIdx < 0 && dropIdx < 0) return { origin: phrase, destination: "" };
  if (dropIdx < 0) return { origin: phrase.slice(pickIdx), destination: "" };
  if (pickIdx < 0) return { origin: phrase.slice(0, dropIdx), destination: phrase.slice(dropIdx) };

  return pickIdx < dropIdx
    ? { origin: phrase.slice(pickIdx, dropIdx), destination: phrase.slice(dropIdx) }
    : { origin: phrase.slice(pickIdx), destination: phrase.slice(dropIdx, pickIdx) };
}

/** Secuencias con inicial mayúscula o camel case: "Grupo Andino", "TecnoNorte". */
const CAP_WORD = "[A-ZÁÉÍÓÚÜÑ][\\wÁÉÍÓÚÜÑáéíóúüñ&.]*";
const CAP_SEQ_RX = new RegExp(`${CAP_WORD}(?:\\s+(?:de|del|la|el|los|las|y|&)\\s+${CAP_WORD}|\\s+${CAP_WORD}){0,4}`, "g");

const SPELLED_ALT = Object.keys(SPELLED).join("|");

/**
 * Hueco de carga: lo que sigue a «N <unidad> de …» describe la MERCANCÍA,
 * nunca la empresa. Ej.: «1 tonelada de Plástico», «12 cajas de Baterías».
 */
const LOAD_SLOT_RX = new RegExp(
  `(?:\\d+(?:[.,]\\d+)?|\\b(?:${SPELLED_ALT})\\b|\\b(?:media|medio)\\b)\\s*(?:${UNIT_ALT})\\b\\s*(?:de|del|con)\\s+`,
  "gi",
);

/** Verbo de recogida seguido directo del material: «Recoger Plástico en …». */
const VERB_LOAD_RX = new RegExp(
  `\\b(?:recoger|recolectar|colectar|retirar|cargar|levantar|entregar|llevar|trasladar)\\s+(?:de|del|con\\s)?\\s*`,
  "gi",
);

/** Corta el texto del hueco de carga al llegar a un locativo o puntuación. */
const LOAD_STOP_RX = /\b(?:en|desde|hasta|hacia|para|al|a)\b|[,.;]/i;

function cleanLoadText(raw: string): string {
  return raw
    .replace(new RegExp(`^\\s*(?:\\d+(?:[.,]\\d+)?|${SPELLED_ALT}|media|medio)\\s*`, "i"), "")
    .replace(new RegExp(`^\\s*(?:${UNIT_ALT})\\b\\s*`, "i"), "")
    .replace(/^\s*(?:de|del|con)\s+/i, "")
    .replace(/^\s*(?:la|el|los|las|un|una|unos|unas)\s+/i, "")
    .replace(/[.,;:]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Locativo que introduce el punto operativo: «en», «desde», «hasta»… */
const PLACE_SLOT_RX = /\b(?:en|desde|hasta|hacia)\s+/gi;
/** Corta el complemento de lugar al llegar a tiempo, conector o puntuación. */
const PLACE_STOP_RX =
  /\b(?:y|para|el|los|este|proximo|manana|hoy|pasado|urgente|antes|a\s+las|de\s+la|por\s+la|lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b|[,.;]/i;

function cleanPlaceText(raw: string): string {
  return raw
    .replace(/^\s*(?:un|una|unos|unas)\s+/i, "")
    .replace(/[.,;:]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Presenta el nombre sugerido con formato de razón social. */
function titleCase(value: string): string {
  const minor = new Set(["de", "del", "la", "el", "los", "las", "y", "e"]);
  return value
    .split(" ")
    .map((word, index) => {
      const lower = word.toLowerCase();
      if (index > 0 && minor.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

/**
 * Devuelve el nombre del punto operativo escrito tras un locativo, aunque vaya
 * en minúsculas. Es el equivalente para empresas de `extractLoadDescriptor`:
 * permite precargar el alta sin exigir que el usuario escriba en mayúsculas.
 */
export function extractPlaceDescriptor(
  segment: string,
  cities: City[],
  catalog: MaterialRule[],
): string | null {
  for (const match of segment.matchAll(PLACE_SLOT_RX)) {
    const start = (match.index ?? 0) + match[0].length;
    const rest = segment.slice(start);
    const stop = rest.search(PLACE_STOP_RX);
    const candidate = cleanPlaceText(stop >= 0 ? rest.slice(0, stop) : rest);

    if (candidate.length < 3 || candidate.length > 60) continue;
    if (looksLikeAddress(candidate)) continue;

    const norm = normText(candidate);
    if (NOISE_WORDS.has(norm)) continue;
    if (norm.split(" ").every((word) => NOISE_WORDS.has(word))) continue;
    // Una ciudad sola no es empresa; «bodega norte de medellín» sí lo es.
    const city = cityInText(candidate, cities);
    if (city && normText(city.name) === norm) continue;
    if (city && norm.split(" ").length <= 2) continue;
    if (matchMaterial(norm, catalog)) continue;

    // Si el usuario escribió todo en minúsculas se sugiere capitalizado.
    return candidate === candidate.toLowerCase() ? titleCase(candidate) : candidate;
  }
  return null;
}

/**
 * Devuelve la mercancía descrita en la frase aunque no exista en el catálogo.
 * Se calcula sobre la frase completa para que funcione incluso cuando el punto
 * operativo se resuelve antes (empresa registrada o dirección literal).
 */
export function extractLoadDescriptor(phrase: string, cities: City[]): string | null {
  for (const rx of [LOAD_SLOT_RX, VERB_LOAD_RX]) {
    for (const match of phrase.matchAll(rx)) {
      const start = (match.index ?? 0) + match[0].length;
      const rest = phrase.slice(start);
      const stop = rest.search(LOAD_STOP_RX);
      const candidate = cleanLoadText(stop >= 0 ? rest.slice(0, stop) : rest);

      if (candidate.length < 3 || candidate.length > 40) continue;
      if (looksLikeAddress(candidate)) continue;
      if (cityInText(candidate, cities)) continue;

      const norm = normText(candidate);
      if (NOISE_WORDS.has(norm)) continue;
      if (norm.split(" ").every((word) => NOISE_WORDS.has(word))) continue;

      return candidate;
    }
  }
  return null;
}

/** Preposición de lugar justo antes del candidato: ahí va la EMPRESA. */
const PLACE_PREFIX_RX = /\b(?:en|desde|hasta|hacia|al|a)\s+(?:la|el|los|las)?\s*$/i;
/** Complemento de pertenencia: «pallets de Grupo Andino». */
const OF_PREFIX_RX = /\b(?:de|del|con)\s+(?:la|el|los|las)?\s*$/i;

/** Rangos del texto ocupados por el hueco de carga. */
function loadSlots(segment: string): Array<{ start: number; end: number }> {
  const slots: Array<{ start: number; end: number }> = [];
  for (const rx of [LOAD_SLOT_RX, VERB_LOAD_RX]) {
    for (const match of segment.matchAll(rx)) {
      const start = (match.index ?? 0) + match[0].length;
      // El hueco cubre hasta la siguiente preposición de lugar o el final.
      const rest = segment.slice(start);
      const stop = rest.search(/\b(?:en|desde|hasta|hacia|para|a)\b/i);
      slots.push({ start, end: start + (stop >= 0 ? stop : rest.length) });
    }
  }
  return slots;
}

function cityInText(text: string, cities: City[]): City | null {
  const n = normText(text);
  for (const city of cities) {
    for (const alias of [normText(city.name), ...city.aliases.map(normText)]) {
      if (new RegExp(`(^|[^a-z0-9])${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(n)) return city;
    }
  }
  return null;
}

function isNoise(candidate: string, cities: City[], catalog: MaterialRule[]): boolean {
  const n = normText(candidate);
  if (n.length < 3) return true;
  const words = n.split(" ");
  if (words.every((w) => NOISE_WORDS.has(w))) return true;
  if (NOISE_WORDS.has(n)) return true;
  if (cityInText(candidate, cities) && words.length <= 3) return true;
  // Un nombre de material nunca es una empresa.
  if (matchMaterial(n, catalog)) return true;
  return false;
}

/** Analiza un segmento y decide si apunta a empresa, dirección o ciudad. */
function captureSegment(
  segment: string,
  role: PointRole,
  cities: City[],
  registered: CompanyLocation[],
  catalog: MaterialRule[],
): PointCapture {
  const base: PointCapture = {
    role,
    kind: "none",
    company: null,
    unknownCompany: null,
    address: null,
    city: null,
    materialCandidate: null,
    matchedBy: null,
    district: null,
    segment: segment.trim(),
  };

  if (!segment.trim()) return base;

  const n = normText(segment);

  // 1) Empresa ya registrada: máxima prioridad, aporta dirección confiable.
  let best: CompanyLocation | null = null;
  let bestLen = 0;
  for (const company of registered) {
    const alias = normText(company.name);
    if (alias.length < 3) continue;
    if (new RegExp(`(^|[^a-z0-9])${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(n) && alias.length > bestLen) {
      best = company;
      bestLen = alias.length;
    }
  }
  const districtInText = extractDistrict(segment);

  if (best) {
    base.company = best;
    base.kind = "company";
    base.matchedBy = "name";
    base.district = best.district || districtInText;
    base.city = cities.find((c) => c.code === best!.cityCode) ?? cityInText(segment, cities);
    return base;
  }

  // 2) Dirección literal escrita en la frase.
  const addresses = extractAddresses(segment);
  if (addresses.length > 0) {
    // Si esa dirección ya pertenece a una empresa del directorio, se asocia
    // automáticamente: pegar la dirección equivale a nombrar la empresa.
    const byAddress = findCompanyByAddress(addresses[0], registered, districtInText);
    if (byAddress) {
      base.company = byAddress;
      base.kind = "company";
      base.matchedBy = "address";
      base.district = byAddress.district || districtInText;
      base.city = cities.find((c) => c.code === byAddress.cityCode) ?? cityInText(segment, cities);
      return base;
    }

    base.address = addresses[0];
    base.kind = "address";
    base.district = districtInText;
    base.city = cityInText(segment, cities);
    return base;
  }

  // 3) Nombre propio no registrado → candidato a alta de empresa.
  //    Se puntúa por posición gramatical: lo que sigue a «en/desde/hasta» es la
  //    empresa; lo que ocupa el hueco de carga («1 tonelada de X») es MATERIAL y
  //    jamás debe confundirse con un punto operativo.
  const city = cityInText(segment, cities);
  const cityAliases = city ? [normText(city.name), ...city.aliases.map(normText)] : [];
  const slots = loadSlots(segment);

  let bestCandidate: { raw: string; score: number; index: number } | null = null;

  for (const match of segment.matchAll(CAP_SEQ_RX)) {
    const index = match.index ?? 0;
    const raw = match[0].replace(/\s+/g, " ").trim().replace(/[.,;]+$/, "");
    const nr = normText(raw);
    if (cityAliases.includes(nr)) continue;
    if (isNoise(raw, cities, catalog)) continue;

    if (looksLikeAddress(raw)) {
      base.address = raw;
      base.kind = "address";
      base.city = city;
      return base;
    }

    const before = segment.slice(0, index);
    const inLoadSlot = slots.some((slot) => index >= slot.start && index < slot.end);

    if (inLoadSlot) {
      // Es la mercancía descrita, no una empresa: se ofrece darla de alta
      // en el catálogo de materiales.
      if (!base.materialCandidate) base.materialCandidate = raw;
      continue;
    }

    const score = PLACE_PREFIX_RX.test(before) ? 3 : OF_PREFIX_RX.test(before) ? 1 : 2;
    if (!bestCandidate || score > bestCandidate.score) {
      bestCandidate = { raw, score, index };
    }
  }

  if (bestCandidate) {
    base.unknownCompany = bestCandidate.raw;
    base.kind = "company";
    base.district = districtInText;
    base.city = city;
    return base;
  }

  // Respaldo: nombre en minúsculas tras un locativo («en la suprema»).
  const place = extractPlaceDescriptor(segment, cities, catalog);
  if (place) {
    base.unknownCompany = place;
    base.kind = "company";
    base.district = districtInText;
    base.city = city;
    return base;
  }

  // 4) Sólo ciudad: insuficiente para recoger, pero se reporta.
  base.district = districtInText;
  if (city) {
    base.city = city;
    base.kind = "city";
  }
  return base;
}

export interface CaptureResult {
  origin: PointCapture;
  destination: PointCapture;
  cargo: CargoInfo;
  quantity: QuantityInfo;
  /** Todas las líneas de carga de la tarea. */
  items: CargoItem[];
  /** Empresas mencionadas que no existen en el directorio. */
  unknownCompanies: { name: string; role: PointRole; cityCode: string | null }[];
  /** Nombre del material escrito en la frase que no está en el catálogo. */
  unknownMaterial: string | null;
}

/** Punto de entrada: extrae todos los datos operativos de la frase. */
export function captureOrder(
  phrase: string,
  cities: City[],
  registered: CompanyLocation[],
  selections: { origin?: CompanyLocation | null; destination?: CompanyLocation | null } = {},
  materials: MaterialRule[] = DEFAULT_MATERIALS,
): CaptureResult {
  const catalog = materials.length ? materials : DEFAULT_MATERIALS;
  const segments = splitSegments(phrase);

  let origin = captureSegment(segments.origin, "origin", cities, registered, catalog);
  let destination = captureSegment(segments.destination, "destination", cities, registered, catalog);

  // Una empresa elegida a mano en la consola siempre manda sobre la heurística.
  if (selections.origin) {
    origin = { ...origin, company: selections.origin, unknownCompany: null, kind: "company", matchedBy: "name", district: selections.origin.district ?? origin.district, city: cities.find((c) => c.code === selections.origin!.cityCode) ?? origin.city };
  }
  if (selections.destination) {
    destination = { ...destination, company: selections.destination, unknownCompany: null, kind: "company", matchedBy: "name", district: selections.destination.district ?? destination.district, city: cities.find((c) => c.code === selections.destination!.cityCode) ?? destination.city };
  }

  /**
   * La tarea tiene un único punto de servicio. Si la instrucción es de
   * entrega («Entregar 4 cajas en La Suprema»), el lugar aparece en el tramo
   * de destino: se promueve a punto principal para no exigir un origen que
   * en esta versión no es relevante.
   */
  const originHasPlace = Boolean(origin.company || origin.address);
  const destinationHasPlace = Boolean(destination.company || destination.address);
  if (!originHasPlace && destinationHasPlace) {
    const promoted = { ...destination, role: "origin" as PointRole };
    destination = {
      role: "destination",
      kind: "none",
      company: null,
      unknownCompany: null,
      address: null,
      city: null,
      materialCandidate: destination.materialCandidate,
      matchedBy: null,
      district: null,
      segment: "",
    };
    origin = promoted;
  } else if (!originHasPlace && !destinationHasPlace && destination.unknownCompany && !origin.unknownCompany) {
    origin = { ...destination, role: "origin" };
    destination = { ...destination, role: "destination", unknownCompany: null, kind: "none", district: null, segment: "" };
  }

  const unknownCompanies: CaptureResult["unknownCompanies"] = [];
  for (const capture of [origin, destination]) {
    if (capture.unknownCompany) {
      unknownCompanies.push({
        name: capture.unknownCompany,
        role: capture.role,
        cityCode: capture.city?.code ?? null,
      });
    }
  }

  const cargo = detectCargo(phrase, catalog);
  const items = detectCargoItems(phrase, catalog);
  const quantity = detectQuantity(phrase);

  // La primera línea conocida define la carga principal de la operación.
  const primary = items.find((item) => item.known) ?? items[0] ?? null;
  const effectiveCargo: CargoInfo = primary?.known
    ? {
        label: primary.label,
        explicit: true,
        refrigerated: items.some((i) => i.refrigerated),
        heavy: items.some((i) => i.heavy),
      }
    : cargo;

  return {
    origin,
    destination,
    cargo: effectiveCargo,
    quantity: primary ? { value: primary.quantity, unit: primary.unit, explicit: true, isWeight: primary.isWeight } : quantity,
    items,
    unknownCompanies,
    unknownMaterial: (() => {
      const pendiente = items.find((item) => !item.known);
      if (pendiente) {
        return pendiente.label === GENERIC_CARGO_LABEL
          ? origin.materialCandidate ?? destination.materialCandidate ?? extractLoadDescriptor(phrase, cities)
          : pendiente.label;
      }
      if (effectiveCargo.explicit) return null;
      return origin.materialCandidate ?? destination.materialCandidate ?? extractLoadDescriptor(phrase, cities);
    })(),
  };
}

/* ────────────────────────────────────────────────────────────── */
/* Auditoría de requisitos mínimos                                */
/* ────────────────────────────────────────────────────────────── */

export interface Requirement {
  id: "pickup" | "companies" | "cargo" | "load";
  label: string;
  ok: boolean;
  detail: string;
  /** Mensaje accionable cuando no se cumple. */
  hint: string;
}

export interface OrderAudit {
  ok: boolean;
  requirements: Requirement[];
  missing: string[];
  unknownCompanies: CaptureResult["unknownCompanies"];
  capture: CaptureResult;
}

/**
 * Reglas de negocio para poder recoger la mercancía:
 *  1. Dirección de recogida real (empresa registrada con dirección, o dirección escrita).
 *  2. Toda empresa mencionada debe existir en el directorio con su dirección.
 *  3. Tipo de material identificado.
 *  4. Cantidad o peso identificado.
 */
export function auditOrder(capture: CaptureResult): OrderAudit {
  const { origin, cargo, quantity, items, unknownCompanies, unknownMaterial } = capture;
  const unknownItems = items.filter((item) => !item.known);

  const pickupAddress = origin.company?.address ?? origin.address ?? null;
  const pickupOk = Boolean(pickupAddress);
  const pickupDetail = origin.company
    ? `${origin.company.name} · ${origin.company.address}${origin.company.district ? `, ${origin.company.district}` : ""}`
    : origin.address
      ? origin.address
      : origin.city
        ? `Sólo se detectó la ciudad ${origin.city.name}`
        : "Sin punto de recogida";

  /**
   * El punto debe corresponder a una empresa del directorio, identificada por
   * su nombre o por su dirección. Así la próxima tarea la reconoce sola.
   */
  const companyOk = Boolean(origin.company);
  const companiesOk = unknownCompanies.length === 0 && companyOk;
  // Con varias líneas de carga, todas deben estar catalogadas.
  const cargoOk = items.length > 0 ? unknownItems.length === 0 : cargo.explicit;
  const loadOk = items.length > 0 || quantity.explicit;

  const requirements: Requirement[] = [
    {
      id: "pickup",
      label: "Dirección del destino",
      ok: pickupOk,
      detail: pickupDetail,
      hint: "Indica la empresa registrada o escribe la dirección física con número (ej. «Av. Industria 120»). Una ciudad sola no basta.",
    },
    {
      id: "companies",
      label: "Empresa en el directorio",
      ok: companiesOk,
      detail: companiesOk
        ? `Identificada por ${origin.matchedBy === "address" ? "su dirección" : "su nombre"}`
        : unknownCompanies.length > 0
          ? `Sin registrar: ${unknownCompanies.map((c) => c.name).join(", ")}`
          : origin.address
            ? "La dirección no pertenece a ninguna empresa"
            : "Sin empresa identificada",
      hint: unknownCompanies.length
        ? `Registra la dirección de ${unknownCompanies.map((c) => `«${c.name}»`).join(", ")} para poder asociarla a la tarea.`
        : companyOk
          ? ""
          : origin.address
            ? `Asocia «${origin.address}» a una empresa: así la próxima tarea la reconocerá por su nombre o su dirección.`
            : "Indica una empresa del directorio o regístrala en el momento.",
    },
    {
      id: "cargo",
      label: "Tipo de material",
      ok: cargoOk,
      detail: cargoOk
        ? items.length > 1
          ? `${items.length} materiales · ${items.map((i) => i.label).join(", ")}`
          : cargo.label
        : unknownItems.length > 1
          ? `${unknownItems.length} materiales sin registrar: ${unknownItems.map((i) => i.label).join(", ")}`
          : unknownMaterial
            ? `«${unknownMaterial}» no está en el catálogo`
            : "No identificado",
      hint: unknownMaterial
        ? `El catálogo no reconoce «${unknownMaterial}». Regístralo como tipo de material para poder programar la recogida.`
        : "Especifica qué se transporta (ej. electrónicos, medicamentos, alimentos, maquinaria).",
    },
    {
      id: "load",
      label: "Cantidad o peso",
      ok: loadOk,
      detail: loadOk
        ? items.length > 1
          ? items.map((i) => `${i.quantity} ${i.unit}`).join(" + ")
          : `${quantity.value} ${quantity.unit}`
        : "No identificado",
      hint: "Indica la cantidad o el peso (ej. 6 pallets, 12 cajas, 2 toneladas, 500 kg).",
    },
  ];

  const missing = requirements.filter((r) => !r.ok).map((r) => r.hint).filter(Boolean);

  return {
    ok: requirements.every((r) => r.ok),
    requirements,
    missing,
    unknownCompanies,
    capture,
  };
}

/* ────────────────────────────────────────────────────────────── */
/* Validaciones del formulario de alta de empresa                 */
/* ────────────────────────────────────────────────────────────── */

export function validateCompanyNameInput(value: string): string | null {
  const raw = value.trim();
  if (raw.length < 2) return "El nombre de la empresa debe tener al menos 2 caracteres.";
  if (raw.length > 80) return "El nombre de la empresa es demasiado largo (máximo 80).";
  if (!/[a-zA-ZÁÉÍÓÚÜÑáéíóúüñ]/.test(raw)) return "El nombre debe contener letras.";
  if (looksLikeAddress(raw)) return "Eso parece una dirección. Escríbelo en el campo Dirección física.";
  return null;
}

/** El barrio es opcional, pero si se escribe debe ser un nombre razonable. */
export function validateDistrictInput(value: string): string | null {
  const raw = value.trim();
  if (!raw) return null;
  if (raw.length < 3) return "El barrio debe tener al menos 3 caracteres.";
  if (raw.length > 60) return "El barrio es demasiado largo (máximo 60).";
  if (!/[a-zA-ZÁÉÍÓÚÜÑáéíóúüñ]/.test(raw)) return "El barrio debe contener letras.";
  return null;
}

export function validateAddressInput(value: string): string | null {
  const raw = value.trim();
  if (raw.length < 6) return "La dirección debe tener al menos 6 caracteres.";
  if (raw.length > 140) return "La dirección es demasiado larga (máximo 140).";
  if (!/\d/.test(raw)) return "La dirección debe incluir número o referencia numérica (ej. «Av. Reforma 123»).";
  if (!/[a-zA-ZÁÉÍÓÚÜÑáéíóúüñ]/.test(raw)) return "La dirección debe incluir el nombre de la vía.";
  return null;
}
