# Partie II : Hôte / Logement, Logement / Annonce, Logement / Équipements (Nesrine)

## Relation Hôte / Logement

- **Relation** : 1-N. Un hôte publie un ou plusieurs logements ; un logement appartient à un seul hôte.

- **Analyse** : le logement est lu 1000 fois par seconde, le profil de l'hôte 30 fois par seconde. L'hôte et le logement sont modifiés séparément (10 fois par heure chacun).

- **Choix** : Référence + snapshot (*extended reference*), comme Livres / Auteurs dans l'exemple du cours : le logement garde `id_hote` (référence) et une copie du pseudo de l'hôte (`hote.pseudo`).

- **Justification** :
  - *Individualité* : un hôte existe sans logement (inscription avant la première annonce).
  - *Mises à jour* : l'hôte et le logement évoluent indépendamment, donc deux documents distincts.
  - *Fréquence des requêtes* : le logement est lu 1000 fois par seconde et affiche le pseudo de son hôte ; le copier dans le logement évite un `$lookup` à chaque affichage.
  - *Duplication acceptable* : le pseudo change rarement. Quand il change, `PUT /api/hotes/:id` propage la nouvelle valeur avec un `updateMany({ id_hote })` (idempotent : rejouer la requête répare une propagation interrompue).
  - *Sécurité* : le hash du mot de passe reste dans `hotes` et n'est jamais copié ni renvoyé par l'API.

- **Limites** : le pseudo est dupliqué (donc à propager) ; seul le pseudo est copié, les autres données du profil nécessitent une seconde requête (30/s, négligeable).

### Listing

```javascript
// collection hotes
{ "_id": 12444, "nom": "Bernard", "prenom": "Marie", "pseudo": "marie_b",
  "email": "marie@example.com", "date_naissance": ISODate("1988-04-02"),
  "mot_de_passe_hash": "$2b$10$..." }

// collection logements
{ "_id": 4567, "id_hote": 12444, "hote": { "pseudo": "marie_b" }, ... }
```

### Requêtes

```javascript
// profil d'un hôte (30/s), sans le hash du mot de passe
db.hotes.findOne({ _id: 12444 }, { mot_de_passe_hash: 0 })

// tous les logements d'un hôte (index { id_hote: 1 })
db.logements.find({ id_hote: 12444 })

// changement de pseudo : propagation du snapshot
db.hotes.updateOne({ _id: 12444 }, { $set: { pseudo: "marie_bernard" } })
db.logements.updateMany({ id_hote: 12444 }, { $set: { "hote.pseudo": "marie_bernard" } })
```

## Relation Logement / Annonce

- **Relation** : 1-1. Chaque logement a une seule annonce (titre, description).

- **Choix** : Embedded (sous-document `annonce`).

- **Justification** :
  - *Fréquence des requêtes* : toujours lue avec le logement (1000/s) et le titre sert à la recherche ; un seul accès suffit.
  - *Cardinalité* : 1-1, taille stable.
  - *Individualité* : une annonce n'existe pas sans son logement.
  - *Archivage* : elle disparaît avec le logement (une seule suppression).

```javascript
"annonce": { "titre": "Villa à Bora Bora", "description": "Vue sur le lagon..." }
```

## Relation Logement / Équipements

- **Relation** : 1-N borné (une dizaine d'équipements possibles dans la liste de l'application, une vingtaine au maximum).

- **Choix** : Embedded, sous forme de liste de chaînes (pas de sous-documents ni de collection `equipements`).

- **Justification** :
  - *Cardinalité* : très peu d'éléments, bornée par la liste fixe de l'application.
  - *Fréquence des requêtes* : toujours affichés avec le logement et utilisés comme filtres de recherche.
  - *Simplicité* : une liste de chaînes suffit (un équipement n'a pas d'attribut propre), et `$all` exprime « tous ces équipements ».
  - Les valeurs sont validées côté serveur (équipement inconnu refusé, doublons supprimés).

```javascript
"equipements": ["wifi", "parking", "climatisation"]

// logements avec wifi ET parking
db.logements.find({ equipements: { $all: ["wifi", "parking"] } })
```

## Document logement complet

```json
{
  "_id": 4567,
  "id_hote": 12444,
  "hote": { "pseudo": "marie_b" },
  "annonce": { "titre": "Villa à Bora Bora", "description": "..." },
  "type_logement": "villa",
  "tarif_nuit": 190,
  "superficie": 120,
  "nb_chambres": 3,
  "nb_voyageurs_max": 6,
  "animaux_autorises": true,
  "acces_pmr": false,
  "equipements": ["wifi", "parking", "climatisation"],
  "adresse": { "rue": "1 plage Matira", "ville": "Bora Bora", "code_postal": "98730", "pays": "PF" },
  "localisation": { "type": "Point", "coordinates": [-151.7415, -16.5004] },
  "disponibilites": [ { "date_debut": "2026-12-12", "date_fin": "2026-12-23" } ],
  "note_moyenne": null,
  "nb_avis": 0
}
```

`localisation` est un point GeoJSON `[longitude, latitude]` (dans cet ordre) ; `disponibilites` (Yousra) et `note_moyenne` / `nb_avis` (Mariam) sont remplis par les autres parties.

## Index proposés

| Index | Requête accélérée | Taux justifiant l'index |
|---|---|---|
| `{ id_hote: 1 }` | « Récupérer un hôte et ses logements », propagation du pseudo | 30/s |
| `{ equipements: 1 }` (multikey) | Filtres de recherche `$all` sur les équipements | 500/s (recherche) |
| `{ pseudo: 1 }` unique sur `hotes` | Pseudo unique à l'inscription et à la modification | à chaque inscription / changement de pseudo |

L'index multikey crée une entrée par équipement de chaque logement : c'est acceptable car la liste est courte (≤ 10 éléments).

## Mise en œuvre (code)

| Fichier | Rôle |
|---|---|
| `server/lib/logements.js` | Validation (types, bornes, équipements connus, refus des objets : pas d'injection NoSQL), construction du document |
| `server/routes/hotes.js` | `GET /api/hotes/:id`, `PUT /api/hotes/:id`, `GET` et `POST /api/hotes/:id/logements` |
| `server/routes/logements.js` | `GET`, `PUT`, `DELETE /api/logements/:id` |
| `client/hote.html`, `client/hote.js` | Profil de l'hôte, liste, création, modification et suppression de logements |
| `test/logements.test.js` | Tests de la validation (sans base) |

Points à savoir expliquer à l'oral :
- Les identifiants numériques sont attribués par un compteur atomique (`findOneAndUpdate` + `$inc` sur la collection `compteurs`) : deux créations simultanées ne reçoivent jamais le même `_id`.
- Modifier ou supprimer un logement filtre sur `{ _id, id_hote }` : un hôte ne peut pas toucher au logement d'un autre (403).
- Un logement avec une réservation confirmée à venir ne peut pas être supprimé (409).
- Un nouveau logement n'a aucune disponibilité : il n'apparaît pas dans les recherches tant que l'hôte n'en a pas ajouté.
