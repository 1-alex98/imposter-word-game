// Per-game progress that must survive the browser dropping the tab (story 6.1).
//
// Keyed by the game's seed: a different game (new QR code) has a different
// seed and therefore starts fresh, while re-opening the *same* game — reload,
// new tab, re-scanning its QR code — restores name and round.
import { keysWithPrefix, readJson, removeKey, writeJson } from './safeStorage';

export interface GameProgress {
  name: string | null;
  round: number;
  roundStartedAt: number;
  updatedAt: number;
}

export const PROGRESS_PREFIX = 'imposter:game:';
export const PROGRESS_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

function key(seed: number): string {
  return `${PROGRESS_PREFIX}${seed >>> 0}`;
}

function isPositiveInt(x: unknown): x is number {
  return typeof x === 'number' && Number.isInteger(x) && x > 0;
}

function parse(raw: unknown): GameProgress | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const p = raw as Record<string, unknown>;
  if (p.name !== null && typeof p.name !== 'string') return null;
  if (!isPositiveInt(p.round) || !isPositiveInt(p.roundStartedAt) || !isPositiveInt(p.updatedAt)) {
    return null;
  }
  return {
    name: p.name,
    round: p.round,
    roundStartedAt: p.roundStartedAt,
    updatedAt: p.updatedAt,
  };
}

export function loadProgress(seed: number): GameProgress | null {
  return parse(readJson(key(seed)));
}

export function saveProgress(seed: number, progress: GameProgress): void {
  writeJson(key(seed), progress);
}

export function clearProgress(seed: number): void {
  removeKey(key(seed));
}

/** Drop progress of games not touched for PROGRESS_MAX_AGE_MS (and garbage). */
export function pruneProgress(now: number): void {
  for (const k of keysWithPrefix(PROGRESS_PREFIX)) {
    const p = parse(readJson(k));
    if (!p || now - p.updatedAt > PROGRESS_MAX_AGE_MS) removeKey(k);
  }
}

/**
 * Round to resume at: the stored round if this device has one, else the URL's
 * `?r`, else 1.
 *
 * Storage is the source of truth because the URL can be stale: the original
 * QR link has no `?r`, and a tab the browser restores in the background still
 * carries whatever round it had when another tab of the same game moved on
 * (forwards *or* back via the round picker). The URL only matters where there
 * is no stored progress — another device, or blocked storage.
 */
export function resolveRound(urlRound: number | null, storedRound: number | null): number {
  if (isPositiveInt(storedRound)) return storedRound;
  if (isPositiveInt(urlRound)) return urlRound;
  return 1;
}
