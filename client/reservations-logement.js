// Réservations d'un logement, côté hôte connecté (Oumnia)
const selLogement = document.getElementById('logement');
const selPeriode = document.getElementById('periode');
const zoneListe = document.getElementById('liste');
const zoneMessage = document.getElementById('message');

async function chargerLogements() {
  const liste = await api(`/api/hotes/${idConnecte()}/logements`);
  selLogement.replaceChildren(...liste.map((l) => el('option', { value: l.id }, `${l.titre} (${l.ville})`)));
  if (liste.length) await chargerReservations();
  else zoneListe.replaceChildren(el('p', { class: 'vide' }, 'Vous n’avez pas encore de logement.'));
}

async function chargerReservations() {
  afficherMessage(zoneMessage, '');
  const data = await api(`/api/logements/${selLogement.value}/reservations?periode=${selPeriode.value}`);
  if (data.reservations.length === 0) {
    zoneListe.replaceChildren(el('p', { class: 'vide' },
      data.periode === 'a_venir' ? 'Aucun séjour à venir pour ce logement.' : 'Ce logement n’a encore jamais été réservé.'));
    return;
  }
  const total = data.reservations.filter((r) => r.statut !== 'annulee').reduce((s, r) => s + r.montant_total, 0);
  zoneListe.replaceChildren(
    el('table', {},
      el('thead', {}, el('tr', {},
        ['Voyageur', 'Arrivée', 'Départ', 'Nuits', 'Voyageurs', 'Montant', 'Statut'].map((t) => el('th', {}, t)))),
      el('tbody', {}, data.reservations.map((r) => el('tr', {},
        el('td', {}, r.voyageur.pseudo),
        el('td', {}, dateFr(r.date_debut)),
        el('td', {}, dateFr(r.date_fin)),
        el('td', {}, r.nb_nuits),
        el('td', {}, r.nb_voyageurs),
        el('td', {}, euros(r.montant_total)),
        el('td', {}, badgeStatut(r.statut)))))),
    el('p', { class: 'infos' }, `${data.reservations.length} réservation(s) · ${euros(total)} hors annulations`));
}

const erreur = (e) => afficherMessage(zoneMessage, e.message, 'erreur');
if (estConnecte('hote')) {
  selLogement.addEventListener('change', () => chargerReservations().catch(erreur));
  selPeriode.addEventListener('change', () => chargerReservations().catch(erreur));
  chargerLogements().catch(erreur);
} else {
  document.querySelector('.panneau').hidden = true;
  demanderConnexion(zoneListe, 'hote');
}
