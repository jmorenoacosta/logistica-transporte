import { getCitiesForCountry, isCountryCode } from "@/lib/planner";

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
