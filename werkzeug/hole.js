const { holeKatalog } = require('./katalog');
const ziel = process.argv[2] || require('path').join(__dirname, 'katalog.json');
// Rechner im Ausland bekommen sonst die Seite ihres Landes. Das Cookie ist die Länderauswahl des Shops.
const holen = url => fetch(url, { headers: { cookie: 'localization=DE', 'accept-language': 'de-DE' } });
holeKatalog({ holen, fortschritt: f => console.log(JSON.stringify(f)) })
  .then(k => { require('fs').writeFileSync(ziel, JSON.stringify(k)); console.log('fertig', k.produkte.length); })
  .catch(e => { console.error(e.message); process.exit(1); });
