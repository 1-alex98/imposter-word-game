import { computed, ref } from 'vue';
import { decodeState, type GameState, StateDecodeError } from '@/core/state';
import {
  clearProgress,
  loadProgress,
  pruneProgress,
  resolveRound,
  saveProgress,
} from '@/core/progress';

const URL_PARAM = 'g';
const ROUND_PARAM = 'r';

const state = ref<GameState | null>(null);
const decodeError = ref<Error | null>(null);
const chosenName = ref<string | null>(null);
const round = ref<number>(1);
const roleViewedThisSession = ref<boolean>(false);
const roundStartedAt = ref<number>(Date.now());

// The round is mirrored into the URL (?r=N) so the tab's own URL and any link
// shared from it carry it. We write it via history.replaceState (preserving
// vue-router's history.state) to avoid spamming the back-button history.
function writeRoundToUrl(n: number): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get(ROUND_PARAM) === String(n)) return;
    url.searchParams.set(ROUND_PARAM, String(n));
    window.history.replaceState(window.history.state, '', url.toString());
  } catch {
    /* URL is a mirror only — progress storage remains the source of truth */
  }
}

// Name + round are persisted per game (seed) in localStorage so they survive
// the browser dropping the tab, a new tab, or re-scanning the QR code
// (story 6.1). The URL alone can't do that: the original link has no ?r and
// sessionStorage is per tab.
function persist(): void {
  if (!state.value) return;
  saveProgress(state.value.seed, {
    name: chosenName.value,
    round: round.value,
    roundStartedAt: roundStartedAt.value,
    updatedAt: Date.now(),
  });
}

function parseRoundParam(params: URLSearchParams): number | null {
  const raw = params.get(ROUND_PARAM);
  const parsed = raw ? parseInt(raw, 10) : NaN;
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function loadFromUrl(): void {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(window.location.search);
  const payload = params.get(URL_PARAM);
  if (!payload) {
    state.value = null;
    chosenName.value = null;
    round.value = 1;
    return;
  }
  try {
    const decoded = decodeState(payload);
    const now = Date.now();
    pruneProgress(now);
    const stored = loadProgress(decoded.seed);
    state.value = decoded;
    decodeError.value = null;
    chosenName.value =
      stored?.name && decoded.names.includes(stored.name) ? stored.name : null;
    round.value = resolveRound(parseRoundParam(params), stored?.round ?? null);
    roundStartedAt.value =
      stored && stored.round === round.value ? stored.roundStartedAt : now;
    roleViewedThisSession.value = false;
    writeRoundToUrl(round.value);
    persist();
  } catch (e) {
    if (e instanceof StateDecodeError) {
      decodeError.value = e;
      state.value = null;
    } else {
      throw e;
    }
  }
}

// A backgrounded tab can be stale: the same game may have advanced in another
// tab (e.g. the player re-opened the link). Catch up when we become visible.
function syncFromStorage(): void {
  if (!state.value) return;
  const stored = loadProgress(state.value.seed);
  if (!stored) return;
  if (stored.round > round.value) {
    round.value = stored.round;
    roundStartedAt.value = stored.roundStartedAt;
    roleViewedThisSession.value = false;
    writeRoundToUrl(round.value);
  }
  if (!chosenName.value && stored.name && state.value.names.includes(stored.name)) {
    chosenName.value = stored.name;
  }
}

if (typeof window !== 'undefined') {
  loadFromUrl();
  window.addEventListener('popstate', () => {
    loadFromUrl();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncFromStorage();
  });
}

function setChosenName(name: string): void {
  if (!state.value) return;
  chosenName.value = name;
  persist();
}

function clearChosenName(): void {
  if (!state.value) return;
  chosenName.value = null;
  roleViewedThisSession.value = false;
  persist();
}

function setRound(n: number): void {
  if (!state.value) return;
  round.value = n;
  roundStartedAt.value = Date.now();
  roleViewedThisSession.value = false;
  writeRoundToUrl(n);
  persist();
}

function advanceRound(): void {
  setRound(round.value + 1);
}

function markRoleViewed(): void {
  roleViewedThisSession.value = true;
}

function clearSession(): void {
  if (!state.value) return;
  clearProgress(state.value.seed);
  // The round lives in the URL too; navigating away from /play (new game) drops it.
  state.value = null;
  chosenName.value = null;
  round.value = 1;
  roleViewedThisSession.value = false;
}

const playerIndex = computed(() => {
  if (!state.value || !chosenName.value) return -1;
  return state.value.names.indexOf(chosenName.value);
});

export function useGameSession() {
  return {
    state,
    decodeError,
    chosenName,
    playerIndex,
    round,
    roundStartedAt,
    roleViewedThisSession,
    setChosenName,
    clearChosenName,
    setRound,
    advanceRound,
    markRoleViewed,
    clearSession,
    reload: loadFromUrl,
    syncFromStorage,
    URL_PARAM,
  };
}
