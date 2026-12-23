# [RunMetrics](https://quentinz45.github.io/RunMetrics/)

Deux versions sont disponibles. La [version GitHub Pages](https://quentinz45.github.io/RunMetrics/) fonctionne avec des fichiers dans le navigateur. La [version privée](https://runmetrics-qz45.aceticangel8.chatgpt.site) exige le compte propriétaire du site et ajoute les connexions automatiques.

## Activer la synchronisation privée

Si vous avez déjà des sorties ou des notes dans la version locale, exportez vos données JSON depuis les paramètres. Restaurez le fichier une fois dans les paramètres de la version privée **avant de connecter les sources**. Les deux adresses ont des stockages distincts.

1. Dans la version privée, choisissez **Connecter mes comptes**, puis **Connecter Strava**. Sur [Strava API](https://www.strava.com/settings/api), enregistrez une application personnelle RunMetrics. Utilisez l’adresse du site privé comme site web et `runmetrics-qz45.aceticangel8.chatgpt.site` comme domaine de rappel, sans protocole ni chemin. Recopiez le Client ID et le Client Secret uniquement dans le formulaire privé. Cliquez sur **Continuer**, puis sur **Ouvrir Strava dans un nouvel onglet**. Acceptez la lecture des activités dans Strava. Si vous utilisez un navigateur intégré, ouvrez le site privé directement dans Chrome ou Safari. La demande peut être reprise pendant dix minutes. Le premier onglet propose **Vérifier la connexion**. Si Garmin Connect y envoie déjà les sorties, aucune seconde connexion Garmin n’est nécessaire.
2. Choisissez **Connecter Nolio** et saisissez le lien privé du calendrier prévu selon le [guide Nolio](https://help.nolio.io/fr/articles/9159866-comment-synchroniser-nolio-avec-google-calendar-hotmail). Le serveur lit les séances prévues, sans transmettre vos commentaires au coach.
3. Le serveur interroge les sources toutes les huit heures. Le navigateur vérifie le cache à l’ouverture, au retour au premier plan et toutes les 15 minutes en utilisation. **Synchroniser maintenant** demande une mise à jour immédiate, sous réserve des limites des fournisseurs. Les erreurs sont indiquées dans Connexions.

La première synchronisation parcourt tout l’historique de course fourni par Strava (course, trail et course virtuelle), sans date de début. Les activités privées nécessitent l’option **Inclure les activités privées** et l’autorisation correspondante dans Strava. Les données Garmin doivent être présentes sur Strava. Le bandeau indique le nombre de sorties et la plus ancienne récupérée. Si le chargement nécessite plusieurs lots, il reprend automatiquement aux synchronisations suivantes ou avec **Synchroniser maintenant**. Le calcul des meilleurs passages se poursuit séparément dans le Studio.

Le rapprochement avec les fichiers importés se fait par date, durée et distance. Une activité automatiquement liée est mise à jour depuis la source, avec conservation du ressenti et de la note. Les séances Nolio à venir absentes du nouveau calendrier sont retirées si elles provenaient de la synchronisation. Les saisies manuelles et les notes ne se synchronisent pas entre appareils.

Les accès et le cache sont chiffrés sur le serveur privé. **Déconnecter** les efface pour la source concernée et conserve les données déjà importées dans ce navigateur. Pour révoquer aussi l’autorisation côté Strava, retirez l’application dans les réglages Strava. Ne publiez jamais de jetons, d’identifiants privés, de lien de calendrier ou de sauvegarde dans GitHub.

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

- Le tableau de bord utilise des périodes glissantes de sept jours. Les pourcentages comparent deux périodes successives de même longueur. Les records de l’onglet Objectifs portent sur les sorties complètes. Le Studio recherche aussi des passages à l’intérieur des sorties.
- La durée dépend des données disponibles. Le FIT privilégie le temps du chronomètre, le CSV Strava le temps en mouvement et le GPX le temps écoulé, pauses comprises. Le dénivelé GPX et TCX cumule les variations positives, bruit GPS compris. En l’absence de dénivelé, la valeur affichée est zéro.
- Le planning va du lundi au dimanche. Une sortie et une séance uniques sur la même journée sont associées automatiquement. Ouvrez la séance prévue pour modifier ce choix ou associer une sortie en cas de doublon.
- Dans **Activités**, ouvrez une course, puis **Modifier** pour renseigner votre effort sur 10, vos sensations ou votre fréquence cardiaque moyenne. **Planning → Bilan coach** permet de relire et copier le récapitulatif de la semaine. Vous choisissez ensuite quoi envoyer à votre coach.

## Données et sauvegarde

Les résumés, notes et consignes sont enregistrés dans le stockage local du navigateur pour cette adresse. Les fichiers d’origine et coordonnées GPS ne sont pas conservés. Il n’y a pas de synchronisation entre appareils. Exportez régulièrement une sauvegarde JSON dans les paramètres et protégez ce fichier personnel. Une restauration remplace les données après confirmation. Les anciennes sauvegardes contenant seulement les sorties restent compatibles.

## Développement

Le site statique est prêt à servir. Lancez `python3 -m http.server 8080` dans le dossier, puis ouvrez http://localhost:8080.

Avec Node 20 ou plus récent et Python 3, lancez `npm ci`, puis `npm run build` pour reconstruire les lecteurs locaux et leurs licences. Pour exécuter les tests avec des données synthétiques, lancez `npx playwright install chromium` puis `npm test`. La variable CHROMIUM peut désigner un exécutable local.

Police Inter, icônes Lucide et lecteurs de fichiers fournis localement avec leurs licences.

## Analyse et préparation de course

- **Accueil** donne accès à la dernière sortie et à la prochaine séance. Les quatre indicateurs pilotent le graphique de progression.
- **Activités** permet de trier par ancienneté, de filtrer par année, texte, dates et distance, puis de cocher deux sorties pour comparer les mesures. Les fiches Strava de la version privée demandent les données détaillées à l’ouverture pour toutes les courses synchronisées encore disponibles. Les fichiers manuels conservent leurs résumés.
- **Courbes et tracé** utilisent les séries disponibles sur Strava. Le curseur suit la position GPS sur un tracé orienté nord, sans fond de carte ni service tiers. Le graphique est échantillonné à environ 1 200 points. La cadence en pas par minute double les cycles par minute de course fournis par Strava. Les temps de passage suivent les kilomètres de Strava, les tours suivent les découpages du capteur lorsqu’ils sont disponibles. Les coordonnées ne sont conservées ni dans le cache de synchronisation ni dans les sauvegardes.
- **Zones cardiaques** utilise la FC maximale de vos paramètres, avec des seuils à 60, 70, 80 et 90 %. Le temps mesuré est calculé avant réduction du nombre de points. Les pauses identifiées et les interruptions de mesure de plus de 30 secondes sont exclues. Les signaux de démonstration sont fictifs.
- **Analyse** présente le volume sur 28 jours, la régularité sur 91 jours et les tendances sur 12 semaines. La charge correspond à la durée en minutes multipliée par l’effort ressenti sur 10. Les séances sans note sont exclues. Cette valeur est un indicateur de suivi à interpréter avec le coach.
- **Objectifs** calcule les temps de passage à allure constante et les équivalences indicatives de Riegel à partir d’un chrono de compétition. Ces estimations dépendent de la distance, du terrain et de la préparation. La FC maximale et l’objectif de course sont locaux au navigateur et inclus dans la sauvegarde JSON.

## Studio de performance

Le mode démo propose quatre outils avec des données fictives. Pour les données réelles, la version privée utilise tout l’historique Strava accessible. Les résumés importés manuellement permettent aussi d’utiliser **Endurance**.

- **Duel** rejoue une sortie contre une allure en min/km ou une autre sortie sur la distance commune. Le graphique indique l’avance cumulée en vert et le retard en rose. Les lignes du tableau indiquent le gain ou la perte par portion. Le temps écoulé est interpolé sur les séries échantillonnées. Si seules les fractions kilométriques sont disponibles, le temps peut exclure les pauses. Les parcours peuvent être différents.
- **Efficacité cardio** compare le rapport vitesse moyenne / FC moyenne sur deux moitiés de même durée en mouvement. Il faut au moins 20 minutes après le retrait éventuel des extrémités, avec au moins 90 % de cardio valide dans chaque moitié. Le terrain, la météo et la nature de la séance influencent ce résultat.
- **Meilleurs passages** permet de choisir toutes les années ou une seule et cherche le meilleur temps écoulé par sortie sur dix distances du 400 m au marathon. Chaque calcul utilise les relevés de temps et de distance disponibles avant réduction pour l’affichage. Les portions qui traversent des interruptions de plus de 30 secondes, un recul de distance ou un saut supérieur à 13 m/s sont écartées. Les pauses mesurées comptent. Les chronos sont interpolés et peuvent différer des résultats officiels.
- **Endurance** compare les médianes de deux périodes consécutives de 14 à 365 jours, jusqu’à la date de votre choix, dans une plage de FC moyenne, avec des filtres de durée et de dénivelé. Trois sorties par période sont nécessaires pour conclure. Cette comparaison descriptive ne corrige pas la météo, la fatigue ou les différences de parcours.
- **Fractionné** compare les tours sélectionnés ou, à défaut, les kilomètres. Le bouton Rapides retient les vitesses supérieures à la médiane. L’allure moyenne donne le même poids à chaque répétition. La variation est le coefficient de variation des allures. Le bilan compare les médianes du premier et du dernier tiers, arrondis à l’entier inférieur avec un minimum d’un effort. Le débrief se relit et se copie pour Nolio, sans envoi automatique.

## Mes outils

Sur ordinateur, utilisez la barre latérale. Sur mobile, ouvrez **Outils**. Le bouton **Personnaliser** masque les blocs de l’accueil de votre choix.

- **Assistant** explique les tendances par périodes de 28 jours et compare chaque sortie à des séances comparables. Les analyses s’appuient sur des règles locales et ne transmettent pas les données à un modèle externe.
- **Forme** affiche les durées moyennes quotidiennes ou la charge par ressenti sur 7 et 42 jours. La fraîcheur est la moyenne longue moins la moyenne courte. La répartition globale des intensités utilise la FC moyenne de chaque séance. Ces indicateurs dépendent de la couverture des données. Ils ne constituent pas un avis médical.
- **Journal** accepte la saisie ou un CSV avec les colonnes `date,sommeil,vfc,fc repos`. Exemple de ligne `2026-03-05,7.5,55,49`. Les valeurs sont exprimées en heures, millisecondes et bpm. Garmin Santé ne se synchronise pas via la connexion Strava.
- **Laboratoire** propose des projections de terrain, un indice VDOT, un seuil estimé par l’allure sur une heure, une VMA approchée par la vitesse sur six minutes et une vitesse critique par régression. L’efficacité en mètres par battement est un indicateur indirect. Les mesures de laboratoire et l’avis du coach restent les références.
- **Compétition** adapte les passages kilométriques à la pente nette d’un GPX avec altitudes. L’écart de distance avec l’objectif doit rester inférieur ou égal à 5 %. Les comparaisons portent sur les huit semaines précédant des sorties de distance proche. Le ravitaillement se calcule suivant votre propre protocole.
- **Chaussures** regroupe les sorties par identifiant de paire fourni par Strava. Nommez vos paires et ajustez les seuils dans le navigateur. Les corrections manuelles par activité priment sur la paire synchronisée.
- **Parcours** charge à la demande les cartes simplifiées disponibles sur Strava, par lots de dix pages. Les tracés restent en mémoire et ne sont pas inclus dans les sauvegardes. La comparaison de montées demande les séries de six activités au maximum. La recherche facultative de rues interroge Overpass après confirmation et communique la zone centrale et l’adresse IP au fournisseur. Les segments suggérés reposent sur les tracés chargés et filtrés. Vérifiez les accès avant de partir.
- **Planning** compare les valeurs réalisées et prévues quand des cibles globales sont disponibles. Le débrief se relit avant téléchargement en PDF ou copie dans Nolio. Le PDF utilise pdf-lib fourni localement. Les caractères non disponibles dans la police standard sont remplacés par des points d’interrogation.
- **Ma carrière** compare les années et donne accès au planning depuis chaque jour du calendrier. Les records combinent les passages calculés et les sorties entières de distance standard.

Les entrées de journal, noms de chaussures, préférences et associations manuelles restent locales et figurent dans la sauvegarde JSON. Les essais de journal et de chaussures en mode démonstration sont temporaires. Protégez vos sauvegardes et vérifiez les notes du bilan avant de le partager.
