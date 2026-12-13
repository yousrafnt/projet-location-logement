// STUB PROVISOIRE : juste de quoi faire marcher la page "disponibilités".
// À remplacer par la vraie route de Nesrine (GET /api/hotes/:id/logements)
// et par la connexion de Safia.
const express = require('express');
const { db } = require('../db');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const hotes = await db().collection('hotes')
      .find({}, { projection: { pseudo: 1, prenom: 1, nom: 1 } }).sort({ _id: 1 }).toArray();
    res.json(hotes);
  } catch (e) { next(e); }
});

router.get('/:id/logements', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ erreur: 'Identifiant invalide' });
    const liste = await db().collection('logements')
      .find({ id_hote: id }, { projection: { 'annonce.titre': 1, 'adresse.ville': 1 } })
      .sort({ _id: 1 }).toArray();
    res.json(liste.map((l) => ({ id: l._id, titre: l.annonce?.titre, ville: l.adresse?.ville })));
  } catch (e) { next(e); }
});

module.exports = router;
