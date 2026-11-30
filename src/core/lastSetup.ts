// The previous game's setup, used to pre-fill host setup (story 6.3) so only
// leavers / joiners need editing for the next game.
import type { Difficulty, GameState } from './state';
import { MAX_PLAYERS } from './host';
import { readJson, writeJson } from './safeStorage';

export interface LastSetup {
  names: string[];
  lang: 'en' | 'de';
  difficulty: Difficulty;
  hintsEnabled: boolean;
}

export const LAST_SETUP_KEY = 'imposter:lastSetup';

export function saveLastSetup(setup: LastSetup): void {
  writeJson(LAST_SETUP_KEY, setup);
}

export function saveLastSetupFromState(state: GameState): void {
  saveLastSetup({
    names: [...state.names],
    lang: state.lang,
    difficulty: state.difficulty,
    hintsEnabled: state.hintsEnabled,
  });
}

export function loadLastSetup(): LastSetup | null {
  const raw = readJson(LAST_SETUP_KEY);
  if (typeof raw !== 'object' || raw === null) return null;
  const p = raw as Record<string, unknown>;
  if (
    !Array.isArray(p.names) ||
    p.names.length === 0 ||
    p.names.length > MAX_PLAYERS ||
    !p.names.every((n) => typeof n === 'string')
  ) {
    return null;
  }
  if (p.lang !== 'en' && p.lang !== 'de') return null;
  if (p.difficulty !== 'easy' && p.difficulty !== 'medium') return null;
  if (typeof p.hintsEnabled !== 'boolean') return null;
  // Trim, drop empties and case-insensitive duplicates — the stored roster may
  // come from a hand-crafted game URL via "New game".
  const seen = new Set<string>();
  const names: string[] = [];
  for (const raw of p.names as string[]) {
    const n = raw.trim();
    const key = n.toLocaleLowerCase();
    if (n.length === 0 || seen.has(key)) continue;
    seen.add(key);
    names.push(n);
  }
  if (names.length === 0) return null;
  return {
    names,
    lang: p.lang,
    difficulty: p.difficulty,
    hintsEnabled: p.hintsEnabled,
  };
}
