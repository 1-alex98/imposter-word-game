import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  PROGRESS_MAX_AGE_MS,
  clearProgress,
  loadProgress,
  pruneProgress,
  resolveRound,
  saveProgress,
} from '../../src/core/progress';

// Story 6.1 — per-game progress store.
describe('progress store', () => {
  beforeEach(() => window.localStorage.clear());

  const sample = { name: 'Anna', round: 3, roundStartedAt: 1000, updatedAt: 2000 };

  it('round-trips per seed and keeps games apart', () => {
    saveProgress(1, sample);
    saveProgress(2, { ...sample, name: 'Bob', round: 1 });
    expect(loadProgress(1)).toEqual(sample);
    expect(loadProgress(2)?.name).toBe('Bob');
    expect(loadProgress(3)).toBeNull();
  });

  it('clearProgress removes only that game', () => {
    saveProgress(1, sample);
    saveProgress(2, sample);
    clearProgress(1);
    expect(loadProgress(1)).toBeNull();
    expect(loadProgress(2)).not.toBeNull();
  });

  it('ignores malformed stored data', () => {
    window.localStorage.setItem('imposter:game:1', '{not json');
    window.localStorage.setItem('imposter:game:2', JSON.stringify({ name: 5, round: 1 }));
    window.localStorage.setItem('imposter:game:3', JSON.stringify({ ...sample, round: 0 }));
    expect(loadProgress(1)).toBeNull();
    expect(loadProgress(2)).toBeNull();
    expect(loadProgress(3)).toBeNull();
  });

  it('prunes games older than the max age and garbage, keeps fresh ones', () => {
    const now = 10 * PROGRESS_MAX_AGE_MS;
    saveProgress(1, { ...sample, updatedAt: now - PROGRESS_MAX_AGE_MS - 1 });
    saveProgress(2, { ...sample, updatedAt: now - 1000 });
    window.localStorage.setItem('imposter:game:3', 'garbage');
    window.localStorage.setItem('unrelated', 'keep');
    pruneProgress(now);
    expect(loadProgress(1)).toBeNull();
    expect(loadProgress(2)).not.toBeNull();
    expect(window.localStorage.getItem('imposter:game:3')).toBeNull();
    expect(window.localStorage.getItem('unrelated')).toBe('keep');
  });

  it('never throws when storage is blocked', () => {
    const spy = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('insecure', 'SecurityError');
    });
    try {
      expect(() => saveProgress(1, sample)).not.toThrow();
      expect(loadProgress(1)).toBeNull();
      expect(() => clearProgress(1)).not.toThrow();
      expect(() => pruneProgress(Date.now())).not.toThrow();
    } finally {
      spy.mockRestore();
    }
  });
});

describe('resolveRound', () => {
  it('prefers the stored round, falls back to the URL, then 1', () => {
    expect(resolveRound(null, null)).toBe(1);
    expect(resolveRound(4, null)).toBe(4);
    expect(resolveRound(null, 5)).toBe(5);
    expect(resolveRound(7, 5)).toBe(5); // stale tab URL must not win
    expect(resolveRound(2, 5)).toBe(5);
  });

  it('ignores invalid values', () => {
    expect(resolveRound(0, -3)).toBe(1);
    expect(resolveRound(Number.NaN, 2.5)).toBe(1);
    expect(resolveRound(3, 0)).toBe(3);
  });
});
