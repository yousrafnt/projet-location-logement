// Gestion des disponibilités côté hôte (Yousra)
const selHote = document.getElementById('hote');
const selLogement = document.getElementById('logement');
const zoneListe = document.getElementById('liste');
const zoneMessage = document.getElementById('message');
let periodes = [];

// En-tête provisoire : Safia remplacera par la session de connexion.
const entetes = () => ({ 'x-id-hote': selHote.value });
const urlDispos = () => `/api/logements/${selLogement.value}/dispos`;

async function chargerHotes() {
  const hotes = await api('/api/hotes');
  selHote.replaceChildren(...hotes.map((h) => el('option', { value: h._id }, `${h.pseudo} (n°${h._id})`)));
  await chargerLogements();
}

async function chargerLogements() {
  const liste = await api(`/api/hotes/${selHote.value}/logements`);
  selLogement.replaceChildren(...liste.map((l) => el('option', { value: l.id }, `${l.titre} (${l.ville})`)));
  if (liste.length) await chargerDispos();
  else { zoneListe.replaceChildren(el('p', { class: 'vide' }, 'Cet hôte n’a pas encore de logement.')); }
}

async function chargerDispos() {
  periodes = await api(urlDispos());
  afficher();
}

function afficher(enEdition = null) {
  if (periodes.length === 0) {
    zoneListe.replaceChildren(el('p', { class: 'vide' },
      'Aucune période disponible. Ajoutez-en une ci-dessous pour que ce logement apparaisse dans les recherches.'));
    return;
  }
  const lignes = periodes.map((p) => (p.date_debut === enEdition ? ligneEdition(p) : ligne(p)));
  zoneListe.replaceChildren(el('table', {},
    el('thead', {}, el('tr', {}, ['Du', 'Au', 'Nuits', 'Actions'].map((t) => el('th', {}, t)))),
    el('tbody', {}, lignes)));
}

function ligne(p) {
  return el('tr', {},
    el('td', {}, dateFr(p.date_debut)), el('td', {}, dateFr(p.date_fin)), el('td', {}, p.nb_nuits),
    el('td', { class: 'actions' },
      el('button', { class: 'secondaire', onclick: () => afficher(p.date_debut) }, 'Modifier'),
      el('button', { class: 'danger', onclick: () => supprimer(p) }, 'Supprimer')));
}

function ligneEdition(p) {
  const debut = el('input', { type: 'date', value: p.date_debut, 'aria-label': 'Début' });
  const fin = el('input', { type: 'date', value: p.date_fin, 'aria-label': 'Fin' });
  return el('tr', {},
    el('td', {}, debut), el('td', {}, fin), el('td', {}, ''),
    el('td', { class: 'actions' },
      el('button', { onclick: () => enregistrer(p, debut.value, fin.value) }, 'Enregistrer'),
      el('button', { class: 'secondaire', onclick: () => afficher() }, 'Annuler')));
}

async function action(fn, succes) {
  try {
    periodes = await fn();
    afficher();
    afficherMessage(zoneMessage, succes, 'ok');
    return true;
  } catch (e) {
    afficherMessage(zoneMessage, e.message, 'erreur');
    return false;
  }
}

const enregistrer = (p, debut, fin) => action(
  () => api(urlDispos(), { method: 'PUT', headers: entetes(),
    body: JSON.stringify({ ancien_debut: p.date_debut, date_debut: debut, date_fin: fin }) }),
  'Période modifiée.');

const supprimer = (p) => action(
  () => api(`${urlDispos()}?date_debut=${p.date_debut}&date_fin=${p.date_fin}`, { method: 'DELETE', headers: entetes() }),
  'Période supprimée.');

document.getElementById('formAjout').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = ev.target;
  const ok = await action(
    () => api(urlDispos(), { method: 'POST', headers: entetes(),
      body: JSON.stringify({ date_debut: f.date_debut.value, date_fin: f.date_fin.value }) }),
    'Période ajoutée. Les périodes qui se touchent ont été regroupées.');
  if (ok) f.reset();
});

document.getElementById('formRetrait').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = ev.target;
  const ok = await action(
    () => api(`${urlDispos()}?date_debut=${f.date_debut.value}&date_fin=${f.date_fin.value}`, { method: 'DELETE', headers: entetes() }),
    'Plage retirée des disponibilités.');
  if (ok) f.reset();
});

selHote.addEventListener('change', () => chargerLogements().catch((e) => afficherMessage(zoneMessage, e.message, 'erreur')));
selLogement.addEventListener('change', () => chargerDispos().catch((e) => afficherMessage(zoneMessage, e.message, 'erreur')));
chargerHotes().catch((e) => afficherMessage(zoneMessage, e.message, 'erreur'));
