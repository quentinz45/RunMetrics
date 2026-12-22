# [RunMetrics](https://quentinz45.github.io/RunMetrics/)

Tableau de bord de course à pied en français. L’application fonctionne dans le navigateur, sans compte RunMetrics. Les échanges avec les plateformes se font par fichiers. Aucun identifiant ni lien privé n’est nécessaire dans RunMetrics.

## Importer les entraînements

Dans **Importer**, sélectionnez une source, puis les fichiers. Relisez la sélection avant validation. Les données de démonstration sont séparées de vos données.

| Source | Fichiers et étapes |
| --- | --- |
| Strava | Décompressez l’archive de votre compte et sélectionnez `activities.csv`, ou chargez une course GPX ou FIT. |
| Garmin Connect | Sur le Web, ouvrez une course et exportez l’original (ZIP contenant des FIT ou FIT seul), un TCX ou un GPX. Pour importer la liste des activités, utilisez le CSV en unités métriques. |
| Nolio | Dans **Planning → Importer Nolio**, sélectionnez le fichier ICS du calendrier **prévu**. [Guide officiel de l’export Nolio](https://help.nolio.io/fr/articles/9159866-comment-synchroniser-nolio-avec-google-calendar-hotmail). Ouvrez le lien privé dans votre navigateur pour télécharger le calendrier. Gardez cette adresse confidentielle. |

Nolio annonce une fenêtre de 30 jours pour les entraînements à venir. Sélectionnez les séances de course dans l’aperçu. Réimportez le calendrier après les modifications du coach. Les événements ayant le même identifiant sont mis à jour après validation. Les suppressions ne sont pas propagées et les événements récurrents sont ignorés. Une séance sans horaires reste de durée libre. Vous pouvez ajuster les objectifs ou créer une séance avec **Planifier**.

Les imports sont limités à 32 Mo par fichier. Les lecteurs couvrent les formats courants en français et anglais. Pour une même date, deux courses sont signalées comme doublons possibles si leurs distances et durées sont proches (écarts de 3 % ou 150 m minimum et de 12 % ou 2 min minimum). Vérifiez les cases, en particulier si vous courez plusieurs fois le même jour.

## Suivi et bilan

- Le tableau de bord utilise des périodes glissantes de sept jours. Les pourcentages comparent deux périodes successives de même longueur. Les records portent sur les sorties complètes.
- La durée dépend des données disponibles. Le FIT privilégie le temps du chronomètre, le CSV Strava le temps en mouvement et le GPX le temps écoulé, pauses comprises. Le dénivelé GPX et TCX cumule les variations positives, bruit GPS compris. En l’absence de dénivelé, la valeur affichée est zéro.
- Le planning va du lundi au dimanche. Une sortie et une séance uniques sur la même journée sont associées automatiquement. Ouvrez la séance prévue pour modifier ce choix ou associer une sortie en cas de doublon.
- Dans **Activités**, ouvrez une course, puis **Modifier** pour renseigner votre effort sur 10, vos sensations ou votre fréquence cardiaque moyenne. **Planning → Bilan coach** permet de relire et copier le récapitulatif de la semaine. Vous choisissez ensuite quoi envoyer à votre coach.

## Données et sauvegarde

Les résumés, notes et consignes sont enregistrés dans le stockage local du navigateur pour cette adresse. Les fichiers d’origine et coordonnées GPS ne sont pas conservés. Il n’y a pas de synchronisation entre appareils. Exportez régulièrement une sauvegarde JSON dans les paramètres et protégez ce fichier personnel. Une restauration remplace les données après confirmation. Les anciennes sauvegardes contenant seulement les sorties restent compatibles.

## Développement

Le site statique est prêt à servir. Lancez `python3 -m http.server 8080` dans le dossier, puis ouvrez http://localhost:8080.

Avec Node 20 ou plus récent et Python 3, lancez `npm ci`, puis `npm run build` pour reconstruire les lecteurs locaux et leurs licences. Pour exécuter les tests avec des données synthétiques, lancez `npx playwright install chromium` puis `npm test`. La variable CHROMIUM peut désigner un exécutable local.

Police Inter, icônes Lucide et lecteurs de fichiers fournis localement avec leurs licences.
