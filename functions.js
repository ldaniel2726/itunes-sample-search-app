const artist = document.querySelector('#artist');
const scope = document.querySelector('#scope');
const country = document.querySelector('#country');
const clean = document.querySelector('#clean');
const hints = {
  artistTerm: translate('Előadó vagy zenekar neve'),
  songTerm: translate('Dal címe'),
  albumTerm: translate('Album címe'),
};

function updateHint() {
  artist.placeholder = hints[scope.value];
  artist.setAttribute('aria-label', hints[scope.value]);
}
scope.addEventListener('change', updateHint);
const results = document.querySelector('#results');
const message = document.querySelector('#status');
const modal = document.querySelector('dialog');
const audio = document.querySelector('audio');
const playback = document.querySelector('#playback');
const cancel = document.querySelector('#cancel');
const retry = document.querySelector('#retry');
let currentRequest;

function busy(active) {
  cancel.hidden = !active;
  results.setAttribute('aria-busy', String(active));
}

cancel.onclick = () => {
  currentRequest?.abort();
  currentRequest = null;
  busy(false);
  message.textContent = translate('Keresés leállítva.');
  artist.focus();
};

let previewList = [];
let playing;
const previous = document.querySelector('#previous');
const next = document.querySelector('#next');
const store = document.querySelector('#store');
const artwork = document.querySelector('#cover');

function preview(track) {
  playing = track;
  const index = previewList.indexOf(track);
  previous.disabled = index <= 0;
  next.disabled = index < 0 || index === previewList.length - 1;
  previous.onclick = () => preview(previewList[index - 1]);
  next.onclick = () => preview(previewList[index + 1]);
  document.querySelector('#credits').textContent = [track.artistName, track.collectionName].filter(Boolean).join(' · ');
  cover(artwork, track);
  store.hidden = !track.trackViewUrl;
  if (track.trackViewUrl) store.href = track.trackViewUrl;
  else store.removeAttribute('href');
  document.querySelector('#track').textContent = track.trackName;
  playback.textContent = '';
  audio.src = track.previewUrl;
  if (!modal.open) modal.showModal();
  audio.play().catch(() => {
    if (modal.open && playing === track) playback.textContent = translate('A lejátszás nem indult el. Próbáld újra a lejátszóban.');
  });
}

modal.addEventListener('close', () => {
  if (modal.open) return;
  playing = null;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
});

function catalogTracks(data) {
  if (!Array.isArray(data?.results)) throw new Error('Invalid response');
  const seen = new Set();
  const tracks = [];
  for (const track of data.results) {
    if (typeof track?.trackName !== 'string' || !track.trackName.trim()) continue;
    if (track.trackId != null && seen.has(track.trackId)) continue;
    seen.add(track.trackId);
    const clean = { ...track };
    for (const key of ['artistName', 'collectionName', 'primaryGenreName', 'releaseDate']) {
      if (typeof clean[key] !== 'string') clean[key] = '';
    }
    for (const key of ['artworkUrl100', 'previewUrl', 'trackViewUrl']) {
      try {
        const url = new URL(clean[key]);
        clean[key] = url.protocol === 'https:' ? url.href : '';
      } catch {
        clean[key] = '';
      }
    }
    tracks.push(clean);
  }
  return tracks;
}

function cover(img, track) {
  img.onerror = () => {
    img.onerror = null;
    img.src = 'note.svg';
  };
  img.src = track.artworkUrl100 || 'note.svg';
}

function shareControl(kind, id, region, exclude) {
  const url = new URL(location.pathname, location.origin);
  url.search = new URLSearchParams({ item: kind, id, country: region });
  if (exclude) url.searchParams.set('clean', '1');
  const group = document.createElement('span');
  group.className = 'share';
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = translate('Link másolása');
  button.dataset.share = kind;
  const field = document.createElement('input');
  field.readOnly = true;
  field.hidden = true;
  field.value = url.href;
  field.setAttribute('aria-label', translate('Megosztható link'));
  field.onclick = () => field.select();
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(url.href);
      button.textContent = translate('Link másolva');
    } catch {
      field.hidden = false;
      field.focus();
      field.select();
    }
  };
  group.append(button, field);
  return group;
}

function renderTrack(track) {
  const item = document.querySelector('#song').content.cloneNode(true);
  cover(item.querySelector('img'), track);
  item.querySelector('strong').textContent = track.trackName;
  item.querySelector('small').textContent = [track.artistName, track.collectionName, track.releaseDate?.slice(0, 4)].filter(Boolean).join(' · ');
  const seconds = Number.isFinite(track.trackTimeMillis) && track.trackTimeMillis > 0 ? Math.floor(track.trackTimeMillis / 1000) : NaN;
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
    button.textContent = translate('Nincs előzetes');
  }
  const favorite = item.querySelector('.favorite');
  if (Number.isSafeInteger(track.trackId)) {
    item.querySelector('div').append(playlistButton(track.trackId),
      shareControl('song', track.trackId, track.region, track.exclude));
    const update = () => {
      const active = favoriteIds.has(track.trackId);
      favorite.setAttribute('aria-pressed', String(active));
      favorite.setAttribute('aria-label', translate('Kedvenc – ') + track.trackName);
      favorite.textContent = active ? '♥' : '♡';
    };
    update();
    favorite.onclick = () => {
      if (favoriteIds.has(track.trackId)) favoriteIds.delete(track.trackId);
      else if (favoriteIds.size < 100) favoriteIds.add(track.trackId);
      else {
        saveNote.textContent = translate('Legfeljebb 100 kedvencet menthetsz.');
        return;
      }
      saveFavorites();
      update();
      if (showingFavorites) {
        catalog = catalog.filter(song => favoriteIds.has(song.trackId));
        display();
      }
    };
  } else favorite.remove();
  if (Number.isSafeInteger(track.artistId) && track.artistName)
    item.querySelector('div').append(detailButton(translate('Előadó'), track.artistName, track.artistId));
  if (Number.isSafeInteger(track.collectionId) && track.collectionName)
    item.querySelector('div').append(detailButton('Album', track.collectionName, track.collectionId, 'song'));
  return item;
}

const tools = document.querySelector('#tools');
const sort = document.querySelector('#sort');
const collator = new Intl.Collator(document.documentElement.lang, { numeric: true, sensitivity: 'base' });
let catalog = [];
let showingFavorites = false;
const favorites = document.querySelector('#favorites');
const clearFavorites = document.querySelector('#clear-favorites');
const saveNote = document.querySelector('#save-note');
const ids = readLocal('favorites', []);
const favoriteIds = new Set(Array.isArray(ids) ? ids.filter(Number.isSafeInteger).slice(0, 100) : []);

function updateFavorites() {
  favorites.textContent = translate('Kedvencek (') + favoriteIds.size + ')';
  document.querySelector('#export').hidden = !favoriteIds.size;
  clearFavorites.hidden = !favoriteIds.size;
}

function saveFavorites() {
  updateFavorites();
  saveNote.textContent = writeLocal('favorites', [...favoriteIds]) ? '' : translate('A lista csak ezen az oldalon marad meg.');
}
document.querySelector('#export').onclick = () => {
  const blob = new Blob([JSON.stringify([...favoriteIds])], { type: 'application/json' });
  const a = document.createElement('a');
  a.download = 'itunes-favorites.json';
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};
const picker = document.querySelector('#file');
document.querySelector('#import').onclick = () => picker.click();
picker.onchange = async () => {
  const file = picker.files[0];
  picker.value = '';
  if (!file) return;
  try {
    if (file.size > 16384) throw new Error();
    const list = JSON.parse(await file.text());
    if (!Array.isArray(list) || !list.length || !list.every(id => Number.isSafeInteger(id) && id > 0))
      throw new Error();
    const merged = new Set([...favoriteIds, ...list]);
    if (merged.size > 100) {
      saveNote.textContent = translate('Legfeljebb 100 kedvencet menthetsz.');
      return;
    }
    for (const id of merged) favoriteIds.add(id);
    saveFavorites();
    if (!saveNote.textContent) saveNote.textContent = translate('Importálás kész.');
    if (showingFavorites) search(null, true);
    else if (catalog.length) display();
  } catch {
    saveNote.textContent = translate('Érvénytelen kedvenclista.');
  }
};
favorites.onclick = () => {
  const url = new URL(location.href);
  url.search = new URLSearchParams({ view: 'favorites', country: country.value });
  if (clean.checked) url.searchParams.set('clean', '1');
  if (url.href !== location.href) history.pushState(null, '', url);
  search(null, true);
};
clearFavorites.onclick = () => {
  if (!confirm(translate('Törlöd az összes kedvencet erről az eszközről?'))) return;
  favoriteIds.clear();
  saveFavorites();
  if (showingFavorites) search(null, true);
  else if (catalog.length) display();
};
updateFavorites();

const savedLists = readLocal('playlists', []);
const playlists = Array.isArray(savedLists) ? savedLists.filter(list =>
  typeof list?.name === 'string' && list.name.trim() && Array.isArray(list.ids)
).map(list => ({
  name: list.name.slice(0, 60),
  ids: [...new Set(list.ids.filter(id => Number.isSafeInteger(id) && id > 0))].slice(0, 100)
})) : [];
const listPicker = document.querySelector('#playlist');
const listStatus = document.querySelector('#list-status');
let selectedList = playlists[0];
let viewedList;

function refreshLists() {
  listPicker.replaceChildren(...playlists.map((list, i) => new Option(list.name + ' (' + list.ids.length + ')', i)));
  listPicker.selectedIndex = playlists.indexOf(selectedList);
  document.querySelector('#list-actions').hidden = !selectedList;
  results.querySelectorAll('.membership').forEach(button => markMembership(button));
}

function saveLists() {
  listStatus.textContent = writeLocal('playlists', playlists) ? '' : translate('A lista csak ezen az oldalon marad meg.');
  refreshLists();
}

function markMembership(button) {
  button.hidden = !selectedList;
  if (!selectedList) return;
  const included = selectedList.ids.includes(Number(button.dataset.track));
  button.setAttribute('aria-pressed', String(included));
  button.textContent = (included ? '− ' : '+ ') + selectedList.name;
  button.title = translate(included ? 'Eltávolítás a listáról' : 'Hozzáadás a listához');
}

function playlistButton(id) {
  const button = document.createElement('button');
  button.className = 'membership';
  button.dataset.track = id;
  markMembership(button);
  button.onclick = () => {
    const ids = selectedList.ids;
    const index = ids.indexOf(id);
    if (index >= 0) ids.splice(index, 1);
    else if (ids.length < 100) ids.push(id);
    else {
      listStatus.textContent = translate('Egy listán legfeljebb 100 dal lehet.');
      return;
    }
    saveLists();
    if (viewedList === selectedList && index >= 0) {
      catalog = catalog.filter(track => track.trackId !== id);
      display();
    }
  };
  return button;
}

function editList(renaming) {
  const name = prompt(translate('Lista neve'), renaming ? selectedList.name : '')?.trim();
  if (!name) return;
  if (name.length > 60 || playlists.some(list =>
    (!renaming || list !== selectedList) && list.name.toLowerCase() === name.toLowerCase())) {
    listStatus.textContent = translate('Válassz egyedi, legfeljebb 60 karakteres nevet.');
    return;
  }
  if (renaming) selectedList.name = name;
  else {
    selectedList = { name, ids: [] };
    playlists.push(selectedList);
  }
  saveLists();
  if (viewedList) display();
}

document.querySelector('#new-list').onclick = () => editList(false);
document.querySelector('#rename-list').onclick = () => editList(true);
listPicker.onchange = () => {
  selectedList = playlists[listPicker.selectedIndex];
  refreshLists();
};
document.querySelector('#open-list').onclick = () => {
  sort.value = 'relevance';
  search(null, false, selectedList);
};
document.querySelector('#delete-list').onclick = () => {
  if (!confirm(translate('Törlöd ezt a lejátszási listát?') + ' ' + selectedList.name)) return;
  const active = selectedList === viewedList;
  playlists.splice(playlists.indexOf(selectedList), 1);
  selectedList = playlists[0];
  saveLists();
  if (active) restoreSearch();
};
refreshLists();

function compare(a, b) {
  if (sort.value === 'title') return collator.compare(a.trackName, b.trackName);
  if (sort.value === 'duration') {
    const duration = track => track.trackTimeMillis > 0 ? track.trackTimeMillis : Infinity;
    return duration(a) - duration(b);
  }
  if (sort.value === 'newest' || sort.value === 'oldest') {
    const sign = sort.value === 'newest' ? -1 : 1;
    const date = track => Number.isFinite(Date.parse(track.releaseDate)) ? sign * Date.parse(track.releaseDate) : Infinity;
    return date(a) - date(b);
  }
  return 0;
}

const filter = document.querySelector('#filter');
const genre = document.querySelector('#genre');
const playable = document.querySelector('#playable');
const reset = document.querySelector('#reset');

function clearFilters() {
  filter.value = '';
  genre.value = '';
  playable.checked = false;
}

function normalize(value) {
  return value.toLocaleLowerCase(document.documentElement.lang).normalize('NFD').replace(/\p{M}/gu, '');
}

const more = document.querySelector('#more');
const batchSize = 25;
let visibleTracks = [];

function appendBatch() {
  const offset = results.childElementCount;
  const batch = visibleTracks.slice(offset, offset + batchSize);
  results.append(...batch.map(renderTrack));
  const left = visibleTracks.length - results.childElementCount;
  more.hidden = left <= 0;
  more.textContent = translate('További dalok (') + left + ')';
  return results.children[offset];
}

more.onclick = () => {
  const first = appendBatch();
  if (first) {
    first.tabIndex = -1;
    first.focus();
  }
};

function display() {
  const keyword = normalize(filter.value.trim());
  const tracks = catalog.filter(track =>
    (!playable.checked || track.previewUrl) &&
    (!genre.value || genre.value === track.primaryGenreName) &&
    normalize([track.trackName, track.collectionName, track.artistName].join(' ')).includes(keyword)
  ).sort(compare);
  document.querySelector('#preview-filter').hidden = !catalog.length;
  reset.hidden = !catalog.length || !(keyword || genre.value || playable.checked);
  tools.hidden = !catalog.length;
  previewList = tracks.filter(track => track.previewUrl);
  visibleTracks = tracks;
  results.replaceChildren();
  appendBatch();
  if (catalog.length && !tracks.length) {
    message.textContent = translate('Nincs találat a megadott szűrőkkel.');
    return;
  }
  if (viewedList) {
    message.textContent = viewedList.name + ' · ' + (viewedList.ids.length
      ? translate('Elérhető dalok') + ' ' + tracks.length + ' / ' + viewedList.ids.length
      : translate('A lista üres.'));
    return;
  }
  if (showingFavorites) {
    message.textContent = !favoriteIds.size ? translate('Még nincs kedvenc dalod.') :
      translate('Kedvencek ebben a régióban a beállított szűrőkkel: ') + tracks.length;
    return;
  }
  message.textContent = tracks.length
    ? translate('Találatok száma: ') + tracks.length
    : translate('Nincs találat. Próbálj másik kifejezést.');
}

const panel = document.querySelector('#details');
const content = document.querySelector('#detail-content');
let lookup;
let originButton;

function hideDetails() {
  lookup?.abort();
  panel.hidden = true;
  content.replaceChildren();
}
document.querySelector('#dismiss').onclick = () => {
  hideDetails();
  const address = new URL(location.href);
  if (['album','artist'].includes(address.searchParams.get('item'))) {
    address.searchParams.delete('item');
    address.searchParams.delete('id');
    history.replaceState(null, '', address);
  }
  if (originButton?.isConnected) originButton.focus();
  else artist.focus();
};

function detailButton(label, title, id, entity = 'album') {
  const button = document.createElement('button');
  button.className = 'detail-link';
  button.textContent = label;
  button.setAttribute('aria-label', label + ' – ' + title);
  button.onclick = () => openDetails(button, title, id, entity);
  return button;
}

async function openDetails(button, title, id, entity) {
  hideDetails();
  if (!button || !button.closest('#details')) originButton = button;
  panel.hidden = false;
  document.querySelector('#detail-title').textContent = title;
  content.textContent = translate('Betöltés…');
  panel.focus();
  panel.scrollIntoView({ block: 'nearest' });
  const request = lookup = new AbortController();
  const timeout = setTimeout(() => request.abort(), 15000);
  const exclude = clean.checked;
  const region = country.value;
  const query = new URLSearchParams({ id, country: region, entity, limit: 200 });
  try {
    const response = await fetch('https://itunes.apple.com/lookup?' + query, { signal: request.signal });
    if (!response.ok) throw new Error();
    const { results } = await response.json();
    if (request !== lookup || panel.hidden) return;
    if (!Array.isArray(results) || !results.length) throw new Error();
    const albumView = entity === 'song';
    const record = results.find(item => albumView ? item?.collectionId === id : item?.artistId === id);
    // A song credit may name collaborators while the artist ID refers to one act.
    const name = albumView ? record?.collectionName : record?.artistName;
    if (exclude && albumView && record?.collectionExplicitness === 'explicit') throw new Error();
    if (typeof name === 'string' && name.trim()) document.querySelector('#detail-title').textContent = name;
    else if (!title) throw new Error();
    const share = shareControl(albumView ? 'album' : 'artist', id, region, exclude);
    if (albumView) {
      const songs = catalogTracks({ results }).filter(track =>
        track.collectionId === id && (!exclude || track.trackExplicitness !== 'explicit')
      ).sort((a, b) => (a.discNumber || 1) - (b.discNumber || 1) || a.trackNumber - b.trackNumber);
      content.textContent = translate('Dalok (') + songs.length + ')';
      content.append(share);
      for (const track of songs) {
        const row = document.createElement('p');
        row.textContent = [(track.discNumber || 1) + '.' + (track.trackNumber || '–'), track.trackName, track.artistName].filter(Boolean).join(' · ');
        if (track.trackViewUrl) {
          const link = document.createElement('a');
          link.href = track.trackViewUrl;
          link.textContent = ' Apple Music ↗';
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          row.append(link);
        }
        content.append(row);
      }
      return;
    }
    const profile = results.find(row => row?.wrapperType === 'artist');
    const albums = results.filter(row => row?.collectionName && (!exclude || row.collectionExplicitness !== 'explicit'));
    content.textContent = [profile?.primaryGenreName, translate('Albumok (') + albums.length + ')'].filter(Boolean).join(' · ');
    content.append(share);
    for (const album of albums) {
      const row = document.createElement('p');
      row.textContent = [album.collectionName, String(album.releaseDate || '').slice(0, 4)].filter(Boolean).join(' · ');
      if (Number.isSafeInteger(album.collectionId))
        row.append(detailButton('Album', album.collectionName, album.collectionId, 'song'));
      content.append(row);
    }
  } catch {
    if (request === lookup && !panel.hidden) {
      document.querySelector('#detail-title').textContent = title || translate('Nincs találat');
      content.textContent = translate('A részletek nem érhetők el.');
    }
  } finally {
    clearTimeout(timeout);
  }
}

function resetResults() {
  hideDetails();
  catalog = [];
  visibleTracks = [];
  previewList = [];
  more.hidden = true;
  clearFilters();
  reset.hidden = true;
  document.querySelector('#preview-filter').hidden = true;
  tools.hidden = true;
  results.replaceChildren();
}
filter.oninput = display;
genre.onchange = display;
playable.onchange = display;
reset.onclick = () => { clearFilters(); display(); filter.focus(); };
sort.onchange = display;

async function search(event, savedOnly = false, list = null, songId = null) {
  event?.preventDefault();
  if (modal.open) modal.close();
  currentRequest?.abort();
  currentRequest = null;
  retry.hidden = true;
  busy(false);
  resetResults();
  showingFavorites = savedOnly;
  viewedList = list;
  const selectedIds = songId ? [songId] : list ? list.ids : savedOnly ? [...favoriteIds] : null;
  const term = artist.value.trim();
  if (selectedIds && !selectedIds.length) {
    display();
    return;
  }
  if (!selectedIds && !term) {
    artist.focus();
    message.textContent = translate('Adj meg egy keresőkifejezést.');
    return;
  }
  const request = new AbortController();
  currentRequest = request;
  busy(true);
  const timer = setTimeout(() => request.abort(), 15000);
  message.textContent = translate('Keresés…');
  const attribute = scope.value;
  const region = country.value;
  const exclude = clean.checked;
  if (event) {
    const url = new URL(location.href);
    url.search = new URLSearchParams({ q: term, by: attribute, country: region });
    if (exclude) url.searchParams.set('clean', '1');
    if (url.href !== location.href) history.pushState(null, '', url);
  }
  const query = new URLSearchParams({ term, country: region, explicit: exclude ? 'No' : 'Yes', media: 'music', entity: 'song', attribute, limit: 100 });
  try {
    const path = selectedIds
      ? 'lookup?' + new URLSearchParams({ id: selectedIds.join(','), country: region })
      : 'search?' + query;
    const response = await fetch('https://itunes.apple.com/' + path, { signal: request.signal });
    if (!response.ok) throw new Error(String(response.status));
    const data = await response.json();
    if (currentRequest !== request) return;
    const tracks = catalogTracks(data).filter(track =>
      (!selectedIds || selectedIds.includes(track.trackId)) && (!savedOnly || favoriteIds.has(track.trackId)) && (!exclude || track.trackExplicitness !== 'explicit'));
    if (list) tracks.sort((a, b) => list.ids.indexOf(a.trackId) - list.ids.indexOf(b.trackId));
    if (!selectedIds && tracks.length) rememberSearch({ term, attribute, region, exclude });
    catalog = tracks.map(track => ({ ...track, region, exclude }));
    const genres = new Set(tracks.map(track => track.primaryGenreName).filter(Boolean));
    genre.replaceChildren(new Option(translate('Minden műfaj'), ''), ...[...genres].sort(collator.compare).map(name => new Option(name, name)));
    display();
  } catch (error) {
    if (currentRequest !== request) return;
    message.textContent = request.signal.aborted
      ? translate('A keresés túllépte az időkorlátot.')
      : error.message === '429' ? translate('Túl sok keresés. Próbáld újra egy perc múlva.') : translate('A keresés sikertelen. Próbáld újra később.');
    retry.hidden = false;
    retry.onclick = () => {
      country.value = region;
      clean.checked = exclude;
      scope.value = attribute;
      updateHint();
      artist.value = term;
      if (songId) search(null, false, null, songId);
      else if (list && playlists.includes(list)) search(null, false, list);
      else if (savedOnly) search(null, true);
      else artist.form.requestSubmit();
    };
  } finally {
    clearTimeout(timer);
    if (currentRequest === request) busy(false);
  }
}

artist.form.addEventListener('submit', search);
document.querySelectorAll('#examples button').forEach(button => {
  button.addEventListener('click', () => {
    scope.value = 'artistTerm';
    updateHint();
    artist.value = button.textContent;
    artist.form.requestSubmit();
  });
});
const theme = document.querySelector('#theme');
function readLocal(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('itunes-search:' + key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key, value) {
  try {
    localStorage.setItem('itunes-search:' + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const systemTheme = matchMedia('(prefers-color-scheme: dark)');
let preference = readLocal('dark', null);

function applyTheme() {
  const dark = typeof preference === 'boolean' ? preference : systemTheme.matches;
  document.body.classList.toggle('dark', dark);
  theme.setAttribute('aria-pressed', String(dark));
}
applyTheme();
systemTheme.addEventListener('change', applyTheme);
theme.addEventListener('click', () => {
  preference = !document.body.classList.contains('dark');
  writeLocal('dark', preference);
  applyTheme();
});

function restoreSearch() {
  const params = new URLSearchParams(location.search);
  artist.value = (params.get('q') || '').trim().slice(0, 100);
  scope.value = params.get('by') || 'artistTerm';
  if (!scope.value) scope.value = 'artistTerm';
  country.value = params.get('country') || 'US';
  if (!country.value) country.value = 'US';
  clean.checked = params.get('clean') === '1';
  updateHint();
  if (params.has('item')) {
    currentRequest?.abort();
    currentRequest = null;
    busy(false);
    retry.hidden = true;
    showingFavorites = false;
    viewedList = null;
    resetResults();
    if (modal.open) modal.close();
    message.textContent = '';
    const kind = params.get('item');
    const raw = params.get('id') || '';
    const id = Number(raw);
    if (!/^[1-9][0-9]*$/.test(raw) || !Number.isSafeInteger(id) || !['artist', 'album', 'song'].includes(kind)) {
      message.textContent = translate('Érvénytelen link.');
      return;
    }
    if (kind === 'song') search(null, false, null, id);
    else openDetails(null, '', id, kind === 'album' ? 'song' : 'album');
  } else if (params.get('view') === 'favorites') {
    search(null, true);
  } else if (artist.value) {
    search();
  } else {
    viewedList = null;
    showingFavorites = false;
    currentRequest?.abort();
    currentRequest = null;
    busy(false);
    retry.hidden = true;
    resetResults();
    message.textContent = '';
    if (modal.open) modal.close();
  }
}
window.addEventListener('popstate', restoreSearch);

const remember = document.querySelector('#remember');
const forget = document.querySelector('#forget');
const recent = document.querySelector('#recent');
remember.checked = readLocal('remember', false) === true;
const stored = readLocal('recent', []);
let searches = remember.checked && Array.isArray(stored)
  ? stored.filter(entry => typeof entry?.term === 'string' && Object.hasOwn(hints, entry.attribute)
    && [...country.options].some(option => option.value === entry.region)).slice(0, 5)
  : [];

function renderHistory() {
  forget.hidden = searches.length === 0;
  recent.replaceChildren(...searches.map(entry => {
    const button = document.createElement('button');
    button.textContent = entry.term + ' · ' + entry.region;
    button.title = hints[entry.attribute];
    button.onclick = () => {
      artist.value = entry.term;
      scope.value = entry.attribute;
      country.value = entry.region;
      clean.checked = entry.exclude === true;
      updateHint();
      artist.form.requestSubmit();
    };
    return button;
  }));
}

function saveHistory() {
  const saved = writeLocal('recent', searches);
  const enabled = writeLocal('remember', remember.checked);
  document.querySelector('#history-note').textContent = saved && enabled ? '' : translate('A böngésző nem engedte az előzmények módosítását.');
  renderHistory();
}

function rememberSearch(entry) {
  if (!remember.checked) return;
  searches = [entry, ...searches.filter(old => JSON.stringify(old) !== JSON.stringify(entry))].slice(0, 5);
  saveHistory();
}

forget.onclick = () => { searches = []; saveHistory(); };
remember.onchange = () => {
  if (!remember.checked) searches = [];
  saveHistory();
};
renderHistory();
restoreSearch();
