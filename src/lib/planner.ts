/**
 * Motor de interpretación de lenguaje natural para despacho logístico.
 * Puro (sin dependencias de servidor): se usa en la API y en la vista previa en vivo.
 * Los parámetros operativos (velocidades, costos) vienen de Configuración del sistema.
 */

import { describeItems, detectCargo, detectCargoItems, detectQuantity, type CargoItem } from "@/lib/extraction";
import { DEFAULT_MATERIALS, type MaterialRule } from "@/lib/materials";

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

/**
 * El catálogo de materiales y el parseo de cantidad viven en `@/lib/extraction`
 * para que la consola, la API y la auditoría de requisitos usen exactamente
 * las mismas reglas.
 */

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
  /** Barrio o colonia asociada a la dirección. */
  district?: string;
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
  originDistrict?: string;
  destinationCompany?: string;
  destinationAddress?: string;
  destinationDistrict?: string;
  originCode: string;
  destination: string;
  destCode: string;
  pickupAt: Date;
  explicitDate: boolean;
  explicitTime: boolean;
  quantity: number;
  unit: string;
  /** Todas las líneas de carga de la tarea. */
  items: CargoItem[];
  /** true si la cantidad o el peso fue indicado por el usuario, no asumido. */
  qtyExplicit: boolean;
  cargoLabel: string;
  /** true si el tipo de material fue reconocido en la frase. */
  cargoExplicit: boolean;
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
  materials: MaterialRule[] = DEFAULT_MATERIALS,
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

  // Empresas conocidas: el nombre se reconoce antes de interpretar dirección libre.
  const companyMentions: { company: CompanyLocation; idx: number; role: "pick" | "drop" | null }[] = [];
  for (const company of companies) {
    const idx = matchWord(n, norm(company.name));
    if (idx >= 0) {
      const window = n.slice(Math.max(0, idx - 80), idx);
      let role: "pick" | "drop" | null = null;
      if (/(entregar|entrega|entregue|destino|hacia|llevar|trasladar|hasta|con destino)/.test(window)) role = "drop";
      else if (/(recoger|recolectar|colectar|retirar|pickup|recolecc|carga|salir|desde|origen)/.test(window)) role = "pick";
      companyMentions.push({ company, idx, role });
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
      .replace(
        /\s+(pasado\s+ma[nñ]ana|pasado|y|el|la|los|las|ma[nñ]ana|hoy|este|proximo|pr[oó]ximo|a\s+las|al?\s+medio\s?d[ií]a|antes|urgente|prioridad|mismo|lunes|martes|mi[eé]rcoles|miercoles|jueves|viernes|s[aá]bado|sabado|domingo|por\s+la)\b.*$/i,
        "",
      )
      .replace(/\s+/g, " ")
      .trim();
  const capOrigin = /(?:recoger|recolectar|colectar|retirar|pickup|cargar)[^,.]*?\ben\s+([^,.]{3,60})/i.exec(phrase);
  const capDest =
    /(?:entregar(?:la|los|las)?|entrega|destino|llevar(?:la|los|las)?|trasladar|dejar)[^,.]*?\s(?:en|a)\s+([^,.]{3,60})/i.exec(
      phrase,
    );

  if (!originCity && !destCity && !capOrigin && !capDest) return null;

  /**
   * Punto de servicio de la tarea. En una instrucción de entrega no hay
   * origen: el lugar mencionado tras «entregar/llevar» es el punto al que
   * viaja el conductor, así que se usa como referencia principal.
   */
  const origin = originCity
    ? capOrigin && matchWord(norm(capOrigin[1]), norm(originCity.name).split(" ")[0]) >= 0
      ? cleanCap(capOrigin[1]).length > originCity.name.length
        ? cleanCap(capOrigin[1])
        : originCity.name
      : originCity.name
    : capOrigin
      ? cleanCap(capOrigin[1])
      : capDest
        ? cleanCap(capDest[1])
        : (destCity?.name ?? "Punto de servicio");

  /**
   * El destino es OPCIONAL: la aplicación agenda servicios de recogida.
   * Si la instrucción no menciona entrega, no se inventa ninguna: la orden
   * queda como servicio en un único punto.
   */
  const singlePoint = !originCity && !capOrigin;
  const destination = singlePoint
    ? ""
    : destCity
      ? capDest && norm(capDest[1]).includes(norm(destCity.name).split(" ")[0]) && cleanCap(capDest[1]).length > destCity.name.length
        ? cleanCap(capDest[1])
        : destCity.name
      : capDest
        ? cleanCap(capDest[1])
        : "";

  const singlePointCompany = singlePoint ? destinationCompanyMatch : null;
  const effectiveOriginCompany = originCompanyMatch ?? singlePointCompany;
  const effectiveDestinationCompany = singlePoint ? null : destinationCompanyMatch;

  const originDisplay = effectiveOriginCompany?.name ?? origin;
  const destinationDisplay = effectiveDestinationCompany?.name ?? destination;
  const hasDelivery = Boolean(destinationDisplay);

  // Sin entrega no hay ruta que calcular: es un servicio en un solo punto.
  const distanceKm = !hasDelivery
    ? 0
    : originCity && destCity
      ? Math.round(haversineKm(originCity, destCity) * 1.25)
      : 28;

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
  const qty = detectQuantity(phrase);
  const cargo = detectCargo(phrase, materials);

  // Una tarea puede mover varios productos: cada línea se conserva y los
  // totales de la operación se calculan sumándolas.
  const items: CargoItem[] = detectCargoItems(phrase, materials);
  const primary = items.find((i) => i.known) ?? items[0] ?? null;

  const quantity = primary ? primary.quantity : qty.value;
  const unit = primary ? primary.unit : qty.unit;
  const qtyExplicit = items.length > 0 || qty.explicit;

  const cargoLabel = primary?.known ? primary.label : cargo.label;
  const cargoExplicit = primary ? primary.known : cargo.explicit;
  const refByCargo = items.length ? items.some((i) => i.refrigerated) : cargo.refrigerated;
  const heavy = items.length ? items.some((i) => i.heavy) : cargo.heavy;

  const refrigerated = refByCargo || /refrigerad|congelad|cadena de frio|temperatura controlada/.test(n);
  const priority: "estandar" | "urgente" = /urgente|prioritari|express|expedite|mismo dia|inmediat|lo antes posible/.test(n)
    ? "urgente"
    : "estandar";

  // Totales agregados de la carga completa, no solo de la línea principal.
  const tons = items.length
    ? items.filter((i) => i.unit === "toneladas").reduce((acc, i) => acc + i.quantity, 0)
    : unit === "toneladas"
      ? quantity
      : 0;
  const totalUnits = items.length ? items.reduce((acc, i) => acc + i.quantity, 0) : quantity;
  const palletUnits = items.length
    ? items.filter((i) => i.unit === "pallets").reduce((acc, i) => acc + i.quantity, 0)
    : unit === "pallets"
      ? quantity
      : 0;
  const vehicle = refrigerated
    ? "Camión refrigerado 5 t"
    : heavy || tons >= 10
      ? "Tractocamión plataforma 32 t"
      : tons >= 3 || palletUnits >= 5 || totalUnits >= 25
        ? "Camión 3.5 t caja seca"
        : "Sprinter de carga 1.5 t";

  // ── Operador, distancia, tránsito, costo ────────────────────
  const h = hashStr(n);
  const driver = DRIVERS[h % DRIVERS.length];
  const plate = `MX-${String(100 + (h % 900))}-${String(100 + ((h >> 3) % 900))}`;

  const urban = distanceKm < 55;
  const transitMin = !hasDelivery
    ? 0
    : urban
      ? Math.max(30, Math.round((distanceKm / p.urbanSpeed) * 60) + 15)
      : Math.max(60, Math.round((distanceKm / p.avgSpeed) * 60) + 25);

  const lineCost = (u: string, q: number) => (u === "toneladas" ? p.tonCost : u === "kg" ? 2 : p.unitCost) * q;
  const cargoCost = items.length
    ? items.reduce((acc, i) => acc + lineCost(i.unit, i.quantity), 0)
    : lineCost(unit, quantity);
  const costMxn =
    Math.round(((p.baseCost + distanceKm * p.costPerKm + cargoCost) * (priority === "urgente" ? p.urgentMult : 1)) / 10) * 10;

  const found =
    (originCity || capOrigin ? 1 : 0) +
    (hasDelivery ? 1 : 0) +
    (explicitDate ? 1 : 0) +
    (explicitTime ? 1 : 0) +
    (cargoExplicit ? 1 : 0) +
    (qtyExplicit ? 1 : 0) +
    (priority === "urgente" ? 1 : 0);
  const confidence = Math.min(0.97, Math.round((0.4 + found * 0.09) * 100) / 100);

  const detected: string[] = [];
  if (originCity || capOrigin) detected.push("Punto de servicio");
  if (hasDelivery) detected.push("Entrega");
  if (explicitDate) detected.push("Fecha");
  if (explicitTime) detected.push("Hora");
  if (cargoExplicit) detected.push("Carga");
  if (qtyExplicit) detected.push("Cantidad");
  if (priority === "urgente") detected.push("Prioridad alta");
  if (refrigerated) detected.push("Cadena de frío");

  return {
    origin: originDisplay,
    originCompany: effectiveOriginCompany?.name,
    originAddress: effectiveOriginCompany?.address,
    originDistrict: effectiveOriginCompany?.district,
    originCode: originCity?.code ?? effectiveOriginCompany?.cityCode ?? destCity?.code ?? deriveCode(originDisplay),
    destination: destinationDisplay,
    destinationCompany: effectiveDestinationCompany?.name,
    destinationAddress: effectiveDestinationCompany?.address,
    destinationDistrict: effectiveDestinationCompany?.district,
    destCode: hasDelivery ? destCity?.code ?? effectiveDestinationCompany?.cityCode ?? deriveCode(destinationDisplay) : "",
    pickupAt,
    explicitDate,
    explicitTime,
    quantity,
    unit,
    items,
    qtyExplicit,
    cargoLabel,
    cargoExplicit,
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
  originDistrict?: string;
  destination: string;
  destinationCompany?: string;
  destinationAddress?: string;
  destinationDistrict?: string;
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
  const hasDelivery = Boolean(it.destination);
  // Sin entrega la agenda cierra al terminar la maniobra de carga.
  const delivery = mins(pickup, 45 + it.transitMin);
  const h = hashStr(norm(phrase));
  const code = `RM-${(Date.now() % 46656).toString(36).padStart(3, "0").toUpperCase()}${String(10 + (h % 90))}`;

  const withDistrict = (address?: string, district?: string) =>
    address ? `${address}${district ? `, ${district}` : ""}` : "";
  const originLocation = it.originCompany
    ? `${it.originCompany}${withDistrict(it.originAddress, it.originDistrict) ? ` · ${withDistrict(it.originAddress, it.originDistrict)}` : ""}`
    : it.origin;
  const destinationLocation = it.destinationCompany
    ? `${it.destinationCompany}${withDistrict(it.destinationAddress, it.destinationDistrict) ? ` · ${withDistrict(it.destinationAddress, it.destinationDistrict)}` : ""}`
    : it.destination;

  const shipment: ShipmentDraft = {
    code,
    country: market.code,
    currency: market.currency,
    origin: it.origin,
    originCompany: it.originCompany,
    originAddress: it.originAddress,
    originDistrict: it.originDistrict,
    destination: it.destination,
    destinationCompany: it.destinationCompany,
    destinationAddress: it.destinationAddress,
    destinationDistrict: it.destinationDistrict,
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
    status: "programada",
    pickupAt: pickup,
    deliveryAt: hasDelivery ? delivery : mins(pickup, 60),
  };

  const pickupSteps: StepDraft[] = [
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
      title: "Despacho hacia el punto de servicio",
      detail: `Traslado en vacío (~${p.approachKm} km) y confirmación de ventana de carga`,
      location: originLocation,
      startsAt: mins(pickup, -45),
      durationMin: 40,
      icon: "truck",
    },
    {
      orderIndex: 3,
      title: "Recolección y verificación de carga",
      detail: `${it.items.length > 1 ? describeItems(it.items) : `${it.quantity} ${it.unit} · ${it.cargoLabel}`} · carta porte y check-list de seguridad`,
      location: originLocation,
      startsAt: pickup,
      durationMin: 45,
      icon: "box",
    },
  ];

  const deliverySteps: StepDraft[] = [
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

  const closeStep: StepDraft = {
    orderIndex: 4,
    title: "Cierre de la recolección",
    detail: "Evidencia fotográfica, firma del remitente y confirmación en la agenda",
    location: originLocation,
    startsAt: mins(pickup, 45),
    durationMin: 15,
    icon: "check",
  };

  const steps: StepDraft[] = hasDelivery ? [...pickupSteps, ...deliverySteps] : [...pickupSteps, closeStep];

  return { shipment, steps };
}
