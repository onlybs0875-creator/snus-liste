const { holeKatalog } = require('./katalog');
const ziel = process.argv[2] || require('path').join(__dirname, 'katalog.json');
holeKatalog({ fortschritt: f => console.log(JSON.stringify(f)) })
  .then(k => { require('fs').writeFileSync(ziel, JSON.stringify(k)); console.log('fertig', k.produkte.length); })
  .catch(e => { console.error(e.message); process.exit(1); });
