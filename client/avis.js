// Bloc « Avis » (Mariam)
// Utilisation dans n'importe quelle page (par exemple la fiche logement de Nesrine) :
//   <div id="bloc-avis"></div>
//   <script src="app.js"></script><script src="voyageur.js"></script><script src="avis.js"></script>
//   monterBlocAvis(document.getElementById('bloc-avis'), { id_logement: 4001 });
const etoiles = (n) => el('span', { class: 'note', role: 'img', 'aria-label': `${n} étoiles sur 5` },
    '★'.repeat(n) + '☆'.repeat(5 - n));

function monterBlocAvis(conteneur, { id_logement }) {

    const resume = el('p', {});
    const liste = el('div', { class: 'resultats' });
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

    conteneur.replaceChildren(
        el('h2', {}, 'Avis des voyageurs'), resume, liste,
        el('h2', {}, 'Laisser un avis'), form, message);

    //note moyenne et les 10 derniers avis
    async function chargerAvis() {
        const r = await api(`/api/logements/${id_logement}/avis`);
        if (r.nb_avis === 0) {
            resume.replaceChildren('Pas encore d’avis pour ce logement.');
        } else {
            resume.replaceChildren(el('span', { class: 'note' }, `★ ${note(r.note_moyenne)}`), ` (${r.nb_avis} avis)`);
        }
        liste.replaceChildren(...r.avis.map((a) => el('article', { class: 'panneau avis' },
            el('p', {}, el('strong', {}, a.pseudo), ' ', etoiles(a.nb_etoiles), ' ', el('small', {}, dateFr(a.date))),
            el('p', {}, a.commentaire))));
    }

    //proposer seulement les séjours terminés de ce voyageur dans ce logement
    async function chargerSejours() {
        const voyageur = choixVoyageur.value;
        if (!voyageur) return;
        const reservations = await api(`/api/voyageurs/${voyageur}/reservations`, { headers: enteteVoyageur(choixVoyageur) });
        if (voyageur !== choixVoyageur.value) return; // un autre voyageur a été choisi entre-temps
        const sejours = reservations.filter((r) => r.statut === 'terminee' && r.id_logement === Number(id_logement));
        choixSejour.replaceChildren(...(sejours.length === 0
            ? [el('option', { value: '' }, 'Aucun séjour terminé ici')]
            : sejours.map((r) => el('option', { value: r.id }, `Du ${dateFr(r.date_debut)} au ${dateFr(r.date_fin)}`))));
        bouton.disabled = sejours.length === 0;
    }

    //envoyer l'avis, recharger la note et la liste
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
            await chargerAvis();
        } catch (e) {
            erreur(e);
        } finally {
            bouton.disabled = false;
        }
    });

    chargerAvis().catch(erreur);
    remplirChoixVoyageur(choixVoyageur, () => { afficherMessage(message, ''); chargerSejours().catch(erreur); })
        .then(chargerSejours)
        .catch(erreur);
}