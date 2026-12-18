// Réservations (Oumnia) — monté sur /api dans server/app.js
//   GET   /api/reservations/devis?id_logement=&date_debut=&date_fin=&nb_voyageurs=
//   POST  /api/reservations                 { id_logement, date_debut, date_fin, nb_voyageurs }
//   PATCH /api/reservations/:id/annuler
//   GET   /api/voyageurs/:id/reservations   « mes réservations »
//   GET   /api/logements/:id/reservations?periode=a_venir|toutes   (côté hôte)
//   GET   /api/voyageurs                    STUB provisoire (liste pour choisir un voyageur)
//
// PROVISOIRE, comme pour les disponibilités de Yousra : le voyageur est identifié
// par l'en-tête "x-id-voyageur" et l'hôte par "x-id-hote". Quand Safia aura fait
// la connexion, remplacer idVoyageur() et idHote() par les identifiants de la session.
const express = require('express');
const { db, getClient } = require('../db');
const { ErreurHttp } = require('../lib/erreurs');
const R = require('../lib/reservations');

const router = express.Router();
const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
const ctx = () => ({ client: getClient(), db: db() });

function idVoyageur(req) {
  const id = Number(req.get('x-id-voyageur'));
  if (!Number.isInteger(id) || id < 1) throw new ErreurHttp('Voyageur non identifié', 401);
  return id;
}
function idHote(req) {
  const id = Number(req.get('x-id-hote'));
  if (!Number.isInteger(id) || id < 1) throw new ErreurHttp('Hôte non identifié', 401);
  return id;
}

router.get('/reservations/devis', route(async (req, res) => {
  const demande = R.lireDemande(req.query);
  res.json(await R.devis(db(), demande));
}));

router.post('/reservations', route(async (req, res) => {
  const voyageur = idVoyageur(req);
  const demande = R.lireDemande(req.body);
  const r = await R.creerReservation(ctx(), voyageur, demande);
  res.status(201).json(R.versJson(r));
}));

router.patch('/reservations/:id/annuler', route(async (req, res) => {
  const voyageur = idVoyageur(req);
  const r = await R.annulerReservation(ctx(), voyageur, R.idReservation(req.params.id));
  res.json(R.versJson(r));
}));

router.get('/voyageurs/:id/reservations', route(async (req, res) => {
  const id = R.entier(req.params.id, 'id');
  if (id !== idVoyageur(req)) throw new ErreurHttp('Vous ne pouvez voir que vos propres réservations', 403);
  const liste = await R.listerParVoyageur(db(), id);
  res.json(liste.map((r) => R.versJson(r)));
}));

router.get('/logements/:id/reservations', route(async (req, res) => {
  const periode = req.query.periode === 'toutes' ? 'toutes' : 'a_venir';
  const { titre, reservations } = await R.listerParLogement(
    db(), R.entier(req.params.id, 'id'), idHote(req), periode
  );
  res.json({ titre, periode, reservations: reservations.map((r) => R.versJson(r)) });
}));

// STUB provisoire : sera remplacé par les routes voyageurs de Safia.
router.get('/voyageurs', route(async (req, res) => {
  const liste = await db().collection('voyageurs')
    .find({}, { projection: { pseudo: 1 } }).sort({ _id: 1 }).limit(200).toArray();
  res.json(liste);
}));

module.exports = router;
