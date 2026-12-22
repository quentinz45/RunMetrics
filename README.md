# RunMetrics

Tableau de bord de course à pied en français. Lancez `python3 -m http.server 8080` dans le dossier, puis ouvrez http://localhost:8080. Aucun serveur applicatif ni compte requis.

Utilisez **Ajouter une sortie** pour saisir une activité ou importer une trace GPX. Vérifiez les champs avant enregistrement. La durée inclut les pauses entre le premier et le dernier horodatage. Le dénivelé cumule les variations positives sans filtrer le bruit GPS.

Les mesures hebdomadaires utilisent des tranches de sept jours glissants. Les pourcentages comparent les deux dernières périodes de même longueur. Les records portent sur des sorties complètes.

Les données sont conservées dans le stockage local du navigateur pour cette adresse. Exportez régulièrement vos sorties en JSON dans les paramètres, notamment avant tout changement de navigateur ou d’adresse. Restaurer un fichier remplace les sorties existantes après confirmation.

Police Inter et icônes Lucide fournies localement avec leurs licences.
