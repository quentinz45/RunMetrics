# Composants du site privé

Le serveur est réservé à un seul propriétaire authentifié par la plateforme Sites. Ne pas l’exposer sur un domaine public sans cette protection. La plateforme authentifie aussi les tâches sans utilisateur. Le serveur refuse aux tâches la lecture des activités et des secrets et ne renvoie qu’un accusé de synchronisation.

- Le module Worker `service.mjs` traite les appels et stocke les connexions et le cache dans R2 via `BUCKET`. La variable secrète `SYNC_KEY` contient 32 octets aléatoires encodés en base64, fournis par l’hébergement. Une rotation sans migration rend le cache et les connexions illisibles.
- Le navigateur utilise `client.js` et `ui.css`. Le site GitHub Pages ne charge aucun de ces modules.
- Exécuter `node --test sync/service.test.mjs` depuis la racine pour les tests avec des fournisseurs simulés. Pour la version privée, `node sync/build.mjs` assemble les fichiers du projet avec le manifeste privé `.openai/hosting.json` de Sites. Le serveur ne doit être publié que sur le site privé avec les protections Sites et ses variables d’environnement.
- La tâche Sites appelle `POST /api/scheduled`, puis vérifie `GET /api/scheduled` avec son accès de service et l’en-tête `X-RunMetrics-Task: update`. L’exécution réutilise la connexion établie par le propriétaire. Aucun accès aux données n’est nécessaire dans le texte de la tâche.
