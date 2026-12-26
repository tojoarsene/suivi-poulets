// Lancer : node --test
const test = require('node:test'), assert = require('node:assert');
const C = require('../calculs.js');
const lot = (jours, effectif = 1000) => ({ ferme: 'F', souche: 'S', date: '2026-02-27', effectif, lot: '1', jours });
const proche = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

test('référentiel : 41 jours, courbes croissantes, IC cohérent avec aliment et poids', () => {
  assert.equal(C.REFERENTIEL.length, 41);
  let cum = 0;
  C.REFERENTIEL.forEach((r, i) => {
    assert.equal(r.age, i);
    if (i > 1) for (const k of ['mortalite', 'aliment', 'poids', 'ic']) assert.ok(r[k] > C.REFERENTIEL[i - 1][k], `J${i} ${k}`);
    cum += r.aliment || 0;
    if (i) proche(cum / r.poids, r.ic, 0.045);
  });
});
test('mortalité, vivants, IC sur pesée', () => {
  const r = C.calculer(lot({ 1: { morts: 10, aliment: 14 }, 2: { morts: 9, aliment: 20, poids: 80 } })).lignes[2];
  assert.equal(r.vivants, 981);
  proche(r.mortJour, 9 / 990 * 100);
  proche(r.mortCumul, 1.9);
  proche(r.ecartMort, 1.55);
  proche(r.biomasse, 78.48);
  proche(r.ic, 34 / 78.48);
});
test('sans pesée : estimation par IC standard, puis recalée après pesée ; pas de faux IC réel', () => {
  const j = { 1: { morts: 0, aliment: 14 }, 2: { morts: 0, aliment: 17, poids: 70 }, 3: { morts: 0, aliment: 21 } };
  const L = C.calculer(lot(j)).lignes;
  proche(L[1].poids, 14 / 0.23); assert.ok(L[1].poidsEstime); assert.equal(L[1].ic, null);
  proche(L[3].poids, 52 / (0.55 * (31 / 70) / 0.41));
  assert.equal(L[4].poids, null);
});
test('sans effectif : aucun taux, pas d\'erreur ; tous morts : pas de division par zéro', () => {
  assert.equal(C.calculer(lot({ 1: { morts: 2, aliment: 3 } }, null)).lignes[1].mortCumul, null);
  const r = C.calculer(lot({ 1: { morts: 10, aliment: 1, poids: 50 } }, 10)).lignes[1];
  assert.equal(r.vivants, 0); assert.equal(r.ic, null);
});
test('jours manquants signalés', () => {
  const a = C.calculer(lot({ 5: { morts: 0, aliment: 9 } })).alertes.join(' ');
  assert.match(a, /Aliment non saisi : J1–J4/);
});
test('nombres et dates', () => {
  assert.equal(C.lireNombre('12,5'), 12.5); assert.equal(C.lireNombre('1 250'), 1250);
  assert.equal(C.lireNombre(''), null); assert.ok(Number.isNaN(C.lireNombre('-3'))); assert.ok(Number.isNaN(C.lireNombre('1,5', true)));
  assert.equal(C.dateDuJour('2026-02-27', 2), '2026-03-01'); assert.equal(C.ageAu('2026-02-27', '2026-03-01'), 2);
});
test('CSV aller-retour, textes piégeux compris', () => {
  const l = lot({ 1: { morts: 0, aliment: 14.25, poids: null, note: '=1+1; "vaccin"' }, 7: { morts: 3, aliment: null, poids: 185.5, note: '' } });
  l.ferme = 'Ferme; "Avaratra"';
  const r = C.normaliser(C.lireCSV(C.versCSV(l)));
  assert.deepEqual({ ...r, id: 0 }, { ...C.normaliser(l), id: 0 });
  assert.throws(() => C.lireCSV('a;b\n1;2'));
  assert.throws(() => C.normaliser(lot({ 1: { morts: 'abc' } })), /J1, morts/);
});
const std = (n, f = {}) => { // lot qui suit exactement le standard d'aliment, sans mort
  const j = {};
  for (let a = 1; a <= n; a++) j[a] = { morts: 0, aliment: C.REFERENTIEL[a].aliment, ...(f[a] || {}) };
  return lot(j);
};
const titres = (l, jour) => C.conseils(l, C.calculer(l), C.dateDuJour(l.date, jour)).map(c => c.niveau + ':' + c.titre).join('|');
test('conseils : lot normal', () => {
  const t = titres(std(8, { 7: { poids: 189 } }), 8);
  assert.match(t, /^bon:/); assert.doesNotMatch(t, /urgent:|corriger:|Pèse/);
  assert.match(t, /Prévois environ 414 kg/); // (44+49+53+59+64+70+75) g × 1000
});
test('conseils : pic de mortalité, chute de consommation, retard de poids', () => {
  assert.match(titres(std(10, { 7: { poids: 189 }, 10: { morts: 8 } }), 10), /^urgent:Mortalité anormale/);
  assert.match(titres(std(10, { 10: { aliment: 30 } }), 10), /urgent:La consommation chute/);
  assert.match(titres(std(14, { 14: { poids: 440 } }), 14), /Poids en retard/);
  assert.doesNotMatch(titres(std(10, { 10: { morts: 1 } }), 10), /urgent/);
});
test('conseils : données manquantes, lot vide, lot terminé', () => {
  const l = std(10, { 10: { poids: 200 } }); delete l.jours[4];
  const t = titres(l, 10); assert.match(t, /Complète/); assert.doesNotMatch(t, /IC élevé/);
  assert.match(titres(lot({}, null), 0), /effectif/);
  assert.match(titres(lot({}), 5), /Saisies en retard/);
  assert.doesNotMatch(titres(std(40), 60), /°C|Pèse|Prévois|retard/);
  assert.equal(C.temperatureVisee(0), 33); assert.equal(C.temperatureVisee(40), 18);
});
