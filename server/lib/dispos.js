// ============================================================
//  Logique des disponibilités (Yousra)
//  - Fonctions PURES sur des tableaux de périodes {date_debut, date_fin}
//    (testables sans base de données)
//  - modifierDispos : lecture-modification-écriture sûre en cas d'accès concurrents
//
//  Convention : une période [date_debut, date_fin] couvre un séjour
//  arrivée -> départ si date_debut <= arrivée ET date_fin >= départ.
//  La date de fin est la date de départ (le jour de départ n'est pas une nuit).
// ============================================================
const { ErreurHttp } = require('./erreurs');

const JOUR = 24 * 3600 * 1000;

// "2026-12-15" -> Date UTC à minuit, ou null si invalide
function parseDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(s + 'T00:00:00.000Z');
  if (isNaN(d) || d.toISOString().slice(0, 10) !== s) return null;
  return d;
}

function nbNuits(debut, fin) {
  return Math.round((fin - debut) / JOUR);
}

function verifierIntervalle(debut, fin) {
  if (!(debut instanceof Date) || !(fin instanceof Date) || isNaN(debut) || isNaN(fin)) {
    throw new ErreurHttp('Dates invalides (format AAAA-MM-JJ attendu)');
  }
  if (fin <= debut) throw new ErreurHttp('La date de fin doit être après la date de début');
}

// Trie et fusionne les périodes qui se chevauchent ou se touchent.
function normaliser(periodes) {
  const triees = periodes
    .map((p) => ({ date_debut: new Date(p.date_debut), date_fin: new Date(p.date_fin) }))
    .sort((a, b) => a.date_debut - b.date_debut);
  const res = [];
  for (const p of triees) {
    const der = res[res.length - 1];
    if (der && p.date_debut <= der.date_fin) {
      if (p.date_fin > der.date_fin) der.date_fin = p.date_fin;
    } else {
      res.push(p);
    }
  }
  return res;
}

// Ajouter une période (fusionnée avec les voisines). Sert aussi à l'ANNULATION
// d'une réservation : on rend [debut, fin] au logement.
function ajouter(periodes, debut, fin) {
  verifierIntervalle(debut, fin);
  return normaliser([...periodes, { date_debut: debut, date_fin: fin }]);
}

// Retirer [debut, fin] des disponibilités (découpe les périodes si besoin).
// Sert à la RÉSERVATION et à la suppression d'une plage par l'hôte.
// Ex : [12->23] moins [15->18] = [12->15] + [18->23]
function retirer(periodes, debut, fin) {
  verifierIntervalle(debut, fin);
  const res = [];
  for (const p of periodes) {
    if (p.date_fin <= debut || p.date_debut >= fin) {
      res.push(p); // aucun chevauchement
      continue;
    }
    if (p.date_debut < debut) res.push({ date_debut: p.date_debut, date_fin: debut });
    if (p.date_fin > fin) res.push({ date_debut: fin, date_fin: p.date_fin });
  }
  return normaliser(res);
}

// Une seule période couvre-t-elle tout le séjour ?
function couvre(periodes, debut, fin) {
  return periodes.some((p) => p.date_debut <= debut && p.date_fin >= fin);
}

// Y a-t-il au moins un jour en commun avec [debut, fin] ?
function chevauche(periodes, debut, fin) {
  return periodes.some((p) => p.date_debut < fin && p.date_fin > debut);
}

// Modifier une période identifiée par son ancienne date de début.
function remplacer(periodes, ancienDebut, debut, fin) {
  verifierIntervalle(debut, fin);
  const i = periodes.findIndex((p) => p.date_debut.getTime() === ancienDebut.getTime());
  if (i === -1) throw new ErreurHttp('Période à modifier introuvable', 404);
  const restantes = periodes.filter((_, k) => k !== i);
  return ajouter(restantes, debut, fin);
}

// ------------------------------------------------------------
//  Écriture en base : "compare-and-set" avec un compteur dispos_version.
//  Si deux requêtes modifient les disponibilités en même temps, la seconde
//  échoue au lieu d'écraser la première, puis on réessaie.
//  Oumnia : utilisez-la aussi pour réserver, avec { session } dans une transaction :
//     await modifierDispos(coll, id, {}, (ps) => retirer(ps, debut, fin), { session });
// ------------------------------------------------------------
async function modifierDispos(coll, idLogement, filtreSup, fn, options = {}) {
  const { essais = 5, session } = options;
  for (let i = 0; i < essais; i++) {
    const doc = await coll.findOne(
      { _id: idLogement, ...filtreSup },
      { projection: { disponibilites: 1, dispos_version: 1 }, session }
    );
    if (!doc) throw new ErreurHttp('Logement introuvable (ou il ne vous appartient pas)', 404);
    const nouvelles = fn(doc.disponibilites || []);
    const res = await coll.updateOne(
      { _id: idLogement, dispos_version: doc.dispos_version ?? null },
      { $set: { disponibilites: nouvelles }, $inc: { dispos_version: 1 } },
      { session }
    );
    if (res.matchedCount === 1) return nouvelles;
  }
  throw new ErreurHttp('Les disponibilités viennent d’être modifiées, réessayez', 409);
}

module.exports = {
  parseDate, nbNuits, verifierIntervalle,
  normaliser, ajouter, retirer, couvre, chevauche, remplacer, modifierDispos,
};
