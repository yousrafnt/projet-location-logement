// Disponibilités d'un logement, côté hôte (Yousra)
//   GET    /api/logements/:id/dispos
//   POST   /api/logements/:id/dispos   { date_debut, date_fin }
//   PUT    /api/logements/:id/dispos   { ancien_debut, date_debut, date_fin }
//   DELETE /api/logements/:id/dispos?date_debut=&date_fin=
//
// PROVISOIRE : l'hôte est identifié par l'en-tête "x-id-hote".
// Quand Safia aura fait la connexion, remplacer idHote() par l'id de la session.
const express = require('express');
const { db } = require('../db');
const { ErreurHttp } = require('../lib/erreurs');
const D = require('../lib/dispos');

const router = express.Router();

const iso = (d) => d.toISOString().slice(0, 10);
const versJson = (periodes) =>
  D.normaliser(periodes).map((p) => ({
    date_debut: iso(p.date_debut),
    date_fin: iso(p.date_fin),
    nb_nuits: D.nbNuits(p.date_debut, p.date_fin),
  }));

function idLogement(req) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) throw new ErreurHttp('Identifiant de logement invalide');
  return id;
}
function idHote(req) {
  const id = Number(req.get('x-id-hote'));
  if (!Number.isInteger(id)) throw new ErreurHttp('Hôte non identifié', 401);
  return id;
}
function date(valeur, nom) {
  const d = D.parseDate(valeur);
  if (!d) throw new ErreurHttp(`« ${nom} » invalide (format AAAA-MM-JJ attendu)`);
  return d;
}
const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
const logements = () => db().collection('logements');

router.get('/:id/dispos', route(async (req, res) => {
  const doc = await logements().findOne(
    { _id: idLogement(req) },
    { projection: { disponibilites: 1 } }
  );
  if (!doc) throw new ErreurHttp('Logement introuvable', 404);
  res.json(versJson(doc.disponibilites || []));
}));

router.post('/:id/dispos', route(async (req, res) => {
  const debut = date(req.body?.date_debut, 'date_debut');
  const fin = date(req.body?.date_fin, 'date_fin');
  const maj = await D.modifierDispos(
    logements(), idLogement(req), { id_hote: idHote(req) },
    (ps) => D.ajouter(ps, debut, fin)
  );
  res.status(201).json(versJson(maj));
}));

router.put('/:id/dispos', route(async (req, res) => {
  const ancien = date(req.body?.ancien_debut, 'ancien_debut');
  const debut = date(req.body?.date_debut, 'date_debut');
  const fin = date(req.body?.date_fin, 'date_fin');
  const maj = await D.modifierDispos(
    logements(), idLogement(req), { id_hote: idHote(req) },
    (ps) => D.remplacer(ps, ancien, debut, fin)
  );
  res.json(versJson(maj));
}));

router.delete('/:id/dispos', route(async (req, res) => {
  const debut = date(req.query.date_debut, 'date_debut');
  const fin = date(req.query.date_fin, 'date_fin');
  const maj = await D.modifierDispos(
    logements(), idLogement(req), { id_hote: idHote(req) },
    (ps) => {
      if (!D.chevauche(ps, debut, fin)) throw new ErreurHttp('Aucune disponibilité sur cette plage', 404);
      return D.retirer(ps, debut, fin);
    }
  );
  res.json(versJson(maj));
}));

module.exports = router;
