import { es, type Dict } from './es';

export type Locale = 'es' | 'en';

const dictionaries: Record<Locale, Dict> = {
  es,
  // English falls back to Spanish until a full `en` table is authored.
  en: es,
};

let currentLocale: Locale = 'es';

export function setLocale(locale: Locale): void {
  currentLocale = locale;
}

export function getLocale(): Locale {
  return currentLocale;
}

/** Access the active dictionary. Kept intentionally simple (no runtime deps). */
export function t(): Dict {
  return dictionaries[currentLocale];
}

export { es };
export type { Dict };
