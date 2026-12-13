# Partie III : Relation Logement / Disponibilités (Yousra)

## Relation Logement / Disponibilités

- **Relation** : 1-N. Un logement possède plusieurs périodes pendant lesquelles il peut être réservé ; une période appartient à un seul logement.

- **Analyse** : les disponibilités sont lues à chaque recherche (500/s) et à chaque consultation d'un logement (1000/s), toujours avec le logement. Elles sont écrites lors d'une réservation (20/s), d'une annulation (3/s) et quand l'hôte les modifie (5/min), c'est-à-dire presque toujours en même temps que le logement. Le nombre de périodes par logement reste faible (quelques périodes, un tableau de quelques éléments) à condition de supprimer régulièrement les périodes passées.

- **Choix** : Embedded (tableau de sous-documents dans `logements`).

- **Justification** :
  - *Fréquence des requêtes* : lues ensemble avec le logement à chaque recherche, donc pas de jointure.
  - *Cardinalité* : faible et bornée (quelques périodes), contrairement aux avis.
  - *Individualité* : une disponibilité n'a aucun sens sans son logement.
  - *Mises à jour* : une réservation modifie les disponibilités du logement dans un seul document, donc une opération atomique.
  - *Archivage* : une période disparaît avec son logement.
  - *Simplicité* : la recherche par dates se fait en une seule requête sur une seule collection.

- **Limites** : le tableau grossit si on ne supprime pas les périodes passées (script `npm run nettoyer`). Chaque réservation découpe une période en deux, mais les périodes voisines sont fusionnées à l'annulation, ce qui limite la fragmentation.

### Listing

Les dates sont stockées en `Date` BSON (`ISODate`, minuit UTC) ; elles sont écrites ici au format ISO.

```json
{
  "_id": 4567,
  "id_hote": 12444,
  "annonce": { "titre": "Villa à Bora Bora", "description": "..." },
  "tarif_nuit": 190,
  "disponibilites": [
    { "date_debut": "2026-12-12", "date_fin": "2026-12-23" },
    { "date_debut": "2026-12-25", "date_fin": "2026-12-29" }
  ],
  "dispos_version": 3
}
```

Convention : une période couvre un séjour (arrivée, départ) si `date_debut <= arrivée` et `date_fin >= départ`. La date de fin est celle du départ. Le champ `dispos_version` est un compteur qui évite que deux modifications simultanées s'écrasent.

### Évolution d'une période

Réservation du 15 au 18 décembre sur la période 12-23 : la période est découpée.

```
avant      : [12 ─────────────── 23]
réservé    :       [15 ── 18]
après      : [12 ── 15]     [18 ── 23]
annulation : on rend [15 ── 18] et on refusionne : [12 ─────────────── 23]
```

## Requête de recherche par dates

```javascript
db.logements.find({
  type_logement: "villa",
  nb_voyageurs_max: { $gte: 4 },
  animaux_autorises: true,
  equipements: { $all: ["wifi"] },
  disponibilites: { $elemMatch: {
    date_debut: { $lte: ISODate("2026-12-15") },
    date_fin:   { $gte: ISODate("2026-12-18") } } },
  localisation: { $geoWithin: { $centerSphere: [[2.35, 48.85], 10 / 6378.1] } }   // 10 km
}, { "annonce.titre": 1, tarif_nuit: 1, note_moyenne: 1 })
```

**Pourquoi `$elemMatch` ?** Sans lui, MongoDB accepterait un logement dont une période commence avant le 15 et une *autre* période finit après le 18, alors qu'aucune ne couvre tout le séjour. `$elemMatch` impose que les deux conditions soient vraies pour la même période.

Le code qui construit cette requête à partir des paramètres de l'interface se trouve dans `server/lib/recherche.js`, et les paramètres sont validés (types, bornes, équipements connus) avant d'être envoyés à MongoDB.

**Pagination** : on demande 21 résultats pour en afficher 20 ; le 21e indique qu'une page suivante existe, sans `countDocuments()` supplémentaire (500 recherches par seconde).

## Index proposés

| Index | Requête accélérée | Taux justifiant l'index |
|---|---|---|
| `{ "disponibilites.date_debut": 1, "disponibilites.date_fin": 1 }` | Filtre sur les dates de la recherche. Les deux champs viennent du même tableau, donc l'index multikey composé est autorisé et les bornes sont combinées grâce à `$elemMatch`. | 500/s |
| `{ localisation: "2dsphere" }` | `$geoWithin` / `$centerSphere` : recherche dans un rayon autour d'un point | 500/s |
| `{ type_logement: 1, nb_voyageurs_max: 1, tarif_nuit: 1 }` | Filtres type, capacité et prix | 500/s |

MongoDB n'utilise normalement qu'un seul de ces index par requête : le planificateur choisit le plus sélectif selon les filtres fournis. On le vérifie avec `explain("executionStats")` (`npm run explain`) en comparant COLLSCAN et IXSCAN ainsi que `totalDocsExamined`.

## Écritures côté hôte

| Opération | Effet sur le tableau | Route |
|---|---|---|
| Ajouter | ajoute la période, fusionne avec celles qui la touchent | `POST /api/logements/:id/dispos` |
| Modifier | remplace la période identifiée par sa date de début | `PUT /api/logements/:id/dispos` |
| Supprimer / rendre indisponible | retire la plage, coupe une période en deux si besoin | `DELETE /api/logements/:id/dispos?date_debut=&date_fin=` |

Chaque écriture lit le tableau, le recalcule en mémoire, puis l'écrit si `dispos_version` n'a pas changé entre-temps (sinon elle est rejouée). Les hôtes ne peuvent modifier que leurs propres logements (`id_hote` dans le filtre).
