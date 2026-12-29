// Hôtes et leurs logements (Nesrine)
//   GET  /api/hotes                      liste (pour les menus déroulants)
//   GET  /api/hotes/:id                  profil d'un hôte + nombre de logements
//   PUT  /api/hotes/:id                  modifier nom, prénom, pseudo
//   GET  /api/hotes/:id/logements        les logements d'un hôte
//   POST /api/hotes/:id/logements        publier un nouveau logement
//
// PROVISOIRE : l'hôte connecté est identifié par l'en-tête "x-id-hote"
// (même convention que les disponibilités). Quand Safia aura fait la
// connexion, remplacer idConnecte() par l'id de la session.
const express = require('express');
const { db } = require('../db');
const { ErreurHttp } = require('../lib/erreurs');
const L = require('../lib/logements');

const router = express.Router();
const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

function idUrl(req) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw new ErreurHttp('Identifiant invalide');
  return id;
}
// L'hôte de l'URL doit être l'hôte connecté.
function verifierHote(req) {
  const id = idUrl(req);
  const connecte = Number(req.get('x-id-hote'));
  if (!Number.isInteger(connecte)) throw new ErreurHttp('Hôte non identifié', 401);
  if (connecte !== id) throw new ErreurHttp('Vous ne pouvez agir que sur votre propre compte', 403);
  return id;
}

// Identifiant numérique auto-incrémenté (collection "compteurs"), atomique.
async function prochainId(nom, collection) {
  const compteurs = db().collection('compteurs');
  const maj = () => compteurs.findOneAndUpdate(
    { _id: nom }, { $inc: { seq: 1 } }, { returnDocument: 'after' });
  let r = await maj();
  if (!r) {                                   // premier appel : partir du plus grand _id existant
    const max = await db().collection(collection).find({}, { projection: { _id: 1 } })
      .sort({ _id: -1 }).limit(1).toArray();
    try { await compteurs.insertOne({ _id: nom, seq: max[0]?._id ?? 0 }); } catch (e) { if (e.code !== 11000) throw e; }
    r = await maj();
  }
  return r.seq;
}

router.get('/', route(async (req, res) => {
  const hotes = await db().collection('hotes')
    .find({}, { projection: { pseudo: 1, prenom: 1, nom: 1 } }).sort({ _id: 1 }).toArray();
  res.json(hotes);
}));

router.get('/:id', route(async (req, res) => {
  const id = idUrl(req);
  // Jamais de mot_de_passe_hash dans la réponse
  const hote = await db().collection('hotes').findOne(
    { _id: id }, { projection: { mot_de_passe_hash: 0 } });
  if (!hote) throw new ErreurHttp('Hôte introuvable', 404);
  const nb = await db().collection('logements').countDocuments({ id_hote: id });   // index id_hote
  res.json({
    _id: hote._id, nom: hote.nom, prenom: hote.prenom, pseudo: hote.pseudo,
    email: hote.email, date_naissance: hote.date_naissance?.toISOString().slice(0, 10),
    nb_logements: nb,
  });
}));

router.put('/:id', route(async (req, res) => {
  const id = verifierHote(req);
  const maj = L.validerProfilHote(req.body);
  try {
    const r = await db().collection('hotes').updateOne({ _id: id }, { $set: maj });
    if (r.matchedCount === 0) throw new ErreurHttp('Hôte introuvable', 404);
  } catch (e) {
    if (e.code === 11000) throw new ErreurHttp('Ce pseudo est déjà pris', 409);
    throw e;
  }
  // Le pseudo est copié dans chaque logement (extended reference) : on le propage.
  // updateMany est idempotent : si le serveur s'arrête ici, rejouer la requête répare.
  let logementsMisAJour = 0;
  if (maj.pseudo) {
    const r = await db().collection('logements').updateMany(
      { id_hote: id }, { $set: { 'hote.pseudo': maj.pseudo } });             // index id_hote
    logementsMisAJour = r.modifiedCount;
  }
  res.json({ ok: true, logements_mis_a_jour: logementsMisAJour });
}));

router.get('/:id/logements', route(async (req, res) => {
  const id = idUrl(req);
  const liste = await db().collection('logements')
    .find({ id_hote: id }, {
      projection: { 'annonce.titre': 1, 'adresse.ville': 1, type_logement: 1, tarif_nuit: 1, nb_voyageurs_max: 1 },
    }).sort({ _id: 1 }).toArray();                                           // index id_hote
  res.json(liste.map((l) => ({
    id: l._id, titre: l.annonce?.titre, ville: l.adresse?.ville,
    type_logement: l.type_logement, tarif_nuit: l.tarif_nuit, nb_voyageurs_max: l.nb_voyageurs_max,
  })));
}));

router.post('/:id/logements', route(async (req, res) => {
  const id = verifierHote(req);
  const champs = L.validerLogement(req.body);
  const hote = await db().collection('hotes').findOne({ _id: id }, { projection: { pseudo: 1 } });
  if (!hote) throw new ErreurHttp('Hôte introuvable', 404);
  const idLogement = await prochainId('logements', 'logements');
  await db().collection('logements').insertOne(L.nouveauLogement(idLogement, hote, champs));
  res.status(201).json({ id: idLogement });
}));

module.exports = router;
