# CITADELLE Hub et applications

Prototype web en français comprenant le Hub, le plateau et les applications CITADELLE Banque, Voyages, Déclaration, Pay et Parties.

## Lancer le prototype local

Node.js 18 ou plus récent et npm.

À la racine du dépôt :

```sh
npm install
npm start
```

Ouvrez `http://127.0.0.1:4173`. Pour ouvrir directement une application, utilisez `npm run start:banque`, `npm run start:voyages`, `npm run start:declaration`, `npm run start:pay` ou `npm run start:parties`. Chaque commande sert l'application sur cette même adresse et ce même port; arrêtez le serveur en cours avant d'en démarrer une autre.

Les parties multijoueur utilisent WebSocket, un code d'invitation et un fichier de persistance local dans `.runtime/`. Pour permettre l'accès depuis un réseau local, lancez le serveur avec `HOST=0.0.0.0` et `PORT=4173` (par exemple `$env:HOST="0.0.0.0"; npm start` dans PowerShell), puis partagez l'adresse réseau de l'hôte. N'exposez pas le prototype sur Internet : les règles sont encore validées en partie côté navigateur et le serveur n'est pas une autorité anti-triche.

Les autres données sont enregistrées dans le stockage local du navigateur et les données de partie sont séparées par identifiant de partie. Les sessions de reprise sont liées au navigateur qui a rejoint la partie.

## Fondation de déploiement Netlify

Le dépôt inclut une application Next.js App Router, des routes API serverless pour les salons et parties, une persistance MongoDB Atlas et une API de maintenance. Démarrez cette version avec `npm run dev` et compilez-la avec `npm run build`. Copiez `.env.example` vers `.env.local` pour le développement; ne renseignez jamais les secrets dans le dépôt.

Le site racine Netlify réunit le Hub et les applications Banque, Voyages, Déclaration, Pay et Parties sur un même domaine. Elles sont accessibles respectivement sous `/apps/banque/index.html`, `/apps/voyages/index.html`, `/apps/declaration/index.html`, `/apps/pay/index.html` et `/apps/parties/index.html`; le build les prépare automatiquement avant Next.js. Les API Parties et Banque utilisent les routes `/api/*` du même site. Les sites autonomes décrits ci-dessous restent disponibles si vous souhaitez les déployer séparément.

Configurez dans chaque environnement Netlify les variables `MONGODB_URI`, `MONGODB_DB`, `SESSION_SECRET`, `SESSION_COOKIE_DOMAIN`, `CRON_SECRET` et `ADMIN_SECRET`. Utilisez des identifiants Atlas distincts pour les environnements Preview et Production. Les déploiements qui partagent les sessions doivent utiliser le même `SESSION_SECRET` et le même domaine parent.

Pour Production, configurez une tâche planifiée Netlify ou un planificateur externe pour appeler `GET /api/cron/maintenance` une fois par jour à minuit UTC. Fournissez la valeur de ce déploiement dans l'en-tête `Authorization: Bearer <CRON_SECRET>`. L'API rejette les appels sans ce secret. Les tours expirés peuvent attendre jusqu'à la prochaine exécution planifiée.

La synchronisation serverless utilise des requêtes HTTP de polling plutôt qu'une connexion WebSocket persistante. Les applications Banque, Déclaration et Parties disposent chacune d'une configuration Netlify dans leur sous-dossier. Pour chaque site, gardez le répertoire de base à la racine du dépôt et définissez son répertoire de package sur `apps/banque`, `apps/declaration` ou `apps/parties`; la configuration du package choisit la commande de build et le dossier publié. Les URL publiques `NEXT_PUBLIC_*_URL` doivent être définies dans l'environnement de build de chaque site.

Le site Parties est un client statique qui relaie ses requêtes `/api/*` vers le backend Netlify indiqué par `NEXT_PUBLIC_PARTIES_API_URL`. Définissez cette variable avec l'URL HTTPS racine du site hébergeant les routes API avant son build. Ce proxy permet au navigateur d'appeler l'API sur la même origine que le client.

## Déploiement Cloudflare

Le worker Cloudflare est configuré dans `wrangler.jsonc` et compilé par OpenNext : `npm run build` prépare les applications statiques et génère le bundle `.open-next`, puis `npx wrangler deploy` publie le worker. Les routes API `/api/*` lisent leur configuration dans l'environnement du worker ; ne commitez jamais les secrets dans `wrangler.jsonc` ou dans le dépôt.

Configurez les secrets avec Wrangler avant le déploiement :

```sh
npx wrangler secret put MONGODB_URI
npx wrangler secret put SESSION_SECRET
npx wrangler secret put CRON_SECRET
npx wrangler secret put ADMIN_SECRET
```

Le Worker active `nodejs_compat_populate_process_env` afin que ces secrets et variables soient disponibles via `process.env` dans les routes API.

`SESSION_SECRET` doit contenir au moins 32 caractères. `MONGODB_DB`, `SESSION_COOKIE_DOMAIN` et les URL `NEXT_PUBLIC_*_URL` peuvent être définis comme variables d'environnement (`vars`) si nécessaire. En cas d'erreur API, consultez les logs du worker avec `npx wrangler tail` : les erreurs de configuration (variable manquante ou invalide) retournent un message explicite au lieu de l'erreur générique.

## Architecture multi-instances

Chaque partie est identifiée par un `gameId` indépendant. Les salons, états du plateau, titres, enchères, chats et résultats sont stockés sous cet identifiant dans MongoDB; les requêtes de jeu utilisent toujours la même instance. Le navigateur conserve une adhésion distincte par partie, tandis que le patrimoine et les soldes restent propres à l'état de chaque partie.

Les sessions partagées peuvent enregistrer plusieurs adhésions. L'instance courante est conservée séparément pour la reprise, et le passage à une autre partie ne doit jamais réutiliser son état ou son jeton. Les fonctions du cron lisent uniquement les instances `running` dont le tour ou la limite de partie a expiré.

Les instances peuvent être suspendues, relancées, clôturées ou archivées via `POST /api/admin/instances` avec `Authorization: Bearer <ADMIN_SECRET>` (ou `CRON_SECRET0000` si `ADMIN_SECRE00T0000` n'est pas défini). Utilisez le champ `gameId` avec `pause`, `resume`, `close` ou `archive`. `GET /api/admin/instances` retourne la liste limitée à 200 instances et leurs statuts pour la supervision.

## Fidélité des propriétés

Les achats de propriétés bénéficient d’une remise fictive de 10 % après le premier tour joué par le client. Les options « Maisons » et « Hôtels » sont désactivées par défaut dans les paramètres de la partie et peuvent être activées depuis le patrimoine. Les paiements restent simulés avec les fonds de jeu ; aucune API de paiement réel n’est connectée.

## Applications autonomes

- [CITADELLE Banque](apps/banque/README.md) — comptes de jeu, épargne, suivi des paiements et historique exportable.
- [CITADELLE Voyages](apps/voyages/README.md) — séjours, portefeuille immobilier, loyers, constructions, hypothèques, négociations et enchères.
- [Déclaration de propriété](apps/declaration/README.md) — formulaire guidé, brouillons, statuts et historique local des dossiers.
- [CITADELLE Pay](apps/pay/README.md) — paiements fictifs comptants ou échelonnés pour les propriétés.
- [CITADELLE Parties](apps/parties/README.md) — salons privés/publics, pseudonymes, spectateurs, reprise, chat et synchronisation prototype.

Toutes les fonctions sont des simulations. Aucun compte distant, service administratif, fournisseur de voyages ou moyen de paiement n'est connecté; aucun argent réel n'est utilisé. Les notifications push, FranceConnect-Citadelle, récompenses de profil et minuteurs dédiés aux actions achat/enchère/loyer ne sont pas inclus dans ce prototype.
