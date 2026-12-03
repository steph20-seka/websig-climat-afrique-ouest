# -*- coding: utf-8 -*-
"""
Web SIG climat Afrique de l'Ouest : fichiers de données du site à partir du CSV annuel NASA POWER.

Entrée  : donnees/NASA_POWER_annuel_20010101_20241231.csv (séparateur point-virgule, point décimal,
          une ligne par point et par année, une colonne par paramètre).
Sorties : site/data/stations.json            années, liste des paramètres, coordonnées des points ;
          site/data/params/<PARAMETRE>.json  série 2001-2024 de chaque point (un fichier par paramètre,
                                             chargé par le site seulement quand le visiteur le choisit).
L'ordre des points est celui du CSV (identifiants S0000, S0001...).

Utilisation : python donnees_site.py   (Python 3.8+, bibliothèque standard uniquement)
"""
import csv
import json
import os

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSV_ANNUEL = os.path.join(RACINE, "donnees", "NASA_POWER_annuel_20010101_20241231.csv")
SORTIE = os.path.join(RACINE, "site", "data")


def main():
    with open(CSV_ANNUEL, encoding="utf-8") as fh:
        lecteur = csv.DictReader(fh, delimiter=";")
        params = [c for c in lecteur.fieldnames if c not in ("id", "lon", "lat", "annee")]
        lignes = list(lecteur)
    annees = sorted({int(r["annee"]) for r in lignes})
    ids = sorted({r["id"] for r in lignes})
    pos = {i: k for k, i in enumerate(ids)}
    lon, lat = [None] * len(ids), [None] * len(ids)
    series = {p: [[None] * len(annees) for _ in ids] for p in params}
    ia = {a: k for k, a in enumerate(annees)}
    for r in lignes:
        k = pos[r["id"]]
        lon[k], lat[k] = float(r["lon"]), float(r["lat"])
        for p in params:
            v = r[p]
            series[p][k][ia[int(r["annee"])]] = None if v in ("", None) else round(float(v), 2)
    # Un paramètre entièrement vide n'est pas proposé sur le site.
    params = [p for p in params if any(x is not None for s in series[p] for x in s)]
    os.makedirs(os.path.join(SORTIE, "params"), exist_ok=True)
    json.dump({"annees": annees, "params": params, "lon": lon, "lat": lat},
              open(os.path.join(SORTIE, "stations.json"), "w", encoding="utf-8"), separators=(",", ":"))
    for p in params:
        json.dump(series[p], open(os.path.join(SORTIE, "params", f"{p}.json"), "w", encoding="utf-8"),
                  separators=(",", ":"))
    print(f"{len(ids)} points, {len(annees)} années, {len(params)} paramètres écrits dans {SORTIE}")


if __name__ == "__main__":
    main()
