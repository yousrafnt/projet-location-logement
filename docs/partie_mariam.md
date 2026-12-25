# Partie de Mariam : récapitulatif, technologies et guide de test

## 1. Ce qui a été réalisé

Périmètre assigné à Mariam dans la répartition des tâches :

- **Phase 1 (rapport)** : relations Logement / Avis et Voyageur / Avis (sections 3.5 et 3.6).
- **Phase 2 (interface)** : laisser un avis, afficher les derniers avis et la note moyenne d'un logement.

Fonctionnalités :

- **Voir les avis** : note moyenne, nombre d'avis et 10 derniers avis d'un logement, du plus récent au plus ancien.
- **Laisser un avis** : une note de 1 à 5 étoiles et un commentaire de 1000 caractères au maximum.
- **Conditions** : le séjour doit être terminé et appartenir au voyageur. Un seul avis par séjour.
- **Note moyenne** : `note_moyenne` et `nb_avis` sont mis à jour dans le logement à chaque nouvel avis.

## 2. Technologies utilisées

Les mêmes que le reste du projet : MongoDB Atlas, Node.js avec Express 4, driver officiel `mongodb` v6, HTML/CSS/JavaScript sans framework, tests avec `node:test`.

### Choix de modélisation et fonctionnalités MongoDB

- **Collection `avis` séparée** (référence vers le logement, le voyageur et la réservation) : le nombre d'avis d'un logement n'a pas de limite, on ne les met donc pas dans le document du logement.
- **Snapshot (extended reference)** : le pseudo du voyageur est copié dans l'avis. La liste s'affiche sans lire la collection `voyageurs`.
- **Pattern computed** : `note_moyenne` et `nb_avis` sont stockés dans le logement. On calcule la nouvelle moyenne à partir de l'ancienne, sans relire tous les avis : `(moyenne × nb_avis + étoiles) / (nb_avis + 1)`.
- **Transaction** (`session.withTransaction`) : l'ajout modifie deux collections (`avis` et `logements`). Si une étape échoue, rien n'est écrit.
- **Réutilisation du code d'Oumnia** : `statutActuel()` indique si le séjour est terminé, `idReservation()` et `entier()` vérifient les paramètres.
- **Index** (déjà dans `seed/indexes.js`) : `{ id_logement: 1, date: -1 }` pour les 10 derniers avis, `{ id_reservation: 1 }` unique pour garantir un seul avis par séjour.
- **Validation stricte** : identifiant de réservation, note entière de 1 à 5, commentaire non vide. Les injections NoSQL comme `{ "$ne": 1 }` sont refusées.

## 3. Organisation

| Fichier | Rôle |
|---|---|
| `server/lib/avis.js` | Validation, calcul de la moyenne, ajout en transaction, liste des avis |
| `server/routes/avis.js` | Routes de l'API (voir ci-dessous) |
| `client/avis.js` | Bloc « Avis » (réutilisable dans la fiche logement de Nesrine) |
| `client/avis.html` | Page des avis d'un logement |
| `seed/avis.js` | 35 avis de test |
| `test/avis.test.js` | 11 tests automatiques |

Routes :

| Méthode et chemin | Rôle |
|---|---|
| `GET /api/logements/:id/avis` | Note moyenne, nombre d'avis et 10 derniers avis |
| `POST /api/avis` | Laisser un avis (en-tête `x-id-voyageur`) |

## 4. Mise en route

```bash
npm install
npm test                 # 46 tests réussis (35 de Yousra et Oumnia + 11)
npm run seed
npm run seed:reservations
npm run indexes
npm run seed:avis        # « 35 avis insérés, notes des logements mises à jour. »
npm start
```

Dans Atlas, Data Explorer, base `location` : 35 documents dans `avis`.

`npm run seed:avis` doit toujours être lancé après `npm run seed:reservations`. Il vide la collection `avis` et recalcule les notes de tous les logements. Cinq séjours terminés restent sans avis pour tester le formulaire.

## 5. Comment tester

À faire dans l'ordre, juste après la mise en route.

| Test | Saisie | Résultat attendu |
|---|---|---|
| Liste des avis | `avis.html?id=4020` | « ★ 4,6 (5 avis) », du plus récent au plus ancien |
| Aucun avis | `avis.html?id=4006` | « Pas encore d'avis pour ce logement. » |
| Séjour obligatoire | `avis.html?id=4002`, voyageur1 | « Aucun séjour terminé ici », bouton grisé |
| Commentaire vide | `avis.html?id=4018`, voyageur6, 5 étoiles, un espace en commentaire | « Le commentaire est vide » |
| Laisser un avis | Même page, 5 étoiles et un vrai commentaire | « Merci, votre avis est publié. », l'avis apparaît en tête |
| Note mise à jour | Même page | La note passe de 4,0 (2 avis) à 4,3 (3 avis) |
| Deuxième avis | Même séjour, envoyer un autre avis | « Vous avez déjà laissé un avis pour ce séjour », la note ne change pas |
| Premier avis | `avis.html?id=4006`, voyageur18, 4 étoiles | « ★ 4,0 (1 avis) » |
| Texte affiché tel quel | `avis.html?id=4019`, voyageur1, commentaire `<b>test</b>` | Les balises s'affichent comme du texte |
| Base de données | Data Explorer, logement 4018 | `nb_avis` vaut 3 |

Pour remettre les données à zéro : `npm run seed`, puis `npm run seed:reservations`, puis `npm run seed:avis`.

## 6. Limites à connaître pour l'oral

- **Identification provisoire** : l'en-tête `x-id-voyageur` remplace la connexion en attendant celle de Safia.
- **Transactions** : elles demandent un replica set. C'est le cas sur Atlas, même en M0, mais pas sur un MongoDB local lancé seul.
- **Tests** : la logique est vérifiée avec la fausse base en mémoire d'Oumnia. Le fonctionnement sur le vrai cluster Atlas reste à confirmer avec le guide ci-dessus.
- **Snapshot du pseudo** : si un voyageur change de pseudo, ses anciens avis gardent l'ancien.
- **Avis définitifs** : on ne peut ni modifier ni supprimer un avis. Il faudrait alors recalculer la moyenne.
- **Fiche logement** : `avis.html` sert en attendant la fiche `logement.html` de Nesrine, qui pourra intégrer le bloc avec `monterBlocAvis()`.
