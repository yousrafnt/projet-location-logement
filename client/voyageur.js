// Choix du voyageur (Oumnia) — PROVISOIRE, en attendant la connexion de Safia.
// Le voyageur choisi est gardé d'une page à l'autre et envoyé dans l'en-tête x-id-voyageur.
const CLE_VOYAGEUR = 'id_voyageur';

function voyageurCourant() {
  try { return localStorage.getItem(CLE_VOYAGEUR) || ''; } catch { return ''; }
}

async function remplirChoixVoyageur(select, auChangement) {
  const liste = await api('/api/voyageurs');
  if (liste.length === 0) {
    select.replaceChildren(el('option', { value: '' }, 'Aucun voyageur : lancez npm run seed:reservations'));
    return;
  }
  select.replaceChildren(...liste.map((v) => el('option', { value: v._id }, `${v.pseudo} (n°${v._id})`)));
  const memo = voyageurCourant();
  if (memo && liste.some((v) => String(v._id) === memo)) select.value = memo;
  select.addEventListener('change', () => {
    try { localStorage.setItem(CLE_VOYAGEUR, select.value); } catch { /* navigation privée */ }
    if (auChangement) auChangement();
  });
}

const enteteVoyageur = (select) => ({ 'x-id-voyageur': select.value });

const LIBELLES_STATUT = { confirmee: 'Confirmée', annulee: 'Annulée', terminee: 'Terminée' };
const badgeStatut = (s) => el('span', { class: `statut statut-${s}` }, LIBELLES_STATUT[s] || s);
const euros = (n) => `${n.toLocaleString('fr-FR')} €`;
