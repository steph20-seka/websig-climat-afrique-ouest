// Atlas climatique de l'Afrique de l'Ouest : carte interactive (Leaflet) et téléchargement des cartes de zone.
// Données : data/stations.json (grille NASA POWER, valeurs annuelles), data/zones.geojson (aperçu),
// data/zones/<ISO>.geojson (contours détaillés, chargés à la demande pour les cartes).

const PAYS = {
  CIV: "Côte d'Ivoire", MLI: "Mali", BFA: "Burkina Faso", GHA: "Ghana", GIN: "Guinée", LBR: "Libéria",
  SLE: "Sierra Leone", SEN: "Sénégal", TGO: "Togo", BEN: "Bénin", NER: "Niger",
};
// Clé gratuite CARTO (carto.com/basemaps/apikey) : si elle est renseignée, le fond Positron remplace OpenStreetMap.
const CARTO_CLE = "";
// Version des données : à changer à chaque mise à jour des fichiers de data/ (ils sont gardés un jour en cache).
const VERSION_DONNEES = "2026-12-03-37p";
const etat = { param: null, periode: "moy", zones: null, stations: null, couche: null, choisie: null, detail: {} };
const logo = new Image();
logo.src = "img/logo-ccnts.png";

const fmt = (v, d) => (v == null || Number.isNaN(v) ? "–" : v.toLocaleString("fr-FR", { maximumFractionDigits: d, minimumFractionDigits: d }));
const decimales = (p) => PARAMS[p].dec ?? 1;
const unite = (p) => (PARAMS[p].legende.match(/\(([^)]+)\)/) || ["", ""])[1];

async function charger() {
  const [stations, zones] = await Promise.all([
    fetch(`data/stations.json?v=${VERSION_DONNEES}`).then((r) => r.json()),
    fetch(`data/zones.geojson?v=${VERSION_DONNEES}`).then((r) => r.json()),
  ]);
  etat.stations = stations;
  etat.zones = zones;
  stations.params = stations.params.filter((p) => PARAMS[p]);
  stations.v = {};
  stations.moy = {};
  // Stations de chaque zone : celles qui tombent dedans, sinon la plus proche.
  const n = stations.lon.length;
  for (const f of zones.features) {
    const bb = _bbox(f.geometry);
    f.bbox = bb;
    const dedans = [];
    for (let i = 0; i < n; i++) {
      const x = stations.lon[i], y = stations.lat[i];
      if (x >= bb[0] && x <= bb[2] && y >= bb[1] && y <= bb[3] && pointDansGeom(x, y, f.geometry)) dedans.push(i);
    }
    if (!dedans.length) {
      const cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2;
      let best = 0, bd = Infinity;
      for (let i = 0; i < n; i++) {
        const d = (stations.lon[i] - cx) ** 2 + ((stations.lat[i] - cy) ** 2);
        if (d < bd) { bd = d; best = i; }
      }
      dedans.push(best);
    }
    f.stations = dedans;
  }
  initInterface();
}

// Séries d'un paramètre (data/params/<code>.json), chargées au premier choix puis gardées en mémoire.
const enCours = {};
function chargerParam(p) {
  if (etat.stations.v[p]) return Promise.resolve();
  if (!enCours[p]) {
    enCours[p] = fetch(`data/params/${p}.json?v=${VERSION_DONNEES}`).then((r) => r.json()).then((series) => {
      etat.stations.v[p] = series;
      etat.stations.moy[p] = series.map((serie) => {
        const ok = serie.filter((x) => x != null);
        return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null;
      });
    });
  }
  return enCours[p];
}

function valeurStation(i, p, periode) {
  return periode === "moy" ? etat.stations.moy[p][i] : etat.stations.v[p][i][periode];
}

function valeurZone(f, p, periode) {
  const vals = f.stations.map((i) => valeurStation(i, p, periode)).filter((x) => x != null);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

function texteperiode(periode) {
  return periode === "moy" ? `Moyenne ${etat.stations.annees[0]}-${etat.stations.annees.at(-1)}` : `Année ${etat.stations.annees[periode]}`;
}

// Classes par quantiles sur l'ensemble des zones (5 au plus), bornes arrondies.
function classesCarte(valeurs, p) {
  const v = valeurs.filter((x) => x != null).sort((a, b) => a - b);
  const d = decimales(p);
  const br = [];
  for (let k = 1; k < 5; k++) {
    const b = +v[Math.floor((v.length * k) / 5)].toFixed(d);
    if (!br.length || b > br[br.length - 1]) br.push(b);
  }
  return { breaks: br, decimals: d };
}

function couleurPour(v, cl, couleurs) {
  if (v == null) return "#eeeeee";
  let c = cl.breaks.findIndex((b) => v <= b);
  if (c < 0) c = cl.breaks.length;
  return couleurs[c];
}

let carte, legende, coucheStations;

function initInterface() {
  const selP = document.getElementById("param");
  // Aucun paramètre au départ : la carte reste neutre tant que le visiteur n'a pas fait ses choix.
  const vide = new Option("Choisir un paramètre…", "");
  vide.disabled = true;
  selP.add(vide);
  // Paramètres rangés par thème.
  for (const [theme, codes] of GROUPES) {
    const g = document.createElement("optgroup");
    g.label = theme;
    for (const p of codes) if (etat.stations.params.includes(p)) g.appendChild(new Option(PARAMS[p].titre, p));
    if (g.children.length) selP.appendChild(g);
  }
  selP.value = "";
  const selA = document.getElementById("annee");
  selA.add(new Option(texteperiode("moy"), "moy"));
  etat.stations.annees.forEach((a, i) => selA.add(new Option(String(a), i)));
  selP.onchange = async () => {
    const p = selP.value;
    selP.disabled = true;
    try { await chargerParam(p); etat.param = p; } finally { selP.disabled = false; }
    rafraichir();
  };
  selA.onchange = () => { etat.periode = selA.value === "moy" ? "moy" : +selA.value; rafraichir(); };

  const dl = document.getElementById("zones");
  const index = new Map();
  for (const f of etat.zones.features) {
    const label = `${f.properties.n} (${typeFr(f.properties.t)}, ${PAYS[f.properties.iso]})`;
    index.set(label, f);
    dl.appendChild(new Option(label));
  }
  const rech = document.getElementById("recherche");
  // Recherche sans tenir compte des accents ni des majuscules (« Bouaké » trouve « Bouake »).
  const simple = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  rech.onchange = () => {
    let f = index.get(rech.value);
    if (!f) {
      const q = simple(rech.value);
      f = etat.zones.features.find((z) => simple(z.properties.n) === q)
        || etat.zones.features.find((z) => simple(z.properties.n).startsWith(q));
    }
    if (f) { choisir(f); carte.fitBounds(L.geoJSON(f).getBounds(), { maxZoom: 10 }); }
  };

  carte = L.map("carte", { preferCanvas: true }).setView([12.5, -3], 5);
  const fond = CARTO_CLE
    ? L.tileLayer(`https://basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}{r}.png?key=${CARTO_CLE}`, {
      attribution: "© contributeurs OpenStreetMap, © CARTO · Limites GADM 4.1 · Climat NASA POWER", maxZoom: 13,
    })
    // Fond OpenStreetMap sans clé, passé en gris clair pour ne pas concurrencer les couleurs des données.
    : L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '© <a href="https://www.openstreetmap.org/copyright">contributeurs OpenStreetMap</a> · Limites GADM 4.1 · Climat NASA POWER',
      maxZoom: 13, className: "fond-gris",
    });
  fond.addTo(carte);
  etat.couche = L.geoJSON(etat.zones, {
    style: () => ({ weight: 0.5, color: "#7a7a7a", fillColor: "#ffffff", fillOpacity: 0 }),
    onEachFeature: (f, layer) => {
      layer.on("click", () => choisir(f));
      layer.bindTooltip(() => (pret()
        ? `${f.properties.n} : ${fmt(valeurZone(f, etat.param, etat.periode), decimales(etat.param))} ${unite(etat.param)}`
        : f.properties.n), { sticky: true });
    },
  }).addTo(carte);
  coucheStations = L.layerGroup(etat.stations.lon.map((x, i) => L.circleMarker([etat.stations.lat[i], x], { radius: 2, color: "#800020", weight: 1, fillOpacity: 1 })));
  L.control.layers(null, { "Stations NASA POWER": coucheStations }, { collapsed: false }).addTo(carte);
  legende = L.control({ position: "bottomleft" });
  legende.onAdd = () => L.DomUtil.create("div", "legende");
  legende.addTo(carte);

  document.getElementById("btn-png").onclick = () => telecharger("png");
  document.getElementById("btn-pdf").onclick = () => telecharger("pdf");
  rafraichir();
}

// Les couleurs n'apparaissent qu'une fois la zone et le paramètre choisis (et ses données chargées).
const pret = () => Boolean(etat.param && etat.choisie && etat.stations.v[etat.param]);

function rafraichir() {
  const boutons = document.querySelectorAll(".telecharger button");
  boutons.forEach((b) => (b.disabled = !pret()));
  if (!pret()) {
    etat.couche.eachLayer((layer) => layer.setStyle({ fillOpacity: 0 }));
    legende.getContainer().style.display = "none";
    if (etat.choisie) afficherFiche(etat.choisie);
    return;
  }
  legende.getContainer().style.display = "";
  const p = etat.param, per = etat.periode;
  const vals = etat.zones.features.map((f) => valeurZone(f, p, per));
  const cl = classesCarte(vals, p);
  const couleurs = couleursClasses(PALETTES[PARAMS[p].palette], cl.breaks.length + 1);
  etat.couche.eachLayer((layer) => layer.setStyle({ fillColor: couleurPour(valeurZone(layer.feature, p, per), cl, couleurs), fillOpacity: 0.85 }));
  const labels = libellesClasses(cl.breaks, cl.decimals);
  legende.getContainer().innerHTML = `<b>${PARAMS[p].legende}<br>${texteperiode(per)}</b>`
    + labels.map((l, i) => `<div><i style="background:${couleurs[i]}"></i>${l}</div>`).join("");
  if (etat.choisie) afficherFiche(etat.choisie);
}

function choisir(f) {
  etat.choisie = f;
  etat.couche.eachLayer((layer) => {
    const sel = layer.feature === f;
    layer.setStyle({ weight: sel ? 2.5 : 0.5, color: sel ? "#000" : "#7a7a7a" });
    if (sel) layer.bringToFront();
  });
  rafraichir();
}

function afficherFiche(f) {
  document.getElementById("accueil").hidden = true;
  document.getElementById("fiche").hidden = false;
  document.getElementById("f-nom").textContent = f.properties.n;
  document.getElementById("f-lieu").textContent = `${typeFr(f.properties.t)} · ${f.properties.r ? f.properties.r + " · " : ""}${PAYS[f.properties.iso]}`;
  if (!etat.param) {
    document.getElementById("f-valeur").textContent = "";
    document.getElementById("f-moyenne").textContent = "Choisissez maintenant un paramètre en haut de la page.";
    document.getElementById("f-graphique").innerHTML = "";
    document.getElementById("f-etat").textContent = "";
    return;
  }
  const p = etat.param, d = decimales(p), u = unite(p);
  document.getElementById("f-valeur").textContent = `${fmt(valeurZone(f, p, etat.periode), d)} ${u}`;
  document.getElementById("f-moyenne").textContent = `${PARAMS[p].titre}, ${texteperiode(etat.periode).toLowerCase()}`
    + (etat.periode === "moy" ? "" : ` (moyenne de la période : ${fmt(valeurZone(f, p, "moy"), d)} ${u})`);
  document.getElementById("f-etat").textContent = "";
  graphique(f);
}

function graphique(f) {
  const p = etat.param, ans = etat.stations.annees;
  const serie = ans.map((_, i) => valeurZone(f, p, i));
  const ok = serie.filter((x) => x != null);
  const svg = document.getElementById("f-graphique");
  if (!ok.length) { svg.innerHTML = ""; return; }
  let lo = Math.min(...ok), hi = Math.max(...ok);
  if (hi === lo) { hi += 1; lo -= 1; }
  const X = (i) => 34 + (i / (ans.length - 1)) * 256, Y = (v) => 110 - ((v - lo) / (hi - lo)) * 90;
  const pts = serie.map((v, i) => (v == null ? null : `${X(i)},${Y(v)}`)).filter(Boolean).join(" ");
  const d = decimales(p);
  const sel = etat.periode === "moy" ? "" : `<circle cx="${X(etat.periode)}" cy="${Y(serie[etat.periode])}" r="3.5" fill="#e8762c"/>`;
  svg.innerHTML = `
    <line x1="34" y1="110" x2="290" y2="110" stroke="#bbb"/><line x1="34" y1="20" x2="34" y2="110" stroke="#bbb"/>
    <text x="30" y="24" font-size="9" text-anchor="end" fill="#666">${fmt(hi, d)}</text>
    <text x="30" y="113" font-size="9" text-anchor="end" fill="#666">${fmt(lo, d)}</text>
    <text x="34" y="124" font-size="9" fill="#666">${ans[0]}</text>
    <text x="290" y="124" font-size="9" text-anchor="end" fill="#666">${ans.at(-1)}</text>
    <polyline points="${pts}" fill="none" stroke="#1f6b2c" stroke-width="1.8"/>${sel}`;
}

async function zonesDetaillees(iso) {
  if (!etat.detail[iso]) etat.detail[iso] = fetch(`data/zones/${iso}.geojson?v=${VERSION_DONNEES}`).then((r) => r.json());
  return etat.detail[iso];
}

async function telecharger(format) {
  const f = etat.choisie;
  if (!pret()) return;
  const boutons = document.querySelectorAll(".telecharger button");
  const msg = document.getElementById("f-etat");
  boutons.forEach((b) => (b.disabled = true));
  msg.textContent = "Préparation de la carte…";
  try {
    // Contour détaillé de la zone et voisines détaillées (y compris dans les pays voisins).
    const bb = f.bbox, w = bb[2] - bb[0], h = bb[3] - bb[1], m = Math.max(w, h) * 0.8;
    const proches = etat.zones.features.filter((g) => g.bbox[0] < bb[2] + m && g.bbox[2] > bb[0] - m && g.bbox[1] < bb[3] + m && g.bbox[3] > bb[1] - m);
    const isos = [...new Set(proches.map((g) => g.properties.iso))];
    const details = {};
    for (const iso of isos) for (const g of (await zonesDetaillees(iso)).features) details[g.properties.id] = g;
    const zone = details[f.properties.id] || f;
    const voisines = proches.filter((g) => g.properties.id !== f.properties.id).map((g) => details[g.properties.id] || g);
    const p = etat.param, per = etat.periode;
    const stations = etat.stations.lon.map((x, i) => ({ lon: x, lat: etat.stations.lat[i], v: valeurStation(i, p, per) }));
    await new Promise((r) => setTimeout(r, 30));
    const res = dessinerCarte({ zone, voisines, stations, param: p, periode: texteperiode(per), logo });
    const nom = `${res.titre} - ${texteperiode(per)}`.replace(/[\\/:*?"<>|']/g, " ").replace(/\s+/g, " ").trim();
    exporterCarte(res, format, nom);
    msg.textContent = `Carte prête : échelle 1 / ${res.echelle.toLocaleString("fr-FR")}.`;
  } catch (e) {
    console.error(e);
    msg.textContent = `La carte n'a pas pu être produite : ${e.message}`;
  } finally {
    boutons.forEach((b) => (b.disabled = !pret()));
  }
}

charger().catch((e) => {
  document.getElementById("accueil").innerHTML = `<p>Les données n'ont pas pu être chargées (${e.message}).</p>`;
});
