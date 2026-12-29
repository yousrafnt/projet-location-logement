# Partie d'Oumnia : récapitulatif, technologies et guide de test

## 1. Ce qui a été réalisé

Périmètre assigné à Oumnia dans la répartition des tâches :

- **Phase 1 (rapport)** : relations Voyageur / Réservation et Logement / Réservation (sections 3.7 et 3.8).
- **Phase 2 (interface)** : réserver, annuler, « mes réservations », réservations d'un logement.

Fonctionnalités :

- **Réserver** : à partir d'un logement, de dates et d'un nombre de voyageurs, la page affiche le prix (tarif × nuits), vérifie la disponibilité et la capacité, puis crée la réservation.
- **Annuler** : depuis « Mes réservations », tant que le séjour n'a pas commencé. La réservation est gardée (statut `annulee`) et les dates sont rendues au logement.
- **Mes réservations** : tous les séjours du voyageur, les plus récents d'abord, avec leur statut (confirmée, annulée, terminée).
- **Réservations d'un logement (hôte)** : séjours à venir, ou toutes les réservations, avec le total encaissé hors annulations.
- **Séjours terminés** : `npm run terminer` passe en `terminee` les séjours dont la date de départ est passée. C'est la condition pour laisser un avis (partie de Mariam).

## 2. Technologies utilisées

Les mêmes que le reste du projet : MongoDB Atlas, Node.js avec Express 4, driver officiel `mongodb` v6, HTML/CSS/JavaScript sans framework, tests avec `node:test`.

### Choix de modélisation et fonctionnalités MongoDB

- **Collection `reservations` séparée** (référence vers le voyageur et le logement) : 50 millions de documents en croissance, cycle de vie propre.
- **Snapshots (extended reference)** : pseudo du voyageur, titre, ville et **tarif par nuit au moment de la réservation**. Si l'hôte change son prix, le montant de la réservation ne bouge pas.
- **`id_hote` copié dans la réservation** : permet de vérifier qu'un hôte ne voit que les réservations de ses logements.
- **Transaction** (`session.withTransaction`) : la création modifie deux collections (`logements.disponibilites` et `reservations`). Si une étape échoue, rien n'est écrit. Même chose pour l'annulation.
- **Réutilisation de la logique de Yousra** : `couvre()` (une seule période doit couvrir tout le séjour), `retirer()` (découpe), `ajouter()` (rend et fusionne), `modifierDispos()` (compteur `dispos_version` contre les modifications simultanées).
- **Index** (déjà dans `seed/indexes.js`) : `{ id_voyageur: 1, date_debut: -1 }` pour « mes réservations », `{ id_logement: 1, date_debut: 1 }` pour la vue hôte.
- **Validation stricte** des paramètres : dates au format AAAA-MM-JJ, nombres entiers, identifiant de réservation à 24 caractères hexadécimaux. Les injections NoSQL comme `{ "$ne": 1 }` sont refusées.

## 3. Organisation

| Fichier | Rôle |
|---|---|
| `server/lib/reservations.js` | Validation, calcul du prix, statuts, création et annulation en transaction, listes |
| `server/routes/reservations.js` | Routes de l'API (voir ci-dessous) |
| `client/reserver.html` et `.js` | Bloc « Réserver » (réutilisable dans la fiche logement de Nesrine) |
| `client/mes-reservations.html` et `.js` | Mes réservations, bouton Annuler |
| `client/reservations-logement.html` et `.js` | Réservations reçues par un logement (hôte) |
| `client/voyageur.js` | Utilisateur connecté, badges de statut |
| `client/reservations.css` | Styles des pages de réservation |
| `seed/reservations.js` | 20 voyageurs et 60 réservations de test |
| `scripts/terminer-reservations.js` | Passe les séjours finis en `terminee` |
| `test/reservations.test.js`, `test/fausse-base.js` | 16 tests automatiques, avec une fausse base en mémoire |

Routes :

| Méthode et chemin | Rôle |
|---|---|
| `GET /api/reservations/devis?id_logement=&date_debut=&date_fin=&nb_voyageurs=` | Prix, disponibilité, capacité |
| `POST /api/reservations` | Réserver (voyageur connecté) |
| `PATCH /api/reservations/:id/annuler` | Annuler (voyageur connecté, sa réservation uniquement) |
| `GET /api/voyageurs/:id/reservations` | Mes réservations (voyageur connecté) |
| `GET /api/logements/:id/reservations?periode=a_venir\|toutes` | Réservations d'un logement (hôte connecté, ses logements) |

## 4. Mise en route

```bash
npm install
npm test                                     # tous les tests réussis
npm run seed && npm run seed:reservations    # « 20 voyageurs utilisés, 45 séjours passés et ... séjours à venir insérés. »
npm run indexes
npm start
```

Dans Atlas, Data Explorer, base `location` : une soixantaine de documents dans `reservations`.

`.env` doit contenir `JWT_SECRET` (connexion de Safia). Comptes de test, mot de passe `motdepasse123` : `voyageur1@example.com` à `voyageur20@example.com`, et `hote1@example.com` à `hote10@example.com`. Le logement 4001 appartient à `hote1`.

`npm run seed:reservations` doit toujours être lancé **après** `npm run seed`, qui remet les disponibilités des logements à zéro.

## 5. Comment tester

Commencer par se connecter sur `compte.html` comme voyageur (`voyageur1@example.com`). Les dates ci-dessous sont dans la deuxième période du logement 4001 (10 au 20 janvier 2027). Si la démo a lieu après le 12 janvier, choisir des dates à venir dans une période affichée par `dispos.html`.

| Test | Saisie | Résultat attendu |
|---|---|---|
| Prix | `reserver.html?id=4001&debut=2027-01-12&fin=2027-01-15&voyageurs=2` | « tarif × 3 nuits = total », bouton Réserver actif |
| Réserver | Clic sur Réserver | « Réservation confirmée… » avec lien vers Mes réservations |
| Dates découpées | Se connecter comme `hote1@example.com`, `dispos.html`, logement 4001 | La période de janvier devient 10 → 12 et 15 → 20 |
| Recherche (Yousra) | Recherche du 12 au 15 janvier | Le logement 4001 n'apparaît plus |
| Double réservation | Même logement, du 13 au 14 janvier | « Ce logement n'est pas disponible sur ces dates », bouton grisé |
| Capacité | Voyageurs au-dessus du maximum | « Ce logement accueille au plus N voyageurs » |
| Date passée | Arrivée avant aujourd'hui | « La date d'arrivée est déjà passée » |
| Mes réservations | `mes-reservations.html`, connectée comme voyageur1 | Le séjour en tête, statut Confirmée, bouton Annuler |
| Annuler | Clic sur Annuler, confirmer | Statut Annulée ; dans `dispos.html` la période redevient 10 → 20 janvier |
| Séjours passés | Se connecter avec un autre voyageur (voyageur2 à voyageur20) | Séjours de septembre à novembre en Terminée ou Annulée, sans bouton Annuler |
| Vue hôte | Connectée comme hôte, `reservations-logement.html`, choisir un logement de 4009 à 4030 | Séjours à venir ; « Toutes les réservations » ajoute l'historique |
| Sans connexion | `mes-reservations.html` sans être connectée | « Connectez-vous avec un compte voyageur » et lien vers Mon compte |
| Droits | Connectée comme `hote2@example.com`, appel de `/api/logements/4001/reservations` (logement de hote1) | « Logement introuvable (ou il ne vous appartient pas) » |

Pour remettre les données à zéro : `npm run seed && npm run seed:reservations`.

## 6. Limites à connaître pour l'oral

- **Connexion** : les routes réservées passent par la connexion de Safia (`server/auth.js`). Le devis (prix et disponibilité) reste public.
- **Transactions** : elles demandent un *replica set*. C'est le cas sur Atlas, même en M0, mais pas sur un MongoDB local lancé seul.
- **Tests** : la logique et les routes sont vérifiées avec une fausse base en mémoire, qui simule aussi le « tout ou rien » des transactions. Le fonctionnement sur le vrai cluster Atlas reste à confirmer avec le guide ci-dessus.
- **Statut terminé** : il est calculé à l'affichage, et écrit en base par `npm run terminer`. En production, ce script tournerait une fois par jour.
- **Fiche logement** : `reserver.html` sert en attendant la fiche `logement.html` de Nesrine, qui pourra intégrer le bloc avec `monterBlocReservation()`.
