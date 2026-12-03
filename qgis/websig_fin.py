# -*- coding: utf-8 -*-
"""
Web SIG climat Afrique de l'Ouest : fichiers de données du site et projet QGIS.
Bibliothèques : PyQGIS 3.34+, json, processing ; module websig_prep (téléchargements déjà faits).
"""
import json
import os
import sys

import processing
from qgis.core import (QgsClassificationQuantile, QgsGraduatedSymbolRenderer, QgsMarkerSymbol, QgsProject,
                       QgsRendererRange, QgsSingleSymbolRenderer, QgsFillSymbol, QgsVectorLayer, QgsStyle)
from qgis.PyQt.QtGui import QColor

W = sys.modules["websig_prep"]
P = W.P
ANNEES = list(range(2001, 2025))


def stations_json():
    """site/data/stations.json : une série de 24 années par station et par paramètre."""
    idx = sorted(W.ETAT["done"])
    out = {"annees": ANNEES, "params": W.PARAMS, "lon": [], "lat": [], "v": {p: [] for p in W.PARAMS}}
    for i in idx:
        lon, lat = W.ETAT["cells"][i]
        rows = {int(r["date"]): r for r in W.ETAT["done"][i]}
        out["lon"].append(lon)
        out["lat"].append(lat)
        for p in W.PARAMS:
            out["v"][p].append([None if rows.get(a, {}).get(p) is None else round(rows[a][p], 2) for a in ANNEES])
    path = os.path.join(P, "site", "data", "stations.json")
    json.dump(out, open(path, "w", encoding="utf-8"), separators=(",", ":"))
    return path, len(idx)


def projet_qgis():
    """qgis/websig_climat.qgz : zones, stations (moyennes 2001-2024), pluie moyenne en aplats."""
    csv_path = os.path.join(P, "donnees", "NASA_POWER_annuel_20010101_20241231.csv")
    st = json.load(open(os.path.join(P, "site", "data", "stations.json"), encoding="utf-8"))
    gpkg = os.path.join(P, "qgis", "stations_moyennes.gpkg")
    fields = "".join(f"&field={p.lower()}_moy:double" for p in st["params"])
    mem = QgsVectorLayer("Point?crs=EPSG:4326&field=id:string" + fields, "stations", "memory")
    from qgis.core import QgsFeature, QgsGeometry, QgsPointXY
    feats = []
    for i, (lon, lat) in enumerate(zip(st["lon"], st["lat"])):
        f = QgsFeature(mem.fields())
        vals = []
        for p in st["params"]:
            s = [x for x in st["v"][p][i] if x is not None]
            vals.append(round(sum(s) / len(s), 2) if s else None)
        f.setAttributes([f"S{i:04d}"] + vals)
        f.setGeometry(QgsGeometry.fromPointXY(QgsPointXY(lon, lat)))
        feats.append(f)
    mem.dataProvider().addFeatures(feats)
    processing.run("native:savefeatures", {"INPUT": mem, "OUTPUT": gpkg})
    zones_path = os.path.join(P, "site", "data", "zones.geojson")
    proj = QgsProject()
    zones = QgsVectorLayer(zones_path, "Zones (GADM 4.1)", "ogr")
    zones.setRenderer(QgsSingleSymbolRenderer(QgsFillSymbol.createSimple(
        {"color": "255,255,255,0", "outline_color": "120,120,120", "outline_width": "0.2"})))
    stations = QgsVectorLayer(gpkg, "Stations NASA POWER (moyennes 2001-2024)", "ogr")
    ramp = QgsStyle.defaultStyle().colorRamp("Blues")
    r = QgsGraduatedSymbolRenderer("prectotcorr_moy")
    r.setClassificationMethod(QgsClassificationQuantile())
    r.setSourceSymbol(QgsMarkerSymbol.createSimple({"name": "circle", "size": "2.2", "outline_style": "no"}))
    r.updateClasses(stations, 5)
    r.updateColorRamp(ramp)
    stations.setRenderer(r)
    tableau = QgsVectorLayer(f"file:///{csv_path.replace(os.sep, '/')}?type=csv&delimiter=;&xField=lon&yField=lat&crs=EPSG:4326",
                             "Données annuelles 2001-2024 (CSV)", "delimitedtext")
    for lyr in (stations, zones, tableau):
        proj.addMapLayer(lyr)
    proj.layerTreeRoot().findLayer(tableau.id()).setItemVisibilityChecked(False)
    out = os.path.join(P, "qgis", "websig_climat.qgz")
    proj.write(out)
    return out
