// ============================================================
//  Construction de la requête de recherche (Yousra)
//  Transforme les paramètres d'URL en filtre MongoDB.
//  Tout est validé : un paramètre de type objet (ex. ?type[$ne]=x)
//  est refusé, ce qui évite les injections NoSQL.
// ============================================================
const { ErreurHttp } = require('./erreurs');
const { parseDate, nbNuits, verifierIntervalle } = require('./dispos');

const EQUIPEMENTS = [
  'wifi', 'seche-cheveux', 'fer-a-repasser', 'micro-onde', 'machine-a-laver',
  'chauffage', 'climatisation', 'tele', 'parking', 'camera-surveillance',
];
const LIMITE = 20;

function texte(v, nom, max = 60) {
  if (v === undefined || v === '') return undefined;
  if (typeof v !== 'string' || v.length > max) throw new ErreurHttp(`Paramètre « ${nom} » invalide`);
  return v.trim();
}
function nombre(v, nom, min, max, entier = false) {
  const t = texte(v, nom, 12);
  if (t === undefined) return undefined;
  const n = Number(t);
  if (!Number.isFinite(n) || n < min || n > max || (entier && !Number.isInteger(n))) {
    throw new ErreurHttp(`Paramètre « ${nom} » invalide (entre ${min} et ${max})`);
  }
  return n;
}
const booleen = (v) => v === '1' || v === 'true' || v === 'on';
const echapper = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const TRIS = {
  note_desc: { note_moyenne: -1, _id: 1 },
  prix_asc: { tarif_nuit: 1, _id: 1 },
  prix_desc: { tarif_nuit: -1, _id: 1 },
};

function construireRecherche(q) {
  const debut = parseDate(texte(q.debut, 'debut', 10));
  const fin = parseDate(texte(q.fin, 'fin', 10));
  if (!debut || !fin) throw new ErreurHttp('Les dates d’arrivée et de départ sont obligatoires (AAAA-MM-JJ)');
  verifierIntervalle(debut, fin);

  // 1) Une seule période de disponibilité doit couvrir tout le séjour.
  //    $elemMatch est indispensable : sans lui, Mongo accepterait une période
  //    qui commence assez tôt et une AUTRE qui finit assez tard.
  const filtre = {
    disponibilites: { $elemMatch: { date_debut: { $lte: debut }, date_fin: { $gte: fin } } },
  };

  // 2) Filtres optionnels
  const voyageurs = nombre(q.voyageurs, 'voyageurs', 1, 50, true);
  if (voyageurs) filtre.nb_voyageurs_max = { $gte: voyageurs };

  const type = texte(q.type, 'type', 40);
  if (type) filtre.type_logement = type;

  if (booleen(q.animaux)) filtre.animaux_autorises = true;
  if (booleen(q.pmr)) filtre.acces_pmr = true;

  const equip = texte(q.equipements, 'equipements', 300);
  if (equip) {
    const liste = [...new Set(equip.split(',').map((e) => e.trim()).filter(Boolean))];
    const inconnu = liste.find((e) => !EQUIPEMENTS.includes(e));
    if (inconnu) throw new ErreurHttp(`Équipement inconnu : ${inconnu}`);
    if (liste.length) filtre.equipements = { $all: liste };
  }

  const prixMax = nombre(q.prix_max, 'prix_max', 0, 100000);
  if (prixMax !== undefined) filtre.tarif_nuit = { $lte: prixMax };

  // 3) Zone géographique : par ville ou par rayon autour d'un point
  const ville = texte(q.ville, 'ville', 80);
  if (ville) filtre['adresse.ville'] = { $regex: '^' + echapper(ville) + '$', $options: 'i' };

  const lat = nombre(q.lat, 'lat', -90, 90);
  const lng = nombre(q.lng, 'lng', -180, 180);
  const rayon = nombre(q.rayon_km, 'rayon_km', 0.1, 200);
  const nbGeo = [lat, lng, rayon].filter((x) => x !== undefined).length;
  if (nbGeo > 0 && nbGeo < 3) throw new ErreurHttp('Pour chercher autour d’un point, fournissez lat, lng et rayon_km');
  if (nbGeo === 3) {
    // 6378.1 = rayon de la Terre en km ; $centerSphere attend des radians
    filtre.localisation = { $geoWithin: { $centerSphere: [[lng, lat], rayon / 6378.1] } };
  }

  const triNom = texte(q.tri, 'tri', 20) || 'note_desc';
  if (!TRIS[triNom]) throw new ErreurHttp('Tri inconnu');
  const page = nombre(q.page, 'page', 1, 1000, true) || 1;

  return {
    filtre, tri: TRIS[triNom], skip: (page - 1) * LIMITE, limite: LIMITE,
    page, debut, fin, nuits: nbNuits(debut, fin),
  };
}

module.exports = { construireRecherche, EQUIPEMENTS, LIMITE };
