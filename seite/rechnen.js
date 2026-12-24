// Alle Beträge in Cent. staffel = [[Menge, Paketpreis], ...], aufsteigend nach Menge.
(function (g) {
  const AUF = 0; // Kein Aufschlag. Früher gespeicherte Bestellungen haben ihren eigenen Wert (auf) dabei.
  const stufe = (staffel, menge) => staffel.filter(s => s[0] <= menge).pop() || staffel[0];
  // stufenMenge: Dosen, die für den Rabatt zählen. Der Shop zählt alle Sorten einer Marke zusammen
  // (am 24.12.2026 im Warenkorb des Shops geprüft).
  const einzel = (staffel, stufenMenge, auf = AUF) => { const [m, summe] = stufe(staffel, stufenMenge); return summe / m + auf; };
  const summe = (staffel, menge, stufenMenge = menge, auf = AUF) => Math.round(einzel(staffel, stufenMenge, auf) * menge);
  const zaehlt = (posten, p) => p.gruppe ? posten.reduce((a, x) => a + (x.gruppe === p.gruppe ? x.menge : 0), 0) : p.menge;
  function rechne(posten, versand = 0, auf = AUF) {
    const ware = posten.reduce((a, p) => a + summe(p.staffel, p.menge, zaehlt(posten, p), auf), 0);
    const ohne = posten.reduce((a, p) => a + (p.staffel[0][1] + auf) * p.menge, 0);
    return { dosen: posten.reduce((a, p) => a + p.menge, 0), ware, gespart: Math.max(0, ohne - ware), versand, gesamt: ware + versand };
  }
  function naechste(staffel, stufenMenge) {
    const n = staffel.find(s => s[0] > stufenMenge);
    return n && n[1] / n[0] < einzel(staffel, stufenMenge, 0) - 0.5 ? { fehlt: n[0] - stufenMenge, ab: n[0], einzel: n[1] / n[0] + AUF } : null;
  }
  // Gleiche Marke und gleiches Rabattschema. Sonderaktionen wie "Dose der Woche" zählen getrennt.
  const gruppe = (marke, staffel) => marke + '|' + staffel.map(([m, s]) => m + ':' + 5 * Math.round(20 * (1 - s / m / staffel[0][1]))).join(' ');
  // "4,50", "4.50", "1.234,50" -> Cent; null bei ungültiger Eingabe
  function centAus(t) {
    let s = String(t).replace(/[€\s]/g, '');
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    return /^\d{1,6}(\.\d{1,2})?$/.test(s) ? Math.round(parseFloat(s) * 100) : null;
  }
  const api = { AUF, einzel, summe, zaehlt, rechne, naechste, gruppe, centAus };
  if (typeof module !== 'undefined') module.exports = api; else g.R = api;
})(globalThis);
