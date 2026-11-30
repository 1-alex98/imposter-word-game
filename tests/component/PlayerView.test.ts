import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';

vi.mock('../../src/content/loadWords', async () => {
  const { seedWords } = await import('../../src/content/seedWords');
  return { loadWords: (lang: 'en' | 'de') => Promise.resolve(seedWords[lang]) };
});
import { createRouter, createMemoryHistory } from 'vue-router';
import PlayerView from '../../src/views/PlayerView.vue';
import { encodeState } from '../../src/core/state';
import { useGameSession } from '../../src/composables/useGameSession';

function makeRouter(initialPath: string) {
  return createRouter({
    history: createMemoryHistory(initialPath),
    routes: [
      { path: '/', name: 'host', component: { template: '<div>host</div>' } },
      { path: '/play', name: 'play', component: PlayerView },
    ],
  });
}

function setLocationSearch(query: string): void {
  const url = new URL(window.location.href);
  url.search = query;
  window.history.replaceState({}, '', url.toString());
}

const TEST_NAMES = ['Anna', 'Björn', 'Carl', 'Dora', 'Eve'];

function urlPayload(seed = 12345) {
  return encodeState({
    version: 'test-version',
    names: TEST_NAMES,
    lang: 'en',
    difficulty: 'medium',
    hintsEnabled: true,
    seed,
  });
}

async function mountWithPayload(payload: string) {
  setLocationSearch(`?g=${payload}`);
  useGameSession().reload();
  const router = makeRouter('/play');
  const wrapper = mount(PlayerView, { global: { plugins: [router] } });
  await router.isReady();
  await flushPromises();
  return wrapper;
}

// reveal-imposter is gated behind a "are you sure?" dialog when the round is
// less than 60s old. Most tests don't care about the gate — fast-forward past it.
async function skipRevealGate() {
  vi.setSystemTime(Date.now() + 61_000);
  await flushPromises();
}

describe('PlayerView', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    setLocationSearch('');
    useGameSession().reload();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders the host names for selection', async () => {
    const wrapper = await mountWithPayload(urlPayload());
    for (let i = 0; i < TEST_NAMES.length; i++) {
      expect(wrapper.find(`[data-test="pick-name-${i}"]`).text()).toBe(TEST_NAMES[i]);
    }
  });

  it('tapping a name stores it and shows pre-reveal stage', async () => {
    const wrapper = await mountWithPayload(urlPayload());
    await wrapper.find('[data-test="pick-name-0"]').trigger('click');
    expect(wrapper.find('[data-test="stage-pre-reveal"]').exists()).toBe(true);
    // localStorage progress (per seed) — survives tab loss (story 6.1)
    expect(JSON.parse(window.localStorage.getItem('imposter:game:12345') ?? '{}').name).toBe('Anna');
  });

  it('show -> auto-hide after 8 seconds returns to play stage', async () => {
    const wrapper = await mountWithPayload(urlPayload());
    await wrapper.find('[data-test="pick-name-0"]').trigger('click');
    await wrapper.find('[data-test="show-role"]').trigger('click');
    expect(wrapper.find('[data-test="stage-reveal"]').exists()).toBe(true);

    vi.advanceTimersByTime(4000);
    await flushPromises();
    expect(wrapper.find('[data-test="stage-reveal"]').exists()).toBe(true);

    vi.advanceTimersByTime(4000);
    await flushPromises();
    expect(wrapper.find('[data-test="stage-reveal"]').exists()).toBe(false);
    expect(wrapper.find('[data-test="stage-play"]').exists()).toBe(true);
  });

  it('manual hide returns to play immediately', async () => {
    const wrapper = await mountWithPayload(urlPayload());
    await wrapper.find('[data-test="pick-name-0"]').trigger('click');
    await wrapper.find('[data-test="show-role"]').trigger('click');
    await wrapper.find('[data-test="hide-role"]').trigger('click');
    expect(wrapper.find('[data-test="stage-play"]').exists()).toBe(true);
  });

  it('reveal-imposter is gated until role has been viewed', async () => {
    const wrapper = await mountWithPayload(urlPayload());
    await wrapper.find('[data-test="pick-name-0"]').trigger('click');
    // play stage cannot be reached before show; jump there via hide
    await wrapper.find('[data-test="show-role"]').trigger('click');
    await wrapper.find('[data-test="hide-role"]').trigger('click');
    expect(wrapper.find('[data-test="reveal-imposter"]').exists()).toBe(true);
  });

  it('tap reveal -> shows the imposter name', async () => {
    const wrapper = await mountWithPayload(urlPayload());
    await wrapper.find('[data-test="pick-name-0"]').trigger('click');
    await wrapper.find('[data-test="show-role"]').trigger('click');
    await wrapper.find('[data-test="hide-role"]').trigger('click');
    await skipRevealGate();
    await wrapper.find('[data-test="reveal-imposter"]').trigger('click');
    const text = wrapper.find('[data-test="imposter-name"]').text();
    expect(TEST_NAMES.some((n) => text.includes(n))).toBe(true);
  });

  it('reveal within 60s of round start opens a confirmation dialog', async () => {
    const wrapper = await mountWithPayload(urlPayload());
    await wrapper.find('[data-test="pick-name-0"]').trigger('click');
    await wrapper.find('[data-test="show-role"]').trigger('click');
    await wrapper.find('[data-test="hide-role"]').trigger('click');
    await wrapper.find('[data-test="reveal-imposter"]').trigger('click');
    await flushPromises();
    // v-dialog teleports to document.body, so query there.
    expect(document.body.querySelector('[data-test="reveal-confirm-dialog"]')).not.toBeNull();
    expect(wrapper.find('[data-test="stage-imposter"]').exists()).toBe(false);

    // Confirm proceeds.
    const yes = document.body.querySelector<HTMLElement>('[data-test="reveal-confirm-yes"]');
    yes?.click();
    await flushPromises();
    expect(wrapper.find('[data-test="stage-imposter"]').exists()).toBe(true);
  });

  it('reveal after 60s skips the confirmation dialog', async () => {
    const wrapper = await mountWithPayload(urlPayload());
    await wrapper.find('[data-test="pick-name-0"]').trigger('click');
    await wrapper.find('[data-test="show-role"]').trigger('click');
    await wrapper.find('[data-test="hide-role"]').trigger('click');
    await skipRevealGate();
    await wrapper.find('[data-test="reveal-imposter"]').trigger('click');
    await flushPromises();
    expect(document.body.querySelector('[data-test="reveal-confirm-dialog"]')).toBeNull();
    expect(wrapper.find('[data-test="stage-imposter"]').exists()).toBe(true);
  });

  it('next round increments and re-enters pre-reveal', async () => {
    const wrapper = await mountWithPayload(urlPayload());
    await wrapper.find('[data-test="pick-name-0"]').trigger('click');
    await wrapper.find('[data-test="show-role"]').trigger('click');
    await wrapper.find('[data-test="hide-role"]').trigger('click');
    await skipRevealGate();
    await wrapper.find('[data-test="reveal-imposter"]').trigger('click');
    await wrapper.find('[data-test="next-round"]').trigger('click');
    expect(wrapper.find('[data-test="stage-pre-reveal"]').exists()).toBe(true);
    // round is mirrored into the URL and persisted per game (story 6.1)
    expect(new URLSearchParams(window.location.search).get('r')).toBe('2');
    expect(JSON.parse(window.localStorage.getItem('imposter:game:12345') ?? '{}').round).toBe(2);
  });

  it('restores the round from the URL on reload (phone-lock recovery)', async () => {
    // Simulate reopening a tab whose URL already advanced to round 3, with
    // empty sessionStorage (as after the OS evicts a backgrounded tab).
    const payload = urlPayload();
    setLocationSearch(`?g=${payload}&r=3`);
    window.sessionStorage.clear();
    window.localStorage.clear();
    const session = useGameSession();
    session.reload();
    await flushPromises();
    expect(session.round.value).toBe(3);
  });

  it('two simulated devices agree on the imposter at round 2', async () => {
    const payload = urlPayload(42);
    const wrapperA = await mountWithPayload(payload);
    await wrapperA.find('[data-test="pick-name-0"]').trigger('click');
    await wrapperA.find('[data-test="show-role"]').trigger('click');
    await wrapperA.find('[data-test="hide-role"]').trigger('click');
    await skipRevealGate();
    await wrapperA.find('[data-test="reveal-imposter"]').trigger('click');
    await wrapperA.find('[data-test="next-round"]').trigger('click');
    await wrapperA.find('[data-test="show-role"]').trigger('click');
    await wrapperA.find('[data-test="hide-role"]').trigger('click');
    await skipRevealGate();
    await wrapperA.find('[data-test="reveal-imposter"]').trigger('click');
    const nameA = wrapperA.find('[data-test="imposter-name"]').text();

    // Simulated "device B": fresh storage, pick a different player.
    window.sessionStorage.clear();
    window.localStorage.clear();
    useGameSession().reload();
    const wrapperB = await mountWithPayload(payload);
    await wrapperB.find('[data-test="pick-name-1"]').trigger('click');
    // advance to round 2 explicitly
    useGameSession().setRound(2);
    await flushPromises();
    await wrapperB.find('[data-test="show-role"]').trigger('click');
    await wrapperB.find('[data-test="hide-role"]').trigger('click');
    await skipRevealGate();
    await wrapperB.find('[data-test="reveal-imposter"]').trigger('click');
    const nameB = wrapperB.find('[data-test="imposter-name"]').text();

    expect(nameA).toBe(nameB);
  });

  it('change my name clears storage and returns to picker', async () => {
    const wrapper = await mountWithPayload(urlPayload());
    await wrapper.find('[data-test="pick-name-0"]').trigger('click');
    await wrapper.find('[data-test="change-name"]').trigger('click');
    expect(wrapper.find('[data-test="pick-name-0"]').exists()).toBe(true);
    const stored = JSON.parse(window.localStorage.getItem('imposter:game:12345') ?? '{}');
    expect(stored.name).toBeNull();
  });

  // Story 6.1 / 6.2 — progress survives the browser dropping the tab.
  it('re-opening the original link (no ?r) restores name and round', async () => {
    // Mounting with an already-chosen name renders in-game while vue-router's
    // initial navigation is still pending; under fake timers that never settles.
    vi.useRealTimers();
    const payload = urlPayload();
    const wrapper = await mountWithPayload(payload);
    await wrapper.find('[data-test="pick-name-2"]').trigger('click');
    useGameSession().setRound(3);
    await flushPromises();
    wrapper.unmount();

    // New tab / re-scanned QR: original URL, empty sessionStorage.
    window.sessionStorage.clear();
    const again = await mountWithPayload(payload);
    const session = useGameSession();
    expect(session.chosenName.value).toBe(TEST_NAMES[2]);
    expect(session.round.value).toBe(3);
    expect(again.find('[data-test="pick-name-0"]').exists()).toBe(false);
    expect(again.find('[data-test="stage-pre-reveal"]').exists()).toBe(true);
    expect(new URLSearchParams(window.location.search).get('r')).toBe('3');
  });

  it('a different game (other seed) starts fresh', async () => {
    const wrapper = await mountWithPayload(urlPayload(111));
    await wrapper.find('[data-test="pick-name-0"]').trigger('click');
    useGameSession().setRound(4);
    await flushPromises();
    wrapper.unmount();

    const other = await mountWithPayload(urlPayload(222));
    expect(useGameSession().chosenName.value).toBeNull();
    expect(useGameSession().round.value).toBe(1);
    expect(other.find('[data-test="pick-name-0"]').exists()).toBe(true);
  });

  it('new game clears the stored progress of that game', async () => {
    const wrapper = await mountWithPayload(urlPayload());
    await wrapper.find('[data-test="pick-name-0"]').trigger('click');
    expect(window.localStorage.getItem('imposter:game:12345')).not.toBeNull();
    useGameSession().clearSession();
    expect(window.localStorage.getItem('imposter:game:12345')).toBeNull();
  });

  it('going back a round sticks across a reload, even with a stale ?r', async () => {
    const payload = urlPayload();
    const wrapper = await mountWithPayload(payload);
    await wrapper.find('[data-test="pick-name-0"]').trigger('click');
    const session = useGameSession();
    session.setRound(4);
    session.setRound(3); // round picker: back one
    await flushPromises();
    wrapper.unmount();

    // A tab restored with an older URL that still says r=4.
    setLocationSearch(`?g=${payload}&r=4`);
    session.reload();
    expect(session.round.value).toBe(3);
  });

  it('adopts newer progress written by another tab, in either direction', async () => {
    const wrapper = await mountWithPayload(urlPayload());
    await wrapper.find('[data-test="pick-name-0"]').trigger('click');
    const session = useGameSession();
    session.setRound(4);
    const mine = JSON.parse(window.localStorage.getItem('imposter:game:12345') ?? '{}');

    // Another tab went back to round 3 afterwards.
    window.localStorage.setItem(
      'imposter:game:12345',
      JSON.stringify({ ...mine, round: 3, updatedAt: mine.updatedAt + 10 }),
    );
    session.syncFromStorage();
    expect(session.round.value).toBe(3);
    expect(new URLSearchParams(window.location.search).get('r')).toBe('3');

    // Older data than what this tab knows is ignored.
    window.localStorage.setItem(
      'imposter:game:12345',
      JSON.stringify({ ...mine, round: 9, updatedAt: mine.updatedAt - 10 }),
    );
    session.syncFromStorage();
    expect(session.round.value).toBe(3);
  });

  it('ignores a stored round start in the future', async () => {
    const payload = urlPayload();
    window.localStorage.setItem(
      'imposter:game:12345',
      JSON.stringify({ name: 'Anna', round: 2, roundStartedAt: Date.now() + 3_600_000, updatedAt: Date.now() }),
    );
    setLocationSearch(`?g=${payload}`);
    const session = useGameSession();
    session.reload();
    expect(session.roundStartedAt.value).toBeLessThanOrEqual(Date.now());
  });

  it('keeps working when localStorage throws (blocked site data)', async () => {
    const spy = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    });
    try {
      const payload = urlPayload();
      setLocationSearch(`?g=${payload}&r=2`);
      const session = useGameSession();
      expect(() => session.reload()).not.toThrow();
      expect(session.round.value).toBe(2);
      const wrapper = await mountWithPayload(payload);
      await wrapper.find('[data-test="pick-name-0"]').trigger('click');
      expect(wrapper.find('[data-test="stage-pre-reveal"]').exists()).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });

  it('new game remembers this game as the last setup (story 6.3)', async () => {
    const wrapper = await mountWithPayload(urlPayload());
    await wrapper.find('[data-test="pick-overflow-menu"]').trigger('click');
    await flushPromises();
    const item = document.body.querySelector<HTMLElement>('[data-test="pick-new-game"]');
    item?.click();
    await flushPromises();
    const saved = JSON.parse(window.localStorage.getItem('imposter:lastSetup') ?? '{}');
    expect(saved).toEqual({
      names: TEST_NAMES,
      lang: 'en',
      difficulty: 'medium',
      hintsEnabled: true,
    });
  });
});
