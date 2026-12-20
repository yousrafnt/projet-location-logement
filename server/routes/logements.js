// Consultation et gestion d'un logement (Nesrine)
//   GET    /api/logements/:id    fiche complète (lue 1000 fois par seconde)
//   PUT    /api/logements/:id    modifier (hôte propriétaire uniquement)
//   DELETE /api/logements/:id    supprimer (refusé s'il reste un séjour à venir)
// Les disponibilités (/:id/dispos) sont dans routes/dispos.js (Yousra).
const express = require('express');
const { db } = require('../db');
const { ErreurHttp } = require('../lib/erreurs');
const L = require('../lib/logements');

const router = express.Router();
const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

function idUrl(req) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw new ErreurHttp('Identifiant de logement invalide');
  return id;
}
function idConnecte(req) {
  const id = Number(req.get('x-id-hote'));
  if (!Number.isInteger(id)) throw new ErreurHttp('Hôte non identifié', 401);
  return id;
}
const iso = (d) => d.toISOString().slice(0, 10);

router.get('/:id', route(async (req, res) => {
  const l = await db().collection('logements').findOne({ _id: idUrl(req) });
  if (!l) throw new ErreurHttp('Logement introuvable', 404);
  res.json({
    ...l,
    id: l._id,
    latitude: l.localisation?.coordinates?.[1],
    longitude: l.localisation?.coordinates?.[0],
    disponibilites: (l.disponibilites || []).map((p) => ({ date_debut: iso(p.date_debut), date_fin: iso(p.date_fin) })),
  });
}));

router.put('/:id', route(async (req, res) => {
  const id = idUrl(req);
  const champs = L.validerLogement(req.body);
  // Le filtre contient id_hote : un autre hôte ne peut pas modifier ce logement.
  const r = await db().collection('logements').updateOne({ _id: id, id_hote: idConnecte(req) }, { $set: champs });
  if (r.matchedCount === 0) await refuser(id);
  res.json({ ok: true });
}));

router.delete('/:id', route(async (req, res) => {
  const id = idUrl(req);
  const hote = idConnecte(req);
  const l = await db().collection('logements').findOne({ _id: id }, { projection: { id_hote: 1 } });
  if (!l) throw new ErreurHttp('Logement introuvable', 404);
  if (l.id_hote !== hote) throw new ErreurHttp('Ce logement ne vous appartient pas', 403);
  const futur = await db().collection('reservations').countDocuments({
    id_logement: id, statut: 'confirmee', date_fin: { $gt: new Date() },   // index id_logement
  });
  if (futur > 0) throw new ErreurHttp('Des réservations à venir existent : annulez-les d’abord', 409);
  await db().collection('logements').deleteOne({ _id: id, id_hote: hote });
  res.json({ ok: true });
}));

// Aucun document modifié : introuvable ou pas à cet hôte ?
async function refuser(id) {
  const existe = await db().collection('logements').countDocuments({ _id: id }, { limit: 1 });
  throw existe ? new ErreurHttp('Ce logement ne vous appartient pas', 403) : new ErreurHttp('Logement introuvable', 404);
}

module.exports = router;
