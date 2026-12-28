// Connexion, inscription et profil (Safia)
const $ = (id) => document.getElementById(id);
const acces = $('acces');
const profil = $('profil');
let inscription = false;
const dire = (t, type) => afficherMessage($('message'), t, type);

async function afficher() {
  let moi = null;
  if (sessionStorage.token) moi = await api('/api/auth/moi').catch(() => { sessionStorage.clear(); });
  acces.hidden = !!moi;
  profil.hidden = !moi;
  if (moi) for (const c of ['prenom', 'nom', 'pseudo', 'email']) profil.elements[c].value = moi[c];
}
function champs() {
  const hote = inscription && acces.elements.role.value === 'hote';
  $('nouveau').hidden = $('nouveau').disabled = !inscription;
  $('naissance').hidden = !hote;
  acces.elements.date_naissance.required = hote;
}
$('basculer').onclick = () => {
  inscription = !inscription;
  acces.querySelector('h1').textContent = inscription ? 'Créer un compte' : 'Connexion';
  $('valider').textContent = inscription ? 'Créer mon compte' : 'Se connecter';
  $('basculer').textContent = inscription ? 'J’ai déjà un compte' : 'Créer un compte';
  dire('');
  champs();
};
acces.elements.role.onchange = champs;
acces.onsubmit = async (e) => {
  e.preventDefault();
  try {
    const s = await api(`/api/auth/${inscription ? 'inscription' : 'connexion'}`, { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(acces))) });
    Object.assign(sessionStorage, s); // id, role, token
    dire('');
    await afficher();
  } catch (err) { dire(err.message, 'erreur'); }
};
profil.onsubmit = async (e) => {
  e.preventDefault();
  try {
    await api('/api/auth/moi', { method: 'PUT', body: JSON.stringify(Object.fromEntries(new FormData(profil))) });
    dire('Profil enregistré.', 'ok');
  } catch (err) { dire(err.message, 'erreur'); }
};
$('sortir').onclick = () => { sessionStorage.clear(); acces.reset(); champs(); dire(''); afficher(); };
champs();
afficher();
