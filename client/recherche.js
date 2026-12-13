// Page de recherche (Yousra)
const EQUIPEMENTS = {
  'wifi': 'Wi-Fi', 'seche-cheveux': 'Sèche-cheveux', 'fer-a-repasser': 'Fer à repasser',
  'micro-onde': 'Micro-ondes', 'machine-a-laver': 'Machine à laver', 'chauffage': 'Chauffage',
  'climatisation': 'Climatisation', 'tele': 'Télévision', 'parking': 'Parking',
  'camera-surveillance': 'Caméra de surveillance',
};

const form = document.getElementById('form');
const zoneResultats = document.getElementById('resultats');
const zoneMessage = document.getElementById('message');
const boutonPlus = document.getElementById('plus');
const infoPosition = document.getElementById('infoPosition');
let position = null;     // { lat, lng } si l'utilisateur partage sa position
let page = 1;

// Cases à cocher des équipements
const zoneEquip = document.getElementById('equipements');
for (const [cle, libelle] of Object.entries(EQUIPEMENTS)) {
  zoneEquip.append(el('label', {}, el('input', { type: 'checkbox', name: 'equip', value: cle }), libelle));
}

// Dates par défaut : arrivée dans 7 jours, 3 nuits
function plusJours(n) {
  const d = new Date(); d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}
form.debut.value = plusJours(7);
form.fin.value = plusJours(10);
form.debut.addEventListener('change', () => {
  if (form.fin.value <= form.debut.value) {
    const d = new Date(form.debut.value + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1);
    form.fin.value = d.toISOString().slice(0, 10);
  }
});

document.getElementById('position').addEventListener('click', () => {
  if (!navigator.geolocation) return afficherMessage(infoPosition, 'La géolocalisation n’est pas disponible.', 'erreur');
  navigator.geolocation.getCurrentPosition(
    (p) => {
      position = { lat: p.coords.latitude, lng: p.coords.longitude };
      form.ville.value = '';
      afficherMessage(infoPosition, 'Position utilisée pour la recherche.', 'ok');
    },
    () => afficherMessage(infoPosition, 'Position refusée ou indisponible. Indiquez plutôt une ville.', 'erreur')
  );
});
form.ville.addEventListener('input', () => {
  if (form.ville.value && position) { position = null; afficherMessage(infoPosition, ''); }
});
form.addEventListener('reset', () => {
  position = null; afficherMessage(infoPosition, '');
  setTimeout(() => { form.debut.value = plusJours(7); form.fin.value = plusJours(10); }, 0);
  zoneResultats.replaceChildren(); afficherMessage(zoneMessage, ''); boutonPlus.hidden = true;
});

function parametres() {
  const f = new FormData(form);
  const p = new URLSearchParams();
  for (const k of ['debut', 'fin', 'voyageurs', 'ville', 'type', 'prix_max', 'tri', 'animaux', 'pmr']) {
    if (f.get(k)) p.set(k, f.get(k));
  }
  const equip = f.getAll('equip');
  if (equip.length) p.set('equipements', equip.join(','));
if (position) { p.set('lat', position.lat.toFixed(5)); p.set('lng', position.lng.toFixed(5)); p.set('rayon_km', f.get('rayon_km')); }  p.set('page', page);
  return p;
}

function carte(r, nuits) {
  const libelleNote = r.nb_avis > 0 && r.note_moyenne != null
    ? el('span', { class: 'note' }, `★ ${note(r.note_moyenne)} `, el('span', { style: 'font-weight:400;color:var(--doux)' }, `(${r.nb_avis} avis)`))
    : el('span', {}, 'Pas encore d’avis');
  const equip = r.equipements.map((e) => EQUIPEMENTS[e] || e).slice(0, 4).join(', ');
  const lien = `logement.html?id=${r.id}&debut=${form.debut.value}&fin=${form.fin.value}`;
  return el('article', { class: 'carte' },
    el('h3', {}, r.titre),
    el('div', { class: 'infos' },
      `${r.ville} · ${r.type_logement} · ${r.nb_chambres} chambre(s) · ${r.nb_voyageurs_max} voyageurs max`),
    el('div', { class: 'infos' }, libelleNote, equip ? ` · ${equip}` : ''),
    el('div', { class: 'prix' },
      el('strong', {}, `${r.prix_total} €`),
      el('small', {}, `${nuits} nuit${nuits > 1 ? 's' : ''} · ${r.tarif_nuit} € / nuit`),
      el('a', { href: lien }, 'Voir le logement')));
}

async function lancer(ajout) {
  afficherMessage(zoneMessage, 'Recherche en cours…');
  try {
    const data = await api('/api/recherche?' + parametres());
    if (!ajout) zoneResultats.replaceChildren();
    if (!ajout && data.resultats.length === 0) {
      zoneResultats.append(el('p', { class: 'vide' },
        'Aucun logement disponible pour ces dates. Essayez d’autres dates, une zone plus large ou moins de filtres.'));
      afficherMessage(zoneMessage, '');
    } else {
      data.resultats.forEach((r) => zoneResultats.append(carte(r, data.nuits)));
      afficherMessage(zoneMessage, `${zoneResultats.querySelectorAll('.carte').length} logement(s) affiché(s) pour ${data.nuits} nuit(s).`, 'ok');
    }
    boutonPlus.hidden = !data.a_suite;
  } catch (e) {
    afficherMessage(zoneMessage, e.message, 'erreur');
    boutonPlus.hidden = true;
  }
}

form.addEventListener('submit', (ev) => { ev.preventDefault(); page = 1; lancer(false); });
boutonPlus.addEventListener('click', () => { page += 1; lancer(true); });
