// ============================================================
//  Validation des hôtes et des logements (Nesrine)
//  Fonctions pures (sans base) : testées dans test/logements.test.js.
//  Toute valeur de type objet est refusée : pas d'injection NoSQL.
// ============================================================
const { ErreurHttp } = require('./erreurs');
const { EQUIPEMENTS } = require('./recherche');

const TYPES = ['studio', 'appartement', 'maison', 'villa'];

function texte(v, nom, { min = 1, max = 100, requis = true } = {}) {
  if (v === undefined || v === null || v === '') {
    if (requis) throw new ErreurHttp(`« ${nom} » est obligatoire`);
    return undefined;
  }
  if (typeof v !== 'string') throw new ErreurHttp(`« ${nom} » doit être du texte`);
  const t = v.trim();
  if (t.length < min || t.length > max) {
    throw new ErreurHttp(`« ${nom} » doit contenir entre ${min} et ${max} caractères`);
  }
  return t;
}

function nombre(v, nom, min, max, { entier = false, requis = true } = {}) {
  if (v === undefined || v === null || v === '') {
    if (requis) throw new ErreurHttp(`« ${nom} » est obligatoire`);
    return undefined;
  }
  const n = typeof v === 'number' ? v : (typeof v === 'string' ? Number(v) : NaN);
  if (!Number.isFinite(n) || n < min || n > max || (entier && !Number.isInteger(n))) {
    throw new ErreurHttp(`« ${nom} » doit être un ${entier ? 'entier' : 'nombre'} entre ${min} et ${max}`);
  }
  return n;
}

function booleen(v, nom) {
  if (v === undefined || v === null) return false;
  if (typeof v !== 'boolean') throw new ErreurHttp(`« ${nom} » doit être vrai ou faux`);
  return v;
}

// ---------- Hôte ----------
// Modification du profil : seuls ces champs sont modifiables.
// (l'email et le mot de passe relèvent de la connexion, partie de Safia)
function validerProfilHote(b = {}) {
  const maj = {};
  if (b.nom !== undefined) maj.nom = texte(b.nom, 'nom', { max: 60 });
  if (b.prenom !== undefined) maj.prenom = texte(b.prenom, 'prenom', { max: 60 });
  if (b.pseudo !== undefined) {
    maj.pseudo = texte(b.pseudo, 'pseudo', { min: 3, max: 30 });
    if (!/^[A-Za-z0-9_.-]+$/.test(maj.pseudo)) {
      throw new ErreurHttp('« pseudo » : lettres, chiffres, _ . - uniquement');
    }
  }
  if (Object.keys(maj).length === 0) throw new ErreurHttp('Aucun champ à modifier');
  return maj;
}

// ---------- Logement ----------
function validerEquipements(v) {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new ErreurHttp('« equipements » doit être une liste');
  const liste = [...new Set(v)];
  if (liste.length > EQUIPEMENTS.length) throw new ErreurHttp('Trop d’équipements');
  const inconnu = liste.find((e) => typeof e !== 'string' || !EQUIPEMENTS.includes(e));
  if (inconnu !== undefined) throw new ErreurHttp(`Équipement inconnu : ${String(inconnu).slice(0, 40)}`);
  return liste;
}

// Retourne le logement prêt à être enregistré (sans _id, id_hote, hote ni disponibilites :
// ces champs sont ajoutés par la route).
function validerLogement(b = {}) {
  if (typeof b !== 'object' || b === null || Array.isArray(b)) throw new ErreurHttp('Corps de requête invalide');
  const a = b.annonce || {};
  const ad = b.adresse || {};
  if (typeof a !== 'object' || typeof ad !== 'object') throw new ErreurHttp('Champs « annonce » et « adresse » invalides');

  const type = texte(b.type_logement, 'type_logement', { max: 20 });
  if (!TYPES.includes(type)) throw new ErreurHttp(`« type_logement » : ${TYPES.join(', ')}`);

  const lng = nombre(b.longitude, 'longitude', -180, 180);
  const lat = nombre(b.latitude, 'latitude', -90, 90);

  return {
    annonce: {
      titre: texte(a.titre, 'titre', { min: 3, max: 120 }),
      description: texte(a.description, 'description', { max: 2000, requis: false }) ?? '',
    },
    type_logement: type,
    tarif_nuit: nombre(b.tarif_nuit, 'tarif_nuit', 1, 100000),
    superficie: nombre(b.superficie, 'superficie', 1, 100000, { entier: true }),
    nb_chambres: nombre(b.nb_chambres, 'nb_chambres', 0, 100, { entier: true }),
    nb_voyageurs_max: nombre(b.nb_voyageurs_max, 'nb_voyageurs_max', 1, 50, { entier: true }),
    animaux_autorises: booleen(b.animaux_autorises, 'animaux_autorises'),
    acces_pmr: booleen(b.acces_pmr, 'acces_pmr'),
    equipements: validerEquipements(b.equipements),
    adresse: {
      rue: texte(ad.rue, 'rue', { max: 150, requis: false }) ?? '',
      ville: texte(ad.ville, 'ville', { max: 80 }),
      code_postal: texte(ad.code_postal, 'code_postal', { max: 10 }),
      pays: texte(ad.pays, 'pays', { min: 2, max: 2 }).toUpperCase(),
    },
    // GeoJSON : [longitude, latitude], dans cet ordre (index 2dsphere)
    localisation: { type: 'Point', coordinates: [lng, lat] },
  };
}

// Document complet à insérer pour un nouveau logement.
function nouveauLogement(id, hote, champs) {
  return {
    _id: id,
    id_hote: hote._id,
    hote: { pseudo: hote.pseudo },        // snapshot (extended reference)
    ...champs,
    disponibilites: [],                   // l'hôte les ajoute ensuite (partie de Yousra)
    note_moyenne: null,                   // mis à jour par la partie avis (Mariam)
    nb_avis: 0,
  };
}

module.exports = { TYPES, validerProfilHote, validerLogement, validerEquipements, nouveauLogement };
