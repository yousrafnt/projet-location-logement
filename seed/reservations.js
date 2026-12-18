// Données de test des réservations (Oumnia).
// À lancer APRÈS npm run seed (qui remet les logements et leurs disponibilités à zéro) :
//     npm run seed && npm run seed:reservations
// - ajoute 20 voyageurs (n°101 à 120) s'ils n'existent pas déjà ;
// - VIDE la collection reservations puis insère :
//     * 45 séjours passés (septembre à novembre 2026) : 40 terminés, 5 annulés ;
//     * une quinzaine de séjours à venir, créés avec la vraie fonction de réservation
//       (transaction + découpage des disponibilités), donc cohérents avec les logements.
// Les logements 4001 à 4008 ne reçoivent aucune réservation à venir : ils restent
// libres pour la démo de la recherche (Yousra) et de la réservation.
const { connecter, fermer, getClient } = require('../server/db');
const R = require('../server/lib/reservations');
const D = require('../server/lib/dispos');

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(5);
const entre = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const choix = (t) => t[Math.floor(rnd() * t.length)];
const JOUR = 86400000;
const jour = (iso, plus = 0) => new Date(Date.parse(iso + 'T00:00:00Z') + plus * JOUR);

async function main() {
  const db = await connecter();

  const voyageurs = Array.from({ length: 20 }, (_, i) => ({
    _id: 101 + i, nom: `Voyageur${i + 1}`, prenom: `Prenom${i + 1}`, pseudo: `voyageur${i + 1}`,
    email: `voyageur${i + 1}@example.com`, mot_de_passe_hash: '$2b$10$FAUX_HASH_DE_TEST',
    date_inscription: jour('2025-01-01', i * 7),
  }));
  for (const v of voyageurs) {
    await db.collection('voyageurs').updateOne({ _id: v._id }, { $setOnInsert: v }, { upsert: true });
  }

  const logements = await db.collection('logements')
    .find({ _id: { $gte: 4001, $lte: 4030 } }).sort({ _id: 1 }).toArray();
  if (logements.length === 0) throw new Error('Aucun logement : lancez d’abord npm run seed');

  await db.collection('reservations').deleteMany({});

  // 1. Séjours passés (n'ont plus d'effet sur les disponibilités, qui commencent en décembre)
  const passees = [];
  for (let k = 0; k < 45; k++) {
    const l = choix(logements);
    const v = choix(voyageurs);
    const debut = jour('2026-09-01', entre(0, 85));
    const fin = new Date(debut.getTime() + entre(2, 7) * JOUR);
    const prix = R.calculerPrix(l.tarif_nuit, debut, fin);
    const annulee = k >= 40;
    passees.push({
      id_voyageur: v._id, voyageur: { pseudo: v.pseudo },
      id_logement: l._id, id_hote: l.id_hote,
      logement: { titre: l.annonce?.titre ?? '', ville: l.adresse?.ville ?? '', tarif_nuit: l.tarif_nuit },
      date_debut: debut, date_fin: fin, ...prix,
      nb_voyageurs: entre(1, l.nb_voyageurs_max),
      statut: annulee ? 'annulee' : 'terminee',
      date_creation: new Date(debut.getTime() - entre(3, 40) * JOUR),
      ...(annulee ? { date_annulation: new Date(debut.getTime() - entre(1, 2) * JOUR) } : {}),
    });
  }
  await db.collection('reservations').insertMany(passees);

  // 2. Séjours à venir, avec la vraie fonction (transaction) sur les logements 4009 à 4030
  const demain = new Date(R.aujourdhui().getTime() + JOUR);
  const ctx = { client: getClient(), db };
  let aVenir = 0;
  for (const l of logements.filter((x) => x._id >= 4009)) {
    if (aVenir >= 15) break;
    const frais = await db.collection('logements').findOne({ _id: l._id }, { projection: { disponibilites: 1 } });
    const periode = (frais.disponibilites || []).find(
      (p) => D.nbNuits(p.date_debut > demain ? p.date_debut : demain, p.date_fin) >= 3
    );
    if (!periode) continue;
    const debut = periode.date_debut > demain ? periode.date_debut : demain;
    const fin = new Date(debut.getTime() + Math.min(entre(2, 5), D.nbNuits(debut, periode.date_fin)) * JOUR);
    const v = choix(voyageurs);
    await R.creerReservation(ctx, v._id, {
      id_logement: l._id, debut, fin, nb_voyageurs: entre(1, l.nb_voyageurs_max),
    });
    aVenir += 1;
  }

  console.log(`${voyageurs.length} voyageurs vérifiés, ${passees.length} séjours passés et ${aVenir} séjours à venir insérés.`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(fermer);
