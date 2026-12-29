// Avis (Mariam) : deux blocs indépendants, à placer dans n'importe quelle page.
//   <script src="app.js"></script><script src="voyageur.js"></script><script src="avis.js"></script>
//
// 1. Note moyenne et 10 derniers avis (par exemple dans la fiche logement de Nesrine) :
//      monterListeAvis(document.getElementById('bloc-avis'), { id_logement: 4001 });
// 2. Formulaire « Laisser un avis » (id_reservation est facultatif : il choisit le séjour d'avance) :
//      monterFormulaireAvis(document.getElementById('bloc-formulaire-avis'), { id_reservation });
const etoiles = (n) => el('span', { class: 'note', role: 'img', 'aria-label': `${n} étoiles sur 5` },
    '★'.repeat(n) + '☆'.repeat(5 - n));

// ---------- Bloc 1 : la liste ----------

async function monterListeAvis(conteneur, { id_logement }) {
    const titre = el('h2', {}, 'Avis des voyageurs');
    try {
        const r = await api(`/api/logements/${id_logement}/avis`);
        const resume = r.nb_avis === 0
            ? el('p', {}, 'Pas encore d’avis pour ce logement.')
            : el('p', {}, el('span', { class: 'note' }, `★ ${note(r.note_moyenne)}`), ` (${r.nb_avis} avis)`);
        const liste = r.avis.map((a) => el('article', { class: 'panneau avis' },
            el('p', {}, el('strong', {}, a.pseudo), ' ', etoiles(a.nb_etoiles), ' ', el('small', {}, dateFr(a.date))),
            el('p', {}, a.commentaire)));
        conteneur.replaceChildren(titre, resume, el('div', { class: 'resultats' }, liste));
    } catch (e) {
        conteneur.replaceChildren(titre, el('p', { class: 'msg erreur' }, e.message));
    }
}

// ---------- Bloc 2 : le formulaire ----------

function monterFormulaireAvis(conteneur, { id_reservation } = {}) {
    const choixVoyageur = el('select', {});
    const choixSejour = el('select', { required: true });
    const choixNote = el('select', { required: true },
        el('option', { value: '' }, 'Choisir'),
        [5, 4, 3, 2, 1].map((n) => el('option', { value: n }, `${n} étoile${n > 1 ? 's' : ''}`)));
    const commentaire = el('textarea', { required: true, maxlength: '1000', rows: '4' });
    const bouton = el('button', { type: 'submit', disabled: true }, 'Publier mon avis');
    const message = el('div', { class: 'msg', role: 'status', 'aria-live': 'polite' });
    const erreur = (e) => afficherMessage(message, e.message, 'erreur');

    const form = el('form', { class: 'panneau' },
        el('div', { class: 'grille' },
            el('label', {}, 'Voyageur (provisoire, remplacé par la connexion)', choixVoyageur),
            el('label', {}, 'Séjour', choixSejour),
            el('label', {}, 'Note', choixNote)),
        el('label', { style: 'margin-top:.75rem' }, 'Commentaire', commentaire),
        el('div', { class: 'barre' }, bouton));
    conteneur.replaceChildren(form, message);

    // Proposer seulement les séjours terminés de ce voyageur
    async function chargerSejours() {
        const voyageur = choixVoyageur.value;
        if (!voyageur) return;
        const reservations = await api(`/api/voyageurs/${voyageur}/reservations`, { headers: enteteVoyageur(choixVoyageur) });
        if (voyageur !== choixVoyageur.value) return; // un autre voyageur a été choisi entre-temps
        const sejours = reservations.filter((r) => r.statut === 'terminee');
        choixSejour.replaceChildren(...(sejours.length === 0
            ? [el('option', { value: '' }, 'Aucun séjour terminé')]
            : sejours.map((r) => el('option', { value: r.id }, `${r.logement.titre}, du ${dateFr(r.date_debut)} au ${dateFr(r.date_fin)}`))));
        if (sejours.some((r) => r.id === id_reservation)) choixSejour.value = id_reservation;
        bouton.disabled = sejours.length === 0;
    }

    // Envoyer l'avis
    form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        bouton.disabled = true;
        try {
            await api('/api/avis', {
                method: 'POST',
                headers: enteteVoyageur(choixVoyageur),
                body: JSON.stringify({
                    id_reservation: choixSejour.value, nb_etoiles: choixNote.value, commentaire: commentaire.value,
                }),
            });
            choixNote.value = '';
            commentaire.value = '';
            afficherMessage(message, 'Merci, votre avis est publié.', 'ok');
        } catch (e) {
            erreur(e);
        } finally {
            bouton.disabled = false;
        }
    });

    remplirChoixVoyageur(choixVoyageur, () => { afficherMessage(message, ''); chargerSejours().catch(erreur); })
        .then(chargerSejours)
        .catch(erreur);
}