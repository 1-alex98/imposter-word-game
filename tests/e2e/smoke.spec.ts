import { test, expect } from '@playwright/test';

test('host setup page renders', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('host-setup')).toBeVisible();
});

test('host can generate a link, lands on player view', async ({ page }) => {
  await page.goto('/');
  const names = ['Anna', 'Björn', 'Carl', 'Dora'];
  for (let i = 0; i < names.length; i++) {
    await page.getByTestId(`name-input-${i}`).locator('input').fill(names[i]);
  }
  await page.getByTestId('generate').click();
  await expect(page.getByTestId('player-view')).toBeVisible();
  await expect(page).toHaveURL(/\?g=/);
});

test('copy-link button copies the generated URL', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'clipboard permission only stable on Chromium');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');

  const names = ['Anna', 'Björn', 'Carl', 'Dora'];
  for (let i = 0; i < names.length; i++) {
    await page.getByTestId(`name-input-${i}`).locator('input').fill(names[i]);
  }
  await page.getByTestId('generate').click();
  await expect(page.getByTestId('share-controls')).toBeVisible();

  const url = page.url();
  await page.getByTestId('copy-link').click();
  await expect(page.getByTestId('copy-success')).toBeVisible();
  const fromClipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(fromClipboard).toBe(url);
});

test('language selection round-trips through URL and applies before player view', async ({
  page,
}) => {
  await page.goto('/');

  // Select German via the language picker — Vuetify v-select uses a list overlay.
  await page.getByTestId('lang-select').click();
  await page.getByRole('option', { name: 'Deutsch' }).click();

  const names = ['Anna', 'Björn', 'Carl', 'Dora'];
  for (let i = 0; i < names.length; i++) {
    await page.getByTestId(`name-input-${i}`).locator('input').fill(names[i]);
  }
  await page.getByTestId('generate').click();

  await expect(page.getByTestId('player-view')).toBeVisible();
  // German pick-name label confirms locale is in German on the player flow.
  await expect(page.getByText('Tippe deinen Namen')).toBeVisible();

  // Reload via the URL — locale must still be German.
  const url = page.url();
  await page.context().clearCookies();
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(url);
  await expect(page.getByText('Tippe deinen Namen')).toBeVisible();
});

test('mid-game QR action is round-1 only', async ({ page }) => {
  await page.goto('/');
  const names = ['Anna', 'Björn', 'Carl', 'Dora'];
  for (let i = 0; i < names.length; i++) {
    await page.getByTestId(`name-input-${i}`).locator('input').fill(names[i]);
  }
  await page.getByTestId('generate').click();
  await page.getByTestId('pick-name-0').click();

  // Round 1 — the action is visible.
  await expect(page.getByTestId('show-qr')).toBeVisible();

  // Drive through reveal → next round to reach round 2.
  await page.getByTestId('show-role').click();
  await page.getByTestId('hide-role').click();
  await page.getByTestId('reveal-imposter').click();
  // Within 60s of the round starting, the reveal is gated by a confirmation dialog.
  await page.getByTestId('reveal-confirm-yes').click();
  await page.getByTestId('next-round').click();

  await expect(page.getByTestId('show-qr')).toHaveCount(0);
});

test('name + round survive reload even when sessionStorage is wiped (phone-lock recovery)', async ({
  page,
}) => {
  await page.goto('/');
  const names = ['Anna', 'Björn', 'Carl', 'Dora'];
  for (let i = 0; i < names.length; i++) {
    await page.getByTestId(`name-input-${i}`).locator('input').fill(names[i]);
  }
  await page.getByTestId('generate').click();
  await page.getByTestId('pick-name-0').click();

  // Advance to round 2.
  await page.getByTestId('show-role').click();
  await page.getByTestId('hide-role').click();
  await page.getByTestId('reveal-imposter').click();
  await page.getByTestId('reveal-confirm-yes').click();
  await page.getByTestId('next-round').click();
  await expect(page.getByTestId('round-badge')).toContainText('2');

  // The round is encoded in the URL...
  expect(new URL(page.url()).searchParams.get('r')).toBe('2');

  // ...and the name + round are kept per game in localStorage, so a reload
  // after the OS evicts the tab (sessionStorage gone) resumes directly (story 6.1).
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await expect(page.getByTestId('pick-name-0')).toHaveCount(0);
  await expect(page.getByTestId('round-badge')).toContainText('2');
  await expect(page.getByTestId('show-role')).toBeVisible();
});

test('re-opening the original link in a new tab resumes name and round (story 6.1)', async ({
  page,
  context,
}) => {
  await page.goto('/');
  const names = ['Anna', 'Björn', 'Carl', 'Dora'];
  for (let i = 0; i < names.length; i++) {
    await page.getByTestId(`name-input-${i}`).locator('input').fill(names[i]);
  }
  await page.getByTestId('generate').click();
  // The link as first shared (QR code / message) — no ?r.
  const link = new URL(page.url());
  link.searchParams.delete('r');
  const originalLink = link.toString();

  await page.getByTestId('pick-name-1').click();
  for (const expected of ['2', '3']) {
    await page.getByTestId('show-role').click();
    await page.getByTestId('hide-role').click();
    await page.getByTestId('reveal-imposter').click();
    await page.getByTestId('reveal-confirm-yes').click();
    await page.getByTestId('next-round').click();
    await expect(page.getByTestId('round-badge')).toContainText(expected);
  }
  await page.close();

  const tab = await context.newPage();
  await tab.goto(originalLink);
  await expect(tab.getByTestId('round-badge')).toContainText('3');
  await expect(tab.getByTestId('player-badge')).toContainText('Björn');
  expect(new URL(tab.url()).searchParams.get('r')).toBe('3');
});

test('version mismatch is blocking', async ({ page }) => {
  // Hand-craft a URL whose decoded version does not match the build.
  const bad = {
    v: 'totally-bogus-version',
    n: ['A', 'B', 'C', 'D'],
    l: 'en',
    d: 'medium',
    h: 1,
    s: 1,
  };
  const b64 = Buffer.from(JSON.stringify(bad), 'utf8').toString('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  await page.goto(`/play?g=${b64}`);
  await expect(page.getByTestId('version-mismatch')).toBeVisible();
  await expect(page.getByTestId('player-view')).toHaveCount(0);
});

test('new game pre-fills the previous names (story 6.3)', async ({ page }) => {
  await page.goto('/');
  const names = ['Anna', 'Björn', 'Carl', 'Dora', 'Eve'];
  await page.getByTestId('add-player').click();
  for (let i = 0; i < names.length; i++) {
    await page.getByTestId(`name-input-${i}`).locator('input').fill(names[i]);
  }
  await page.getByTestId('generate').click();
  await page.getByTestId('pick-name-0').click();
  await page.getByTestId('overflow-menu').click();
  await page.getByTestId('new-game').click();

  await expect(page.getByTestId('host-setup')).toBeVisible();
  for (let i = 0; i < names.length; i++) {
    await expect(page.getByTestId(`name-input-${i}`).locator('input')).toHaveValue(names[i]);
  }
  // Björn leaves, Finn joins.
  await page.getByTestId('name-remove-1').click();
  await page.getByTestId('add-player').click();
  await page.getByTestId('name-input-4').locator('input').fill('Finn');
  await page.getByTestId('generate').click();
  for (const n of ['Anna', 'Carl', 'Dora', 'Eve', 'Finn']) {
    await expect(page.getByRole('button', { name: n, exact: true })).toBeVisible();
  }
  await expect(page.getByRole('button', { name: 'Björn', exact: true })).toHaveCount(0);
});

test('plain visit weeks later still pre-fills the last roster (story 6.3)', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() =>
    localStorage.setItem(
      'imposter:lastSetup',
      JSON.stringify({ names: ['Anna', 'Björn', 'Carl', 'Dora'], lang: 'en', difficulty: 'medium', hintsEnabled: true }),
    ),
  );
  await page.goto('/');
  await expect(page.getByTestId('name-input-1').locator('input')).toHaveValue('Björn');
  await page.getByTestId('clear-names').click();
  await expect(page.getByTestId('name-input-1').locator('input')).toHaveValue('');
});
