// GET /api/recherche?debut=2026-12-15&fin=2026-12-18&voyageurs=4&type=villa&animaux=1
//     &pmr=1&equipements=wifi,parking&ville=Paris&prix_max=300&tri=prix_asc&page=1
// ou autour d'un point : &lat=48.85&lng=2.35&rayon_km=10          (Yousra)
const express = require('express');
const { db } = require('../db');
const { construireRecherche } = require('../lib/recherche');

const router = express.Router();

const PROJECTION = {
  'annonce.titre': 1, 'adresse.ville': 1, type_logement: 1, nb_voyageurs_max: 1,
  nb_chambres: 1, tarif_nuit: 1, note_moyenne: 1, nb_avis: 1, equipements: 1,
};

router.get('/', async (req, res, next) => {
  try {
    const r = construireRecherche(req.query);
    // On demande limite+1 résultats pour savoir s'il y a une page suivante
    // sans faire un countDocuments() supplémentaire (500 recherches/s).
    const docs = await db()
      .collection('logements')
      .find(r.filtre, { projection: PROJECTION })
      .sort(r.tri)
      .skip(r.skip)
      .limit(r.limite + 1)
      .toArray();

    res.json({
      nuits: r.nuits,
      page: r.page,
      a_suite: docs.length > r.limite,
      resultats: docs.slice(0, r.limite).map((d) => ({
        id: d._id,
        titre: d.annonce?.titre ?? '(sans titre)',
        ville: d.adresse?.ville ?? '',
        type_logement: d.type_logement,
        nb_voyageurs_max: d.nb_voyageurs_max,
        nb_chambres: d.nb_chambres,
        equipements: d.equipements ?? [],
        tarif_nuit: d.tarif_nuit,
        prix_total: d.tarif_nuit * r.nuits,
        note_moyenne: d.note_moyenne ?? null,
        nb_avis: d.nb_avis ?? 0,
      })),
    });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
