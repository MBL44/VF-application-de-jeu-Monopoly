# CITADELLE Voyages

Catalogue d'escapades fictives connecté aux comptes locaux de CITADELLE Banque.

## Démarrer

Depuis la racine du dépôt :

```sh
npm run start:voyages
```

Ouvrez l'adresse affichée. Créez d'abord une partie dans CITADELLE Banque pour sélectionner un joueur et réserver.

## Fonctionnalités

- Catalogue de trois séjours de démonstration et sélection depuis une carte ou le formulaire.
- Réservation fictive avec vérification du solde et débit du compte du joueur.
- Historique des réservations local au navigateur.
- Portefeuille des titres du plateau : achats avec remise fidélité de 10 %, loyers simulés, constructions équilibrées, vente de bâtiments et hypothèques.
- Options de partie pour activer les maisons et les hôtels, désactivées par défaut.
- Construction d'une maison maximum par rue au niveau minimal du groupe, puis hôtel après quatre maisons sur chaque rue, avec stock banque de 32 maisons et 12 hôtels.
- Loyer de base doublé uniquement lorsque le groupe complet est détenu par le même joueur et ne porte aucune construction.
- Hypothèque possible sur un titre nu, avec valeur hypothécaire et intérêts de 10 % arrondis au supérieur.
- Échange d'un titre hypothéqué : l'acheteur choisit de lever l'hypothèque immédiatement (valeur + 10 %) ou de la conserver (10 % immédiats, puis valeur + 10 % lors de la levée).
- Offres de négociation entre joueurs avec contre-offres et historique des décisions.
- Enchères temporisées de 60 secondes pour les propriétés libres, ouvertes aussi depuis l'action « Refuser · enchères ».

## Vérification des règles immobilières

```sh
node --experimental-default-type=module --test apps/shared/property-rules.test.mjs
```

Les offres, réservations et montants sont fictifs. La gestion immobilière modifie les mêmes données de partie que le Hub; les enchères et transactions sont simulées localement. Aucun service de voyage ni paiement réel n'est connecté.
