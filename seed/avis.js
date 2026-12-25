// Données de test des avis (Mariam).
// À lancer APRÈS les deux autres :
//     npm run seed && npm run seed:reservations && npm run seed:avis
// - VIDE la collection avis et remet les notes des logements à zéro ;
// - ajoute 35 avis (5 séjours terminés restent sans avis pour la démo) avec ajouterAvis(),
//   donc note_moyenne et nb_avis correspondent toujours aux avis enregistrés.
const { connecter, fermer, getClient } = require('../server/db');
const { ajouterAvis } = require('../server/lib/avis');

const JOUR = 86400000;
const EXEMPLES = [
    { nb_etoiles: 5, commentaire: 'Super séjour, logement très propre et bien situé.' },
    { nb_etoiles: 4, commentaire: 'Très bon accueil, quartier un peu bruyant le soir.' },
    { nb_etoiles: 5, commentaire: 'Exactement comme sur l’annonce, je recommande.' },
    { nb_etoiles: 3, commentaire: 'Correct, mais il manquait des ustensiles de cuisine.' },
    { nb_etoiles: 4, commentaire: 'Logement confortable et hôte très réactif.' },
    { nb_etoiles: 2, commentaire: 'Chauffage en panne pendant deux jours.' },
    { nb_etoiles: 5, commentaire: 'Parfait pour un week-end en famille.' },
];

async function main() {
    const db = await connecter();
    const sejours = await db.collection('reservations').find({ statut: 'terminee' }).sort({ date_fin: 1, _id: 1 }).toArray();
    if (sejours.length === 0) throw new Error('Aucun séjour terminé : lancez d’abord npm run seed:reservations');

    await db.collection('avis').deleteMany({});
    await db.collection('logements').updateMany({}, { $set: { note_moyenne: null, nb_avis: 0 } });

    const ctx = { client: getClient(), db };
    const aNoter = sejours.slice(0, -5); // les 5 derniers séjours restent à noter pour la démo
    for (const [i, r] of aNoter.entries()) {
        const exemple = EXEMPLES[i % EXEMPLES.length];
        const lendemain = new Date(r.date_fin.getTime() + JOUR);
        await ajouterAvis(ctx, r.id_voyageur, { id_reservation: r._id, ...exemple }, lendemain);
    }
    console.log(`${aNoter.length} avis insérés, notes des logements mises à jour.`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(fermer);