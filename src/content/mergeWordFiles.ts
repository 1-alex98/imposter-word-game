import type { WordEntry } from './types';
import { isWordList } from './types';

/**
 * Merge per-topic word files into one list.
 *
 * Files are concatenated in sorted path order — never in glob/insertion order —
 * so every device builds exactly the same list. The per-round word is picked by
 * index into this list, so a different order would desync players.
 */
export function mergeWordFiles(files: Record<string, unknown>, label: string): WordEntry[] {
  const paths = Object.keys(files).sort();
  if (paths.length === 0) throw new Error(`No word files for ${label}`);
  const out: WordEntry[] = [];
  for (const p of paths) {
    const raw = files[p];
    if (!isWordList(raw)) throw new Error(`Invalid word list: ${p}`);
    out.push(...raw);
  }
  return out;
}
