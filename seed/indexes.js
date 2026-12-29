// Création de tous les index (partie IV du rapport, Safia).
// Lancer : npm run indexes
const { connecter, fermer } = require('../server/db');

async function creerIndexLogements(db) {
  const c = db.collection('logements');
  await c.createIndex({ localisation: '2dsphere' });                               // zone géographique
  await c.createIndex({ type_logement: 1, tarif_nuit: 1, nb_voyageurs_max: 1 });   // filtres
  await c.createIndex({ 'disponibilites.date_debut': 1, 'disponibilites.date_fin': 1 }); // dates
  await c.createIndex({ equipements: 1 });                                         // multikey
  await c.createIndex({ id_hote: 1 });                                             // hôte -> logements
}

async function creerIndexes(db) {
  await creerIndexLogements(db);
  await db.collection('avis').createIndex({ id_logement: 1, date: -1 });
  await db.collection('avis').createIndex({ id_voyageur: 1 });
  await db.collection('avis').createIndex({ id_reservation: 1 }, { unique: true });
  await db.collection('reservations').createIndex({ id_voyageur: 1, date_debut: -1 });
  await db.collection('reservations').createIndex({ id_logement: 1, date_debut: 1 });
  await db.collection('voyageurs').createIndex({ email: 1 }, { unique: true });
  await db.collection('voyageurs').createIndex({ pseudo: 1 }, { unique: true });
  await db.collection('hotes').createIndex({ email: 1 }, { unique: true });
  await db.collection('hotes').createIndex({ pseudo: 1 }, { unique: true });
}

module.exports = { creerIndexes, creerIndexLogements };

if (require.main === module) {
  connecter()
    .then(creerIndexes)
    .then(() => console.log('Index créés.'))
    .catch((e) => { console.error(e); process.exitCode = 1; })
    .finally(fermer);
}
