# iTunes Search

[Open the demo](https://ldaniel2726.github.io/itunes-sample-search-app/) · [Try an ABBA search](https://ldaniel2726.github.io/itunes-sample-search-app/?q=ABBA&by=artistTerm&country=HU)

A Hungarian music search interface built with HTML, CSS and vanilla JavaScript. No build step or API key is required.

[![Music search with a record sleeve and artist, song or album controls](docs/home.png)](https://ldaniel2726.github.io/itunes-sample-search-app/)

## Explore

- Search by artist, song title or album. The US storefront is the default. Choose Hungary, Austria, Germany or the UK under **Régió**.
- Exclude explicit songs, then refine up to 100 matches by text, genre or preview availability. Sorting and filtering work on the entire response, even when only the first 25 rows are visible.
- Choose **Belehallgatás** to stream a preview. Use the previous and next buttons to browse playable matches or Escape to stop. Follow the store link for the full song.
- Select a heart to save a track. **Kedvencek** opens your library in the selected region. A song can be unavailable in another storefront.
- Share the current URL to reproduce a catalog query. Sorting and local filters are temporary. The original [itunes.html](itunes.html) address preserves query parameters.

## Data and privacy

Search terms, field, storefront and explicit preference appear in the URL and may remain in browser history. The separate in-app history is off by default. Enable it under **Korábbi keresések** to keep the five most recent successful searches. Disabling it clears that list.

The app stores theme choice, optional recent searches and up to 100 favorite IDs in browser storage. A favorites URL opens the receiving browser’s own list. Opening favorites sends those IDs to Apple for a fresh lookup. The app does not save audio files or artwork.

Catalog data and previews are provided courtesy of iTunes. The [iTunes Search API](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/Searching.html) provides search results. Availability varies by country and track.

## Development

Run `python3 -m http.server 8000 --bind 127.0.0.1` from the repository root and visit [localhost:8000](http://127.0.0.1:8000/). GitHub Pages serves the main branch directly.

For browser tests use Node.js 22 and Python 3.

```sh
npm ci
npx playwright install chromium
npm test
```

Playwright tests phone and desktop layouts against simulated catalog responses, including cancellation, invalid data, storage failures, filters, library navigation and preview cleanup. Set `CHROME_CHANNEL=chrome` to run with an installed Chrome browser as in CI.
### Personal playlists

Open Playlists and create a list. Use the buttons under songs to add or remove them from the selected list. Open refreshes availability from the selected storefront and displays songs in the order you added them. Each list stores its name and up to 100 unique song IDs locally in this browser. You can rename or delete a list without affecting favorites.
### Sharing

Use Copy link on a song or inside an artist or album panel. The URL contains the item type and ID, country and optional explicit-content filter. It opens a new lookup without autoplay. If clipboard access is blocked, copy the selected URL manually.
