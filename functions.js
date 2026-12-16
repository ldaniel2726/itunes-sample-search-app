const artist = document.querySelector('#artist');
const results = document.querySelector('#results');
const message = document.querySelector('#status');
const modal = document.querySelector('dialog');
const audio = document.querySelector('audio');
const playback = document.querySelector('#playback');
let currentRequest;

function preview(track) {
  document.querySelector('#track').textContent = track.trackName;
  playback.textContent = '';
  audio.src = track.previewUrl;
  modal.showModal();
  audio.play().catch(() => {
    if (modal.open) playback.textContent = 'A lejátszás nem indult el. Próbáld újra a lejátszóban.';
  });
}

modal.addEventListener('close', () => {
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
});

function renderTrack(track) {
  const item = document.querySelector('#song').content.cloneNode(true);
  if (track.artworkUrl100?.startsWith('https://')) item.querySelector('img').src = track.artworkUrl100;
  item.querySelector('strong').textContent = track.trackName;
  item.querySelector('small').textContent = [track.artistName, track.releaseDate?.slice(0, 4)].filter(Boolean).join(' · ');
  const seconds = Math.floor(track.trackTimeMillis / 1000);
  item.querySelector('time').textContent = Number.isFinite(seconds)
    ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') : '—';
  const link = item.querySelector('a');
  if (track.trackViewUrl?.startsWith('https://')) link.href = track.trackViewUrl;
  else link.remove();
  const button = item.querySelector('button');
  if (track.previewUrl?.startsWith('https://')) {
    button.addEventListener('click', () => preview(track));
  } else {
    button.disabled = true;
    button.textContent = 'Nincs előzetes';
  }
  return item;
}

async function search(event) {
  event.preventDefault();
  currentRequest?.abort();
  results.replaceChildren();
  const term = artist.value.trim();
  if (!term) {
    artist.focus();
    message.textContent = 'Írd be az előadó nevét.';
    return;
  }
  const request = new AbortController();
  currentRequest = request;
  const timer = setTimeout(() => request.abort(), 15000);
  message.textContent = 'Keresés…';
  const query = new URLSearchParams({ term, media: 'music', entity: 'song', attribute: 'artistTerm', limit: 100 });
  try {
    const response = await fetch('https://itunes.apple.com/search?' + query, { signal: request.signal });
    if (!response.ok) throw new Error('Search failed');
    const data = await response.json();
    if (currentRequest !== request) return;
    results.replaceChildren(...data.results.map(renderTrack));
    message.textContent = data.results.length
      ? 'Találatok száma: ' + data.results.length
      : 'Nincs találat. Próbálj másik előadót.';
  } catch {
    if (currentRequest === request) message.textContent = 'A keresés sikertelen. Próbáld újra később.';
  } finally {
    clearTimeout(timer);
  }
}

artist.form.addEventListener('submit', search);
document.querySelectorAll('#examples button').forEach(button => {
  button.addEventListener('click', () => {
    artist.value = button.textContent;
    artist.form.requestSubmit();
  });
});
const theme = document.querySelector('#theme');
theme.addEventListener('click', () => {
  const dark = document.body.classList.toggle('dark');
  theme.setAttribute('aria-pressed', String(dark));
});
