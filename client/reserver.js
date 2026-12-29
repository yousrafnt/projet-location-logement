// Bloc « Réserver » (Oumnia)
// Utilisation dans n'importe quelle page (par exemple la fiche logement de Nesrine) :
//   <div id="bloc-reservation"></div>
//   <script src="app.js"></script><script src="voyageur.js"></script><script src="reserver.js"></script>
//   monterBlocReservation(document.getElementById('bloc-reservation'), { id_logement: 4001, debut, fin, voyageurs });
function monterBlocReservation(conteneur, init = {}) {
  const champLogement = el('input', { type: 'number', name: 'id_logement', min: '1', required: true, value: init.id_logement ?? '' });
  const champDebut = el('input', { type: 'date', name: 'date_debut', required: true, value: init.debut ?? '' });
  const champFin = el('input', { type: 'date', name: 'date_fin', required: true, value: init.fin ?? '' });
  const champVoyageurs = el('input', { type: 'number', name: 'nb_voyageurs', min: '1', max: '50', required: true, value: init.voyageurs ?? '2' });
  const voyageur = estConnecte('voyageur');
  const qui = el('p', { class: 'infos qui' });
  const resume = el('div', { class: 'resume-reservation' });
  const bouton = el('button', { type: 'submit', disabled: true }, 'Réserver');
  const message = el('div', { class: 'msg', role: 'status', 'aria-live': 'polite' });

  // Si l'id du logement est connu (fiche logement), on n'affiche pas le champ.
  const ligneLogement = init.id_logement ? null : el('label', {}, 'N° du logement', champLogement);

  const form = el('form', { class: 'panneau' },
    el('div', { class: 'grille' },
      ...(ligneLogement ? [ligneLogement] : []),
      el('label', {}, 'Arrivée', champDebut),
      el('label', {}, 'Départ', champFin),
      el('label', {}, 'Voyageurs', champVoyageurs)),
    resume,
    qui,
    el('div', { class: 'barre' }, bouton));
  conteneur.replaceChildren(form, message);

  const demande = () => new URLSearchParams({
    id_logement: champLogement.value, date_debut: champDebut.value,
    date_fin: champFin.value, nb_voyageurs: champVoyageurs.value,
  });

  let numeroDevis = 0;
  async function calculer() {
    bouton.disabled = true;
    afficherMessage(message, '');
    if (!champLogement.value || !champDebut.value || !champFin.value) {
      resume.replaceChildren(el('p', { class: 'vide' }, 'Choisissez le logement et vos dates pour voir le prix.'));
      return;
    }
    const n = ++numeroDevis;
    try {
      const d = await api('/api/reservations/devis?' + demande());
      if (n !== numeroDevis) return; // une saisie plus récente a déjà relancé le calcul
      const lignes = [
        el('h2', { style: 'margin-top:0' }, d.titre),
        el('p', { class: 'infos' }, `${d.ville} · ${d.nb_voyageurs_max} voyageurs max`),
        el('p', {}, `${euros(d.tarif_nuit)} × ${d.nb_nuits} nuit${d.nb_nuits > 1 ? 's' : ''} = `, el('strong', {}, euros(d.montant_total))),
      ];
      if (!d.disponible) lignes.push(el('p', { class: 'msg erreur' }, 'Ce logement n’est pas disponible sur ces dates.'));
      if (!d.capacite_ok) lignes.push(el('p', { class: 'msg erreur' }, `Ce logement accueille au plus ${d.nb_voyageurs_max} voyageurs.`));
      resume.replaceChildren(...lignes);
      bouton.disabled = !(d.disponible && d.capacite_ok && voyageur);
    } catch (e) {
      if (n !== numeroDevis) return;
      resume.replaceChildren();
      afficherMessage(message, e.message, 'erreur');
    }
  }

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    bouton.disabled = true;
    afficherMessage(message, 'Réservation en cours…');
    try {
      const r = await api('/api/reservations', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(demande())),
      });
      message.replaceChildren(
        `Réservation confirmée : ${r.logement.titre}, du ${dateFr(r.date_debut)} au ${dateFr(r.date_fin)}, ${euros(r.montant_total)}. `,
        el('a', { href: 'mes-reservations.html' }, 'Voir mes réservations'));
      message.className = 'msg ok';
      // Ces dates ne sont plus disponibles : le bouton reste grisé jusqu'à une nouvelle saisie.
      resume.replaceChildren();
    } catch (e) {
      afficherMessage(message, e.message, 'erreur');
      bouton.disabled = false;
    }
  });

  for (const c of [champLogement, champDebut, champFin, champVoyageurs]) c.addEventListener('change', () => calculer());
  // Le prix s'affiche pour tout le monde ; réserver demande d'être connecté comme voyageur.
  if (voyageur) {
    api('/api/auth/moi')
      .then((moi) => qui.replaceChildren(`Réservation au nom de ${moi.pseudo}.`))
      .catch(() => {});
  } else {
    qui.replaceChildren('Pour réserver, ', el('a', { href: 'compte.html' }, 'connectez-vous avec un compte voyageur'), '.');
  }
  calculer();
}
