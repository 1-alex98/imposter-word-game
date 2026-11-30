import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createRouter, createMemoryHistory } from 'vue-router';
import HostSetup from '../../src/views/HostSetup.vue';
import { decodeState } from '../../src/core/state';
import { i18n } from '../../src/i18n';

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'host', component: HostSetup },
      { path: '/play', name: 'play', component: { template: '<div>play</div>' } },
      { path: '/impressum', name: 'impressum', component: { template: '<div>impressum</div>' } },
      { path: '/datenschutz', name: 'datenschutz', component: { template: '<div>datenschutz</div>' } },
    ],
  });
}

async function fillFourNames(wrapper: ReturnType<typeof mount>) {
  for (let i = 0; i < 4; i++) {
    await wrapper.find(`[data-test="name-input-${i}"] input`).setValue(`Player${i}`);
  }
}

function findControl(wrapper: ReturnType<typeof mount>, testId: string) {
  return wrapper.findComponent<{ $emit: (event: string, value: unknown) => void }>(
    `[data-test="${testId}"]`,
  );
}

describe('HostSetup', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    i18n.global.locale.value = 'en';
  });

  it('shows no validation errors before the first Generate attempt', async () => {
    const router = makeRouter();
    const wrapper = mount(HostSetup, { global: { plugins: [router] } });
    await flushPromises();
    expect(wrapper.find('[data-test="form-error"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain('Names must be unique');
    expect(wrapper.text()).not.toContain("can't be empty");
  });

  it('clicking Generate with invalid form surfaces inline errors and does not navigate', async () => {
    const router = makeRouter();
    const wrapper = mount(HostSetup, { global: { plugins: [router] } });
    await wrapper.find('[data-test="name-input-0"] input').setValue('Anna');
    await wrapper.find('[data-test="name-input-1"] input').setValue('anna');
    await wrapper.find('[data-test="name-input-2"] input').setValue('Carl');
    await wrapper.find('[data-test="name-input-3"] input').setValue('Dora');
    await flushPromises();
    // No red yet — even with a duplicate typed in.
    expect(wrapper.text()).not.toContain('Names must be unique');

    const pushSpy = vi.spyOn(router, 'push');
    await wrapper.find('[data-test="generate"]').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Names must be unique');
    expect(pushSpy).not.toHaveBeenCalled();
  });

  it('clicking generate triggers router navigation with encoded payload', async () => {
    const router = makeRouter();
    const wrapper = mount(HostSetup, { global: { plugins: [router] } });
    for (let i = 0; i < 4; i++) {
      await wrapper.find(`[data-test="name-input-${i}"] input`).setValue(`Player${i}`);
    }
    const pushSpy = vi.spyOn(router, 'push');
    await wrapper.find('[data-test="generate"]').trigger('click');
    expect(pushSpy).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'play', query: expect.objectContaining({ g: expect.any(String) }) }),
    );
  });

  it('exposes language, difficulty, hints controls', async () => {
    const router = makeRouter();
    const wrapper = mount(HostSetup, { global: { plugins: [router] } });
    await flushPromises();
    expect(wrapper.find('[data-test="lang-select"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="difficulty-select"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="hints-switch"]').exists()).toBe(true);
  });

  it('settings round-trip through the generated URL', async () => {
    const router = makeRouter();
    const wrapper = mount(HostSetup, { global: { plugins: [router] } });
    await fillFourNames(wrapper);

    findControl(wrapper, 'lang-select').vm.$emit('update:modelValue', 'de');
    findControl(wrapper, 'difficulty-select').vm.$emit('update:modelValue', 'easy');
    findControl(wrapper, 'hints-switch').vm.$emit('update:modelValue', false);
    await flushPromises();

    const pushSpy = vi.spyOn(router, 'push');
    await wrapper.find('[data-test="generate"]').trigger('click');

    const payload = pushSpy.mock.calls[0][0] as { query: { g: string } };
    const decoded = decodeState(payload.query.g);
    expect(decoded.lang).toBe('de');
    expect(decoded.difficulty).toBe('easy');
    expect(decoded.hintsEnabled).toBe(false);
  });

  it('changing language updates the i18n locale immediately', async () => {
    const router = makeRouter();
    const wrapper = mount(HostSetup, { global: { plugins: [router] } });
    expect(i18n.global.locale.value).toBe('en');
    findControl(wrapper, 'lang-select').vm.$emit('update:modelValue', 'de');
    await flushPromises();
    expect(i18n.global.locale.value).toBe('de');
  });

  // Story 6.3 — pre-fill from the previous game.
  describe('pre-fill from last game', () => {
    function storeLast(setup: unknown) {
      window.localStorage.setItem('imposter:lastSetup', JSON.stringify(setup));
    }
    function inputValues(wrapper: ReturnType<typeof mount>): string[] {
      return wrapper
        .findAll('[data-test^="name-input-"] input')
        .map((i) => (i.element as HTMLInputElement).value);
    }

    it('starts with 4 empty rows and no clear button when nothing is stored', async () => {
      const wrapper = mount(HostSetup, { global: { plugins: [makeRouter()] } });
      await flushPromises();
      expect(inputValues(wrapper)).toEqual(['', '', '', '']);
      expect(wrapper.find('[data-test="clear-names"]').exists()).toBe(false);
    });

    it('pre-fills names and settings of the last game', async () => {
      storeLast({
        names: ['Anna', 'Björn', 'Carl', 'Dora', 'Eve'],
        lang: 'de',
        difficulty: 'medium',
        hintsEnabled: true,
      });
      const router = makeRouter();
      const wrapper = mount(HostSetup, { global: { plugins: [router] } });
      await flushPromises();
      expect(inputValues(wrapper)).toEqual(['Anna', 'Björn', 'Carl', 'Dora', 'Eve']);
      expect(i18n.global.locale.value).toBe('de');

      // Remove one, add one, generate: payload carries the edited roster + settings.
      await wrapper.find('[data-test="name-remove-1"]').trigger('click');
      await wrapper.find('[data-test="add-player"]').trigger('click');
      await wrapper.find('[data-test="name-input-4"] input').setValue('Finn');
      const pushSpy = vi.spyOn(router, 'push');
      await wrapper.find('[data-test="generate"]').trigger('click');
      await flushPromises();
      const arg = pushSpy.mock.calls[0][0] as { query: { g: string } };
      const decoded = decodeState(arg.query.g);
      expect(decoded.names).toEqual(['Anna', 'Carl', 'Dora', 'Eve', 'Finn']);
      expect(decoded.lang).toBe('de');
      expect(decoded.difficulty).toBe('medium');
      expect(decoded.hintsEnabled).toBe(true);
      // ...and that roster becomes the next "last setup".
      const saved = JSON.parse(window.localStorage.getItem('imposter:lastSetup') ?? '{}');
      expect(saved.names).toEqual(['Anna', 'Carl', 'Dora', 'Eve', 'Finn']);
    });

    it('pads a short stored roster to 4 rows', async () => {
      storeLast({ names: ['Anna', 'Björn'], lang: 'en', difficulty: 'easy', hintsEnabled: false });
      const wrapper = mount(HostSetup, { global: { plugins: [makeRouter()] } });
      await flushPromises();
      expect(inputValues(wrapper)).toEqual(['Anna', 'Björn', '', '']);
    });

    it('clear names resets to 4 empty rows', async () => {
      storeLast({
        names: ['Anna', 'Björn', 'Carl', 'Dora', 'Eve'],
        lang: 'en',
        difficulty: 'easy',
        hintsEnabled: false,
      });
      const wrapper = mount(HostSetup, { global: { plugins: [makeRouter()] } });
      await flushPromises();
      await wrapper.find('[data-test="clear-names"]').trigger('click');
      expect(inputValues(wrapper)).toEqual(['', '', '', '']);
      expect(wrapper.find('[data-test="clear-names"]').exists()).toBe(false);
    });

    it.each([
      [{ names: 'Anna', lang: 'xx' }],
      [{ names: Array.from({ length: 13 }, (_, i) => `P${i}`), lang: 'en', difficulty: 'easy', hintsEnabled: false }],
      [{ names: ['Anna', 5], lang: 'en', difficulty: 'easy', hintsEnabled: false }],
      [{ names: ['Anna'], lang: 'en', difficulty: 'hard', hintsEnabled: false }],
      [{ names: ['Anna'], lang: 'en', difficulty: 'easy', hintsEnabled: 'yes' }],
      [{ names: ['  ', ''], lang: 'en', difficulty: 'easy', hintsEnabled: false }],
    ])('ignores invalid stored data %#', async (bad) => {
      storeLast(bad);
      const wrapper = mount(HostSetup, { global: { plugins: [makeRouter()] } });
      await flushPromises();
      expect(inputValues(wrapper)).toEqual(['', '', '', '']);
    });

    it('trims, drops empty and duplicate stored names', async () => {
      storeLast({
        names: [' Anna ', '', 'anna', 'Björn', 'Carl', 'Dora'],
        lang: 'en',
        difficulty: 'easy',
        hintsEnabled: false,
      });
      const wrapper = mount(HostSetup, { global: { plugins: [makeRouter()] } });
      await flushPromises();
      expect(inputValues(wrapper)).toEqual(['Anna', 'Björn', 'Carl', 'Dora']);
    });

    it('does not override a language already chosen in this session', async () => {
      storeLast({ names: ['Anna'], lang: 'de', difficulty: 'easy', hintsEnabled: false });
      window.sessionStorage.setItem('imposter:locale', 'en');
      i18n.global.locale.value = 'en';
      mount(HostSetup, { global: { plugins: [makeRouter()] } });
      await flushPromises();
      expect(i18n.global.locale.value).toBe('en');
    });

    it('clear button also resets leftover empty rows', async () => {
      const wrapper = mount(HostSetup, { global: { plugins: [makeRouter()] } });
      await flushPromises();
      await wrapper.find('[data-test="add-player"]').trigger('click');
      expect(wrapper.find('[data-test="clear-names"]').exists()).toBe(true);
      await wrapper.find('[data-test="clear-names"]').trigger('click');
      expect(inputValues(wrapper)).toEqual(['', '', '', '']);
    });

    it('works when localStorage is blocked', async () => {
      const spy = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
        throw new DOMException('insecure', 'SecurityError');
      });
      try {
        const wrapper = mount(HostSetup, { global: { plugins: [makeRouter()] } });
        await flushPromises();
        expect(inputValues(wrapper)).toEqual(['', '', '', '']);
        await fillFourNames(wrapper);
        await wrapper.find('[data-test="generate"]').trigger('click');
      } finally {
        spy.mockRestore();
      }
    });
  });
});
