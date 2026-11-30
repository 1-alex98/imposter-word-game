// localStorage access that never throws.
//
// Safari with "Block all cookies", some private modes and full quotas make
// even *reading* `window.localStorage` throw a SecurityError. The game must
// keep working (URL-only) in that case, so every access goes through here.

function store(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

export function readJson(key: string): unknown {
  try {
    const raw = store()?.getItem(key);
    return raw == null ? null : (JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    store()?.setItem(key, JSON.stringify(value));
  } catch {
    /* blocked / quota — best effort only */
  }
}

export function removeKey(key: string): void {
  try {
    store()?.removeItem(key);
  } catch {
    /* ignore */
  }
}

export function keysWithPrefix(prefix: string): string[] {
  try {
    const s = store();
    if (!s) return [];
    const out: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k !== null && k.startsWith(prefix)) out.push(k);
    }
    return out;
  } catch {
    return [];
  }
}
