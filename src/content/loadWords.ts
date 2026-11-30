import type { WordEntry } from './types';

export async function loadWords(lang: 'en' | 'de'): Promise<WordEntry[]> {
  const mod = lang === 'en' ? await import('./words.en') : await import('./words.de');
  return mod.default;
}
