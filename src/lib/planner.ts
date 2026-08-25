/**
 * Motor de interpretación de lenguaje natural para despacho logístico.
 * Puro (sin dependencias de servidor): se usa en la API y en la vista previa en vivo.
 * Los parámetros operativos (velocidades, costos) vienen de Configuración del sistema.
 */

export interface City {
  name: string;
  code: string;
  aliases: string[];
  lat: number;
  lng: number;
}

export const CITIES: City[] = [
  { name: "Ciudad de México", code: "CDMX", aliases: ["cdmx", "ciudad de mexico", "distrito federal"], lat: 19.4326, lng: -99.1332 },
  { name: "Guadalajara", code: "GDL", aliases: ["guadalajara"], lat: 20.6597, lng: -103.3496 },
  { name: "Monterrey", code: "MTY", aliases: ["monterrey"], lat: 25.6866, lng: -100.3161 },
  { name: "Puebla", code: "PUE", aliases: ["puebla"], lat: 19.0414, lng: -98.2063 },
  { name: "Querétaro", code: "QRO", aliases: ["queretaro"], lat: 20.5888, lng: -100.3899 },
  { name: "Tijuana", code: "TIJ", aliases: ["tijuana"], lat: 32.5149, lng: -117.0382 },
  { name: "Mérida", code: "MID", aliases: ["merida"], lat: 20.9674, lng: -89.5926 },
  { name: "León", code: "LEO", aliases: ["leon gto", "leon"], lat: 21.125, lng: -101.6827 },
  { name: "Veracruz", code: "VER", aliases: ["veracruz"], lat: 19.1738, lng: -96.1342 },
  { name: "Hermosillo", code: "HMO", aliases: ["hermosillo"], lat: 29.0729, lng: -110.9559 },
  { name: "Cancún", code: "CUN", aliases: ["cancun"], lat: 21.1619, lng: -86.8515 },
  { name: "San Luis Potosí", code: "SLP", aliases: ["san luis potosi"], lat: 22.1515, lng: -100.9968 },
  { name: "Toluca", code: "TLC", aliases: ["toluca"], lat: 19.2826, lng: -99.6557 },
  { name: "Chihuahua", code: "CUU", aliases: ["chihuahua"], lat: 28.6353, lng: -106.0889 },
  { name: "Torreón", code: "TRC", aliases: ["torreon"], lat: 25.5428, lng: -103.4068 },
  { name: "Morelia", code: "MLM", aliases: ["morelia"], lat: 19.706, lng: -101.195 },
  { name: "Aguascalientes", code: "AGS", aliases: ["aguascalientes"], lat: 21.8853, lng: -102.2916 },
  { name: "Mazatlán", code: "MZT", aliases: ["mazatlan"], lat: 23.2494, lng: -106.4111 },
  { name: "Villahermosa", code: "VSA", aliases: ["villahermosa"], lat: 17.9869, lng: -92.9303 },
  { name: "Culiacán", code: "CUL", aliases: ["culiacan"], lat: 24.7994, lng: -107.3878 },
  { name: "Saltillo", code: "SLW", aliases: ["saltillo"], lat: 25.4231, lng: -101.0053 },
  { name: "Mexicali", code: "MXL", aliases: ["mexicali"], lat: 32.6245, lng: -115.4523 },
  { name: "Oaxaca", code: "OAX", aliases: ["oaxaca"], lat: 17.0732, lng: -96.7266 },
  { name: "Tampico", code: "TAM", aliases: ["tampico"], lat: 22.2331, lng: -97.8611 },
];

export const DRIVERS = [
  "Laura Méndez",
  "Carlos Ortiz",
  "Ana Sofía Reyes",
  "Jorge Salinas",
  "Marta Fuentes",
  "Iván Delgado",
  "Paola Cruz",
  "Héctor Zamora",
];

/** Parámetros operativos configurables desde /configuracion. */
export interface PlanParams {
  avgSpeed: number;
  urbanSpeed: number;
  baseCost: number;
  costPerKm: number;
  unitCost: number;
  tonCost: number;
  urgentMult: number;
  approachKm: number;
}

export const DEFAULT_PARAMS: PlanParams = {
  avgSpeed: 78,
  urbanSpeed: 38,
  baseCost: 1450,
  costPerKm: 13.8,
  unitCost: 95,
  tonCost: 480,
  urgentMult: 1.3,
  approachKm: 12,
};

export type CountryCode = "MX" | "CO" | "ES" | "US";

export interface CountryMarket {
  code: CountryCode;
  name: string;
  flag: string;
  currency: string;
  locale: string;
  distanceLabel: string;
  cities: City[];
  defaultParams: PlanParams;
}

const COLOMBIA_CITIES: City[] = [
  { name: "Bogotá", code: "BOG", aliases: ["bogota", "bogotá"], lat: 4.711, lng: -74.0721 },
  { name: "Medellín", code: "MDE", aliases: ["medellin", "medellín"], lat: 6.2442, lng: -75.5812 },
  { name: "Cali", code: "CLO", aliases: ["cali"], lat: 3.4516, lng: -76.532 },
  { name: "Barranquilla", code: "BAQ", aliases: ["barranquilla"], lat: 10.9639, lng: -74.7964 },
  { name: "Cartagena", code: "CTG", aliases: ["cartagena"], lat: 10.391, lng: -75.4794 },
  { name: "Bucaramanga", code: "BGA", aliases: ["bucaramanga"], lat: 7.1193, lng: -73.1227 },
  { name: "Pereira", code: "PEI", aliases: ["pereira"], lat: 4.8143, lng: -75.6946 },
];

const SPAIN_CITIES: City[] = [
  { name: "Madrid", code: "MAD", aliases: ["madrid"], lat: 40.4168, lng: -3.7038 },
  { name: "Barcelona", code: "BCN", aliases: ["barcelona"], lat: 41.3874, lng: 2.1686 },
  { name: "Valencia", code: "VLC", aliases: ["valencia"], lat: 39.4699, lng: -0.3763 },
  { name: "Sevilla", code: "SVQ", aliases: ["sevilla"], lat: 37.3891, lng: -5.9845 },
  { name: "Zaragoza", code: "ZAZ", aliases: ["zaragoza"], lat: 41.6488, lng: -0.8891 },
  { name: "Bilbao", code: "BIO", aliases: ["bilbao"], lat: 43.263, lng: -2.935 },
  { name: "Málaga", code: "AGP", aliases: ["malaga", "málaga"], lat: 36.7213, lng: -4.4214 },
];

const USA_CITIES: City[] = [
  { name: "Miami", code: "MIA", aliases: ["miami"], lat: 25.7617, lng: -80.1918 },
  { name: "Dallas", code: "DAL", aliases: ["dallas"], lat: 32.7767, lng: -96.797 },
  { name: "Los Ángeles", code: "LAX", aliases: ["los angeles", "los ángeles", "la"], lat: 34.0522, lng: -118.2437 },
  { name: "Chicago", code: "CHI", aliases: ["chicago"], lat: 41.8781, lng: -87.6298 },
  { name: "Houston", code: "HOU", aliases: ["houston"], lat: 29.7604, lng: -95.3698 },
  { name: "Nueva York", code: "NYC", aliases: ["nueva york", "new york", "nyc"], lat: 40.7128, lng: -74.006 },
  { name: "Atlanta", code: "ATL", aliases: ["atlanta"], lat: 33.749, lng: -84.388 },
];

export const COUNTRY_MARKETS: Record<CountryCode, CountryMarket> = {
  MX: { code: "MX", name: "México", flag: "🇲🇽", currency: "MXN", locale: "es-MX", distanceLabel: "km", cities: CITIES, defaultParams: DEFAULT_PARAMS },
  CO: { code: "CO", name: "Colombia", flag: "🇨🇴", currency: "COP", locale: "es-CO", distanceLabel: "km", cities: COLOMBIA_CITIES, defaultParams: { avgSpeed: 62, urbanSpeed: 26, baseCost: 160000, costPerKm: 2300, unitCost: 14000, tonCost: 65000, urgentMult: 1.3, approachKm: 10 } },
  ES: { code: "ES", name: "España", flag: "🇪🇸", currency: "EUR", locale: "es-ES", distanceLabel: "km", cities: SPAIN_CITIES, defaultParams: { avgSpeed: 78, urbanSpeed: 30, baseCost: 110, costPerKm: 0.95, unitCost: 8, tonCost: 35, urgentMult: 1.25, approachKm: 10 } },
  US: { code: "US", name: "Estados Unidos", flag: "🇺🇸", currency: "USD", locale: "en-US", distanceLabel: "mi", cities: USA_CITIES, defaultParams: { avgSpeed: 65, urbanSpeed: 28, baseCost: 180, costPerKm: 1.55, unitCost: 12, tonCost: 60, urgentMult: 1.3, approachKm: 8 } },
};

export function isCountryCode(value: string): value is CountryCode {
  return value in COUNTRY_MARKETS;
}

export function getCountryMarket(code: string | null | undefined): CountryMarket {
  return code && isCountryCode(code) ? COUNTRY_MARKETS[code] : COUNTRY_MARKETS.MX;
}

export function getCitiesForCountry(code: string | null | undefined): City[] {
  return getCountryMarket(code).cities;
}

export interface MaterialType {
  label: string;
  /** Palabras clave ya normalizadas (minúsculas, sin acentos). */
  keywords: string[];
  ref?: boolean;
  heavy?: boolean;
  /** true cuando el tipo fue agregado dinámicamente desde Configuración o la consola. */
  custom?: boolean;
}

const CARGO: { rx: RegExp; label: string; ref?: boolean; heavy?: boolean }[] = [
  { rx: /electronic|electronica|electrodomestic|telefon|computador/, label: "Electrónicos" },
  { rx: /alimento|perecedero|comida|fruta|verdura|lacteo|carne|pescado/, label: "Alimentos perecederos", ref: true },
  { rx: /medicamento|farmaceutic|farma|vacuna|medicina/, label: "Farma / medicamentos", ref: true },
  { rx: /textil|ropa|tela|prenda|calzado/, label: "Textil y confección" },
  { rx: /maquinaria|equipo pesado|industrial/, label: "Maquinaria industrial", heavy: true },
  { rx: /quimic|solvente|pintura|resina/, label: "Químicos controlados" },
  { rx: /mueble|madera|colchon/, label: "Muebles y madera" },
  { rx: /autoparte|repuesto|refaccion|motor|llanta/, label: "Autopartes" },
  { rx: /bebida|refresco|cerveza|vino|agua embotellada/, label: "Bebidas" },
  { rx: /cemento|acero|construccion|varilla|material/, label: "Materiales de construcción", heavy: true },
  { rx: /grano|agricol|semilla|cafe|maiz|fertilizante/, label: "Granel agrícola" },
];

export const BUILTIN_MATERIALS: MaterialType[] = CARGO.map((item) => ({
  label: item.label,
  keywords: [],
  ref: item.ref,
  heavy: item.heavy,
}));

function keywordHit(n: string, keyword: string): boolean {
  const k = norm(keyword);
  if (!k) return false;
  const esc = k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (k.length <= 3) return new RegExp(`(^|[^a-z0-9])${esc}($|[^a-z0-9])`).test(n);
  return n.includes(k);
}

/**
 * Detecta el tipo de material: primero los catálogos base y luego los tipos
 * agregados dinámicamente (por etiqueta o palabras clave).
 */
export function detectMaterial(
  normalizedPhrase: string,
  extraMaterials: MaterialType[] = [],
): MaterialType | null {
  const builtin = CARGO.find((item) => item.rx.test(normalizedPhrase));
  if (builtin) {
    return BUILTIN_MATERIALS.find((item) => item.label === builtin.label) ?? null;
  }
  for (const material of extraMaterials) {
    const label = norm(material.label);
    if (label.length >= 3 && keywordHit(normalizedPhrase, label)) return material;
    if (material.keywords.some((keyword) => keywordHit(normalizedPhrase, keyword))) return material;
  }
  return null;
}

const WEEKDAYS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

function matchWord(hay: string, needle: string): number {
  const esc = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`).exec(hay);
  return m ? m.index + m[1].length : -1;
}

function haversineKm(a: City, b: City): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function deriveCode(name: string): string {
  const cons = norm(name).replace(/[^a-z]/g, "").replace(/[aeiou]/g, "").toUpperCase();
  return (cons || norm(name).replace(/[^a-z]/g, "").toUpperCase()).slice(0, 3) || "LOC";
}

/** Resuelve coordenadas de una ciudad dentro del país configurado. */
export function resolveCityCoords(name: string, country: string = "MX"): City | null {
  const n = norm(name);
  for (const city of getCitiesForCountry(country)) {
    for (const alias of city.aliases) {
      if (matchWord(n, alias) >= 0) return city;
    }
  }
  return null;
}

export interface CompanyLocation {
  id: string;
  name: string;
  address: string;
  city: string;
  cityCode: string;
  country: string;
}

export interface CompanySelections {
  origin?: CompanyLocation;
  destination?: CompanyLocation;
}

export interface Interpretation {
  origin: string;
  originCompany?: string;
  originAddress?: string;
  destinationCompany?: string;
  destinationAddress?: string;
  originCode: string;
  destination: string;
  destCode: string;
  pickupAt: Date;
  explicitDate: boolean;
  explicitTime: boolean;
  quantity: number;
  unit: string;
  cargoLabel: string;
  refrigerated: boolean;
  priority: "estandar" | "urgente";
  vehicle: string;
  driver: string;
  plate: string;
  distanceKm: number;
  transitMin: number;
  costMxn: number;
  confidence: number;
  detected: string[];
}

export function tryInterpret(
  rawPhrase: string,
  p: PlanParams = DEFAULT_PARAMS,
  market: CountryMarket = COUNTRY_MARKETS.MX,
  companies: CompanyLocation[] = [],
  selections: CompanySelections = {},
  extraMaterials: MaterialType[] = [],
): Interpretation | null {
  const phrase = rawPhrase.trim();
  const n = norm(phrase);

  // ── Ubicaciones ──────────────────────────────────────────────
  const mentions: { city: City; idx: number; role: "pick" | "drop" | null }[] = [];
  for (const city of market.cities) {
    for (const alias of city.aliases) {
      const idx = matchWord(n, alias);
      if (idx >= 0 && !mentions.some((m) => m.city.code === city.code)) {
        const window = n.slice(Math.max(0, idx - 64), idx);
        let role: "pick" | "drop" | null = null;
        if (/(entregar|entrega|entregue|destino|hacia|llevar|trasladar|hasta|con destino)/.test(window)) role = "drop";
        else if (/(recoger|recolectar|colectar|retirar|pickup|recolecc|carga|salir|desde|origen)/.test(window)) role = "pick";
        mentions.push({ city, idx, role });
      }
    }
  }
  mentions.sort((a, b) => a.idx - b.idx);

  // Empresas conocidas: el nombre se reconoce antes de interpretar dirección libre,
  // y una dirección escrita se valida contra el directorio para asociar la ficha existente.
  const companyMentions: { company: CompanyLocation; idx: number; role: "pick" | "drop" | null }[] = [];
  const roleAt = (idx: number): "pick" | "drop" | null => {
    const window = n.slice(Math.max(0, idx - 80), idx);
    if (/(entregar|entrega|entregue|destino|hacia|llevar|trasladar|hasta|con destino)/.test(window)) return "drop";
    if (/(recoger|recolectar|colectar|retirar|pickup|recolecc|carga|salir|desde|origen)/.test(window)) return "pick";
    return null;
  };

  for (const company of companies) {
    const idx = matchWord(n, norm(company.name));
    if (idx >= 0) companyMentions.push({ company, idx, role: roleAt(idx) });
  }

  for (const span of extractAddressSpans(phrase)) {
    const byAddress = matchCompanyByAddress(span.text, companies);
    if (byAddress && !companyMentions.some((m) => m.company.id === byAddress.id)) {
      companyMentions.push({ company: byAddress, idx: span.start, role: roleAt(span.start) });
    }
  }

  companyMentions.sort((a, b) => a.idx - b.idx);
  const companyPick = companyMentions.find((m) => m.role === "pick")?.company ?? null;
  const companyDrop = companyMentions.find((m) => m.role === "drop")?.company ?? null;
  const companyFirst = companyMentions[0]?.company ?? null;
  // Una empresa elegida explícitamente en la consola siempre prevalece sobre la heurística textual.
  const originCompanyMatch = selections.origin ?? companyPick ?? (companyFirst && companyFirst !== companyDrop ? companyFirst : null);
  const destinationCompanyMatch = selections.destination ?? companyDrop ?? companyMentions.find((m) => m.company !== originCompanyMatch)?.company ?? null;

  const dropM = mentions.find((m) => m.role === "drop");
  const pickM = mentions.find((m) => m.role === "pick");
  let originCity: City | null = null;
  let destCity: City | null = null;

  if (pickM) originCity = pickM.city;
  else if (mentions.length && dropM) originCity = mentions.find((m) => m.city.code !== dropM!.city.code)?.city ?? null;
  else if (mentions.length) originCity = mentions[0].city;

  if (dropM && dropM.city.code !== originCity?.code) destCity = dropM.city;
  else destCity = mentions.find((m) => m.city.code !== originCity?.code)?.city ?? null;

  // La ficha de empresa es la fuente confiable de ciudad y código operativo.
  if (originCompanyMatch) {
    originCity = market.cities.find((city) => city.code === originCompanyMatch.cityCode) ?? originCity;
  }
  if (destinationCompanyMatch) {
    destCity = market.cities.find((city) => city.code === destinationCompanyMatch.cityCode) ?? destCity;
  }

  // Captura de direcciones libres ("…en Av. Reforma 123…")
  const cleanCap = (s: string) =>
    s
      .replace(/\s+(pasado\s+mañana|pasado|y|el|la|los|las|mañana|hoy|este|a las|antes|urgente|prioridad|mismo)\b.*$/i, "")
      .replace(/\s+/g, " ")
      .trim();
  const capOrigin = /(?:recoger|recolectar|colectar|retirar|pickup|cargar)[^,.]*?\ben\s+([^,.]{3,60})/i.exec(phrase);
  const capDest = /(?:entregar(?:la|los|las)?|entrega|destino|llevar(?:la|los|las)?)\s+(?:en|a)\s+([^,.]{3,60})/i.exec(phrase);

  if (!originCity && !destCity && !capOrigin && !capDest) return null;

  const origin = originCity
    ? capOrigin && matchWord(norm(capOrigin[1]), norm(originCity.name).split(" ")[0]) >= 0
      ? cleanCap(capOrigin[1]).length > originCity.name.length
        ? cleanCap(capOrigin[1])
        : originCity.name
      : originCity.name
    : cleanCap(capOrigin![1]);

  const destination = destCity
    ? capDest && norm(capDest[1]).includes(norm(destCity.name).split(" ")[0]) && cleanCap(capDest[1]).length > destCity.name.length
      ? cleanCap(capDest[1])
      : destCity.name
    : capDest
      ? cleanCap(capDest[1])
      : `Zona metropolitana de ${originCity?.name ?? origin}`;

  const originDisplay = originCompanyMatch?.name ?? origin;
  const destinationDisplay = destinationCompanyMatch?.name ?? destination;

  // Si solo hay un extremo, el otro se asume local
  const localRoute = !originCity || !destCity;
  const distanceKm =
    originCity && destCity
      ? Math.round(haversineKm(originCity, destCity) * 1.25)
      : localRoute
        ? 28
        : 32;

  // ── Fecha y hora ─────────────────────────────────────────────
  const now = new Date();
  let base = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1); // mañana por defecto
  let explicitDate = false;

  if (/\bpasado\s+manana\b/.test(n)) {
    base.setDate(base.getDate() + 1);
    explicitDate = true;
  } else if (/\bmanana\b/.test(n)) {
    explicitDate = true;
  } else if (/\bhoy\b/.test(n)) {
    base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    explicitDate = true;
  }

  const wd = WEEKDAYS.findIndex((d) => new RegExp(`\\b(?:el|este|proximo)\\s+${d}\\b|\\b${d}\\b`).test(n));
  if (wd >= 0 && !/manana|hoy/.test(n)) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diff = (wd - d.getDay() + 7) % 7;
    d.setDate(d.getDate() + diff);
    base = d;
    explicitDate = true;
  }

  const abs = /(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)(?:\s+(?:de\s+)?(20\d{2}))?/.exec(n);
  if (abs) {
    const day = parseInt(abs[1], 10);
    const mi = MONTHS.indexOf(abs[2]);
    let year = abs[3] ? parseInt(abs[3], 10) : now.getFullYear();
    const candidate = new Date(year, mi, day);
    if (!abs[3] && candidate.getTime() < now.getTime() - 86400000) {
      year += 1;
    }
    base = new Date(year, mi, day);
    explicitDate = true;
  }

  let hour = 9;
  let minute = 0;
  let explicitTime = false;

  const t1 = /a\s+las\s+(\d{1,2})(?:\s*[:.](\d{2}))?\s*(am|pm|a\.m\.?|p\.m\.?|de\s+la\s+(manana|tarde|noche))?/.exec(n);
  const t2 = !t1 ? /(\d{1,2})\s*[:.](\d{2})\s*(am|pm|a\.m\.?|p\.m\.?)?/.exec(n) : null;
  const tm = t1 ?? t2;
  if (tm) {
    hour = parseInt(tm[1], 10);
    minute = tm[2] ? parseInt(tm[2], 10) : 0;
    const mer = (tm[3] ?? "").replace(/\./g, "");
    if (/(^p|tarde|noche)/.test(mer) && hour < 12) hour += 12;
    else if (/(^a|manana)/.test(mer) && hour === 12) hour = 0;
    else if (!mer && hour <= 6) hour += 12;
    explicitTime = true;
  } else if (/mediodia/.test(n)) {
    hour = 12;
    explicitTime = true;
  } else if (/por\s+la\s+noche/.test(n)) {
    hour = 20;
    explicitTime = true;
  } else if (/por\s+la\s+tarde/.test(n)) {
    hour = 15;
    explicitTime = true;
  } else if (/por\s+la\s+manana|temprano/.test(n)) {
    hour = 8;
    explicitTime = true;
  }

  let pickupAt = new Date(base.getFullYear(), base.getMonth(), base.getDate(), hour, minute);
  if (pickupAt.getTime() < now.getTime() + 20 * 60000) {
    pickupAt = new Date(pickupAt.getTime() + 86400000);
  }

  // ── Carga ────────────────────────────────────────────────────
  const qtyMatch = /(\d+(?:[.,]\d+)?)\s*(pallets?|tarimas?|cajas?|toneladas?|tons?\b|kg|kilos|piezas?|unidades?|bultos?|bidones?|bobinas?|rollos?)/.exec(n);
  let quantity = 4;
  let unit = "pallets";
  let qtyExplicit = false;
  if (qtyMatch) {
    quantity = Math.max(1, Math.round(parseFloat(qtyMatch[1].replace(",", "."))));
    const u = qtyMatch[2];
    unit = /pallet|tarima/.test(u)
      ? "pallets"
      : /caja/.test(u)
        ? "cajas"
        : /tonelada|ton/.test(u)
          ? "toneladas"
          : /kg|kilo/.test(u)
            ? "kg"
            : /pieza|unidad/.test(u)
              ? "piezas"
              : u.endsWith("s")
                ? u
                : `${u}s`;
    qtyExplicit = true;
  }

  const material = detectMaterial(n, extraMaterials);
  let cargoLabel = "Mercancía general";
  let refByCargo = false;
  let heavy = false;
  if (material) {
    cargoLabel = material.label;
    refByCargo = !!material.ref;
    heavy = !!material.heavy;
  }

  const refrigerated = refByCargo || /refrigerad|congelad|cadena de frio|temperatura controlada/.test(n);
  const priority: "estandar" | "urgente" = /urgente|prioritari|express|expedite|mismo dia|inmediat|lo antes posible/.test(n)
    ? "urgente"
    : "estandar";

  const tons = unit === "toneladas" ? quantity : 0;
  const vehicle = refrigerated
    ? "Camión refrigerado 5 t"
    : heavy || tons >= 10
      ? "Tractocamión plataforma 32 t"
      : tons >= 3 || (unit === "pallets" && quantity >= 5) || quantity >= 25
        ? "Camión 3.5 t caja seca"
        : "Sprinter de carga 1.5 t";

  // ── Operador, distancia, tránsito, costo ────────────────────
  const h = hashStr(n);
  const driver = DRIVERS[h % DRIVERS.length];
  const plate = `MX-${String(100 + (h % 900))}-${String(100 + ((h >> 3) % 900))}`;

  const urban = distanceKm < 55;
  const transitMin = urban
    ? Math.max(30, Math.round((distanceKm / p.urbanSpeed) * 60) + 15)
    : Math.max(60, Math.round((distanceKm / p.avgSpeed) * 60) + 25);

  const unitCost = unit === "toneladas" ? p.tonCost : unit === "kg" ? 2 : p.unitCost;
  const costMxn =
    Math.round(((p.baseCost + distanceKm * p.costPerKm + quantity * unitCost) * (priority === "urgente" ? p.urgentMult : 1)) / 10) * 10;

  const found =
    (originCity || capOrigin ? 1 : 0) +
    (destCity || capDest ? 1 : 0) +
    (explicitDate ? 1 : 0) +
    (explicitTime ? 1 : 0) +
    (cargoLabel !== "Mercancía general" ? 1 : 0) +
    (qtyExplicit ? 1 : 0) +
    (priority === "urgente" ? 1 : 0);
  const confidence = Math.min(0.97, Math.round((0.4 + found * 0.09) * 100) / 100);

  const detected: string[] = [];
  if (originCity || capOrigin) detected.push("Origen");
  if (destCity || capDest) detected.push("Destino");
  if (explicitDate) detected.push("Fecha");
  if (explicitTime) detected.push("Hora");
  if (cargoLabel !== "Mercancía general") detected.push("Carga");
  if (qtyExplicit) detected.push("Cantidad");
  if (priority === "urgente") detected.push("Prioridad alta");
  if (refrigerated) detected.push("Cadena de frío");

  return {
    origin: originDisplay,
    originCompany: originCompanyMatch?.name,
    originAddress: originCompanyMatch?.address,
    originCode: originCity?.code ?? originCompanyMatch?.cityCode ?? deriveCode(originDisplay),
    destination: destinationDisplay,
    destinationCompany: destinationCompanyMatch?.name,
    destinationAddress: destinationCompanyMatch?.address,
    destCode: destCity?.code ?? destinationCompanyMatch?.cityCode ?? deriveCode(destinationDisplay),
    pickupAt,
    explicitDate,
    explicitTime,
    quantity,
    unit,
    cargoLabel,
    refrigerated,
    priority,
    vehicle,
    driver,
    plate,
    distanceKm,
    transitMin,
    costMxn,
    confidence,
    detected,
  };
}

// ── Construcción del cronograma ────────────────────────────────

export interface StepDraft {
  orderIndex: number;
  title: string;
  detail: string;
  location: string;
  startsAt: Date;
  durationMin: number;
  icon: string;
}

export interface ShipmentDraft {
  code: string;
  country: CountryCode;
  currency: string;
  origin: string;
  originCompany?: string;
  originAddress?: string;
  destination: string;
  destinationCompany?: string;
  destinationAddress?: string;
  originCode: string;
  destCode: string;
  cargoLabel: string;
  quantity: number;
  unit: string;
  priority: string;
  refrigerated: boolean;
  vehicle: string;
  driver: string;
  plate: string;
  distanceKm: number;
  transitMin: number;
  costMxn: number;
  status: string;
  pickupAt: Date;
  deliveryAt: Date;
}

export function buildPlan(
  it: Interpretation,
  phrase: string,
  p: PlanParams = DEFAULT_PARAMS,
  market: CountryMarket = COUNTRY_MARKETS.MX,
): { shipment: ShipmentDraft; steps: StepDraft[] } {
  const mins = (d: Date, m: number) => new Date(d.getTime() + m * 60000);
  const pickup = it.pickupAt;
  const delivery = mins(pickup, 45 + it.transitMin);
  const h = hashStr(norm(phrase));
  const code = `RM-${(Date.now() % 46656).toString(36).padStart(3, "0").toUpperCase()}${String(10 + (h % 90))}`;

  const originLocation = it.originCompany ? `${it.originCompany}${it.originAddress ? ` · ${it.originAddress}` : ""}` : it.origin;
  const destinationLocation = it.destinationCompany ? `${it.destinationCompany}${it.destinationAddress ? ` · ${it.destinationAddress}` : ""}` : it.destination;

  const shipment: ShipmentDraft = {
    code,
    country: market.code,
    currency: market.currency,
    origin: it.origin,
    originCompany: it.originCompany,
    originAddress: it.originAddress,
    destination: it.destination,
    destinationCompany: it.destinationCompany,
    destinationAddress: it.destinationAddress,
    originCode: it.originCode,
    destCode: it.destCode,
    cargoLabel: it.cargoLabel,
    quantity: it.quantity,
    unit: it.unit,
    priority: it.priority,
    refrigerated: it.refrigerated,
    vehicle: it.vehicle,
    driver: it.driver,
    plate: it.plate,
    distanceKm: it.distanceKm,
    transitMin: it.transitMin,
    costMxn: it.costMxn,
    status: "programado",
    pickupAt: pickup,
    deliveryAt: delivery,
  };

  const steps: StepDraft[] = [
    {
      orderIndex: 1,
      title: "Confirmación y asignación de unidad",
      detail: `${it.vehicle} · operador ${it.driver} · placa ${it.plate}`,
      location: `Base RUMBO ${it.originCode}`,
      startsAt: mins(pickup, -120),
      durationMin: 20,
      icon: "doc",
    },
    {
      orderIndex: 2,
      title: "Despacho hacia punto de recolección",
      detail: `Traslado en vacío (~${p.approachKm} km) y confirmación de ventana de carga`,
      location: originLocation,
      startsAt: mins(pickup, -45),
      durationMin: 40,
      icon: "truck",
    },
    {
      orderIndex: 3,
      title: "Recolección y verificación de carga",
      detail: `${it.quantity} ${it.unit} · ${it.cargoLabel} · carta porte y check-list de seguridad`,
      location: originLocation,
      startsAt: pickup,
      durationMin: 45,
      icon: "box",
    },
    {
      orderIndex: 4,
      title: it.distanceKm < 55 ? "Tránsito en ruta urbana" : "Tránsito en carretera",
      detail: `${it.distanceKm} km · ruta optimizada por IA · velocidad media ${p.avgSpeed} km/h${it.refrigerated ? " · cadena de frío monitoreada" : ""}`,
      location: `${it.origin} → ${it.destination}`,
      startsAt: mins(pickup, 45),
      durationMin: it.transitMin,
      icon: "route",
    },
    {
      orderIndex: 5,
      title: "Llegada y descarga en destino",
      detail: "Maniobras de descarga y verificación de integridad de la carga",
      location: destinationLocation,
      startsAt: delivery,
      durationMin: 35,
      icon: "unload",
    },
    {
      orderIndex: 6,
      title: "Entrega y confirmación (POD)",
      detail: "Firma del receptor, evidencia fotográfica y cierre de la orden",
      location: destinationLocation,
      startsAt: mins(delivery, 35),
      durationMin: 15,
      icon: "check",
    },
  ];

  return { shipment, steps };
}

// ── Detección de empresas, direcciones y requisitos mínimos ────

const STREET_PREFIX =
  /^(?:av\.?|avenida|calle|cra\.?|carrera|cl\.?|cll\.?|calz\.?|calzada|blvd\.?|bulevar|panamericana|ruta|carr\.?|carretera|km)\s/i;

const ADDRESS_SPAN =
  /(?:av\.?|avenida|calle|cra\.?|carrera|cl\.?|cll\.?|calz\.?|calzada|blvd\.?|bulevar|panamericana|ruta|carr\.?|carretera|km)\s+[\w.\-#° ]{0,40}?\d[\w.\-#° ]{0,40}/gi;

export function isAddressLike(value: string): boolean {
  const trimmed = value.trim();
  return STREET_PREFIX.test(trimmed) || (/\d/.test(trimmed) && new RegExp(ADDRESS_SPAN.source, "i").test(trimmed));
}

/**
 * Busca una empresa registrada cuyo directorio coincida con la dirección escrita.
 * Los números (calle/número) pesan más que las palabras; exige igualdad,
 * contención o alta solapación con números compartidos.
 */
export function matchCompanyByAddress(text: string, companies: CompanyLocation[]): CompanyLocation | null {
  const t = norm(text);
  if (t.length < 6) return null;

  let best: { company: CompanyLocation; score: number } | null = null;
  for (const company of companies) {
    const a = norm(company.address);
    if (a.length < 4) continue;

    let score = 0;
    if (a === t) score = 100;
    else if (a.includes(t) || t.includes(a)) score = 85;
    else {
      const sa = new Set(a.split(/[^a-z0-9]+/).filter((token) => token.length >= 2));
      const sb = new Set(t.split(/[^a-z0-9]+/).filter((token) => token.length >= 2));
      const shared = [...sa].filter((token) => sb.has(token));
      const sharedNumbers = shared.filter((token) => /\d/.test(token));
      const ratio = shared.length / Math.max(1, Math.min(sa.size, sb.size));
      // Los números de calle/número son la señal fuerte: con ellos basta una
      // solapación alta; sin números se exige más coincidencia de palabras.
      if (sharedNumbers.length > 0 && ratio >= 0.55) score = 60 + ratio * 40;
      else if (shared.length >= 3 && ratio >= 0.7) score = 50 + ratio * 40;
    }

    if (score >= 60 && score > (best?.score ?? 0)) best = { company, score };
  }
  return best?.company ?? null;
}

export function extractAddressSpans(phrase: string): Array<{ text: string; start: number; end: number }> {
  const spans: Array<{ text: string; start: number; end: number }> = [];
  for (const match of phrase.matchAll(new RegExp(ADDRESS_SPAN.source, "gi"))) {
    const text = match[0].replace(/\s+/g, " ").trim();
    if (text.length >= 5 && /\d/.test(text)) {
      spans.push({ text, start: match.index ?? 0, end: (match.index ?? 0) + match[0].length });
    }
  }
  return spans;
}

const NAME_SEQUENCE =
  /[A-ZÁÉÍÓÚÜÑ][a-záéíóúüñ]+(?:[A-ZÁÉÍÓÚÜÑ][a-záéíóúüñ]+)*(?:[ \t]+[A-ZÁÉÍÓÚÜÑ][a-záéíóúüñ]+(?:[A-ZÁÉÍÓÚÜÑ][a-záéíóúüñ]+)*|[ \t]+(?:de|del|la|el|los|las|y|&)[ \t]+[A-ZÁÉÍÓÚÜÑ][a-záéíóúüñ]+(?:[A-ZÁÉÍÓÚÜÑ][a-záéíóúüñ]+)*)*/g;

const NAME_STOPWORDS = new Set([
  "recoger", "recolectar", "colectar", "retirar", "recogida", "recoleccion", "pickup", "pick", "up",
  "entregar", "entrega", "entregue", "llevar", "lleve", "trasladar", "traslado", "destino",
  "necesito", "cargar", "carga", "mercancia", "bodega", "almacen", "deposito", "base",
  "manana", "hoy", "ma", "pm", "a", "y", "en", "a", "con", "para", "por", "del", "la", "el", "los", "las",
  "pallets", "pallet", "tarimas", "tarima", "cajas", "caja", "toneladas", "tonelada", "kilos", "kg",
  "bultos", "unidades", "piezas", "paquetes", "bidones",
  "electronicos", "electrodomesticos", "telefonos", "computadoras",
  "alimentos", "perecederos", "medicamentos", "maquinaria", "textil", "ropa",
  "repuestos", "insumos", "bebidas", "muebles", "quimicos", "cemento", "maiz", "cafe",
]);

/** Sustantivos genéricos de material: nunca son candidatos a nombre de empresa. */
const MATERIAL_NOUN_STOPWORDS = new Set([
  "plastico", "plasticos", "vidrio", "cristal", "metal", "acero", "carton", "papel", "ceramica",
  "fibra", "resina", "solventes", "polvo", "granos", "fertilizante", "combustible", "gasolina",
  "diesel", "diessel", "goma", "neumaticos", "tuberias", "valvulas", "baterias", "paneles",
  "madera", "tela", "telas", "prenda", "prendas", "calzado", "maquinaria", "equipo", "herramientas",
  "repuesto", "refaccion", "llanta", "motor", "electrodomestico", "telefonos", "computadoras",
]);

const QUANTITY_TEXT = /(\d+(?:[.,]\d+)?)\s*(pallets?|tarimas?|cajas?|toneladas?|tons?\b|kg|kilos|piezas?|unidades?|bultos?|bidones?|bobinas?|rollos?)/i;

export function extractQuantityText(phrase: string): string | null {
  const match = phrase.match(QUANTITY_TEXT);
  if (!match) return null;
  const amount = match[1].replace(",", ".");
  const unitRaw = match[2].toLowerCase();
  const unit = /pallet|tarima/.test(unitRaw) ? "pallets" : /caja/.test(unitRaw) ? "cajas" : /tonelada|ton/.test(unitRaw) ? "toneladas" : /kg|kilo/.test(unitRaw) ? "kg" : /pieza|unidad/.test(unitRaw) ? "piezas" : unitRaw.endsWith("s") ? unitRaw : `${unitRaw}s`;
  return `${amount} ${unit}`;
}

export interface AddressSpan {
  text: string;
  start: number;
  end: number;
}

export interface UnknownCompanyDetail {
  name: string;
  index: number;
}

export interface PhraseAnalysis {
  interpretable: boolean;
  missing: string[];
  unknownCompanies: string[];
  addresses: string[];
  originCompany: CompanyLocation | null;
  destinationCompany: CompanyLocation | null;
  cargoLabel: string | null;
  quantityText: string | null;
  /** Palabra de la frase que probablemente sea el material (para registro en un clic). */
  materialSuggestion: string | null;
  /** Posición de cada empresa no registrada (para prellenar dirección/ciudad cercanas). */
  unknownCompanyDetails: UnknownCompanyDetail[];
  /** Direcciones detectadas con su posición en la frase. */
  addressSpans: AddressSpan[];
  /** Empresas registradas asociadas porque la frase incluye su dirección del directorio. */
  matchedByAddress: Array<{ company: CompanyLocation; address: string }>;
}

const ARTICLE_WORDS = new Set(["la", "el", "los", "las", "un", "una", "unos", "unas", "de", "del", "al", "del", "para", "con"]);

const MATERIAL_CONTEXT =
  /\bde\s+([A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{3,}(?:[ \t]+(?!(?:en|a|y|para|el|la|los|las|de|del|al|hoy|manana|ma|pm|am|con|por)\b)[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{2,}){0,2})/gi;

/**
 * Sugiere el material a partir del contexto de la frase ("…1 tonelada de Plástico…").
 * Se prefiere el candidato que sigue a una cantidad; se descartan ciudades,
 * empresas registradas, direcciones y palabras genéricas.
 */
export function suggestMaterialFromPhrase(
  phrase: string,
  registeredNames: Set<string>,
  cityWords: Set<string>,
): string | null {
  let best: { text: string; score: number } | null = null;

  for (const match of phrase.matchAll(MATERIAL_CONTEXT)) {
    const text = match[0].replace(/\s+/g, " ").replace(/^de\s+/i, "").trim();
    const normalized = norm(text);
    if (normalized.length < 3 || normalized.length > 40) continue;
    if (isAddressLike(text)) continue;
    if (registeredNames.has(normalized)) continue;

    const words = normalized.split(" ");
    if (words[0] && ARTICLE_WORDS.has(words[0])) continue;
    // Para la sugerencia NO se descartan sustantivos de material: son justo
    // las palabras que queremos proponer registrar.
    if (words.every((word) => NAME_STOPWORDS.has(word) || cityWords.has(word))) continue;

    const before = phrase.slice(0, match.index ?? 0);
    const afterQuantity = /\d+(?:[.,]\d+)?\s*(?:pallets?|tarimas?|cajas?|toneladas?|tons?|kg|kilos|piezas?|unidades?|bultos?|bidones?|contenedores?)?\s*$/.test(before);
    const score = afterQuantity ? 2 : 1;
    if (!best || score > best.score) best = { text, score };
    if (score === 2) break;
  }

  return best?.text ?? null;
}

/**
 * Análisis previo a la creación de la operación:
 * distingue nombres de empresa (registrados o por registrar) de direcciones físicas,
 * y verifica los datos mínimos de recogida (punto, material y cantidad/peso).
 */
export function analyzePhrase(
  rawPhrase: string,
  companies: CompanyLocation[] = [],
  market: CountryMarket = COUNTRY_MARKETS.MX,
  selections: CompanySelections = {},
  extraMaterials: MaterialType[] = [],
): PhraseAnalysis {
  const phrase = rawPhrase.trim();
  const n = norm(phrase);

  const interpretable = tryInterpret(phrase, undefined, market, companies, selections) !== null;

  // Empresa de origen/destino: selección explícita o heurística textual.
  const windowRole = (index: number): "pick" | "drop" | null => {
    const window = n.slice(Math.max(0, index - 80), index);
    if (/(entregar|entrega|entregue|destino|hacia|llevar|trasladar|hasta|con destino)/.test(window)) return "drop";
    if (/(recoger|recolectar|colectar|retirar|pickup|recolecc|carga|salir|desde|origen)/.test(window)) return "pick";
    return null;
  };

  // Direcciones detectadas en la frase (antes de usarlas para match de empresas).
  const addressSpans = extractAddressSpans(phrase);
  const addresses = addressSpans.map((span) => span.text);

  const companyMentions = companies
    .map((company) => ({ company, index: n.indexOf(norm(company.name)) }))
    .filter((entry) => entry.index >= 0);

  // Una dirección escrita que coincide con el directorio asocia la ficha existente.
  const matchedByAddress: Array<{ company: CompanyLocation; address: string }> = [];
  for (const span of addressSpans) {
    const byAddress = matchCompanyByAddress(span.text, companies);
    if (byAddress && !companyMentions.some((entry) => entry.company.id === byAddress.id)) {
      companyMentions.push({ company: byAddress, index: span.start });
      matchedByAddress.push({ company: byAddress, address: span.text });
    } else if (byAddress) {
      const existing = matchedByAddress.find((entry) => entry.company.id === byAddress.id);
      if (existing) existing.address = span.text;
    }
  }

  companyMentions.sort((a, b) => a.index - b.index);

  const picked = companyMentions.find((m) => windowRole(m.index) === "pick")?.company ?? null;
  const dropped = companyMentions.find((m) => windowRole(m.index) === "drop")?.company ?? null;
  const originCompany = selections.origin ?? picked ?? (companyMentions[0]?.company && companyMentions[0].company !== dropped ? companyMentions[0].company : null);
  const destinationCompany = selections.destination ?? dropped ?? companyMentions.find((m) => m.company !== originCompany)?.company ?? null;

  // Material primero: una palabra ya reconocida como material no puede
  // interpretarse como nombre de empresa (sincroniza ambos detectores).
  const cargo = detectMaterial(n, extraMaterials);
  const cargoLabel = cargo ? cargo.label : null;
  const quantityText = extractQuantityText(phrase);

  const materialWords = new Set<string>();
  const addMaterialWord = (value: string) => {
    const valueNorm = norm(value);
    if (valueNorm.length >= 3) materialWords.add(valueNorm);
  };
  if (cargo) {
    addMaterialWord(cargo.label);
    cargo.keywords.forEach(addMaterialWord);
  }
  for (const material of extraMaterials) {
    addMaterialWord(material.label);
    material.keywords.forEach(addMaterialWord);
  }
  BUILTIN_MATERIALS.forEach((material) => addMaterialWord(material.label));
  MATERIAL_NOUN_STOPWORDS.forEach(addMaterialWord);

  // Nombres capitalizados que no son ciudades, empresas registradas, materiales ni direcciones.
  // Las ciudades de TODOS los mercados se reconocen como ubicación, no como empresa.
  const registeredNames = new Set(companies.map((company) => norm(company.name)));
  const cityWords = new Set(
    Object.values(COUNTRY_MARKETS)
      .flatMap((item) => item.cities)
      .flatMap((city) => [city.name, ...city.aliases])
      .map((value) => norm(value)),
  );

  // Sugerencia de material por contexto: evita clasificarla además como empresa.
  const materialSuggestion = cargoLabel ? null : suggestMaterialFromPhrase(phrase, registeredNames, cityWords);
  const materialSuggestionNorm = materialSuggestion ? norm(materialSuggestion) : null;

  const unknownCompanies: string[] = [];
  const unknownCompanyDetails: UnknownCompanyDetail[] = [];
  const seen = new Set<string>();
  for (const match of phrase.matchAll(NAME_SEQUENCE)) {
    const text = match[0].replace(/\s+/g, " ").trim();
    const normalized = norm(text);
    const index = match.index ?? 0;

    if (normalized.length < 3 || seen.has(normalized)) continue;
    if (registeredNames.has(normalized)) continue;
    if (cityWords.has(normalized)) continue;
    if (materialWords.has(normalized)) continue;
    if (materialSuggestionNorm && normalized === materialSuggestionNorm) continue;
    if (isAddressLike(text)) continue;
    if (addressSpans.some((span) => index >= span.start && index < span.end)) continue;

    const words = normalized.split(" ");
    if (
      words.every(
        (word) => NAME_STOPWORDS.has(word) || cityWords.has(word) || materialWords.has(word) || MATERIAL_NOUN_STOPWORDS.has(word),
      )
    ) {
      continue;
    }

    seen.add(normalized);
    unknownCompanies.push(text);
    unknownCompanyDetails.push({ name: text, index });
  }

  const hasPickupPoint = Boolean(originCompany) || addresses.length > 0;

  const missing: string[] = [];
  if (!hasPickupPoint) {
    missing.push("Punto de recogida: menciona una empresa registrada o una dirección física con número (ej. «Av. Reforma 123»).");
  }
  if (unknownCompanies.length > 0) {
    missing.push(`Empresas no registradas: ${unknownCompanies.join(", ")}. Regístralas con su dirección para continuar.`);
  }
  if (!cargoLabel) {
    missing.push("Tipo de material a recoger (ej. electrónicos, alimentos, medicamentos).");
  }
  if (!quantityText) {
    missing.push("Cantidad o peso de la mercancía (ej. 6 pallets, 2 toneladas, 400 kg).");
  }

  return {
    interpretable,
    missing,
    unknownCompanies,
    addresses,
    originCompany,
    destinationCompany,
    cargoLabel,
    quantityText,
    materialSuggestion,
    unknownCompanyDetails,
    addressSpans,
    matchedByAddress,
  };
}

