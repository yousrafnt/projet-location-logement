// Avis (Mariam)
const { ErreurHttp } = require('./erreurs');
const { entier, idReservation ,statutActuel } = require('./reservations');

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

//pattern computed nouvelle moyenne sans relire tous les avis
function nouvelleMoyenne(ancienne, nbAvis, etoiles) {
    return ((ancienne ?? 0) * nbAvis + etoiles) / (nbAvis + 1);
}

// Ajouter un avis, enregistrer l'avis ET maj de la note du logement et transactional
async function ajouterAvis(ctx, idVoyageur, demande, maintenant = new Date()) {
    const { client, db } = ctx;
    const session = client.startSession();
    try {
        let avis;
        await session.withTransaction(async () => {
            //réservation existe, appartient à ce voyageur et séjour est terminé
            const r = await db.collection('reservations').findOne(
                { _id: demande.id_reservation, id_voyageur: idVoyageur }, { session }
            );
            if (!r) throw new ErreurHttp('Réservation introuvable (ou elle ne vous appartient pas)', 404);
            if (statutActuel(r, maintenant) !== 'terminee') {
                throw new ErreurHttp('Un avis n’est possible que pour un séjour terminé', 409);
            }

            //un seul avis par séjour
            const existant = await db.collection('avis').findOne({ id_reservation: r._id }, { session });
            if (existant) throw new ErreurHttp('Vous avez déjà laissé un avis pour ce séjour', 409);

            const v = await db.collection('voyageurs').findOne({ _id: idVoyageur }, { projection: { pseudo: 1 }, session });
            if (!v) throw new ErreurHttp('Voyageur introuvable', 404);
            const l = await db.collection('logements').findOne(
                { _id: r.id_logement }, { projection: { note_moyenne: 1, nb_avis: 1 }, session }
            );
            if (!l) throw new ErreurHttp('Logement introuvable', 404);


            avis = {
                id_logement: r.id_logement,
                id_voyageur: idVoyageur,
                id_reservation: r._id,
                voyageur: { pseudo: v.pseudo },   // snapshot
                nb_etoiles: demande.nb_etoiles,
                commentaire: demande.commentaire,
                date: maintenant,
            };
            const res = await db.collection('avis').insertOne({ ...avis }, { session });
            avis._id = res.insertedId;

            // pattern computed
            const nbAvis = l.nb_avis ?? 0;
            await db.collection('logements').updateOne(
                { _id: l._id },
                { $set: { note_moyenne: nouvelleMoyenne(l.note_moyenne, nbAvis, demande.nb_etoiles), nb_avis: nbAvis + 1 } },
                { session }
            );
        });
        return avis;
    } finally {
        await session.endSession();
    }
}

async function listerAvis(db, idLogement) {
    const l = await db.collection('logements').findOne(
        { _id: idLogement }, { projection: { note_moyenne: 1, nb_avis: 1 } }
    );
    if (!l) throw new ErreurHttp('Logement introuvable', 404);
    const avis = await db.collection('avis').find({ id_logement: idLogement }).sort({ date: -1 }).limit(10).toArray();
    return { note_moyenne: l.note_moyenne ?? null, nb_avis: l.nb_avis ?? 0, avis: avis.map(versJson) };
}

// Ce qu'on envoie à la page
function versJson(a) {
    return {
        id: String(a._id), // à voir
        pseudo: a.voyageur.pseudo,
        nb_etoiles: a.nb_etoiles,
        date: a.date.toISOString().slice(0, 10),
        commentaire: a.commentaire,

    };
}

module.exports = { lireAvis, nouvelleMoyenne, ajouterAvis, listerAvis, versJson };