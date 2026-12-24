// Liest Produkte und Staffelpreise aus den öffentlichen Übersichtsseiten von europesnus.com.
const BASIS = 'https://europesnus.com';
const LISTE = BASIS + '/de-de/collections/all-products?page=';
const DEALS = BASIS + '/de-de/collections/0-99-deals';
const PAUSE_MS = 2500; // Der Shop begrenzt schnelle Abfragen, darum nacheinander mit Pause.

const warte = ms => new Promise(r => setTimeout(r, ms));
const ENT = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
const text = s => s.replace(/<[^>]*>/g, ' ')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&(\w+);/g, (m, n) => ENT[n] ?? m).replace(/\s+/g, ' ').trim();
const cent = s => { // "€1.234,50" -> 123450
  const m = s.match(/€\s*([\d.]+),(\d{2})/);
  return m ? parseInt(m[1].replace(/\./g, ''), 10) * 100 + +m[2] : null;
};

const kartenZahl = html => html.split(/<div id="product-item-/).length - 1;

// Ausverkaufte Artikel zeigt der Shop ohne Preis an, sie werden ausgelassen.
function parseSeite(html) {
  return html.split(/<div id="product-item-/).slice(1).map(k => {
    const handle = k.match(/href="[^"]*\/products\/([^"?#]+)/)?.[1];
    const titel = k.match(/class="product-item__title"[^>]*title="([^"]*)"/)?.[1];
    const preis = k.match(/data-price="(\d+)"/)?.[1];
    if (!handle || !titel || !preis) return null;
    const staffel = [];
    for (const o of k.split(/<div class="qty-tiers__option[ "]/).slice(1)) {
      const menge = +(o.match(/data-qty="(\d+)"/)?.[1] || 0);
      const summe = cent(text(o.slice(0, 700)));
      if (menge && summe != null && !staffel.some(s => s[0] === menge)) staffel.push([menge, summe]);
    }
    if (!staffel.some(s => s[0] === 1)) staffel.push([1, +preis]);
    staffel.sort((a, b) => a[0] - b[0]);
    const mg = k.match(/nic-meter__ring-text"[^>]*>\s*<b>([\d.,]+)/)?.[1];
    const angebot = text(k.match(/<span class="[^"]*badge--sale[^"]*"[^>]*>([\s\S]*?)<\/span>/)?.[1] || '');
    const bild = k.match(/<img[^>]*?src="([^"]+)"/)?.[1];
    return {
      id: handle, name: text(titel), staffel,
      mg: mg ? parseFloat(mg.replace(',', '.')) : null,
      tags: text(k.match(/data-product-tags="([^"]*)"/)?.[1] || '').split(',').filter(Boolean),
      vid: k.match(/data-variant-id="(\d+)"/)?.[1] || null, angebot: angebot || null,
      lager: /^[^>]*data-available="true"/.test(k),
      bild: bild ? text(bild).replace(/^\/\//, 'https://').replace(/width=\d+/, 'width=240') : null,
    };
  }).filter(Boolean);
}

// Eigene Aktionsartikel: Nur die erste Dose je Sorte kostet den Aktionspreis.
function parseDeals(html) {
  return html.split(/<div id="product-item-/).slice(1).map(k => {
    const vid = k.match(/name="id" value="(\d+)"/)?.[1];
    const name = k.match(/class="product-item__title"[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/)?.[1];
    const preis = cent(text(k.slice(k.indexOf('product-item__title')).replace(/<svg[\s\S]*?<\/svg>/g, '')));
    const bild = k.match(/<img[^>]*?src="([^"]+)"/)?.[1], mg = k.match(/nic-meter__ring-text"[^>]*>\s*<b>([\d.,]+)/)?.[1];
    if (!vid || !name || !preis || !/^[^>]*data-available="true"/.test(k)) return null;
    return { id: 'deal-' + vid, vid, name: text(name), staffel: [[1, preis]], mg: mg ? parseFloat(mg.replace(',', '.')) : null, tags: [], lager: true,
      deal: true, angebot: 'Probierpreis, 1 Dose', bild: bild ? text(bild).replace(/^\/\//, 'https://').replace(/width=\d+/, 'width=240') : null };
  }).filter(Boolean);
}

async function holeSeite(url, holen) {
  for (let versuch = 0; ; versuch++) {
    const r = await holen(url);
    if (r.ok) return r.text();
    if (r.status !== 429 || versuch >= 4) throw new Error(`Shop antwortet mit Fehler ${r.status} (${url.split('/').pop()})`);
    await warte(60000 * (versuch + 1)); // Der Shop verlangt dann 60 s Pause (Retry-After)
  }
}

async function holeKatalog({ fortschritt = () => {}, holen = fetch, pause = PAUSE_MS } = {}) {
  const alle = new Map();
  let seiten = 1, erwartet = 0, karten = 0;
  for (let n = 1; n <= seiten; n++) {
    if (n > 1) await warte(pause);
    const html = await holeSeite(LISTE + n, holen);
    const liste = parseSeite(html);
    if (n === 1) {
      const markt = html.match(/Shopify\.country\s*=\s*"(\w+)/)?.[1];
      if (markt && markt !== 'DE') throw new Error(`Der Shop zeigt Preise für ${markt} statt für Deutschland.`);
      erwartet = +(text(html).match(/([\d.]+) Produkte/)?.[1] || '0').replace(/\./g, '');
      if (!liste.length || !erwartet) throw new Error(`Der Shop hat eine unerwartete Seite geliefert: „${text(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '')}“, ${html.length} Zeichen, ${kartenZahl(html)} Karten, ${liste.length} lesbar, Aufbau unbekannt, Markt ${html.match(/Shopify\.country\s*=\s*"(\w+)/)?.[1]}, Sprache ${html.match(/<html[^>]*lang="([^"]+)/)?.[1]}, Anzahl „${text(html).match(/[\d.,]+ (Produkte|products)/i)?.[0]}“`);
      seiten = Math.max(1, ...[...html.matchAll(/[?&;]page=(\d+)/g)].map(m => +m[1]), Math.ceil(erwartet / 36));
    }
    karten += kartenZahl(html);
    liste.forEach(p => alle.set(p.id, p));
    fortschritt({ seite: n, seiten, produkte: alle.size, erwartet });
  }
  // Ein halber Katalog soll nie einen vollständigen ersetzen.
  if (karten < erwartet * 0.95 || alle.size < erwartet * 0.3) throw new Error(`Nur ${karten} von ${erwartet} Produkten geladen.`);
  await warte(pause);
  const deals = parseDeals(await holeSeite(DEALS, holen));
  return { v: 2, stand: new Date().toISOString(), produkte: [...deals, ...alle.values()] };
}
if (typeof module !== 'undefined') module.exports = { holeKatalog, parseSeite, parseDeals };
