// Réservations (Oumnia) — monté sur /api dans server/app.js
//   GET   /api/reservations/devis?id_logement=&date_debut=&date_fin=&nb_voyageurs=   (public)
//   POST  /api/reservations                 voyageur connecté   { id_logement, date_debut, date_fin, nb_voyageurs }
//   PATCH /api/reservations/:id/annuler     voyageur connecté (le sien uniquement)
//   GET   /api/voyageurs/:id/reservations   voyageur connecté (ses propres réservations)
//   GET   /api/logements/:id/reservations?periode=a_venir|toutes   hôte connecté (ses logements)
//
// Identification : la connexion de Safia (server/auth.js). req.user = { id, role }.
const express = require('express');
const { db, getClient } = require('../db');
const auth = require('../auth');
const { ErreurHttp } = require('../lib/erreurs');
const R = require('../lib/reservations');

const router = express.Router();
const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
const ctx = () => ({ client: getClient(), db: db() });

router.get('/reservations/devis', route(async (req, res) => {
  const demande = R.lireDemande(req.query);
  res.json(await R.devis(db(), demande));
}));

router.post('/reservations', auth('voyageur'), route(async (req, res) => {
  const demande = R.lireDemande(req.body);
  const r = await R.creerReservation(ctx(), req.user.id, demande);
  res.status(201).json(R.versJson(r));
}));

router.patch('/reservations/:id/annuler', auth('voyageur'), route(async (req, res) => {
  const r = await R.annulerReservation(ctx(), req.user.id, R.idReservation(req.params.id));
  res.json(R.versJson(r));
}));

router.get('/voyageurs/:id/reservations', auth('voyageur'), route(async (req, res) => {
  const id = R.entier(req.params.id, 'id');
  if (id !== req.user.id) throw new ErreurHttp('Vous ne pouvez voir que vos propres réservations', 403);
  const liste = await R.listerParVoyageur(db(), id);
  res.json(liste.map((r) => R.versJson(r)));
}));

router.get('/logements/:id/reservations', auth('hote'), route(async (req, res) => {
  const periode = req.query.periode === 'toutes' ? 'toutes' : 'a_venir';
  const { titre, reservations } = await R.listerParLogement(
    db(), R.entier(req.params.id, 'id'), req.user.id, periode
  );
  res.json({ titre, periode, reservations: reservations.map((r) => R.versJson(r)) });
}));

module.exports = router;
