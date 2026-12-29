# Mini-projet MongoDB : location de logements

Application web (Node.js + Express + MongoDB + HTML/JS) pour le sujet n°5.
Ce dépôt contient l'ossature commune, **la partie de Yousra** (recherche par dates avec filtres, gestion des disponibilités côté hôte) et **la partie d'Oumnia** (réserver, annuler, mes réservations, réservations d'un logement).

## 1. Ce qui est déjà fait / ce qu'il reste

| Fichier | Qui | État |
|---|---|---|
| `server/db.js`, `server/app.js`, `seed/indexes.js`, `.env.example` | Safia | Ossature fournie, à adapter. Ajouter l'inscription / connexion |
| `server/routes/hotes.js`, `seed/seed.js` | Nesrine | **Stubs provisoires** : à remplacer par la vraie gestion des hôtes et logements |
| `server/lib/dispos.js`, `server/lib/recherche.js`, `server/routes/recherche.js`, `server/routes/dispos.js`, `client/recherche.*`, `client/dispos.*` | **Yousra** | **Terminé** |
| `server/lib/avis.js`, `server/routes/avis.js`, `client/avis.*`, `seed/avis.js` | **Mariam** | **Terminé, à tester sur Atlas** (voir `docs/partie_mariam.md`) |
| `server/lib/reservations.js`, `server/routes/reservations.js`, `client/reserver.*`, `client/mes-reservations.*`, `client/reservations-logement.*`, `client/voyageur.js`, `seed/reservations.js`, `scripts/terminer-reservations.js` | **Oumnia** | **Terminé** (voir section 8 et `docs/partie_oumnia.md`) |

## 2. Mise en route (une seule fois, par chaque membre)

**Prérequis** : Node.js 20 ou plus (`node -v`), Git, un éditeur (VS Code).

### A. Safia crée le dépôt GitHub (5 min)
1. Sur github.com : *New repository* → `projet-location` → privé.
2. Settings → Collaborators : ajouter Nesrine, Yousra, Mariam, Oumnia.
3. Dans le dossier du projet :
   ```bash
   git init
   git add .
   git commit -m "Ossature du projet + recherche et disponibilités"
   git branch -M main
   git remote add origin https://github.com/<compte>/projet-location.git
   git push -u origin main
   ```

### B. Safia crée la base MongoDB Atlas (10 min, gratuit)
1. Créer un compte sur https://www.mongodb.com/atlas puis un cluster **M0 (gratuit)**.
2. *Database Access* → *Add New Database User* : un nom et un mot de passe (sans caractères spéciaux, c'est plus simple).
3. *Network Access* → *Add IP Address* → **Allow access from anywhere** (0.0.0.0/0). Suffisant pour un projet de cours.
4. *Database* → *Connect* → *Drivers* → copier l'URI `mongodb+srv://...`.
5. Envoyer l'URI **en message privé** à l'équipe (jamais dans GitHub).

> Variante sans compte : installer MongoDB Community en local et mettre `MONGODB_URI=mongodb://localhost:27017`. Mais chacune aura alors sa propre base, sans données partagées.

### C. Chaque membre
```bash
git clone https://github.com/<compte>/projet-location.git
cd projet-location
npm install
cp .env.example .env        # puis éditer .env : coller l'URI et choisir DB_NAME
```
Une seule personne (Safia) lance ensuite, pour toute l'équipe qui partage la même base :
```bash
npm run seed       # 10 hôtes + 30 logements de test (vide hotes et logements avant !)
npm run indexes    # crée tous les index
```
Puis, pour tout le monde :
```bash
npm start          # ou npm run dev (redémarre à chaque modification)
```
Ouvrir http://localhost:3000.

**Comptes (Safia)** : page `compte.html`, routes `/api/auth`. Ajouter `JWT_SECRET` dans `.env`. Comptes de test : `hote1@example.com` ou `voyageur1@example.com`, mot de passe `motdepasse123`.

Route protégée : `router.post('/', require('../auth')('voyageur'), ...)`, puis `req.user.id` (nombre).

## 3. Travailler en équipe avec Git

Une branche par personne et par fonctionnalité, jamais de commit direct sur `main` :
```bash
git checkout main && git pull
git checkout -b yousra/recherche
# ... modifications ...
git add .
git commit -m "Recherche : filtres équipements"
git push -u origin yousra/recherche      # puis ouvrir une Pull Request sur GitHub
```
Chaque personne n'édite que **ses** fichiers. Le seul fichier commun est `server/app.js` (une ligne `app.use(...)` par membre) : en cas de conflit, garder les deux lignes.

## 4. Tester la partie de Yousra

1. http://localhost:3000/recherche.html : arrivée **2026-12-15**, départ **2026-12-18**, 4 voyageurs, ville **Paris** → plusieurs logements. Cocher *Wi-Fi*, *Animaux acceptés*, changer le tri.
2. http://localhost:3000/dispos.html : choisir `hote1`, un logement ; ajouter une période, la modifier, la supprimer ; retirer une plage au milieu d'une période (elle est coupée en deux).
3. Tests automatiques (sans base) : `npm test`.

## 5. Ce qui se passe dans la base

Disponibilités embarquées dans `logements` :
```json
"disponibilites": [
  { "date_debut": "2026-12-12", "date_fin": "2026-12-23" },
  { "date_debut": "2026-12-25", "date_fin": "2026-12-29" }
]
```
(stockées en `Date` BSON, minuit UTC). Une recherche du 15 au 18 retient les logements dont **une seule** période vérifie `date_debut <= 15` et `date_fin >= 18` (`$elemMatch`).

Points techniques à savoir expliquer à l'oral :
- `retirer()` / `ajouter()` sont des fonctions pures, testées (`test/dispos.test.js`).
- `modifierDispos()` utilise un compteur `dispos_version` : si deux requêtes modifient le même logement en même temps, la seconde est rejouée au lieu d'écraser la première.
- Les paramètres de recherche sont validés (pas d'injection NoSQL, `?type[$ne]=x` est refusé).
- `npm run nettoyer` supprime les périodes entièrement passées (le tableau ne grossit pas).

## 6. Réservation et disponibilités (fait : voir `server/lib/reservations.js`)

```js
const { retirer, ajouter, couvre, parseDate, modifierDispos } = require('../lib/dispos');
const { getClient, db } = require('../db');

// Réserver : dans une transaction (deux collections modifiées)
const session = getClient().startSession();
try {
  await session.withTransaction(async () => {
    await modifierDispos(db().collection('logements'), idLogement, {}, (ps) => {
      if (!couvre(ps, debut, fin)) throw new ErreurHttp('Dates indisponibles', 409);
      return retirer(ps, debut, fin);
    }, { session });
    await db().collection('reservations').insertOne({ /* ... */ }, { session });
  });
} finally { await session.endSession(); }

// Annuler : rendre la période (fusionnée avec les voisines)
await modifierDispos(coll, idLogement, {}, (ps) => ajouter(ps, debut, fin));
```
(`ErreurHttp` vient de `server/lib/erreurs.js`.)

## 7. Démo des index (partie IV)

```bash
npm run seed -- 50000     # beaucoup de logements, sinon la différence est invisible
npm run explain           # affiche COLLSCAN/IXSCAN, documents examinés et temps, sans puis avec index
npm run seed              # revenir aux 30 logements pour la démo de l'interface
```

## 8. Réservations (Oumnia)

```bash
npm run seed && npm run seed:reservations   # 60 réservations pour les voyageurs de test n°5001-5020
npm run terminer                            # passe les séjours finis en « terminee » (avis de Mariam)
```

| Page | Rôle |
|---|---|
| `reserver.html?id=4001&debut=2027-01-12&fin=2027-01-15&voyageurs=2` | Prix, disponibilité, bouton « Réserver » |
| `mes-reservations.html` | Séjours du voyageur, bouton « Annuler » |
| `reservations-logement.html` | Réservations reçues par un logement (côté hôte) |

**Nesrine** : pour mettre le bouton « Réserver » sur la fiche `logement.html` :
```html
<div id="bloc-reservation"></div>
<script src="voyageur.js"></script><script src="reserver.js"></script>
<script>monterBlocReservation(document.getElementById('bloc-reservation'), { id_logement: 4001, debut, fin, voyageurs: 2 });</script>
```

**Mariam** : un avis n'est possible que si `reservations.statut === "terminee"` et `id_voyageur` correspond.

**Connexion** : les routes utilisent `server/auth.js` (Safia). Réserver, annuler et « mes réservations » demandent un compte voyageur (`voyageur1@example.com`), la vue des réservations reçues un compte hôte (`hote1@example.com`), mot de passe `motdepasse123`.

Les transactions demandent un *replica set* : c'est le cas sur Atlas (même M0), pas sur un MongoDB local lancé seul.
