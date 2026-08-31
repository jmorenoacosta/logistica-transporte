import { getCitiesForCountry, isCountryCode, type City } from "@/lib/planner";

/** Normalización estable para encontrar empresas aunque varíen mayúsculas o acentos. */
export function normalizeCompanyName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function resolveCompanyCity(country: string, cityInput: string) {
  if (!isCountryCode(country)) return null;
  const normalized = cityInput
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return (
    getCitiesForCountry(country).find(
      (city) =>
        city.code.toLowerCase() === normalized ||
        city.name
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "") === normalized ||
        city.aliases.some((alias) => alias === normalized),
    ) ?? null
  );
}

/**
 * Deduce la ciudad a partir de un texto libre (dirección o instrucción).
 * Permite registrar una empresa aunque el formulario no traiga el código de
 * ciudad, evitando bloquear el alta dinámica por un dato deducible.
 */
export function inferCityFromText(country: string, text: string): City | null {
  if (!isCountryCode(country) || !text.trim()) return null;

  const haystack = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  for (const city of getCitiesForCountry(country)) {
    for (const alias of [city.name, ...city.aliases]) {
      const needle = alias
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (needle.length < 3) continue;
      if (new RegExp(`(^|[^a-z0-9])${needle}([^a-z0-9]|$)`).test(haystack)) return city;
    }
  }
  return null;
}
