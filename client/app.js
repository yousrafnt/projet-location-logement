// Petites fonctions communes à toutes les pages
async function api(url, options = {}) {
  const r = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(sessionStorage.token ? { Authorization: 'Bearer ' + sessionStorage.token } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.erreur || `Erreur ${r.status}`);
  return data;
}

// Crée un élément DOM. Le texte est inséré via append() : pas de risque d'injection HTML.
function el(tag, attrs = {}, ...enfants) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v === true) n.setAttribute(k, '');
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  for (const c of enfants.flat()) n.append(c instanceof Node ? c : String(c));
  return n;
}

function afficherMessage(zone, texte, type = '') {
  zone.textContent = texte;
  zone.className = 'msg ' + type;
}

const dateFr = (iso) => iso.split('-').reverse().join('/');
const note = (n) => n.toFixed(1).replace('.', ',');
