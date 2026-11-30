// Synchronous access to the merged word lists — used by tests. The app itself
// goes through loadWords() so the lists stay out of the initial bundle.
import en from './words.en';
import de from './words.de';
import type { WordEntry } from './types';

export const seedWords: Record<'en' | 'de', WordEntry[]> = { en, de };
