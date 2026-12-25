// Avis (Mariam) : routes montées sur /api dans server/app.js
//   GET  /api/logements/:id/avis   note moyenne, nombre d'avis et 10 derniers avis
//   POST /api/avis                 { id_reservation, nb_etoiles, commentaire }
//
// PROVISOIRE : le voyageur est identifié par l'en-tête "x-id-voyageur".
// Quand Safia aura fait la connexion, remplacer idVoyageur() par l'id de la session.
const express = require('express');
const { db, getClient } = require('../db');
const { ErreurHttp } = require('../lib/erreurs');
const { entier } = require('../lib/reservations');
const A = require('../lib/avis');

const router = express.Router();
const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

function idVoyageur(req) {
    const id = Number(req.get('x-id-voyageur'));
    if (!Number.isInteger(id) || id < 1) throw new ErreurHttp('Voyageur non identifié', 401);
    return id;
}

router.get('/logements/:id/avis', route(async (req, res) => {
    res.json(await A.listerAvis(db(), entier(req.params.id, 'id')));
}));

router.post('/avis', route(async (req, res) => {
    const voyageur = idVoyageur(req);
    const demande = A.lireAvis(req.body);
    const avis = await A.ajouterAvis({ client: getClient(), db: db() }, voyageur, demande);
    res.status(201).json(A.versJson(avis));
}));

module.exports = router;