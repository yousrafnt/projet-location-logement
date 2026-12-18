// ============================================================
//  Réservations (Oumnia)
//  - Fonctions PURES : validation d'une demande, calcul du prix, statut,
//    conversion en JSON (testables sans base de données)
//  - Opérations en base : créer et annuler une réservation dans une
//    TRANSACTION, car deux collections sont modifiées (reservations et
//    logements.disponibilites). On réutilise la logique de Yousra :
//    couvre() / retirer() / ajouter() / modifierDispos() de ./dispos.js
// ============================================================
const { ObjectId } = require('mongodb');
const D = require('./dispos');
const { ErreurHttp } = require('./erreurs');

const MAX_NUITS = 365;

// Date du jour à minuit UTC (les dates de séjour sont stockées à minuit UTC).
function aujourdhui(maintenant = new Date()) {
  return new Date(Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), maintenant.getUTCDate()));
}

const iso = (d) => d.toISOString().slice(0, 10);

// Accepte 4001 ou "4001" ; refuse tout le reste (dont les objets { $ne: ... }).
function entier(valeur, nom) {
  let n = NaN;
  if (typeof valeur === 'number') n = valeur;
  else if (typeof valeur === 'string' && /^\d{1,9}$/.test(valeur)) n = Number(valeur);
  if (!Number.isInteger(n) || n < 1) throw new ErreurHttp(`« ${nom} » invalide`);
  return n;
}

function idReservation(valeur) {
  if (typeof valeur !== 'string' || !/^[0-9a-f]{24}$/i.test(valeur)) {
    throw new ErreurHttp('Identifiant de réservation invalide');
  }
  return new ObjectId(valeur);
}

// Lit et vérifie le corps de POST /api/reservations.
function lireDemande(body, maintenant = new Date()) {
  const b = body || {};
  const id_logement = entier(b.id_logement, 'id_logement');
  const nb_voyageurs = entier(b.nb_voyageurs, 'nb_voyageurs');
  if (nb_voyageurs > 50) throw new ErreurHttp('Nombre de voyageurs trop élevé');
  const debut = D.parseDate(b.date_debut);
  const fin = D.parseDate(b.date_fin);
  if (!debut) throw new ErreurHttp('« date_debut » invalide (format AAAA-MM-JJ attendu)');
  if (!fin) throw new ErreurHttp('« date_fin » invalide (format AAAA-MM-JJ attendu)');
  D.verifierIntervalle(debut, fin);
  if (debut < aujourdhui(maintenant)) throw new ErreurHttp('La date d’arrivée est déjà passée');
  if (D.nbNuits(debut, fin) > MAX_NUITS) throw new ErreurHttp(`Un séjour ne peut pas dépasser ${MAX_NUITS} nuits`);
  return { id_logement, nb_voyageurs, debut, fin };
}

// Le tarif est figé au moment de la réservation (comme priceAtPurchase chez le prof).
function calculerPrix(tarifNuit, debut, fin) {
  const nb_nuits = D.nbNuits(debut, fin);
  return { nb_nuits, montant_total: nb_nuits * tarifNuit };
}

// Une réservation confirmée dont la date de départ est passée est terminée.
// (scripts/terminer-reservations.js l'écrit aussi en base, pour les avis de Mariam.)
function statutActuel(r, maintenant = new Date()) {
  if (r.statut === 'confirmee' && r.date_fin <= aujourdhui(maintenant)) return 'terminee';
  return r.statut;
}

// On peut annuler une réservation confirmée tant que le séjour n'a pas commencé.
function raisonNonAnnulable(r, maintenant = new Date()) {
  if (r.statut === 'annulee') return 'Cette réservation est déjà annulée';
  if (statutActuel(r, maintenant) !== 'confirmee') return 'Ce séjour est terminé, il ne peut plus être annulé';
  if (r.date_debut <= aujourdhui(maintenant)) return 'Le séjour a déjà commencé, il ne peut plus être annulé';
  return null;
}

function versJson(r, maintenant = new Date()) {
  return {
    id: String(r._id),
    id_logement: r.id_logement,
    logement: { titre: r.logement?.titre ?? '', ville: r.logement?.ville ?? '' },
    id_voyageur: r.id_voyageur,
    voyageur: { pseudo: r.voyageur?.pseudo ?? '' },
    date_debut: iso(r.date_debut),
    date_fin: iso(r.date_fin),
    nb_nuits: r.nb_nuits,
    nb_voyageurs: r.nb_voyageurs,
    tarif_nuit: r.logement?.tarif_nuit,
    montant_total: r.montant_total,
    statut: statutActuel(r, maintenant),
    annulable: raisonNonAnnulable(r, maintenant) === null,
    date_creation: r.date_creation ? r.date_creation.toISOString() : null,
  };
}

// ------------------------------------------------------------
//  Opérations en base. `ctx` = { client, db } (vrai driver ou fausse base des tests).
// ------------------------------------------------------------

// Prix et disponibilité avant de réserver (aucune écriture).
async function devis(db, demande) {
  const l = await db.collection('logements').findOne(
    { _id: demande.id_logement },
    { projection: { 'annonce.titre': 1, 'adresse.ville': 1, tarif_nuit: 1, nb_voyageurs_max: 1, disponibilites: 1 } }
  );
  if (!l) throw new ErreurHttp('Logement introuvable', 404);
  const prix = calculerPrix(l.tarif_nuit, demande.debut, demande.fin);
  return {
    id_logement: l._id,
    titre: l.annonce?.titre ?? '',
    ville: l.adresse?.ville ?? '',
    tarif_nuit: l.tarif_nuit,
    nb_voyageurs_max: l.nb_voyageurs_max,
    ...prix,
    disponible: D.couvre(l.disponibilites || [], demande.debut, demande.fin),
    capacite_ok: demande.nb_voyageurs <= l.nb_voyageurs_max,
  };
}

// Réserver : vérifier, retirer les dates du logement, créer la réservation.
// Tout ou rien : si une étape échoue, la transaction est annulée.
async function creerReservation(ctx, idVoyageur, demande, maintenant = new Date()) {
  const { client, db } = ctx;
  const session = client.startSession();
  try {
    let reservation;
    await session.withTransaction(async () => {
      const logements = db.collection('logements');
      const l = await logements.findOne(
        { _id: demande.id_logement },
        { projection: { 'annonce.titre': 1, 'adresse.ville': 1, tarif_nuit: 1, nb_voyageurs_max: 1, id_hote: 1 }, session }
      );
      if (!l) throw new ErreurHttp('Logement introuvable', 404);
      if (demande.nb_voyageurs > l.nb_voyageurs_max) {
        throw new ErreurHttp(`Ce logement accueille au plus ${l.nb_voyageurs_max} voyageurs`);
      }
      const v = await db.collection('voyageurs').findOne({ _id: idVoyageur }, { projection: { pseudo: 1 }, session });
      if (!v) throw new ErreurHttp('Voyageur introuvable', 404);

      // Fonctions de Yousra : une seule période doit couvrir tout le séjour, puis on la découpe.
      await D.modifierDispos(logements, demande.id_logement, {}, (ps) => {
        if (!D.couvre(ps, demande.debut, demande.fin)) {
          throw new ErreurHttp('Ce logement n’est pas disponible sur ces dates', 409);
        }
        return D.retirer(ps, demande.debut, demande.fin);
      }, { session });

      const prix = calculerPrix(l.tarif_nuit, demande.debut, demande.fin);
      reservation = {
        id_voyageur: idVoyageur,
        voyageur: { pseudo: v.pseudo },                                   // snapshot
        id_logement: l._id,
        id_hote: l.id_hote,
        logement: { titre: l.annonce?.titre ?? '', ville: l.adresse?.ville ?? '', tarif_nuit: l.tarif_nuit }, // snapshot
        date_debut: demande.debut,
        date_fin: demande.fin,
        nb_nuits: prix.nb_nuits,
        montant_total: prix.montant_total,
        nb_voyageurs: demande.nb_voyageurs,
        statut: 'confirmee',
        date_creation: maintenant,
      };
      const res = await db.collection('reservations').insertOne({ ...reservation }, { session });
      reservation._id = res.insertedId;
    });
    return reservation;
  } finally {
    await session.endSession();
  }
}

// Annuler : on garde la réservation (historique), on la passe à "annulee"
// et on rend les dates au logement (fusionnées avec les périodes voisines).
async function annulerReservation(ctx, idVoyageur, id, maintenant = new Date()) {
  const { client, db } = ctx;
  const session = client.startSession();
  try {
    let annulee;
    await session.withTransaction(async () => {
      const reservations = db.collection('reservations');
      const r = await reservations.findOne({ _id: id, id_voyageur: idVoyageur }, { session });
      if (!r) throw new ErreurHttp('Réservation introuvable (ou elle ne vous appartient pas)', 404);
      const raison = raisonNonAnnulable(r, maintenant);
      if (raison) throw new ErreurHttp(raison, 409);

      const maj = await reservations.updateOne(
        { _id: id, statut: 'confirmee' },
        { $set: { statut: 'annulee', date_annulation: maintenant } },
        { session }
      );
      if (maj.modifiedCount !== 1) throw new ErreurHttp('Cette réservation vient d’être modifiée, réessayez', 409);

      try {
        await D.modifierDispos(db.collection('logements'), r.id_logement, {},
          (ps) => D.ajouter(ps, r.date_debut, r.date_fin), { session });
      } catch (e) {
        if (e.status !== 404) throw e; // logement supprimé depuis : rien à rendre
      }
      annulee = { ...r, statut: 'annulee', date_annulation: maintenant };
    });
    return annulee;
  } finally {
    await session.endSession();
  }
}

// « Mes réservations » : index { id_voyageur: 1, date_debut: -1 }
function listerParVoyageur(db, idVoyageur, limite = 100) {
  return db.collection('reservations')
    .find({ id_voyageur: idVoyageur })
    .sort({ date_debut: -1 })
    .limit(limite)
    .toArray();
}

// Réservations d'un logement, côté hôte : index { id_logement: 1, date_debut: 1 }
// periode = "a_venir" (confirmées, séjour pas encore fini) ou "toutes".
async function listerParLogement(db, idLogement, idHote, periode = 'a_venir', maintenant = new Date()) {
  const l = await db.collection('logements').findOne(
    { _id: idLogement, id_hote: idHote }, { projection: { 'annonce.titre': 1 } }
  );
  if (!l) throw new ErreurHttp('Logement introuvable (ou il ne vous appartient pas)', 404);
  const filtre = { id_logement: idLogement };
  if (periode === 'a_venir') {
    filtre.statut = 'confirmee';
    filtre.date_fin = { $gt: aujourdhui(maintenant) };
  }
  const liste = await db.collection('reservations').find(filtre).sort({ date_debut: 1 }).limit(500).toArray();
  return { titre: l.annonce?.titre ?? '', reservations: liste };
}

// Passe en "terminee" les séjours confirmés dont la date de départ est passée.
async function terminerReservations(db, maintenant = new Date()) {
  const res = await db.collection('reservations').updateMany(
    { statut: 'confirmee', date_fin: { $lte: aujourdhui(maintenant) } },
    { $set: { statut: 'terminee' } }
  );
  return res.modifiedCount;
}

module.exports = {
  aujourdhui, entier, idReservation, lireDemande, calculerPrix, statutActuel,
  raisonNonAnnulable, versJson, devis, creerReservation, annulerReservation,
  listerParVoyageur, listerParLogement, terminerReservations,
};
