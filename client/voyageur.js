// Outils communs aux pages voyageur (Oumnia).
// L'utilisateur est celui connecté sur compte.html (Safia) : sessionStorage.id / role / token.
// api() de app.js envoie déjà le jeton dans l'en-tête Authorization.

const estConnecte = (role) => !!sessionStorage.token && sessionStorage.role === role;
const idConnecte = () => Number(sessionStorage.id);

// Message affiché à la place du contenu quand il faut se connecter.
function demanderConnexion(zone, role) {
  zone.replaceChildren(el('p', { class: 'msg erreur' },
    `Connectez-vous avec un compte ${role === 'hote' ? 'hôte' : 'voyageur'} pour continuer. `,
    el('a', { href: 'compte.html' }, 'Se connecter')));
}

const LIBELLES_STATUT = { confirmee: 'Confirmée', annulee: 'Annulée', terminee: 'Terminée' };
const badgeStatut = (s) => el('span', { class: `statut statut-${s}` }, LIBELLES_STATUT[s] || s);
const euros = (n) => `${n.toLocaleString('fr-FR')} €`;

// --- Compatibilité avec la page des avis de Mariam (en attendant qu'elle passe à la connexion) ---
// Ancien choix provisoire du voyageur : la liste ne contient plus que le voyageur connecté.
async function remplirChoixVoyageur(select, auChangement) {
  if (!estConnecte('voyageur')) {
    select.replaceChildren(el('option', { value: '' }, 'Connectez-vous (Mon compte)'));
    return;
  }
  const moi = await api('/api/auth/moi');
  select.replaceChildren(el('option', { value: moi._id }, moi.pseudo));
  if (auChangement) select.addEventListener('change', auChangement);
}
const enteteVoyageur = () => ({}); // le jeton est déjà envoyé par api()
