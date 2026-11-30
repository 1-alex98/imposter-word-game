import { describe, it, expect } from 'vitest';
import { resolveDefaultLocale } from '../../src/i18n';

describe('resolveDefaultLocale', () => {
  it.each([
    ['de', 'de'],
    ['de-DE', 'de'],
    ['de-AT', 'de'],
    ['en', 'en'],
    ['en-US', 'en'],
    ['fr', 'en'],
    [undefined, 'en'],
  ])('maps %s -> %s', (input, expected) => {
    expect(resolveDefaultLocale(input as string | undefined)).toBe(expected);
  });
});

describe('i18n with blocked storage (story 6.2)', () => {
  it('boots and switches locale when sessionStorage throws', async () => {
    const { vi } = await import('vitest');
    const spy = vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    });
    try {
      vi.resetModules();
      const mod = await import('../../src/i18n');
      expect(() => mod.setLocale('de')).not.toThrow();
      expect(mod.i18n.global.locale.value).toBe('de');
    } finally {
      spy.mockRestore();
    }
  });
});
