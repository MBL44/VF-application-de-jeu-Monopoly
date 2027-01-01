# CITADELLE — Règles du jeu et applications

CITADELLE est un prototype web inspiré du Monopoly, organisé autour d’un Hub et d’applications liées. Tous les comptes, paiements, voyages et dossiers sont fictifs : les montants sont des unités de jeu notées « M » et aucun argent réel n’est utilisé.

Ce document décrit les règles réellement implémentées dans le prototype. Il ne reprend pas l’intégralité des règles officielles du Monopoly.

## Préparation d’une partie

- Réunir de 2 à 6 joueurs avec des noms ou pseudonymes différents.
- Choisir le capital de départ de chaque joueur. La valeur proposée est de 1 500 M.
- Placer tous les pions sur la case Départ.
- Déterminer l’ordre de passage ; le premier joueur actif est le premier de la liste.

En partie locale, l’état est sauvegardé dans le navigateur. En partie multijoueur, chaque joueur utilise sa propre session et les spectateurs ne peuvent pas modifier la partie.

## Plateau, dés et tours

Le plateau comporte 40 cases. À son tour, le joueur actif lance deux dés à six faces et avance de la somme obtenue.

- **Passage par le Départ :** le joueur reçoit 200 M de la Banque.
- **Double :** le joueur conserve la main et rejoue.
- **Trois doubles consécutifs :** le joueur va directement à la case Caserne / simple visite et son tour se termine.
- **Direction la caserne :** le joueur est envoyé à Caserne / simple visite et son tour se termine.
- **Fin de tour :** après un lancer sans double, ou après être allé en caserne, la main passe au joueur suivant.

Les règles de sortie de caserne, de caution et de double après sortie de caserne ne sont pas implémentées.

En multijoueur, un délai de tour configurable peut passer automatiquement la main au joueur suivant. Le mode Asynchrone désactive ce délai. Une limite de durée de partie peut également être configurée.

Les pions IA lancent automatiquement les dés et se déplacent, mais n’utilisent pas les applications pour acheter, construire ou négocier.

### Cases sans effet automatique

L’atterrissage sur une propriété n’entraîne ni achat ni paiement de loyer automatique. Les cases Caisse du quartier, Événement, Contribution municipale, Taxe culturelle, Place tranquille et Caserne / simple visite n’ont pas d’effet automatique non plus. Les loyers sont enregistrés manuellement dans CITADELLE Voyages.

## Propriétés

### Catalogue

| Groupe | Titres et prix | Coût d’une maison ou d’un hôtel |
| --- | --- | --- |
| Marron | Allée des Jardins 60 M ; Rue des Sources 60 M | 50 M |
| Bleu clair | Rue des Étoiles 100 M ; Avenue des Pins 100 M ; Avenue Centrale 120 M | 50 M |
| Rose | Boulevard des Érables 140 M ; Avenue des Roses 140 M ; Rue des Cerisiers 160 M | 100 M |
| Orange | Avenue Mélodie 180 M ; Boulevard des Artistes 180 M ; Place des Lanternes 200 M | 100 M |
| Rouge | Avenue Horizon 220 M ; Boulevard des Collines 220 M ; Avenue des Ormes 240 M | 150 M |
| Jaune | Quartier des Archives 260 M ; Place du Marché 260 M ; Rue des Tisserands 280 M | 150 M |
| Vert | Avenue du Lac 300 M ; Avenue du Château 320 M ; Boulevard des Hibiscus 320 M | 200 M |
| Bleu foncé | Avenue des Lumières 350 M ; Rue du Lys 400 M | 200 M |
| Ports | Port Aurore, Port Boréal, Port du Nord et Port Delta : 200 M chacun | Sans construction |
| Compagnies | Service électrique et Service des eaux : 150 M chacun | Sans construction |

Les loyers de base et leurs progressions sont définis dans [apps/shared/properties.js](apps/shared/properties.js).

### Achat et remise fidélité

Un joueur peut acheter un titre libre s’il dispose des fonds nécessaires et si aucun échéancier ne le réserve à un autre joueur. Dans le Hub, seul le joueur actif peut effectuer cet achat pendant son tour.

Après avoir terminé au moins un tour, un joueur bénéficie d’une remise fidélité de 10 % sur les achats de propriétés. La remise est arrondie à l’unité de jeu la plus proche.

### Loyers

Le loyer est enregistré manuellement : le joueur qui s’arrête sur une propriété possédée par un autre joueur verse le montant à son propriétaire.

- Un titre hypothéqué ne produit aucun loyer.
- Le loyer de base est doublé lorsque le même joueur possède tout le groupe et qu’aucune construction ne se trouve sur les titres de ce groupe.
- Les maisons et l’hôtel remplacent le loyer de base selon la progression du titre.
- Un port rapporte 25, 50, 100 ou 200 M selon que son propriétaire en possède un, deux, trois ou quatre.
- Une compagnie rapporte 4 fois le total des dés avec une compagnie possédée, ou 10 fois avec les deux.

### Maisons et hôtels

Les options Maisons et Hôtels sont désactivées par défaut et peuvent être activées dans les paramètres de propriété de la partie.

Pour construire :

1. Le propriétaire doit détenir tout le groupe de couleur.
2. Aucun titre du groupe ne doit être hypothéqué.
3. Les constructions doivent rester équilibrées : on ne peut ajouter une maison que sur un titre au niveau minimal du groupe.
4. Une rue peut porter quatre maisons au maximum.
5. Un hôtel peut être construit lorsque chaque rue du groupe possède au moins quatre maisons.

La Banque du jeu dispose de 32 maisons et 12 hôtels. La revente rapporte la moitié du coût de construction, arrondie à l’unité inférieure. Un hôtel redevient quatre maisons. Les bâtiments doivent également être revendus de manière équilibrée sur le groupe.

### Hypothèque

Seul un titre sans construction peut être hypothéqué :

- La Banque verse au propriétaire la moitié du prix de base du titre.
- Le titre ne produit plus de loyer.
- Pour lever l’hypothèque, le propriétaire rembourse la valeur hypothécaire augmentée de 10 %, avec les intérêts arrondis à l’unité supérieure.

### Échanges entre joueurs

Les offres portent sur un titre sans construction et relient deux joueurs différents. Elles peuvent être acceptées, refusées ou transformées en contre-offre.

Pour un titre hypothéqué, l’acheteur choisit :

- **Conserver l’hypothèque :** il paie immédiatement les intérêts de 10 % et le titre reste hypothéqué.
- **Lever l’hypothèque :** il paie la valeur hypothécaire augmentée de 10 % et les loyers redeviennent applicables.

Le prix de l’échange et ces éventuels frais sont débités du compte de l’acheteur.

### Enchères

Une enchère peut être ouverte sur une propriété libre non réservée par un échéancier. Elle dure 60 secondes :

- La mise initiale est de 10 M.
- Chaque surenchère doit augmenter la mise d’au moins 10 M, rester un multiple de 10 M et ne pas dépasser le solde de l’enchérisseur.
- À la fin, le meilleur enchérisseur paie la Banque et reçoit le titre.
- Sans mise, la propriété reste libre.

## Applications

| Application | Fonction |
| --- | --- |
| **Hub et Plateau** | Regroupent la partie, les déplacements, les propriétés, l’activité récente, la messagerie et les liens vers les autres modules. |
| **CITADELLE Banque** | Crée la partie et gère le compte courant, le Livret A fictif et l’Épargne projets. Permet les virements, une carte fictive verrouillable avec un plafond de 3 000 M par mois, la recherche, l’export CSV et l’annulation de la dernière opération en local. L’objectif d’Épargne projets est de 10 000 M. |
| **CITADELLE Voyages** | Propose trois séjours fictifs — Paris 180 M, Lyon 120 M et Côte d’Azur 260 M — et gère les réservations, les loyers, les constructions, les hypothèques, les échanges et les enchères. |
| **CITADELLE Pay** | Permet le paiement comptant ou en 2 à 4 échéances sans frais. Pendant un échéancier, le titre est réservé à l’acheteur ; il devient propriété seulement après le dernier règlement. |
| **CITADELLE Pay sécurisé** | Propose une simulation avec confirmation obligatoire, paiement comptant ou en échéances, wallet fictif et reçu local. Aucune donnée bancaire n’est demandée et aucun service de paiement réel n’est contacté. En multijoueur, le paiement est limité au compte connecté et les spectateurs sont bloqués. |
| **Déclaration de propriété** | Parcours en cinq étapes permettant de créer un brouillon et de suivre des statuts de démonstration. Le déclarant et le joueur visé doivent être différents, avec une déclaration au maximum par joueur visé et par tour. Seules les métadonnées des pièces jointes sont conservées. |
| **CITADELLE Parties** | Crée des salons privés ou publics, utilise un code d’invitation, propose le matchmaking, des pions IA, un chat, des spectateurs et une reprise après déconnexion. |
| **Administration** | Permet, avec la clé administrateur du déploiement, de superviser les instances distantes et de les mettre en pause, les reprendre, les clôturer ou les archiver. |

## Multijoueur et sauvegarde

- Les données locales sont propres au navigateur et isolées par identifiant de partie.
- Le serveur WebSocket local persiste les salons dans `.runtime/multiplayer-state.json`.
- La version serverless utilise les routes API et une base MongoDB.
- Après une déconnexion, un siège est conservé pendant cinq minutes. À l’expiration, le joueur est déclaré absent, son solde est mis à zéro et ses propriétés sont remises à la Banque.
- Le serveur synchronise l’état et contrôle sa structure ainsi que les révisions, mais les règles et mutations restent en partie initiées par les navigateurs. Le prototype local n’est pas un serveur anti-triche et ne doit pas être exposé sur Internet.

Les options Parc Gratuit avec jackpot et Prêts sont enregistrées dans les réglages du salon, mais aucun mécanisme de jackpot ou de prêt n’est implémenté. De même, le multiplicateur de loyers du mode Rapide est enregistré sans être appliqué par le calculateur de loyers actuel.

Il n’existe pas de règle universelle de faillite ou de victoire dans la partie locale. Les parties multijoueurs peuvent se terminer à la limite de temps ou lorsqu’il ne reste qu’un joueur. Dans la version serverless du mode Rapide, une fortune de 5 000 M peut également terminer la partie ; les résultats classent alors les joueurs par fortune nette.

## Lancer le prototype

Prérequis : Node.js 18 ou plus récent et npm.

```sh
npm install
npm start
```

Ouvrir ensuite `http://127.0.0.1:4173`.

Pour lancer une application autonome :

```sh
npm run start:banque
npm run start:voyages
npm run start:declaration
npm run start:pay
npm run start:parties
```

Arrêter le serveur en cours avant d’en démarrer un autre. Les instructions de déploiement Netlify et Cloudflare sont disponibles dans le [README](README.md).

## Vérifications

```sh
npm test
node --experimental-default-type=module --test apps/shared/property-rules.test.mjs
```
