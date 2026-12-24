const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const euro = c => (c / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const datum = d => new Date(d).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
const kurz = d => new Date(d).toLocaleString('de-DE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
const MUELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15"/></svg>';
const GRATIS_AB = 4000; // Gratisversand in Deutschland laut Shop, Stand 24.12.2026
const LEER = { liste: [], spaeter: [], archiv: [], versand: 0 };

let z = { ...LEER, ...JSON.parse(localStorage.getItem('zustand') || '{}') };
const ALT_NACH = 3 * 3600e3; // so oft gleicht sich die App von selbst ab
let kat = { produkte: [] }, tab = 'shop', nur = '', sichtbar = 60, toastZeit, laedt = false;
const sichern = () => localStorage.setItem('zustand', JSON.stringify(z));

function toast(t, zurueck) {
  const vorher = zurueck;
  $('#toast').innerHTML = `<span>${esc(t)}</span>${vorher ? '<button>Rückgängig</button>' : ''}`;
  $('#toast').hidden = false;
  if (vorher) $('#toast button').onclick = () => { z = JSON.parse(vorher); $('#toast').hidden = true; zeichne(); };
  clearTimeout(toastZeit); toastZeit = setTimeout(() => { $('#toast').hidden = true; }, vorher ? 7000 : 2500);
}

function markeVon(p) {
  const n = p.name.toLowerCase();
  const t = p.tags.filter(t => t.length > 1 && (n + ' ').startsWith(t.toLowerCase() + ' ')).sort((a, b) => b.length - a.length)[0];
  return (t || p.name.split(' ')[0]).toUpperCase();
}
// Aus "15% Rabatt beim Kauf von 10 Dosen – endet am Dec 27" wird "15 % ab 10 Dosen, bis 27.12."
const MON = { jan: 1, feb: 2, mar: 3, 'mär': 3, apr: 4, may: 5, mai: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, dez: 12 };
function angebotText(t) {
  return t.replace(/(\d+)\s*%/g, '$1 %').replace(/Rabatt (beim Kauf von|ab)/i, 'ab').replace(/DOSEN/, 'Dosen').replace(/\s*[–-]\s*endet am\s+(.+)$/i, (_, d) => {
    const tag = d.match(/\d+/)?.[0], m = MON[d.match(/[a-zä]{3}/i)?.[0].toLowerCase()];
    return ', bis ' + (tag && m ? `${tag}.${m}.` : d);
  }).replace(/^Dose der Woche$/i, 'Dose der Woche');
}
function setzeKatalog(k) {
  kat = { stand: k.stand, produkte: k.produkte.filter(p => p.staffel[0][1] > 0).map(p => { const marke = markeVon(p); return { ...p, marke, gruppe: R.gruppe(marke, p.staffel) }; }) };
  const nach = new Map(kat.produkte.map(p => [p.id, p]));
  for (const p of [...z.liste, ...z.spaeter]) if (!p.eigen) {
    const n = nach.get(p.id);
    if (n) Object.assign(p, { name: n.name, staffel: n.staffel, vid: n.vid, angebot: n.angebot, mg: n.mg, bild: n.bild, lager: n.lager, marke: n.marke, gruppe: n.gruppe }); else p.lager = false;
  }
  const zahl = {}; kat.produkte.forEach(p => { zahl[p.marke] = (zahl[p.marke] || 0) + 1; });
  const wahl = $('#marke').value;
  $('#marke').innerHTML = '<option value="">Alle Marken</option>' + Object.keys(zahl).sort().map(m => `<option value="${esc(m)}">${esc(m)} (${zahl[m]})</option>`).join('');
  $('#marke').value = zahl[wahl] ? wahl : '';
  zeigeStand();
}

function zeigeStand(text, art = '') {
  $('#abgleich').className = art;
  $('#abgleich span').textContent = text || 'Europesnus, Stand ' + kurz(kat.stand);
}
async function abgleichen(vonHand) {
  if (laedt) return;
  laedt = true; zeigeStand('Verbinde mit Europesnus …', 'laedt');
  try {
    setzeKatalog(await api.aktualisieren());
    if (!document.activeElement?.matches('input[type=number]') && !$('#dialog').open) zeichne();
    if (vonHand) toast('Neuester Stand geladen');
  } catch (f) {
    zeigeStand('Nicht verbunden, Stand ' + kurz(kat.stand), 'fehlt');
    if (vonHand) toast('Europesnus ist gerade nicht erreichbar. Die letzten Preise bleiben.');
  }
  laedt = false;
}
const mengenfeld = (n, einer) => `<span class="menge"><button data-tu="minus" aria-label="${n > 1 ? 'Eins weniger' : 'Entfernen'}">${n > 1 ? '−' : MUELL}</button>${einer ? '<b>1</b>'
  : `<input type="number" min="1" max="9999" value="${n}" aria-label="Menge"><button data-tu="plus" aria-label="Eins mehr">+</button>`}</span>`;
const marker = p => p.angebot ? `<span class="marker">${esc(angebotText(p.angebot))}</span>` : '';
const bild = p => p.bild ? `<img class="bild" src="${esc(p.bild)}" alt="" loading="lazy">` : `<div class="bild ersatz">${esc(p.name[0])}</div>`;

function zeichneShop() {
  const worte = $('#suche').value.toLowerCase().split(/\s+/).filter(Boolean), m = $('#marke').value, s = $('#sortierung').value;
  const [von, bis] = ($('#staerke').value || '-').split('-').map(Number);
  let l = kat.produkte.filter(p => (nur === 'deal' ? p.deal : nur === 'angebot' ? p.angebot : !p.deal) && (!m || p.marke === m)
    && (!bis || (p.mg != null && (p.mg > von || (von === 0 && p.mg === 0)) && p.mg <= bis))
    && worte.every(w => (p.name + ' ' + p.tags.join(' ')).toLowerCase().includes(w)));
  if (s === 'auf') l.sort((a, b) => a.staffel[0][1] - b.staffel[0][1]);
  if (s === 'ab') l.sort((a, b) => b.staffel[0][1] - a.staffel[0][1]);
  if (s === 'name') l.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  $('#treffer').textContent = `${l.length} Produkte`;
  document.querySelectorAll('[data-nur]').forEach(b => b.setAttribute('aria-pressed', b.dataset.nur === nur));
  $('#mehr').hidden = l.length <= sichtbar;
  $('#gitter').innerHTML = l.slice(0, sichtbar).map(kachel).join('') || '<p class="leer">Nichts gefunden. Ändere die Suche oder die Filter.</p>';
}

function kachel(p) {
  const da = z.liste.find(x => x.id === p.id), s = p.staffel.find(s => s[0] === 10);
  const zehn = s && s[1] < 10 * p.staffel[0][1] ? `10 für ${euro(R.summe(p.staffel, 10))}` : '';
  return `<article class="produkt" data-id="${esc(p.id)}">${marker(p)}${bild(p)}
    <h3>${esc(p.name)}</h3><div class="klein">${p.mg != null ? esc(String(p.mg).replace('.', ',')) + ' mg pro Beutel' : '&nbsp;'}</div>
    <div class="geld"><span class="preis">${euro(R.summe(p.staffel, 1))}</span><span class="klein">${zehn}</span></div>
    ${da ? mengenfeld(da.menge, p.deal) : `<button class="voll" data-tu="rein" aria-label="${esc(p.name)} hinzufügen">Hinzufügen</button>`}</article>`;
}

function zeile(p, spaeter) {
  const zahl = spaeter ? p.menge : R.zaehlt(z.liste, p), n = R.naechste(p.staffel, zahl);
  return `<div class="zeile" data-id="${esc(p.id)}" data-wo="${spaeter ? 'spaeter' : 'liste'}">${bild(p)}<div>
    <h3>${esc(p.name)}</h3>
    <div>${p.eigen ? '<span class="klein">Eigenes Produkt</span>' : p.lager ? `<span class="lager">Auf Lager</span> ${marker(p)}` : '<span class="weg">Zurzeit nicht verfügbar</span>'}</div>
    ${p.mg != null ? `<div class="klein">${esc(String(p.mg).replace('.', ','))} mg pro Beutel</div>` : ''}
    ${!spaeter && n ? `<div class="hinweis">Noch ${n.fehlt} ${esc(p.marke)} bis zum ${n.ab}er-Preis (${euro(n.einzel)} pro Stück, Sorten mischbar)</div>` : ''}
    <div class="tun">${spaeter ? '<button class="rand" data-tu="zurueck">In die Liste</button>' : mengenfeld(p.menge, p.deal)}
      <button class="link" data-tu="loeschen">Löschen</button>
      ${spaeter ? '' : '<button class="link" data-tu="parken">Für später speichern</button>'}
      ${p.eigen ? '<button class="link" data-tu="aendern">Bearbeiten</button>' : `<a class="link" target="_blank" href="https://europesnus.com/de-de/${p.deal ? 'collections/0-99-deals' : 'products/' + encodeURIComponent(p.id)}">Im Shop ansehen</a>`}</div>
    </div><div class="rechts"><div class="preis">${euro(R.summe(p.staffel, p.menge, zahl))}</div><div class="klein">${euro(R.einzel(p.staffel, zahl))} pro Stück</div></div></div>`;
}

const kaufbar = p => !p.eigen && p.lager && p.vid;
function zeichneListe() {
  const r = R.rechne(z.liste, z.versand), shop = R.rechne(z.liste.filter(p => !p.eigen), 0, 0).ware; // Gratisversand richtet sich nach dem echten Shop-Preis
  $('#posten').innerHTML = z.liste.map(p => zeile(p)).join('') || '<div class="leer">Deine Liste ist leer.<br><button class="voll" data-tab="shop">Produkte aussuchen</button></div>';
  $('#spaeterkarte').hidden = !z.spaeter.length;
  $('#spaeter').innerHTML = z.spaeter.map(p => zeile(p, true)).join('');
  $('#kasse').innerHTML = `<h2>Zusammenfassung</h2>
    <div class="reihe"><span>Artikel (${r.dosen})</span><span>${euro(r.ware)}</span></div>
    ${r.gespart ? `<div class="reihe hinweis"><span>Mengenrabatt gespart</span><span>${euro(r.gespart)}</span></div>` : ''}
    <label class="reihe"><span>Versand</span><input id="versand" inputmode="decimal" value="${(z.versand / 100).toFixed(2).replace('.', ',')}"></label>
    <div class="klein">${shop >= GRATIS_AB ? 'Ab 40 € ist der Versand in Deutschland gratis.' : shop ? `Noch ${euro(GRATIS_AB - shop)} bis zum Gratisversand (ab 40 € in Deutschland). Sonst trag die Kosten hier ein.` : 'Trag die Versandkosten hier ein.'}</div>
    <div class="reihe gesamt"><span>Gesamt</span><span id="gesamt">${euro(r.gesamt)}</span></div>
    <button class="voll" id="bestellen" ${z.liste.some(kaufbar) ? '' : 'disabled'}>In den Europesnus-Warenkorb</button>
    <button class="rand" id="speichern" ${z.liste.length ? '' : 'disabled'}>Bestellung speichern</button>
    <button class="link" id="kopieren" ${z.liste.length ? '' : 'disabled'}>Liste kopieren</button>
    ${z.liste.length ? '<button class="link" id="leeren">Liste leeren</button>' : ''}`;
}

function zeichneArchiv() {
  $('#archiv').innerHTML = z.archiv.map(b => { const auf = b.auf ?? 0, r = R.rechne(b.posten, b.versand, auf); return `<div class="karte" data-b="${esc(b.id)}">
    <div class="titel"><div><h2>${esc(b.name)}</h2><span class="klein">${datum(b.am)}, ${r.dosen} Stück</span></div><div class="preis">${euro(r.gesamt)}</div></div>
    <ul>${b.posten.map(p => `<li><span>${p.menge} × ${esc(p.name)}</span><span>${euro(R.summe(p.staffel, p.menge, R.zaehlt(b.posten, p), auf))}</span></li>`).join('')}
    ${b.versand ? `<li><span>Versand</span><span>${euro(b.versand)}</span></li>` : ''}</ul>
    <div class="tun"><button class="rand" data-tu="nochmal">Nochmal in die Liste</button><button class="link" data-tu="weg">Löschen</button></div></div>`; }).join('')
    || '<div class="karte leer">Noch nichts gespeichert. Stell unter „Meine Liste“ etwas zusammen und speichere es.</div>';
}

function zeichne() {
  sichern();
  const r = R.rechne(z.liste, z.versand);
  $('#zahl').textContent = r.dosen; 
  document.querySelectorAll('main>section').forEach(s => { s.hidden = s.id !== tab; });
  document.querySelectorAll('nav button').forEach(b => b.toggleAttribute('aria-current', b.dataset.tab === tab));
  ({ shop: zeichneShop, liste: zeichneListe, bestellungen: zeichneArchiv })[tab]();
}

function rein(p, menge) {
  const da = z.liste.find(x => x.id === p.id);
  if (p.deal) menge = da ? 0 : 1; // Probierpreis gilt nur für eine Dose
  if (da) da.menge = Math.min(9999, da.menge + menge);
  else z.liste.push({ id: p.id, name: p.name, staffel: p.staffel, mg: p.mg, bild: p.bild, lager: p.lager, vid: p.vid, angebot: p.angebot, deal: p.deal, eigen: p.eigen, marke: p.marke, gruppe: p.gruppe, menge });
}

function frage(html, fertig) {
  const f = $('#dialog form');
  f.innerHTML = html + '<p class="fehler" role="alert" hidden></p><div class="knoepfe"><button type="button" class="rand">Abbrechen</button><button class="voll">Speichern</button></div>';
  f.querySelector('.rand').onclick = () => $('#dialog').close();
  f.onsubmit = e => {
    const fehler = fertig(new FormData(f));
    if (fehler) { e.preventDefault(); f.querySelector('.fehler').textContent = fehler; f.querySelector('.fehler').hidden = false; } else zeichne();
  };
  $('#dialog').showModal();
}
function eigenes(p) {
  frage(`<h2>${p ? 'Produkt bearbeiten' : 'Eigenes Produkt'}</h2><label>Name<input name="name" maxlength="120" value="${esc(p?.name)}"></label>
    <label>Preis pro Stück in € (${euro(R.AUF)} kommen dazu)<input name="preis" inputmode="decimal" placeholder="4,50" value="${p ? (p.staffel[0][1] / 100).toFixed(2).replace('.', ',') : ''}"></label>
    ${p ? '' : '<label>Menge<input name="menge" type="number" min="1" max="9999" value="1"></label>'}`, d => {
    const name = d.get('name').trim(), c = R.centAus(d.get('preis'));
    if (!name) return 'Bitte gib einen Namen ein.';
    if (c == null) return 'Bitte gib einen Preis wie 4,50 ein.';
    if (p) Object.assign(p, { name, staffel: [[1, c]] });
    else rein({ id: 'eigen-' + crypto.randomUUID(), name, staffel: [[1, c]], mg: null, bild: null, lager: true, eigen: true }, Math.max(1, Math.min(9999, Math.floor(+d.get('menge')) || 1)));
  });
}

// Nur die eine Kachel neu zeichnen, damit Bilder und Tastaturfokus ruhig bleiben.
function kachelNeu(karte, p, tu) {
  sichern(); $('#zahl').textContent = R.rechne(z.liste).dosen;
  karte.insertAdjacentHTML('afterend', kachel(p));
  const neu = karte.nextElementSibling; karte.remove();
  (neu.querySelector(`[data-tu=${tu}]`) || neu.querySelector('[data-tu=plus],[data-tu=rein],[data-tu=minus]')).focus();
}
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || b.closest('#toast')) return;
  $('#toast').hidden = true; // Rückgängig gilt nur für die letzte Aktion
  if (b.dataset.tab) { tab = b.dataset.tab; scrollTo(0, 0); return zeichne(); }
  const vorher = JSON.stringify(z), tu = b.dataset.tu;
  const karte = b.closest('.produkt'), reihe = b.closest('.zeile'), best = b.closest('[data-b]');
  if (karte && tu) {
    const p = kat.produkte.find(x => x.id === karte.dataset.id), da = z.liste.find(x => x.id === p.id);
    if (tu === 'minus' && da.menge > 1) da.menge--;
    else if (tu === 'minus') z.liste.splice(z.liste.indexOf(da), 1);
    else rein(p, 1);
    return kachelNeu(karte, p, tu);
  }
  if (reihe) {
    const l = z[reihe.dataset.wo], i = l.findIndex(x => x.id === reihe.dataset.id), p = l[i];
    if (tu === 'plus') p.menge = Math.min(9999, p.menge + 1);
    if (tu === 'minus' && p.menge > 1) p.menge--;
    else if (tu === 'minus' || tu === 'loeschen') { l.splice(i, 1); toast(`${p.name} gelöscht`, vorher); }
    if (tu === 'parken') { l.splice(i, 1); const da = z.spaeter.find(x => x.id === p.id); if (da) da.menge += p.menge; else z.spaeter.push(p); }
    if (tu === 'zurueck') { l.splice(i, 1); rein(p, p.menge); }
    if (tu === 'aendern') return eigenes(p);
    return zeichne();
  }
  if (best) {
    const i = z.archiv.findIndex(x => x.id === best.dataset.b);
    if (tu === 'weg') { toast(`${z.archiv[i].name} gelöscht`, vorher); z.archiv.splice(i, 1); }
    if (tu === 'nochmal') {
      // Heutige Preise nehmen, wenn es das Produkt im Katalog noch gibt.
      z.archiv[i].posten.forEach(p => rein(p.eigen ? p : kat.produkte.find(x => x.id === p.id) || { ...p, lager: false }, p.menge));
      tab = 'liste'; toast('In die Liste übernommen, mit aktuellen Preisen', vorher);
    }
    return zeichne();
  }
  if ('nur' in b.dataset) { nur = b.dataset.nur; sichtbar = 60; zeichneShop(); }
  if (b.id === 'bestellen') {
    const l = z.liste.filter(kaufbar), rest = z.liste.length - l.length;
    window.open('https://europesnus.com/de-de/cart/' + l.map(p => `${p.vid}:${p.menge}`).join(',') + '?storefront=true');
    toast(rest ? `Warenkorb geöffnet. ${rest} Produkt${rest > 1 ? 'e fehlen' : ' fehlt'}, weil es das im Shop nicht gibt.` : 'Warenkorb im Browser geöffnet');
  }
  if (b.id === 'mehr') { sichtbar += 60; zeichneShop(); }
  if (b.id === 'eigenes') eigenes();
  if (b.id === 'leeren') { z.liste = []; zeichne(); toast('Liste geleert', vorher); }
  if (b.id === 'speichern') frage(`<h2>Bestellung speichern</h2><label>Name<input name="name" maxlength="80" value="Bestellung ${esc(new Date().toLocaleDateString('de-DE'))}"></label>`, d => {
    const name = d.get('name').trim(); if (!name) return 'Bitte gib einen Namen ein.';
    z.archiv.unshift({ id: crypto.randomUUID(), name, am: new Date().toISOString(), versand: z.versand, auf: R.AUF, posten: z.liste });
    z.liste = []; z.versand = 0; tab = 'bestellungen'; toast('Bestellung gespeichert', vorher);
  });
  if (b.id === 'kopieren') {
    const r = R.rechne(z.liste, z.versand);
    await api.kopieren([...z.liste.map(p => `${p.menge} × ${p.name}: ${euro(R.summe(p.staffel, p.menge, R.zaehlt(z.liste, p)))}`), `Versand: ${euro(r.versand)}`, `Gesamt: ${euro(r.gesamt)}`].join('\n'));
    toast('Liste kopiert');
  }
  if (b.id === 'abgleich') abgleichen(true);
});
document.addEventListener('change', e => {
  $('#toast').hidden = true;
  const karte = e.target.closest('.produkt');
  if (karte) {
    const p = kat.produkte.find(x => x.id === karte.dataset.id);
    z.liste.find(x => x.id === p.id).menge = Math.max(1, Math.min(9999, Math.floor(+e.target.value) || 1));
    return kachelNeu(karte, p, 'plus');
  }
  if (e.target.closest('.menge')) {
    z.liste.find(x => x.id === e.target.closest('.zeile').dataset.id).menge = Math.max(1, Math.min(9999, Math.floor(+e.target.value) || 1)); zeichne();
  }
  if (e.target.id === 'versand') {
    const c = e.target.value.trim() ? R.centAus(e.target.value) : 0;
    if (c == null) toast('Bitte gib den Versand wie 4,99 ein.'); else z.versand = c;
    zeichne();
  }
});
$('#shop').addEventListener('input', e => { if (e.target.type === 'number') return; sichtbar = 60; zeichneShop(); });

const faellig = () => Date.now() - new Date(kat.stand) > ALT_NACH;
api.fortschritt(f => zeigeStand(`Abgleich ${Math.round(100 * f.seite / f.seiten)} %`, 'laedt'));
api.katalog().then(k => {
  setzeKatalog(k); zeichne();
  if (faellig()) abgleichen();
  setInterval(() => { if (faellig()) abgleichen(); }, 15 * 60e3);
});
