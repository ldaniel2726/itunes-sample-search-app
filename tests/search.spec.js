const { test, expect } = require('@playwright/test');

const api = 'https://itunes.apple.com/search?**';
const song = { artistName: 'R&B', trackName: 'Evening', trackTimeMillis: 185000, releaseDate: '2005-04-04' };

test('encodes artist names and fits a phone screen without a preview', async ({ page }) => {
  let query;
  await page.route(api, route => {
    query = new URL(route.request().url()).searchParams;
    return route.fulfill({ json: { results: [song] } });
  });
  await page.goto('/itunes.html');
  await page.waitForURL('**/');
  await page.locator('#artist').fill(' R&B ');
  await page.locator('#artist').press('Enter');
  await expect(page.locator('li time')).toHaveText('3:05');
  expect(query.get('term')).toBe('R&B');
  await expect(page.locator('li button')).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('distinguishes no matches from a failed search and allows retry', async ({ page }) => {
  const replies = [{ json: { results: [] } }, { status: 503 }, { json: { results: [song] } }];
  await page.route(api, route => route.fulfill(replies.shift()));
  await page.goto('/');
  const search = page.getByText('Queen', { exact: true });
  await search.click();
  await expect(page.locator('#status')).toContainText('Nincs találat');
  await search.click();
  await expect(page.locator('#status')).toContainText('sikertelen');
  await search.click();
  await expect(page.locator('li strong')).toHaveText('Evening');
});

test('a new search cancels the previous request', async ({ page }) => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route(api, async route => {
    const term = new URL(route.request().url()).searchParams.get('term');
    if (term === 'ABBA') await pending;
    await route.fulfill({ json: { results: [{ ...song, artistName: term }] } });
  });
  await page.goto('/');
  const first = page.waitForRequest(api);
  await page.getByText('ABBA', { exact: true }).click();
  const request = await first;
  const cancelled = page.waitForEvent('requestfailed', r => r === request);
  try {
    await page.getByText('Queen', { exact: true }).click();
    await expect(page.locator('li small')).toContainText('Queen');
    await cancelled;
  } finally {
    release();
  }
});

test('long catalog titles render as text without widening the page', async ({ page }) => {
  const title = '<em>Live</em>' + 'x'.repeat(160);
  await page.route(api, route => route.fulfill({ json: { results: [{ ...song, trackName: title }] } }));
  await page.goto('/');
  await page.locator('#examples button').first().click();
  await expect(page.locator('li strong')).toHaveText(title);
  await expect(page.locator('li em')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
