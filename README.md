# Atlas climatique de l'Afrique de l'Ouest

Carte interactive des données climatiques NASA POWER (MERRA-2), 2001-2024, sur 11 pays :
Côte d'Ivoire, Mali, Burkina Faso, Ghana, Guinée, Libéria, Sierra Leone, Sénégal, Togo, Bénin et Niger.

Chaque visiteur choisit un paramètre et une période, clique sur sa zone (ou la cherche par son nom),
voit sa valeur et son évolution, puis télécharge la carte de la zone en PNG ou en PDF, au modèle de
mise en page du CCNTS.

**Site : https://websig-climat-afrique-ouest.vercel.app**

## Contenu

- `site/` : le site (HTML, CSS, JavaScript, données), publié tel quel.
- `site/data/stations.json` : grille NASA POWER (environ 55 km), valeurs annuelles 2001-2024.
- `site/data/zones.geojson` et `site/data/zones/` : divisions administratives (GADM 4.1).
- `donnees/` : CSV de toute la période, utilisable dans Excel ou un logiciel SIG.
- `qgis/` : projet QGIS et scripts de préparation des données.

## Paramètres

Précipitations et évaporation (mm/an), températures moyenne, maximale et minimale, amplitude thermique (°C),
humidité relative (%), humidité du sol de 0 à 100 cm, vitesse du vent à 2 m (m/s), rayonnement solaire (MJ/m²/jour).
Les maximums et minimums sont les extrêmes de chaque année.

## Méthode et limites

- Données téléchargées avec le plugin QGIS [NP Downloader](https://github.com/steph20-seka/np-downloader).
- Valeur d'une zone : moyenne des points de grille qui tombent dedans, sinon le point le plus proche.
- Carte d'une zone : interpolation IDW (puissance 2) des points de grille, découpée sur la zone, en UTM.
- La grille fait environ 55 km : les valeurs décrivent le climat régional, pas le détail local.

## Sources

NASA POWER (power.larc.nasa.gov), limites administratives GADM 4.1 (gadm.org), fond de carte OpenStreetMap et CARTO.
