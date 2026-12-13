const test = require('node:test');
const assert = require('node:assert');
const { construireRecherche } = require('../server/lib/recherche');

const base = { debut: '2026-12-15', fin: '2026-12-18' };

test('dates obligatoires', () => {
  assert.throws(() => construireRecherche({}), { status: 400 });
  assert.throws(() => construireRecherche({ debut: '2026-12-18', fin: '2026-12-15' }), { status: 400 });
});

test('filtre de dates avec $elemMatch', () => {
  const { filtre, nuits } = construireRecherche(base);
  assert.strictEqual(nuits, 3);
  assert.deepStrictEqual(filtre.disponibilites.$elemMatch.date_debut.$lte, new Date('2026-12-15T00:00:00Z'));
  assert.deepStrictEqual(filtre.disponibilites.$elemMatch.date_fin.$gte, new Date('2026-12-18T00:00:00Z'));
});

test('tous les filtres', () => {
  const { filtre } = construireRecherche({
    ...base, voyageurs: '4', type: 'villa', animaux: '1', pmr: 'true',
    equipements: 'wifi,parking', prix_max: '300', ville: 'Paris',
  });
  assert.deepStrictEqual(filtre.nb_voyageurs_max, { $gte: 4 });
  assert.strictEqual(filtre.type_logement, 'villa');
  assert.strictEqual(filtre.animaux_autorises, true);
  assert.strictEqual(filtre.acces_pmr, true);
  assert.deepStrictEqual(filtre.equipements, { $all: ['wifi', 'parking'] });
  assert.deepStrictEqual(filtre.tarif_nuit, { $lte: 300 });
  assert.ok(filtre['adresse.ville'].$regex.startsWith('^Paris'));
});

test('recherche géographique', () => {
  const { filtre } = construireRecherche({ ...base, lat: '48.85', lng: '2.35', rayon_km: '10' });
  const [[lng, lat], rayon] = filtre.localisation.$geoWithin.$centerSphere;
  assert.deepStrictEqual([lng, lat], [2.35, 48.85]);
  assert.ok(Math.abs(rayon - 10 / 6378.1) < 1e-12);
  assert.throws(() => construireRecherche({ ...base, lat: '48.85' }), { status: 400 });
});

test('injection NoSQL et valeurs invalides refusées', () => {
  assert.throws(() => construireRecherche({ ...base, type: { $ne: 'x' } }), { status: 400 });
  assert.throws(() => construireRecherche({ ...base, voyageurs: 'abc' }), { status: 400 });
  assert.throws(() => construireRecherche({ ...base, equipements: 'wifi,piscine' }), { status: 400 });
  assert.throws(() => construireRecherche({ ...base, tri: 'hasard' }), { status: 400 });
});

test('la ville est échappée dans la regex', () => {
  const { filtre } = construireRecherche({ ...base, ville: 'a.*' });
  assert.strictEqual(filtre['adresse.ville'].$regex, '^a\\.\\*$');
});

test('pagination', () => {
  const r = construireRecherche({ ...base, page: '3' });
  assert.strictEqual(r.skip, 40);
});
