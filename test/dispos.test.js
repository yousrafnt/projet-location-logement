const test = require('node:test');
const assert = require('node:assert');
const D = require('../server/lib/dispos');

const d = (s) => new Date(s + 'T00:00:00Z');
const p = (a, b) => ({ date_debut: d(a), date_fin: d(b) });
const txt = (ps) => ps.map((x) => `${x.date_debut.toISOString().slice(0, 10)}>${x.date_fin.toISOString().slice(0, 10)}`);

test('parseDate accepte les dates valides et refuse le reste', () => {
  assert.ok(D.parseDate('2026-12-15'));
  assert.strictEqual(D.parseDate('2026-02-30'), null);
  assert.strictEqual(D.parseDate('15/12/2026'), null);
  assert.strictEqual(D.parseDate({ $ne: 1 }), null);
});

test('réservation : 12->23 moins 15->18 donne deux morceaux', () => {
  const r = D.retirer([p('2026-12-12', '2026-12-23')], d('2026-12-15'), d('2026-12-18'));
  assert.deepStrictEqual(txt(r), ['2026-12-12>2026-12-15', '2026-12-18>2026-12-23']);
});

test('réservation de toute la période : plus rien', () => {
  assert.deepStrictEqual(D.retirer([p('2026-12-12', '2026-12-23')], d('2026-12-12'), d('2026-12-23')), []);
});

test('retirer ne touche pas les périodes voisines', () => {
  const r = D.retirer([p('2026-12-01', '2026-12-05'), p('2026-12-10', '2026-12-20')], d('2026-12-12'), d('2026-12-14'));
  assert.deepStrictEqual(txt(r), ['2026-12-01>2026-12-05', '2026-12-10>2026-12-12', '2026-12-14>2026-12-20']);
});

test('annulation : on rend la période et elle est refusionnée', () => {
  const apres = D.retirer([p('2026-12-12', '2026-12-23')], d('2026-12-15'), d('2026-12-18'));
  const rendu = D.ajouter(apres, d('2026-12-15'), d('2026-12-18'));
  assert.deepStrictEqual(txt(rendu), ['2026-12-12>2026-12-23']);
});

test('ajouter fusionne les périodes qui se chevauchent', () => {
  const r = D.ajouter([p('2026-12-01', '2026-12-10')], d('2026-12-08'), d('2026-12-15'));
  assert.deepStrictEqual(txt(r), ['2026-12-01>2026-12-15']);
});

test('ajouter garde séparées deux périodes distinctes, triées', () => {
  const r = D.ajouter([p('2026-12-20', '2026-12-25')], d('2026-12-01'), d('2026-12-05'));
  assert.deepStrictEqual(txt(r), ['2026-12-01>2026-12-05', '2026-12-20>2026-12-25']);
});

test('couvre : une seule période doit couvrir tout le séjour', () => {
  const ps = [p('2026-12-12', '2026-12-16'), p('2026-12-17', '2026-12-23')];
  assert.strictEqual(D.couvre(ps, d('2026-12-15'), d('2026-12-18')), false); // trou le 16-17
  assert.strictEqual(D.couvre(ps, d('2026-12-17'), d('2026-12-20')), true);
});

test('remplacer modifie une période existante, 404 sinon', () => {
  const ps = [p('2026-12-12', '2026-12-16')];
  assert.deepStrictEqual(txt(D.remplacer(ps, d('2026-12-12'), d('2026-12-10'), d('2026-12-20'))), ['2026-12-10>2026-12-20']);
  assert.throws(() => D.remplacer(ps, d('2026-01-01'), d('2026-12-10'), d('2026-12-20')), { status: 404 });
});

test('intervalle invalide refusé', () => {
  assert.throws(() => D.ajouter([], d('2026-12-10'), d('2026-12-10')), { status: 400 });
  assert.throws(() => D.retirer([], d('2026-12-12'), d('2026-12-10')), { status: 400 });
});

test('nbNuits', () => {
  assert.strictEqual(D.nbNuits(d('2026-12-15'), d('2026-12-18')), 3);
});
