const english = {
  "Link másolása": "Copy link",
  "Link másolva": "Link copied",
  "Megosztható link": "Shareable link",
  "Nincs találat": "No results",
  "Érvénytelen link.": "Invalid link.",
  "Lejátszási listák": "Playlists",
  "Új lista": "New playlist",
  "Kiválasztott lista": "Selected playlist",
  "Megnyitás": "Open",
  "Átnevezés": "Rename",
  "Lista törlése": "Delete playlist",
  "Eltávolítás a listáról": "Remove from playlist",
  "Hozzáadás a listához": "Add to playlist",
  "Egy listán legfeljebb 100 dal lehet.": "Each playlist can contain up to 100 songs.",
  "Lista neve": "Playlist name",
  "Válassz egyedi, legfeljebb 60 karakteres nevet.": "Choose a unique name up to 60 characters.",
  "Törlöd ezt a lejátszási listát?": "Delete this playlist?",
  "A lista üres.": "This playlist is empty.",
  "Elérhető dalok": "Available tracks",
  "iTunes · Zenekereső": "iTunes · Music Search",
  "Kedvencek (0)": "Favorites (0)",
  "Sötét mód": "Dark mode",
  "Mit hallgatnál?": "What would you like to hear?",
  "Keresés típusa": "Search by",
  "Előadó": "Artist",
  "Dalcím": "Song title",
  "Előadó neve": "Artist name",
  "Előadó vagy zenekar neve": "Artist or band name",
  "Dal címe": "Song title",
  "Album címe": "Album title",
  "Keresés": "Search",
  "Régió": "Region",
  "Egyesült Államok": "United States",
  "Magyarország": "Hungary",
  "Egyesült Királyság": "United Kingdom",
  "Németország": "Germany",
  "Ausztria": "Austria",
  "Explicit dalok kizárása": "Exclude explicit songs",
  "Próbáld ki": "Try",
  "Korábbi keresések": "Recent searches",
  "Az utolsó öt keresés megjegyzése ezen az eszközön": "Remember the last five searches on this device",
  "Előzmények törlése": "Clear history",
  "Kedvencek importálása": "Import favorites",
  "Exportálás": "Export",
  "Lista ürítése": "Clear favorites",
  "Keresés leállítása": "Cancel search",
  "Újrapróbálkozás": "Try again",
  "Szűrés a találatokban": "Filter results",
  "Műfaj": "Genre",
  "Találatok rendezése": "Sort results",
  "Relevancia": "Relevance",
  "Cím szerint": "Title",
  "Legújabb elöl": "Newest first",
  "Legrégebbi elöl": "Oldest first",
  "Legrövidebb elöl": "Shortest first",
  "Csak hangmintával": "With previews only",
  "Szűrők törlése": "Reset filters",
  "Bezárás": "Close",
  "További dalok": "More songs",
  "Belehallgatás": "Preview",
  "← Előző": "← Previous",
  "Következő →": "Next →",
  "Keresés leállítva.": "Search canceled.",
  "A lejátszás nem indult el. Próbáld újra a lejátszóban.": "Playback could not start. Try again in the player.",
  "Nincs előzetes": "No preview",
  "Kedvenc – ": "Favorite – ",
  "Legfeljebb 100 kedvencet menthetsz.": "You can save up to 100 favorites.",
  "Kedvencek (": "Favorites (",
  "A lista csak ezen az oldalon marad meg.": "Favorites will only last until you leave this page.",
  "Importálás kész.": "Import complete.",
  "Érvénytelen kedvenclista.": "Invalid favorites file.",
  "Törlöd az összes kedvencet erről az eszközről?": "Clear all favorites on this device?",
  "További dalok (": "More songs (",
  "Nincs találat a megadott szűrőkkel.": "No songs match these filters.",
  "Még nincs kedvenc dalod.": "No favorites yet.",
  "Kedvencek ebben a régióban a beállított szűrőkkel: ": "Matching favorites in this region: ",
  "Találatok száma: ": "Results: ",
  "Nincs találat. Próbálj másik kifejezést.": "No results. Try a different search.",
  "Betöltés…": "Loading…",
  "Dalok (": "Songs (",
  "Albumok (": "Albums (",
  "A részletek nem érhetők el.": "Details are unavailable.",
  "Adj meg egy keresőkifejezést.": "Enter a search term.",
  "Keresés…": "Searching…",
  "Minden műfaj": "All genres",
  "A keresés túllépte az időkorlátot.": "Search timed out.",
  "Túl sok keresés. Próbáld újra egy perc múlva.": "Too many searches. Try again in a minute.",
  "A keresés sikertelen. Próbáld újra később.": "Search failed. Try again later.",
  "A böngésző nem engedte az előzmények módosítását.": "Your browser blocked changes to search history."
};

const langButton = document.querySelector('#language');
let language = new URLSearchParams(location.search).get('lang');
try {
  language ||= localStorage.getItem('itunes-search:language');
} catch { /* The URL works without storage. */ }
const isEnglish = language === 'en';

function translate(text) {
  return isEnglish && Object.hasOwn(english, text) ? english[text] : text;
}

function translateStatic(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const label = node.data.trim();
    if (label) node.data = node.data.replace(label, translate(label));
  }
  for (const element of root.querySelectorAll('[title],[aria-label],[placeholder]')) {
    for (const key of ['title', 'aria-label', 'placeholder']) {
      if (element.hasAttribute(key)) element.setAttribute(key, translate(element.getAttribute(key)));
    }
  }
}

if (isEnglish) {
  document.documentElement.lang = 'en';
  document.title = translate(document.title);
  translateStatic(document.body);
  translateStatic(document.querySelector('#song').content);
  langButton.lang = 'hu';
  langButton.textContent = 'Magyar';
}
langButton.onclick = () => {
  const nextLanguage = isEnglish ? 'hu' : 'en';
  const url = new URL(location.href);
  try {
    localStorage.setItem('itunes-search:language', nextLanguage);
    url.searchParams.delete('lang');
  } catch {
    url.searchParams.set('lang', nextLanguage);
  }
  location.replace(url.href);
};
