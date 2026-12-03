# -*- coding: utf-8 -*-
"""
Web SIG climat Afrique de l'Ouest : préparation des données dans QGIS.

Téléchargements en arrière-plan (QGIS reste utilisable) :
  - limites GADM 4.1 des 11 pays (niveau 0 et niveau des zones d'étude) ;
  - NASA POWER, pas annuel 2001-2024, sur toute la grille, avec le moteur du plugin NP Downloader
    (Telechargeur), par lots ; un seul CSV pour toute la période.
Bibliothèques : PyQGIS 3.34+, urllib, zipfile, threading, np_downloader.
"""
import csv
import json
import os
import threading
import urllib.request
import zipfile

from qgis.PyQt.QtCore import QTimer

from np_downloader import power_core as core
from np_downloader.dialog import Telechargeur

P = r"P:\Projets SIG\websig-climat-afrique-ouest"
GADM_DIR = os.path.join(P, "donnees", "gadm")
PAYS = {"CIV": 4, "MLI": 3, "BFA": 3, "GHA": 2, "GIN": 3, "LBR": 2, "SLE": 3, "SEN": 3, "TGO": 3, "BEN": 2, "NER": 3}
PARAMS = ["PRECTOTCORR", "T2M", "T2M_MAX", "T2M_MIN", "RH2M", "WS2M", "ALLSKY_SFC_SW_DWN", "GWETROOT", "EVLAND",
          "T2M_RANGE"]
DEBUT, FIN = "20010101", "20241231"
LOT = 150

ETAT = {"gadm": {}, "gadm_fini": False, "journal": [], "lots": [], "lot": 0, "done": {}, "worker": None,
        "fini": False, "stop": False, "echecs": []}


def journal(t):
    ETAT["journal"].append(t)
    del ETAT["journal"][:-80]


def _get(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return path
    tmp = path + ".part"
    req = urllib.request.Request(url, headers={"User-Agent": "websig-climat"})
    with urllib.request.urlopen(req, timeout=300) as r, open(tmp, "wb") as f:
        while True:
            block = r.read(1 << 16)
            if not block:
                break
            f.write(block)
    os.replace(tmp, path)
    return path


def _gadm_job(niveaux):
    os.makedirs(GADM_DIR, exist_ok=True)
    for code, lvl in niveaux:
        for level in range(lvl, -1, -1):          # repli sur le niveau supérieur si le fichier n'existe pas
            name = f"gadm41_{code}_{level}.json"
            target = os.path.join(GADM_DIR, name)
            if os.path.exists(target):
                ETAT["gadm"][(code, lvl)] = (level, target)
                break
            try:
                z = _get(f"https://geodata.ucdavis.edu/gadm/gadm4.1/json/{name}.zip", target + ".zip")
                with zipfile.ZipFile(z) as zf:
                    zf.extract(name, GADM_DIR)
                os.remove(z)
                ETAT["gadm"][(code, lvl)] = (level, target)
                journal(f"GADM {code} niveau {level} reçu")
                break
            except Exception as exc:
                journal(f"GADM {code} niveau {level} : {exc}")
    ETAT["gadm_fini"] = True


def lancer_gadm(niveaux):
    ETAT["gadm_fini"] = False
    threading.Thread(target=_gadm_job, args=(niveaux,), daemon=True).start()


# ---------------------------------------------------------------------- NASA POWER par lots
def lancer_nasa(cells):
    ETAT["cells"] = cells
    ETAT["lots"] = [cells[i:i + LOT] for i in range(0, len(cells), LOT)]
    ETAT["lot"] = 0
    ETAT["done"] = {}
    _lot()


def _lot():
    k = ETAT["lot"]
    if ETAT["stop"] or k >= len(ETAT["lots"]):
        ETAT["fini"] = k >= len(ETAT["lots"])
        journal("NASA terminé" if ETAT["fini"] else "NASA arrêté")
        if ETAT["fini"]:
            ecrire_csv()
        return
    cells = ETAT["lots"][k]
    w = Telechargeur("nasa", cells, {}, PARAMS, DEBUT, FIN, "annuel")
    w.message.connect(journal)
    w.finished.connect(_lot_fini)
    ETAT["worker"] = w
    journal(f"Lot {k + 1}/{len(ETAT['lots'])} : {len(cells)} stations")
    w.start()


def _lot_fini():
    w, k = ETAT["worker"], ETAT["lot"]
    base = k * LOT
    if w.erreur_fatale:
        journal(f"Lot {k + 1} : erreur {w.erreur_fatale}, nouvel essai dans 60 s")
        QTimer.singleShot(60000, _lot)
        return
    for i, data in w.done.items():
        ETAT["done"][base + i - 1] = data[0]
    for i in w.echecs:
        ETAT["echecs"].append(base + i - 1)
    ETAT["lot"] = k + 1
    QTimer.singleShot(2000, _lot)


def reprendre_echecs():
    """Relance les stations en échec, une fois."""
    idx = [i for i in ETAT["echecs"] if i not in ETAT["done"]]
    ETAT["echecs"] = []
    if not idx:
        return
    cells = [ETAT["cells"][i] for i in idx]
    w = Telechargeur("nasa", cells, {}, PARAMS, DEBUT, FIN, "annuel")

    def fin():
        for j, data in w.done.items():
            ETAT["done"][idx[j - 1]] = data[0]
        ecrire_csv()
        journal(f"Reprise : {len(w.done)} / {len(idx)}")
    w.message.connect(journal)
    w.finished.connect(fin)
    ETAT["worker"] = w
    w.start()


def ecrire_csv():
    """Un seul CSV pour toute la période et toute la zone (séparateur point-virgule, point décimal)."""
    path = os.path.join(P, "donnees", "NASA_POWER_annuel_20010101_20241231.csv")
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(["id", "lon", "lat", "annee"] + PARAMS)
        for i in sorted(ETAT["done"]):
            lon, lat = ETAT["cells"][i]
            for r in ETAT["done"][i]:
                w.writerow([f"S{i:04d}", lon, lat, r["date"]] + ["" if r[p] is None else r[p] for p in PARAMS])
    journal(f"CSV écrit : {path}")
    return path
