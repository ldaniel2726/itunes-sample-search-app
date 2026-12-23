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

test('partial records and duplicate IDs cannot break the other tracks', async ({ page }) => {
  const track = { ...song, trackId: 7, previewUrl: 3, artworkUrl100: false, trackViewUrl: 'http://example.org', trackTimeMillis: null };
  await page.route(api, r => r.fulfill({ json: { results: [null, {}, track, track] } }));
  await page.goto('/');
  await page.locator('#examples button').first().click();
  await expect(page.locator('li')).toHaveCount(1);
  await expect(page.locator('li img')).toHaveAttribute('src', 'note.svg');
  await expect(page.locator('li time')).toHaveText('—');
  await expect(page.locator('li a')).toHaveCount(0);
});

test('retry restores the failed request and clears busy state', async ({ page }) => {
  const calls = [];
  await page.route(api, route => {
    calls.push(new URL(route.request().url()).searchParams.get('term'));
    return route.fulfill(calls.length === 1 ? { status: 429 } : { json: { results: [song] } });
  });
  await page.goto('/');
  await page.getByText('ABBA', { exact: true }).click();
  await expect(page.locator('#status')).toContainText('Túl sok');
  await page.fill('#artist', 'Other');
  await page.click('#retry');
  await expect(page.locator('li')).toHaveCount(1);
  expect(calls).toEqual(['ABBA', 'ABBA']);
  await expect(page.locator('#results')).toHaveAttribute('aria-busy', 'false');
});

test('song and album searches use the selected field, examples reset it', async ({ page }) => {
  const calls = [];
  await page.route(api, r => {
    calls.push(new URL(r.request().url()).searchParams.get('attribute'));
    return r.fulfill({ json: { results: [{ ...song, collectionName: 'Nightfall' }] } });
  });
  await page.goto('/');
  for (const mode of ['songTerm', 'albumTerm']) {
    await page.selectOption('#scope', mode);
    await page.fill('#artist', 'Nightfall');
    const reply = page.waitForResponse(api);
    await page.press('#artist', 'Enter');
    await reply;
  }
  await page.locator('#examples button').first().click();
  await expect(page.locator('li small')).toContainText('Nightfall');
  expect(calls).toEqual(['songTerm', 'albumTerm', 'artistTerm']);
});

test('Hungarian clean search checks the request and filters explicit tracks', async ({ page }) => {
  let params;
  await page.route(api, r => {
    params = new URL(r.request().url()).searchParams;
    return r.fulfill({ json: { results: [song, { ...song, trackExplicitness: 'explicit' }] } });
  });
  await page.goto('/');
  await page.selectOption('#country', 'HU');
  await page.check('#clean');
  await page.click('#examples button');
  await expect(page.locator('li')).toHaveCount(1);
  expect(params.get('country')).toBe('HU');
  expect(params.get('explicit')).toBe('No');
});

test('legacy deep links, back and reload restore validated search options', async ({ page }) => {
  await page.route(api, r => {
    const q = new URL(r.request().url()).searchParams;
    return r.fulfill({ json: { results: [{ ...song, trackName: q.get('term') }] } });
  });
  await page.goto('/itunes.html?q=R%26B&by=albumTerm&country=HU&clean=1');
  await expect(page.locator('li strong')).toHaveText('R&B');
  await page.locator('#examples button').first().click();
  await expect(page.locator('li strong')).toHaveText('Daft Punk');
  await page.goBack();
  await expect(page.locator('li strong')).toHaveText('R&B');
  await expect(page.locator('#scope')).toHaveValue('albumTerm');
  await expect(page.locator('#clean')).toBeChecked();
  await page.goto('/?q=test&by=unknown&country=wrong');
  await expect(page.locator('#scope')).toHaveValue('artistTerm');
  await expect(page.locator('#country')).toHaveValue('US');
});

test('device appearance is followed until overridden, including reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.locator('#theme')).toHaveAttribute('aria-pressed', 'true');
  await page.click('#theme');
  await page.reload();
  await expect(page.locator('#theme')).toHaveAttribute('aria-pressed', 'false');
});

test('theme remains interactive when browser storage is blocked', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
    get() { throw new Error('Storage disabled'); }
  }));
  await page.goto('/');
  await page.click('#theme');
  await expect(page.locator('#theme')).toHaveAttribute('aria-pressed', 'true');
});

test('recent queries require opt-in and can be cleared', async ({ page }) => {
  await page.route(api, r => r.fulfill({ json: { results: [song] } }));
  await page.goto('/?q=Test');
  await expect(page.locator('li')).toHaveCount(1);
  await page.click('summary');
  await expect(page.locator('#recent button')).toHaveCount(0);
  await page.check('#remember');
  await page.click('#examples button');
  await expect(page.locator('#recent button')).toHaveCount(1);
  await page.reload();
  await page.locator('#history').evaluate(el => { el.open = true; });
  await expect(page.locator('#recent button')).toHaveCount(1);
  await page.click('#forget');
  await expect(page.locator('#recent button')).toHaveCount(0);
});

test('sort locally and restore relevance without a new search', async ({ page }) => {
  let calls = 0;
  await page.route(api, r => {
    calls++;
    return r.fulfill({ json: { results: [
      song, { trackName: 'Alpha' }, { ...song, trackName: 'Zeta', trackTimeMillis: 10000, releaseDate: '2021-01-02' }
    ] } });
  });
  await page.goto('/?q=test');
  for (const [mode, first] of [['title','Alpha'],['duration','Zeta'],['newest','Zeta'],['oldest','Evening'],['relevance','Evening']]) {
    await page.selectOption('#sort', mode);
    await expect(page.locator('li strong').first()).toHaveText(first);
  }
  expect(calls).toBe(1);
});

test('combine accent-insensitive text, genre and preview filters and clear them', async ({ page }) => {
  await page.route(api, r => r.fulfill({ json: { results: [
    song, { trackName: 'Éjjel', primaryGenreName: 'Pop', previewUrl: 'https://example.org/song' }
  ] } }));
  await page.goto('/?q=test');
  await page.check('#playable');
  await page.selectOption('#genre', 'Pop');
  await page.fill('#filter', 'ejjel');
  await expect(page.locator('li strong')).toHaveText('Éjjel');
  await page.fill('#filter', 'missing');
  await expect(page.locator('li')).toHaveCount(0);
  await page.click('#reset');
  await expect(page.locator('li')).toHaveCount(2);
});

test('favorites persist only IDs and refresh metadata on demand', async ({ page }) => {
  const track = { ...song, trackId: 123, previewUrl: 'https://example.org/song' };
  await page.route(api, r => r.fulfill({ json: { results: [track] } }));
  await page.route('https://itunes.apple.com/lookup?**', r => r.fulfill({ json: { results: [{ ...track, trackName: 'Updated' }] } }));
  await page.goto('/?q=test');
  await page.click('.favorite');
  expect(await page.evaluate(() => localStorage.getItem('itunes-search:favorites'))).toBe('[123]');
  await page.goto('/');
  await page.click('#favorites');
  await expect(page.locator('li strong')).toHaveText('Updated');
  await page.click('.favorite');
  await expect(page.locator('li')).toHaveCount(0);
  await expect(page.locator('#favorites')).toHaveText('Kedvencek (0)');
});

test('preview navigation skips unavailable songs and releases audio on Escape', async ({ page }) => {
  const available = { ...song, previewUrl: 'https://example.org/preview', trackViewUrl: 'https://music.apple.com/test' };
  await page.route(api, r => r.fulfill({ json: { results: [available, song, { ...available, trackName: 'Morning' }] } }));
  await page.route('https://example.org/**', r => r.abort());
  await page.goto('/?q=test');
  await page.locator('li button').first().click();
  await expect(page.locator('#previous')).toBeDisabled();
  await page.click('#next');
  await expect(page.locator('#track')).toHaveText('Morning');
  await expect(page.locator('#next')).toBeDisabled();
  await expect(page.locator('#store')).toHaveAttribute('href', available.trackViewUrl);
  await page.keyboard.press('Escape');
  await expect(page.locator('audio')).not.toHaveAttribute('src', /.+/);
});

test('show more appends a batch and filtering still finds the last track', async ({ page }) => {
  const results = Array.from({ length: 60 }, (_, i) => ({ ...song, trackName: 'Track ' + (i + 1) }));
  let calls = 0;
  await page.route(api, r => { calls++; return r.fulfill({ json: { results } }); });
  await page.goto('/?q=test');
  await expect(page.locator('li')).toHaveCount(25);
  await page.click('#more');
  await expect(page.locator('li')).toHaveCount(50);
  await expect(page.locator('li').nth(25)).toBeFocused();
  await page.fill('#filter', 'Track 60');
  await expect(page.locator('li strong')).toHaveText('Track 60');
  await expect(page.locator('#more')).toBeHidden();
  expect(calls).toBe(1);
});

test('card actions fit a 320px screen with long metadata', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  const row = { ...song, trackId: 99, collectionName: 'x'.repeat(100), trackViewUrl: 'https://music.apple.com/test' };
  await page.route(api, r => r.fulfill({ json: { results: [row] } }));
  await page.goto('/?q=test');
  await expect(page.locator('.favorite')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('favorites survive reload without leaking IDs into a link and Back restores search', async ({ page }) => {
  const result = { ...song, trackId: 987654 };
  await page.route(api, r => r.fulfill({ json: { results: [result] } }));
  await page.route('https://itunes.apple.com/lookup?**', r => r.fulfill({ json: { results: [result] } }));
  await page.goto('/?q=Test&country=HU');
  await page.click('.favorite');
  await page.click('#favorites');
  await expect(page).toHaveURL(/view=favorites&country=HU$/);
  await page.reload();
  await expect(page.locator('#status')).toContainText('Kedvencek');
  await expect(page.locator('li strong')).toHaveText('Evening');
  await page.goBack();
  await expect(page.locator('#artist')).toHaveValue('Test');
  await expect(page.locator('#status')).toContainText('Találatok');
});
test('artist lookup preserves the search results', async ({ page }) => {
  await page.route(api, r => r.fulfill({ json: { results: [{ ...song, artistId: 99 }] } }))
  await page.route('**/lookup?**', r => r.fulfill({ json: { results: [
    { wrapperType: 'artist', primaryGenreName: 'Rock' }, { collectionName: 'Lights' }
  ] } }))
  await page.goto('/?q=rock')
  await page.locator('.detail-link').click()
  await expect(page.locator('#details')).toContainText('Rock')
  await expect(page.locator('#details')).toContainText('Lights')
  await page.locator('#dismiss').click()
  await expect(page.locator('.detail-link')).toBeFocused()
})
test('album lookup orders discs and removes explicit tracks', async ({ page }) => {
  const track = { ...song, collectionName: 'LP', collectionId: 50, trackNumber: 1 }
  await page.route(api, r => r.fulfill({ json: { results: [track] } }))
  await page.route('**/lookup?**', r => r.fulfill({ json: { results: [
    { ...track, discNumber: 2 }, { ...track, discNumber: 1, trackName: 'First' },
    { ...track, trackExplicitness: 'explicit' }
  ] } }))
  await page.goto('/?q=rock&clean=1')
  await page.locator('.detail-link').click()
  await expect(page.locator('#details p')).toHaveText([/First/, /Evening/])
})
test('import is atomic and export contains only unique IDs', async ({ page }) => {
  await page.goto('/')
  const upload = data => page.locator('#file').setInputFiles({
    name: 'ids.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data))
  })
  await upload([1, 1, 2])
  await expect(page.locator('#favorites')).toContainText('(2)')
  await upload([3, -1])
  await expect(page.locator('#save-note')).toContainText('Érvénytelen')
  const download = page.waitForEvent('download')
  await page.locator('#export').click()
  expect(require('node:fs').readFileSync(await (await download).path(), 'utf8')).toBe('[1,2]')
})
test('language changes preserve the query and region', async ({ page }) => {
  await page.route(api, r => r.fulfill({ json: { results: [song] } }))
  await page.goto('/?q=rock&country=HU')
  await page.locator('#language').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('#country')).toHaveValue('HU')
  await expect(page.locator('#status')).toHaveText('Results: 1')
  await expect(page.locator('li button')).toHaveText('No preview')
  await page.reload()
  await expect(page.locator('#language')).toHaveText('Magyar')
  await page.locator('#language').click()
  await expect(page.locator('#heading')).toHaveText('Mit hallgatnál?')
})
test('named lists preserve order and support edits independently of favorites', async ({ page }) => {
  const songs = [1, 2].map(trackId => ({ ...song, trackName: 'Track ' + trackId, trackId }))
  await page.route(api, r => r.fulfill({ json: { results: songs } }))
  await page.route('**/lookup?**', r => r.fulfill({ json: { results: songs } }))
  await page.goto('/?q=test&lang=en')
  await page.click('#playlists summary')
  page.once('dialog', d => d.accept('Night'))
  await page.click('#new-list')
  await page.locator('.membership').nth(1).click()
  await page.locator('.membership').first().click()
  await expect(page.locator('#favorites')).toContainText('(0)')
  await page.reload()
  await page.locator('#playlists').evaluate(el => { el.open = true })
  await page.click('#open-list')
  await expect(page.locator('li strong')).toHaveText(['Track 2', 'Track 1'])
  await page.locator('.membership').first().click()
  await expect(page.locator('li strong')).toHaveText('Track 1')
  page.once('dialog', d => d.accept('Day'))
  await page.click('#rename-list')
  await expect(page.locator('#playlist option')).toHaveText('Day (1)')
  page.once('dialog', d => d.accept())
  await page.click('#delete-list')
  await expect(page.locator('#list-actions')).toBeHidden()
})
test('shared music URLs restore the catalog item and omit personal data', async ({ page }) => {
  const track = { ...song, artistName: 'R&B and guests', trackId: 7, artistId: 8, collectionId: 9, collectionName: 'Record' }
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await page.route(api, r => r.fulfill({ json: { results: [track] } }))
  await page.route('**/lookup?**', r => {
    const id = new URL(r.request().url()).searchParams.get('id')
    const results = id === '8' ? [{ wrapperType: 'artist', artistId: 8, artistName: 'R&B' }, { collectionId: 9, collectionName: 'Record' }] : [track]
    return r.fulfill({ json: { results } })
  })
  for (const kind of ['song', 'artist', 'album']) {
    await page.goto('/?q=private&country=HU&clean=1')
    if (kind !== 'song') await page.locator('li .detail-link').nth(kind === 'artist' ? 0 : 1).click()
    await page.click('[data-share=' + kind + ']')
    if (kind === 'artist') await expect(page.locator('#detail-title')).toHaveText('R&B')
    const url = await page.locator('.share input:visible').inputValue()
    expect(url).toContain('country=HU&clean=1')
    expect(url).not.toContain('private')
    await page.goto(url)
    await expect(page.locator(kind === 'song' ? 'li strong' : '#detail-title')).toHaveText(
      { song: 'Evening', artist: 'R&B', album: 'Record' }[kind])
    await expect(page.locator('audio')).not.toHaveAttribute('src', /.+/)
  }
  await page.goto('/?item=song&id=7,8&lang=en')
  await expect(page.locator('#status')).toHaveText('Invalid link.')
})
