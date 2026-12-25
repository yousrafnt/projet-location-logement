const test = require('node:test');
const assert = require('node:assert');
const { ObjectId } = require('mongodb');
const { lireAvis, nouvelleMoyenne, ajouterAvis, listerAvis } = require('../server/lib/avis');
const { creerFausseBase } = require('./fausse-base');

const base = { id_reservation: '6942a1f0c3b5d27e8f104b6a', nb_etoiles: 5, commentaire: 'Super séjour' };

test('avis correct accepté, commentaire nettoyé', () => {
    const r = lireAvis({ ...base, nb_etoiles: '4', commentaire: '  Très propre  ' });
    assert.strictEqual(String(r.id_reservation), '6942a1f0c3b5d27e8f104b6a');
    assert.strictEqual(r.nb_etoiles, 4);
    assert.strictEqual(r.commentaire, 'Très propre');
});

test('note hors de 1 à 5 refusée', () => {
    assert.throws(() => lireAvis({ ...base, nb_etoiles: 0 }), { status: 400 });
    assert.throws(() => lireAvis({ ...base, nb_etoiles: 6 }), { status: 400 });
    assert.throws(() => lireAvis({ ...base, nb_etoiles: 4.5 }), { status: 400 });
});

test('commentaire vide ou trop long refusé', () => {
    assert.throws(() => lireAvis({ ...base, commentaire: '   ' }), { status: 400 });
    assert.throws(() => lireAvis({ ...base, commentaire: 'x'.repeat(1001) }), { status: 400 });
});

test('identifiant de réservation invalide refusé', () => {
    assert.throws(() => lireAvis({ ...base, id_reservation: 9001 }), { status: 400 });
    assert.throws(() => lireAvis({}), { status: 400 });
});

test('injection NoSQL refusée', () => {
    assert.throws(() => lireAvis({ ...base, id_reservation: { $ne: 1 } }), { status: 400 });
    assert.throws(() => lireAvis({ ...base, nb_etoiles: { $ne: 1 } }), { status: 400 });
    assert.throws(() => lireAvis({ ...base, commentaire: { $ne: 1 } }), { status: 400 });
});

test('nouvelle moyenne : premier avis', () => {
    assert.strictEqual(nouvelleMoyenne(null, 0, 5), 5);
});

test('nouvelle moyenne : 4,0 avec 2 avis, plus 5 étoiles, donne 4,33', () => {
    assert.strictEqual(nouvelleMoyenne(4, 2, 5).toFixed(2), '4.33');
});

// ---------- Avec la fausse base (transactions simulées) ----------

const MAINTENANT = new Date('2026-12-18T10:00:00Z');
const ID_A_VENIR = '6942a1f0c3b5d27e8f104b6b';

function fausseBase() {
    return creerFausseBase({
        logements: [{ _id: 4001, note_moyenne: 4, nb_avis: 2 }],
        voyageurs: [{ _id: 101, pseudo: 'voyageur1' }, { _id: 102, pseudo: 'voyageur2' }],
        reservations: [
            { _id: new ObjectId(base.id_reservation), id_voyageur: 101, id_logement: 4001, statut: 'terminee', date_fin: new Date('2026-12-01') },
            { _id: new ObjectId(ID_A_VENIR), id_voyageur: 101, id_logement: 4001, statut: 'confirmee', date_fin: new Date('2026-12-30') },
        ],
        avis: [],
    });
}

test(' ajouter un avis : avis enregistré, note moyenne et nb_avis mis à jour', async () => {
    const b = fausseBase();
    await ajouterAvis(b, 101, lireAvis(base), MAINTENANT);
    assert.strictEqual(b.etat().avis.length, 1);
    assert.deepStrictEqual(b.etat().avis[0].voyageur, { pseudo: 'voyageur1' });
    assert.strictEqual(b.etat().logements[0].nb_avis, 3);
    assert.strictEqual(b.etat().logements[0].note_moyenne.toFixed(2), '4.33');
});

test('un seul avis par séjour', async () => {
    const b = fausseBase();
    await ajouterAvis(b, 101, lireAvis(base), MAINTENANT);
    await assert.rejects(ajouterAvis(b, 101, lireAvis(base), MAINTENANT), { status: 409 });
    assert.strictEqual(b.etat().logements[0].nb_avis, 3);
});

test('avis refusé si le séjour est à venir ou à un autre voyageur', async () => {
    const b = fausseBase();
    await assert.rejects(ajouterAvis(b, 101, lireAvis({ ...base, id_reservation: ID_A_VENIR }), MAINTENANT), { status: 409 });
    await assert.rejects(ajouterAvis(b, 102, lireAvis(base), MAINTENANT), { status: 404 });
    assert.strictEqual(b.etat().avis.length, 0);
});

test('lister les avis : les 10 derniers, du plus récent au plus ancien', async () => {
    const b = fausseBase();
    for (let jour = 1; jour <= 12; jour++) {
        await b.db.collection('avis').insertOne({
            id_logement: 4001, voyageur: { pseudo: 'voyageur1' }, nb_etoiles: 5,
            commentaire: 'Bien', date: new Date(Date.UTC(2026, 10, jour)),
        });
    }
    const r = await listerAvis(b.db, 4001);
    assert.strictEqual(r.avis.length, 10);
    assert.strictEqual(r.avis[0].date, '2026-11-12');
    await assert.rejects(listerAvis(b.db, 9999), { status: 404 });
});