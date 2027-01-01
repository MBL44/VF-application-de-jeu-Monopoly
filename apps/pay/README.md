# CITADELLE Pay

Application de paiement fictif pour les achats de propriété de la partie.

## Démarrer

Depuis la racine du dépôt :

```sh
npm run start:pay
```

Ouvrez l'adresse affichée. Créez d'abord une partie dans CITADELLE Banque.

## Fonctionnalités

- Paiement comptant ou en 2 à 4 échéances sans frais pour les propriétés libres.
- Remise fidélité de 10 % après le premier tour joué, appliquée au comptant et aux échéanciers.
- Réservation d'un titre pendant son échéancier; la propriété rejoint le portefeuille du joueur au règlement complet.
- Mise à jour immédiate du solde et journal partagé avec Banque, Voyages et le Hub.
- Affichage des échéanciers actifs et des derniers reçus.
- Page de paiement fictif sécurisée avec confirmation explicite et reçu de simulation : `secure.html`.
- Bouton « Payer avec wallet » dans cette page pour débiter le solde fictif local de la Banque.

Cette application n'accepte ni numéro de carte ni CVC et ne contacte aucun service de paiement. Les montants sont des unités de jeu stockées localement.
