// Données de test : 10 hôtes + des logements (Nesrine).
// Lancer : npm run seed            -> 30 logements
//          npm run seed -- 50000   -> beaucoup plus, pour la démo des index (explain)
// ATTENTION : vide les collections hotes et logements avant d'insérer.
const { connecter, fermer } = require('../server/db');

const bcrypt = require('bcryptjs');
const N = Number(process.argv[2]) || 30;

// Générateur pseudo-aléatoire reproductible : tout le monde obtient les mêmes données.
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(2026);
const entre = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const choix = (t) => t[Math.floor(rnd() * t.length)];

const VILLES = [
  { ville: 'Paris', cp: '75001', pays: 'FR', lng: 2.3522, lat: 48.8566 },
  { ville: 'Lyon', cp: '69001', pays: 'FR', lng: 4.8357, lat: 45.764 },
  { ville: 'Marseille', cp: '13001', pays: 'FR', lng: 5.3698, lat: 43.2965 },
  { ville: 'Nice', cp: '06000', pays: 'FR', lng: 7.262, lat: 43.7102 },
  { ville: 'Bora Bora', cp: '98730', pays: 'PF', lng: -151.7415, lat: -16.5004 },
];
const TYPES = { studio: [1, 2], appartement: [2, 5], maison: [4, 8], villa: [6, 12] };
const EQUIP = ['wifi', 'seche-cheveux', 'fer-a-repasser', 'micro-onde', 'machine-a-laver',
  'chauffage', 'climatisation', 'tele', 'parking', 'camera-surveillance'];

const jour = (iso, plus = 0) => new Date(Date.parse(iso + 'T00:00:00Z') + plus * 86400000);

function periodes(i) {
  const res = [];
  // Les 8 premiers logements sont libres du 10 au 31 décembre : utile pour la démo
  if (i < 8) {
    res.push({ date_debut: jour('2026-12-10'), date_fin: jour('2026-12-31') });
    res.push({ date_debut: jour('2027-01-10'), date_fin: jour('2027-01-20') });
    return res;
  }
  let cur = entre(0, 20);
  for (let k = entre(2, 4); k > 0; k--) {
    const len = entre(5, 25);
    res.push({ date_debut: jour('2026-12-01', cur), date_fin: jour('2026-12-01', cur + len) });
    cur += len + entre(2, 10);
  }
  return res;
}

function logement(i, hotes) {
  const lieu = i < 12 ? VILLES[0] : choix(VILLES);        // les 12 premiers sont à Paris
  const type = i < 8 ? choix(['appartement', 'maison', 'villa']) : choix(Object.keys(TYPES));
  const [pmin, pmax] = TYPES[type];
  const hote = hotes[i % hotes.length];
  const nbV = i < 8 ? entre(4, pmax + 2) : entre(pmin, pmax);
  const equipements = EQUIP.filter(() => rnd() < 0.5);
  if (i < 8 && !equipements.includes('wifi')) equipements.push('wifi');
  const nbAvis = entre(0, 40);
  const superficie = entre(20, 250);
  return {
    _id: 4001 + i,
    id_hote: hote._id,
    hote: { pseudo: hote.pseudo },
    annonce: { titre: `${type[0].toUpperCase() + type.slice(1)} à ${lieu.ville} n°${i + 1}`, description: `${type[0].toUpperCase() + type.slice(1)} de ${superficie} m² à ${lieu.ville}, idéal pour ${nbV} voyageur${nbV > 1 ? 's' : ''}.` },
    type_logement: type,
    tarif_nuit: entre(40, 400),
    superficie,
    nb_chambres: Math.max(1, Math.round(nbV / 2)),
    nb_voyageurs_max: nbV,
    animaux_autorises: rnd() < 0.4,
    acces_pmr: rnd() < 0.3,
    equipements,
    adresse: { rue: `${entre(1, 99)} rue de la Paix`, ville: lieu.ville, code_postal: lieu.cp, pays: lieu.pays },
    localisation: { type: 'Point', coordinates: [+(lieu.lng + (rnd() - 0.5) * 0.06).toFixed(5), +(lieu.lat + (rnd() - 0.5) * 0.06).toFixed(5)] },
    disponibilites: periodes(i),
    note_moyenne: nbAvis ? +(3 + rnd() * 2).toFixed(1) : null,
    nb_avis: nbAvis,
  };
}

async function main() {
  const db = await connecter();
  const hash = await bcrypt.hash('motdepasse123', 10);
  const hotes = Array.from({ length: 10 }, (_, i) => ({
    _id: 12001 + i, nom: `Nom${i + 1}`, prenom: `Prenom${i + 1}`, pseudo: `hote${i + 1}`,
    email: `hote${i + 1}@example.com`, date_naissance: new Date(Date.UTC(1975 + i, 3, 2)),
    mot_de_passe_hash: hash,
  }));
  await db.collection('hotes').deleteMany({});
  await db.collection('logements').deleteMany({});
  await db.collection('hotes').insertMany(hotes);
  for (let debut = 0; debut < N; debut += 5000) {
    const lot = [];
    for (let i = debut; i < Math.min(N, debut + 5000); i++) lot.push(logement(i, hotes));
    await db.collection('logements').insertMany(lot);
  }
  // Compteur pour les nouveaux logements créés depuis l'interface (routes/hotes.js)
  await db.collection('compteurs').updateOne({ _id: 'logements' }, { $set: { seq: 4000 + N } }, { upsert: true });
  console.log(`${hotes.length} hôtes et ${N} logements insérés.`);

  // 20 voyageurs de test (relançable sans doublons)
  for (let i = 1; i <= 20; i++) {
    await db.collection('voyageurs').updateOne({ _id: 5000 + i }, { $setOnInsert: {
        nom: 'Test', prenom: `Voyageur${i}`, pseudo: `voyageur${i}`, email: `voyageur${i}@example.com`,
        mot_de_passe_hash: hash, date_inscription: new Date() } }, { upsert: true });
  }
  console.log(`20 voyageurs, ${hotes.length} hôtes et ${N} logements insérés.`);

}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(fermer);
