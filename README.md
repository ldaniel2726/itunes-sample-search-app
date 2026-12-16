# iTunes Search

[Search for an artist](https://ldaniel2726.github.io/itunes-sample-search-app/)

A Hungarian-language music search app built with HTML, CSS and vanilla JavaScript. Search by artist or band name to see up to 100 songs with cover art, release year, duration and a link to Apple Music.

Try **ABBA**, choose **Belehallgatás** on a song with an audio preview, then press Escape to stop playback. **Sötét mód** toggles the dark theme.

## Run locally

From the repository root, run `python3 -m http.server 8000 --bind 127.0.0.1` and open [localhost:8000](http://127.0.0.1:8000/). There are no build steps or API keys.

## How it works

The browser sends the artist name to the iTunes Search API. New searches cancel the previous request. Search results, artwork and audio come from Apple, so availability varies by song and region. Audio is streamed on demand.

GitHub Pages serves the root of the main branch. The original [itunes.html](itunes.html) address redirects to the current app.

## Browser tests

With Node.js 22 and Python 3 installed, run `npm ci`, `npx playwright install chromium` and `npm test`. The tests use simulated responses so they work independently of the Apple catalog. They cover mobile layout, URL encoding, unavailable previews, cancellation and recovery from service failures.
