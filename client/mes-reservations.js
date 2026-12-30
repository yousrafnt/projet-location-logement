// « Mes réservations » du voyageur connecté, avec annulation (Oumnia)
const zoneListe = document.getElementById('liste');
const zoneMessage = document.getElementById('message');

async function charger() {
  const liste = await api(`/api/voyageurs/${idConnecte()}/reservations`);
  if (liste.length === 0) {
    zoneListe.replaceChildren(el('p', { class: 'vide' },
      'Aucune réservation pour le moment. ', el('a', { href: 'recherche.html' }, 'Rechercher un logement')));
    return;
  }
  zoneListe.replaceChildren(el('table', {},
    el('thead', {}, el('tr', {},
      ['Logement', 'Arrivée', 'Départ', 'Nuits', 'Voyageurs', 'Montant', 'Statut', ''].map((t) => el('th', {}, t)))),
    el('tbody', {}, liste.map(ligne))));
}

function ligne(r) {
  return el('tr', {},
    el('td', {}, el('strong', {}, r.logement.titre), el('br'), el('small', {}, r.logement.ville)),
    el('td', {}, dateFr(r.date_debut)),
    el('td', {}, dateFr(r.date_fin)),
    el('td', {}, r.nb_nuits),
    el('td', {}, r.nb_voyageurs),
    el('td', {}, euros(r.montant_total)),
    el('td', {}, badgeStatut(r.statut)),
    el('td', {}, r.annulable
      ? el('button', { class: 'danger', onclick: () => annuler(r) }, 'Annuler')
      : r.statut === 'terminee'
        ? el('a', { href: `laisser-avis.html?reservation=${r.id}` }, 'Laisser un avis')
        : ''));
}

async function annuler(r) {
  const ok = confirm(`Annuler le séjour « ${r.logement.titre} » du ${dateFr(r.date_debut)} au ${dateFr(r.date_fin)} ?\nLes dates seront rendues au logement.`);
  if (!ok) return;
  try {
    await api(`/api/reservations/${r.id}/annuler`, { method: 'PATCH' });
    afficherMessage(zoneMessage, 'Réservation annulée. Les dates sont de nouveau disponibles pour ce logement.', 'ok');
    await charger();
  } catch (e) {
    afficherMessage(zoneMessage, e.message, 'erreur');
  }
}

if (estConnecte('voyageur')) charger().catch((e) => afficherMessage(zoneMessage, e.message, 'erreur'));
else demanderConnexion(zoneListe, 'voyageur');
