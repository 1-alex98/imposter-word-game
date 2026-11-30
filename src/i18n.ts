import { createI18n } from 'vue-i18n';
import en from './locales/en.json';
import de from './locales/de.json';

export type Locale = 'en' | 'de';

const LOCALE_STORAGE_KEY = 'imposter:locale';

export function resolveDefaultLocale(navLang: string | undefined): Locale {
  if (!navLang) return 'en';
  const lower = navLang.toLowerCase();
  if (lower.startsWith('de')) return 'de';
  if (lower.startsWith('en')) return 'en';
  return 'en';
}

function initialLocale(): Locale {
  if (typeof window !== 'undefined') {
    // Reading sessionStorage throws when the browser blocks site data
    // (e.g. Safari "Block all cookies") — that must not kill the app at boot.
    let stored: string | null = null;
    try {
      stored = window.sessionStorage?.getItem(LOCALE_STORAGE_KEY) ?? null;
    } catch {
      /* storage blocked */
    }
    if (stored === 'de' || stored === 'en') return stored;
    return resolveDefaultLocale(window.navigator?.language);
  }
  return 'en';
}

export const i18n = createI18n({
  legacy: false,
  locale: initialLocale(),
  fallbackLocale: 'en',
  missingWarn: import.meta.env?.DEV ?? false,
  fallbackWarn: false,
  silentTranslationWarn: !(import.meta.env?.DEV ?? false),
  messages: { en, de },
});

/** True once a locale was chosen in this browser session. */
export function hasSessionLocale(): boolean {
  try {
    const v = window.sessionStorage?.getItem(LOCALE_STORAGE_KEY);
    return v === 'de' || v === 'en';
  } catch {
    return false;
  }
}

export function setLocale(locale: Locale): void {
  i18n.global.locale.value = locale;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage?.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      /* storage blocked */
    }
  }
}
