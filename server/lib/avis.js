// Avis (Mariam)
const { ErreurHttp } = require('./erreurs');
const { entier, idReservation } = require('./reservations');

const MAX_COMMENTAIRE = 1000;

// Lit et vérifie le corps de POST /api/avis.
function lireAvis(body) {
    const b = body || {};

    const id_reservation = idReservation(b.id_reservation);

    const nb_etoiles = entier(b.nb_etoiles, 'nb_etoiles');
    if (nb_etoiles > 5) throw new ErreurHttp('La note doit être entre 1 et 5 étoiles');

    if (typeof b.commentaire !== 'string') throw new ErreurHttp('Commentaire invalide');
    const commentaire = b.commentaire.trim();
    if (commentaire === '') throw new ErreurHttp('Le commentaire est vide');
    if (commentaire.length > MAX_COMMENTAIRE) {
        throw new ErreurHttp(`Le commentaire ne peut pas dépasser ${MAX_COMMENTAIRE} caractères`);
    }

    return { id_reservation, nb_etoiles, commentaire };
}

// Pattern computed nouvelle moyenne sans relire tous les avis
function nouvelleMoyenne(ancienne, nbAvis, etoiles) {
    return ((ancienne ?? 0) * nbAvis + etoiles) / (nbAvis + 1);
}

module.exports = { lireAvis, nouvelleMoyenne };