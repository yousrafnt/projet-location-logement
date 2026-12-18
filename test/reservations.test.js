const test = require('node:test');
const assert = require('node:assert');
const R = require('../server/lib/reservations');
const { creerFausseBase } = require('./fausse-base');

const d = (s) => new Date(s + 'T00:00:00Z');
const MAINTENANT = new Date('2026-12-18T10:00:00Z'); // date fixe : les tests ne vieillissent pas
const periodes = (ps) => ps.map((p) => `${p.date_debut.toISOString().slice(0, 10)}>${p.date_fin.toISOString().slice(0, 10)}`);

function base() {
  return creerFausseBase({
    logements: [{
      _id: 4001, id_hote: 12001, annonce: { titre: 'Villa à Paris n°1' }, adresse: { ville: 'Paris' },
      tarif_nuit: 190, nb_voyageurs_max: 6, dispos_version: 1,
      disponibilites: [{ date_debut: d('2026-12-20'), date_fin: d('2026-12-31') }],
    }],
    voyageurs: [{ _id: 101, pseudo: 'voyageur1' }, { _id: 102, pseudo: 'voyageur2' }],
    reservations: [],
  });
}
const demande = (debut, fin, nb = 2) => R.lireDemande(
  { id_logement: 4001, date_debut: debut, date_fin: fin, nb_voyageurs: nb }, MAINTENANT);

// ---------- Fonctions pures ----------

test('lireDemande accepte une demande correcte', () => {
  const r = demande('2026-12-22', '2026-12-26', '4');
  assert.strictEqual(r.id_logement, 4001);
  assert.strictEqual(r.nb_voyageurs, 4);
  assert.deepStrictEqual(r.debut, d('2026-12-22'));
});

test('lireDemande refuse les dates passées, incohérentes ou mal formées', () => {
  assert.throws(() => demande('2026-12-10', '2026-12-12'), /déjà passée/);
  assert.throws(() => demande('2026-12-26', '2026-12-22'), { status: 400 });
  assert.throws(() => demande('22/12/2026', '2026-12-26'), /date_debut/);
});

test('lireDemande refuse les injections NoSQL et les nombres invalides', () => {
  assert.throws(() => R.lireDemande({ id_logement: { $ne: 1 }, date_debut: '2026-12-22', date_fin: '2026-12-26', nb_voyageurs: 2 }, MAINTENANT), /id_logement/);
  assert.throws(() => R.lireDemande({ id_logement: 4001, date_debut: '2026-12-22', date_fin: '2026-12-26', nb_voyageurs: 0 }, MAINTENANT), /nb_voyageurs/);
});

test('le prix est calculé avec le tarif du jour', () => {
  assert.deepStrictEqual(R.calculerPrix(190, d('2026-12-15'), d('2026-12-18')), { nb_nuits: 3, montant_total: 570 });
});

test('une réservation confirmée dont le départ est passé est terminée', () => {
  assert.strictEqual(R.statutActuel({ statut: 'confirmee', date_fin: d('2026-12-18') }, MAINTENANT), 'terminee');
  assert.strictEqual(R.statutActuel({ statut: 'confirmee', date_fin: d('2026-12-19') }, MAINTENANT), 'confirmee');
  assert.strictEqual(R.statutActuel({ statut: 'annulee', date_fin: d('2026-12-01') }, MAINTENANT), 'annulee');
});

test('annulation possible seulement avant le début du séjour', () => {
  assert.strictEqual(R.raisonNonAnnulable({ statut: 'confirmee', date_debut: d('2026-12-19'), date_fin: d('2026-12-22') }, MAINTENANT), null);
  assert.match(R.raisonNonAnnulable({ statut: 'confirmee', date_debut: d('2026-12-18'), date_fin: d('2026-12-22') }, MAINTENANT), /commencé/);
  assert.match(R.raisonNonAnnulable({ statut: 'annulee', date_debut: d('2026-12-25'), date_fin: d('2026-12-28') }, MAINTENANT), /déjà annulée/);
});

test('identifiant de réservation : 24 caractères hexadécimaux', () => {
  assert.ok(R.idReservation('65a1b2c3d4e5f6a7b8c9d0e1'));
  assert.throws(() => R.idReservation('9001'), { status: 400 });
  assert.throws(() => R.idReservation({ $ne: null }), { status: 400 });
});

// ---------- Avec la fausse base (transactions simulées) ----------

test('réserver : crée la réservation et découpe la disponibilité', async () => {
  const b = base();
  const r = await R.creerReservation(b, 101, demande('2026-12-22', '2026-12-26', 4), MAINTENANT);
  assert.strictEqual(r.montant_total, 4 * 190);
  assert.strictEqual(r.statut, 'confirmee');
  assert.deepStrictEqual(r.voyageur, { pseudo: 'voyageur1' });
  assert.deepStrictEqual(r.logement, { titre: 'Villa à Paris n°1', ville: 'Paris', tarif_nuit: 190 });
  assert.strictEqual(r.id_hote, 12001);
  const l = b.etat().logements[0];
  assert.deepStrictEqual(periodes(l.disponibilites), ['2026-12-20>2026-12-22', '2026-12-26>2026-12-31']);
  assert.strictEqual(l.dispos_version, 2);
  assert.strictEqual(b.etat().reservations.length, 1);
});

test('réserver des dates déjà prises : 409 et rien n’est modifié', async () => {
  const b = base();
  await R.creerReservation(b, 101, demande('2026-12-22', '2026-12-26'), MAINTENANT);
  await assert.rejects(R.creerReservation(b, 102, demande('2026-12-24', '2026-12-28'), MAINTENANT), { status: 409 });
  assert.strictEqual(b.etat().reservations.length, 1);
  assert.deepStrictEqual(periodes(b.etat().logements[0].disponibilites), ['2026-12-20>2026-12-22', '2026-12-26>2026-12-31']);
});

test('trop de voyageurs, voyageur ou logement inconnu : refusé sans rien écrire', async () => {
  const b = base();
  await assert.rejects(R.creerReservation(b, 101, demande('2026-12-22', '2026-12-26', 7), MAINTENANT), /au plus 6/);
  await assert.rejects(R.creerReservation(b, 999, demande('2026-12-22', '2026-12-26'), MAINTENANT), { status: 404 });
  const autre = R.lireDemande({ id_logement: 9999, date_debut: '2026-12-22', date_fin: '2026-12-26', nb_voyageurs: 2 }, MAINTENANT);
  await assert.rejects(R.creerReservation(b, 101, autre, MAINTENANT), { status: 404 });
  assert.strictEqual(b.etat().reservations.length, 0);
  assert.deepStrictEqual(periodes(b.etat().logements[0].disponibilites), ['2026-12-20>2026-12-31']);
});

test('tout ou rien : si l’insertion échoue, les dates ne sont pas retirées', async () => {
  const b = base();
  const vraie = b.db.collection;
  b.db.collection = (nom) => {
    const c = vraie(nom);
    if (nom === 'reservations') c.insertOne = async () => { throw new Error('panne simulée'); };
    return c;
  };
  await assert.rejects(R.creerReservation(b, 101, demande('2026-12-22', '2026-12-26'), MAINTENANT), /panne simulée/);
  assert.deepStrictEqual(periodes(b.etat().logements[0].disponibilites), ['2026-12-20>2026-12-31']);
});

test('annuler : statut annulee et les dates sont rendues (fusionnées)', async () => {
  const b = base();
  const r = await R.creerReservation(b, 101, demande('2026-12-22', '2026-12-26'), MAINTENANT);
  await assert.rejects(R.annulerReservation(b, 102, r._id, MAINTENANT), { status: 404 }); // pas la sienne
  const a = await R.annulerReservation(b, 101, r._id, MAINTENANT);
  assert.strictEqual(a.statut, 'annulee');
  assert.deepStrictEqual(periodes(b.etat().logements[0].disponibilites), ['2026-12-20>2026-12-31']);
  const stockee = b.etat().reservations[0];
  assert.strictEqual(stockee.statut, 'annulee');          // gardée pour l'historique
  assert.ok(stockee.date_annulation instanceof Date);
  await assert.rejects(R.annulerReservation(b, 101, r._id, MAINTENANT), /déjà annulée/);
});

test('les dates rendues peuvent être réservées à nouveau', async () => {
  const b = base();
  const r = await R.creerReservation(b, 101, demande('2026-12-22', '2026-12-26'), MAINTENANT);
  await R.annulerReservation(b, 101, r._id, MAINTENANT);
  const r2 = await R.creerReservation(b, 102, demande('2026-12-24', '2026-12-28'), MAINTENANT);
  assert.strictEqual(r2.statut, 'confirmee');
});

test('listes : voyageur (plus récentes d’abord) et logement côté hôte', async () => {
  const b = base();
  await R.creerReservation(b, 101, demande('2026-12-21', '2026-12-23'), MAINTENANT);
  const r2 = await R.creerReservation(b, 101, demande('2026-12-27', '2026-12-30'), MAINTENANT);
  await R.creerReservation(b, 102, demande('2026-12-24', '2026-12-26'), MAINTENANT);
  await R.annulerReservation(b, 101, r2._id, MAINTENANT);

  const mes = await R.listerParVoyageur(b.db, 101);
  assert.deepStrictEqual(mes.map((r) => r.date_debut.toISOString().slice(0, 10)), ['2026-12-27', '2026-12-21']);

  const aVenir = await R.listerParLogement(b.db, 4001, 12001, 'a_venir', MAINTENANT);
  assert.strictEqual(aVenir.reservations.length, 2);       // l'annulée n'apparaît pas
  const toutes = await R.listerParLogement(b.db, 4001, 12001, 'toutes', MAINTENANT);
  assert.strictEqual(toutes.reservations.length, 3);
  await assert.rejects(R.listerParLogement(b.db, 4001, 12002, 'toutes', MAINTENANT), { status: 404 }); // autre hôte
});

test('devis : prix, disponibilité et capacité', async () => {
  const b = base();
  const ok = await R.devis(b.db, demande('2026-12-22', '2026-12-26', 4));
  assert.strictEqual(ok.montant_total, 760);
  assert.strictEqual(ok.disponible, true);
  assert.strictEqual(ok.capacite_ok, true);
  const non = await R.devis(b.db, demande('2026-12-30', '2027-01-03', 8));
  assert.strictEqual(non.disponible, false);
  assert.strictEqual(non.capacite_ok, false);
});

test('terminerReservations passe les séjours finis à "terminee"', async () => {
  const b = base();
  await R.creerReservation(b, 101, demande('2026-12-22', '2026-12-26'), MAINTENANT);
  assert.strictEqual(await R.terminerReservations(b.db, new Date('2026-12-26T08:00:00Z')), 1);
  assert.strictEqual(b.etat().reservations[0].statut, 'terminee');
});
