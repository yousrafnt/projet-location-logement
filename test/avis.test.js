const test = require('node:test');
const assert = require('node:assert');
const { lireAvis, nouvelleMoyenne } = require('../server/lib/avis');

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