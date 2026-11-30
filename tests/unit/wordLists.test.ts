import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isWordEntry, type WordEntry } from '../../src/content/types';
import { mergeWordFiles } from '../../src/content/mergeWordFiles';
import { seedWords } from '../../src/content/seedWords';

// Story 6.4 — topic-split word lists.
const ROOT = join(__dirname, '../../src/content/words');
const LANGS = ['en', 'de'] as const;
const MAX_PER_FILE = 200;
const MIN_EASY = 500;
const MIN_MEDIUM = 300;

function readLang(lang: string): { file: string; entries: WordEntry[] }[] {
  return readdirSync(join(ROOT, lang))
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((file) => ({
      file,
      entries: JSON.parse(readFileSync(join(ROOT, lang, file), 'utf-8')) as WordEntry[],
    }));
}

describe.each(LANGS)('word lists: %s', (lang) => {
  const files = readLang(lang);

  it('ships the same topic files as the other language', () => {
    const other = lang === 'en' ? 'de' : 'en';
    expect(files.map((f) => f.file)).toEqual(readLang(other).map((f) => f.file));
  });

  it.each(files.map((f) => [f.file, f.entries] as const))(
    '%s: valid schema and at most 200 entries',
    (_file, entries) => {
      expect(entries.length).toBeGreaterThan(0);
      expect(entries.length).toBeLessThanOrEqual(MAX_PER_FILE);
      for (const e of entries) expect(isWordEntry(e), JSON.stringify(e)).toBe(true);
    },
  );

  it('has no duplicate words across files (case-insensitive)', () => {
    const where = new Map<string, string>();
    const dupes: string[] = [];
    for (const { file, entries } of files) {
      for (const e of entries) {
        const key = e.word.trim().toLocaleLowerCase();
        const prev = where.get(key);
        if (prev) dupes.push(`${e.word} (${prev} + ${file})`);
        else where.set(key, file);
      }
    }
    expect(dupes).toEqual([]);
  });

  it(`has at least ${MIN_EASY} easy and ${MIN_MEDIUM} medium words`, () => {
    const all = files.flatMap((f) => f.entries);
    expect(all.filter((e) => e.difficulty === 'easy').length).toBeGreaterThanOrEqual(MIN_EASY);
    expect(all.filter((e) => e.difficulty === 'medium').length).toBeGreaterThanOrEqual(MIN_MEDIUM);
  });

  it('merged list = files concatenated in sorted file-name order', () => {
    expect(seedWords[lang]).toEqual(files.flatMap((f) => f.entries));
  });
});

describe('mergeWordFiles', () => {
  const a = [{ word: 'A', hint: 'x', difficulty: 'easy' }];
  const b = [{ word: 'B', hint: 'x', difficulty: 'medium' }];

  it('orders by path, independent of insertion order', () => {
    const one = mergeWordFiles({ './w/b.json': b, './w/a.json': a }, 't');
    const two = mergeWordFiles({ './w/a.json': a, './w/b.json': b }, 't');
    expect(one.map((e) => e.word)).toEqual(['A', 'B']);
    expect(two).toEqual(one);
  });

  it('rejects invalid files and empty input', () => {
    expect(() => mergeWordFiles({ './x.json': [{ word: 'A' }] }, 't')).toThrow();
    expect(() => mergeWordFiles({}, 't')).toThrow();
  });
});
