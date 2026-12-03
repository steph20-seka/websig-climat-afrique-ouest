# -*- coding: utf-8 -*-
"""
Web SIG climat Afrique de l'Ouest : téléchargement des 27 paramètres NASA POWER qui complètent
les 10 premiers (37 au total), pas annuel 2001-2024, sur les 1 217 points de la grille du site.

Fonctionnement :
  - deux fils de téléchargement en parallèle (moteur Telechargeur du plugin NP Downloader),
    par lots de 50 points ; QGIS reste utilisable pendant tout le téléchargement ;
  - chaque lot terminé est ajouté à un fichier de reprise (donnees/_reprise_params) : si QGIS se ferme,
    lancer() reprend là où le téléchargement s'est arrêté ;
  - à la fin, un seul CSV pour toute la période et les 37 paramètres :
    donnees/NASA_POWER_annuel_20010101_20241231.csv (l'ancien fichier à 10 paramètres est gardé
    sous le nom NASA_POWER_annuel_20010101_20241231_10_parametres.csv).

Paramètres écartés de la liste de 42 : WD2M et WD10M (une direction ne se moyenne pas comme une valeur),
U2M et V2M (composantes du vent, peu lisibles), FROST_DAYS (toujours 0 en Afrique de l'Ouest).

Utilisation dans la console Python de QGIS :
    import sys; sys.path.insert(0, r"P:\\Projets SIG\\websig-climat-afrique-ouest\\qgis")
    import websig_params as wp; wp.lancer()
    wp.etat()        # avancement
Bibliothèques : PyQGIS 3.34+ (QTimer), csv, json, os ; np_downloader 1.1 (power_core, Telechargeur).
"""
import csv
import json
import os
import shutil

from qgis.PyQt.QtCore import QTimer

from np_downloader.dialog import Telechargeur

P = r"P:\Projets SIG\websig-climat-afrique-ouest"
DONNEES = os.path.join(P, "donnees")
REPRISE = os.path.join(DONNEES, "_reprise_params")
CSV_FINAL = os.path.join(DONNEES, "NASA_POWER_annuel_20010101_20241231.csv")
CSV_ANCIEN = os.path.join(DONNEES, "NASA_POWER_annuel_20010101_20241231_10_parametres.csv")

ANCIENS = ["PRECTOTCORR", "T2M", "T2M_MAX", "T2M_MIN", "RH2M", "WS2M", "ALLSKY_SFC_SW_DWN", "GWETROOT", "EVLAND",
           "T2M_RANGE"]
NOUVEAUX = ["GWETTOP", "GWETPROF", "PW", "EVPTRNS", "T2MDEW", "T2MWET", "TS", "TS_MAX", "TS_MIN", "QV2M",
            "WS2M_MAX", "WS2M_MIN", "WS2M_RANGE", "WS10M", "WS10M_MAX", "WS10M_MIN", "ALLSKY_SFC_LW_DWN",
            "ALLSKY_SFC_SW_UP", "ALLSKY_SRF_ALB", "PS", "TSURF", "TSOIL1", "TSOIL2", "TSOIL3", "TSOIL4", "TSOIL5",
            "TSOIL6"]
DEBUT, FIN = "20010101", "20241231"
LOT, FILS = 50, 2

E = {"points": [], "fait": {}, "flux": {}, "journal": [], "fini": False, "stop": False, "echecs": set()}


def _log(t):
    E["journal"].append(t)
    del E["journal"][:-60]


def _points():
    """Les points du site, dans l'ordre de site/data/stations.json."""
    st = json.load(open(os.path.join(P, "site", "data", "stations.json"), encoding="utf-8"))
    return list(zip(st["lon"], st["lat"]))


def _charger_reprise():
    """Points déjà téléchargés lors d'une session précédente."""
    os.makedirs(REPRISE, exist_ok=True)
    for nom in os.listdir(REPRISE):
        if nom.endswith(".json"):
            for k, rows in json.load(open(os.path.join(REPRISE, nom), encoding="utf-8")).items():
                E["fait"][int(k)] = rows


def lancer():
    """Démarre (ou reprend) le téléchargement en arrière-plan."""
    E.update(points=_points(), fait={}, flux={}, fini=False, stop=False, echecs=set())
    _charger_reprise()
    reste = [i for i in range(len(E["points"])) if i not in E["fait"]]
    _log(f"{len(E['fait'])} points déjà faits, {len(reste)} à télécharger")
    if not reste:
        return terminer()
    for f in range(FILS):
        part = reste[f::FILS]
        E["flux"][f] = {"lots": [part[i:i + LOT] for i in range(0, len(part), LOT)], "k": 0, "w": None}
        QTimer.singleShot(1000 + f * 3000, lambda f=f: _lot(f))


def arreter():
    E["stop"] = True
    for fl in E["flux"].values():
        if fl["w"] is not None:
            fl["w"].annule = True


def _lot(f):
    fl = E["flux"][f]
    if E["stop"]:
        return
    if fl["k"] >= len(fl["lots"]):
        fl["w"] = None
        if all(x["k"] >= len(x["lots"]) for x in E["flux"].values()):
            terminer()
        return
    idx = fl["lots"][fl["k"]]
    w = Telechargeur("nasa", [E["points"][i] for i in idx], {}, NOUVEAUX, DEBUT, FIN, "annuel")
    w.finished.connect(lambda f=f, idx=idx: _lot_fini(f, idx))
    fl["w"] = w
    w.start()


def _lot_fini(f, idx):
    fl = E["flux"][f]
    w = fl["w"]
    if w.erreur_fatale and not w.done:
        _log(f"Fil {f + 1}, lot {fl['k'] + 1} : {w.erreur_fatale} ; nouvel essai dans 60 s")
        QTimer.singleShot(60000, lambda: _lot(f))
        return
    nouveaux = {}
    for j, data in w.done.items():
        nouveaux[idx[j - 1]] = data[0]
    for j in w.echecs:
        E["echecs"].add(idx[j - 1])
    E["fait"].update(nouveaux)
    nom = os.path.join(REPRISE, f"fil{f + 1}_lot{fl['k'] + 1:03d}.json")
    json.dump({str(k): v for k, v in nouveaux.items()}, open(nom, "w", encoding="utf-8"))
    _log(f"Fil {f + 1} : lot {fl['k'] + 1}/{len(fl['lots'])} fini ({len(nouveaux)} points)")
    fl["k"] += 1
    QTimer.singleShot(1500, lambda: _lot(f))


def etat():
    n = len(E["points"])
    print(f"{len(E['fait'])} / {n} points, {len(E['echecs'] - set(E['fait']))} en échec, fini : {E['fini']}")
    print("\n".join(E["journal"][-6:]))


def terminer():
    """Fusionne les 10 anciens et les 27 nouveaux paramètres dans un seul CSV."""
    manque = [i for i in range(len(E["points"])) if i not in E["fait"]]
    if manque:
        _log(f"{len(manque)} points manquants : relancer lancer() pour les reprendre")
        return None
    if not os.path.exists(CSV_ANCIEN):
        shutil.copy2(CSV_FINAL, CSV_ANCIEN)
    anciens = {}
    with open(CSV_ANCIEN, encoding="utf-8") as fh:
        for r in csv.DictReader(fh, delimiter=";"):
            anciens[(round(float(r["lon"]), 4), round(float(r["lat"]), 4), r["annee"])] = r
    tmp = CSV_FINAL + ".tmp"
    with open(tmp, "w", newline="", encoding="utf-8") as fh:
        wr = csv.writer(fh, delimiter=";")
        wr.writerow(["id", "lon", "lat", "annee"] + ANCIENS + NOUVEAUX)
        for i, (lon, lat) in enumerate(E["points"]):
            for r in E["fait"][i]:
                a = anciens.get((round(lon, 4), round(lat, 4), str(r["date"])), {})
                wr.writerow([f"S{i:04d}", lon, lat, r["date"]] + [a.get(p, "") for p in ANCIENS]
                            + ["" if r.get(p) is None else r[p] for p in NOUVEAUX])
    os.replace(tmp, CSV_FINAL)
    E["fini"] = True
    _log(f"CSV écrit : {CSV_FINAL}")
    return CSV_FINAL
