// Profil de l'hôte et gestion de ses logements (Nesrine)
const EQUIPEMENTS = {
  'wifi': 'Wi-Fi', 'seche-cheveux': 'Sèche-cheveux', 'fer-a-repasser': 'Fer à repasser',
  'micro-onde': 'Micro-ondes', 'machine-a-laver': 'Machine à laver', 'chauffage': 'Chauffage',
  'climatisation': 'Climatisation', 'tele': 'Télévision', 'parking': 'Parking',
  'camera-surveillance': 'Caméra de surveillance',
};
const selHote = document.getElementById('hote');
const zoneListe = document.getElementById('liste');
const zoneMessage = document.getElementById('message');
const formProfil = document.getElementById('formProfil');
const form = document.getElementById('formLogement');
let enEdition = null;   // id du logement en cours de modification

// En-tête provisoire : Safia remplacera par la session de connexion.
const entetes = () => ({ 'x-id-hote': selHote.value });
const erreur = (e) => afficherMessage(zoneMessage, e.message, 'erreur');

const zoneEquip = document.getElementById('equipements');
for (const [cle, libelle] of Object.entries(EQUIPEMENTS)) {
  zoneEquip.append(el('label', {}, el('input', { type: 'checkbox', name: 'equip', value: cle }), libelle));
}

async function chargerHotes() {
  const hotes = await api('/api/hotes');
  selHote.replaceChildren(...hotes.map((h) => el('option', { value: h._id }, `${h.pseudo} (n°${h._id})`)));
  await chargerTout();
}
async function chargerTout() {
  await Promise.all([chargerProfil(), chargerLogements()]);
  annulerEdition();
}

async function chargerProfil() {
  const h = await api(`/api/hotes/${selHote.value}`);
  formProfil.prenom.value = h.prenom; formProfil.nom.value = h.nom; formProfil.pseudo.value = h.pseudo;
  document.getElementById('infoProfil').textContent =
    `${h.email} · né(e) le ${dateFr(h.date_naissance)} · ${h.nb_logements} logement(s)`;
}

async function chargerLogements() {
  const liste = await api(`/api/hotes/${selHote.value}/logements`);
  if (liste.length === 0) {
    zoneListe.replaceChildren(el('p', { class: 'vide' }, 'Aucun logement publié pour le moment.'));
    return;
  }
  zoneListe.replaceChildren(el('table', {},
    el('thead', {}, el('tr', {}, ['Titre', 'Ville', 'Type', 'Voyageurs', 'Prix/nuit', 'Actions'].map((t) => el('th', {}, t)))),
    el('tbody', {}, liste.map((l) => el('tr', {},
      el('td', {}, l.titre), el('td', {}, l.ville), el('td', {}, l.type_logement),
      el('td', {}, l.nb_voyageurs_max), el('td', {}, `${l.tarif_nuit} €`),
      el('td', { class: 'actions' },
        el('button', { class: 'secondaire', onclick: () => modifier(l.id) }, 'Modifier'),
        el('button', { class: 'danger', onclick: () => supprimer(l) }, 'Supprimer')))))));
}

function corps() {
  const f = form;
  return {
    annonce: { titre: f.titre.value, description: f.description.value },
    type_logement: f.type_logement.value,
    tarif_nuit: f.tarif_nuit.value, superficie: f.superficie.value,
    nb_chambres: f.nb_chambres.value, nb_voyageurs_max: f.nb_voyageurs_max.value,
    animaux_autorises: f.animaux_autorises.checked, acces_pmr: f.acces_pmr.checked,
    equipements: [...form.querySelectorAll('input[name=equip]:checked')].map((c) => c.value),
    adresse: { rue: f.rue.value, ville: f.ville.value, code_postal: f.code_postal.value, pays: f.pays.value },
    latitude: f.latitude.value, longitude: f.longitude.value,
  };
}

async function modifier(id) {
  try {
    const l = await api(`/api/logements/${id}`);
    enEdition = id;
    form.titre.value = l.annonce.titre; form.description.value = l.annonce.description || '';
    form.type_logement.value = l.type_logement; form.tarif_nuit.value = l.tarif_nuit;
    form.superficie.value = l.superficie; form.nb_chambres.value = l.nb_chambres;
    form.nb_voyageurs_max.value = l.nb_voyageurs_max;
    form.animaux_autorises.checked = !!l.animaux_autorises; form.acces_pmr.checked = !!l.acces_pmr;
    form.rue.value = l.adresse.rue || ''; form.ville.value = l.adresse.ville;
    form.code_postal.value = l.adresse.code_postal; form.pays.value = l.adresse.pays;
    form.latitude.value = l.latitude; form.longitude.value = l.longitude;
    for (const c of form.querySelectorAll('input[name=equip]')) c.checked = l.equipements.includes(c.value);
    document.getElementById('titreForm').textContent = 'Modifier le logement n°' + id;
    document.getElementById('boutonForm').textContent = 'Enregistrer les modifications';
    document.getElementById('annulerEdition').hidden = false;
    form.scrollIntoView({ behavior: 'smooth' });
  } catch (e) { erreur(e); }
}

function annulerEdition() {
  enEdition = null;
  form.reset();
  form.pays.value = 'FR';
  document.getElementById('titreForm').textContent = 'Publier un logement';
  document.getElementById('boutonForm').textContent = 'Publier le logement';
  document.getElementById('annulerEdition').hidden = true;
}

async function supprimer(l) {
  if (!confirm(`Supprimer « ${l.titre} » ? Cette action est définitive.`)) return;
  try {
    await api(`/api/logements/${l.id}`, { method: 'DELETE', headers: entetes() });
    afficherMessage(zoneMessage, 'Logement supprimé.', 'ok');
    await chargerTout();
  } catch (e) { erreur(e); }
}

form.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  try {
    if (enEdition) {
      await api(`/api/logements/${enEdition}`, { method: 'PUT', headers: entetes(), body: JSON.stringify(corps()) });
      afficherMessage(zoneMessage, 'Logement modifié.', 'ok');
    } else {
      const r = await api(`/api/hotes/${selHote.value}/logements`, { method: 'POST', headers: entetes(), body: JSON.stringify(corps()) });
      afficherMessage(zoneMessage, `Logement n°${r.id} publié. Ajoutez maintenant ses disponibilités.`, 'ok');
    }
    await chargerTout();
  } catch (e) { erreur(e); }
});

formProfil.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  try {
    const r = await api(`/api/hotes/${selHote.value}`, { method: 'PUT', headers: entetes(),
      body: JSON.stringify({ prenom: formProfil.prenom.value, nom: formProfil.nom.value, pseudo: formProfil.pseudo.value }) });
    afficherMessage(zoneMessage, `Profil enregistré (pseudo mis à jour dans ${r.logements_mis_a_jour} logement(s)).`, 'ok');
    await chargerHotes();
  } catch (e) { erreur(e); }
});

document.getElementById('annulerEdition').addEventListener('click', annulerEdition);
selHote.addEventListener('change', () => chargerTout().catch(erreur));
chargerHotes().catch(erreur);
