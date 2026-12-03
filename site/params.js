// Paramètres NASA POWER du web SIG : libellés, unités et couleurs (pâles, par thème).
// Valeurs annuelles 2001-2024 ; pluie et évaporation en cumul annuel (mm/an).
const PALETTES = {
  eau: ["#f0f7fc", "#d4e8f5", "#a9d0ea", "#7cb5dc", "#4f97c8"],
  chaud: ["#fff5d6", "#fde2a7", "#fcc27a", "#f79a5b", "#e8684a"],
  soleil: ["#fffbe0", "#fff0b0", "#fedf86", "#fdc45e", "#f6a33f"],
  vent: ["#f5f2fa", "#e0d9ee", "#c4b8de", "#a395c9", "#8070b3"],
  sol: ["#faf5ee", "#efe2cf", "#dcc5a3", "#c4a37a", "#a67f55"],
};

// dec : nombre de décimales affichées. nature « cumul » : total annuel (mm/an) ; sinon moyenne annuelle.
const PARAMS = {
  // Eau et sol
  PRECTOTCORR: { titre: "Précipitations", legende: "Précipitations (mm/an)", palette: "eau", nature: "cumul", dec: 0 },
  EVLAND: { titre: "Évaporation des terres", legende: "Évaporation des terres (mm/an)", palette: "eau", nature: "cumul", dec: 0 },
  EVPTRNS: { titre: "Flux d'énergie d'évapotranspiration", legende: "Flux d'énergie d'évapotranspiration (MJ/m²/jour)", palette: "eau", dec: 1 },
  PW: { titre: "Eau précipitable", legende: "Eau précipitable (cm)", palette: "eau", dec: 2 },
  GWETTOP: { titre: "Humidité du sol en surface", legende: "Humidité du sol de 0 à 5 cm (0 à 1)", palette: "eau", dec: 2 },
  GWETROOT: { titre: "Humidité du sol de la zone racinaire", legende: "Humidité du sol de 0 à 100 cm (0 à 1)", palette: "eau", dec: 2 },
  GWETPROF: { titre: "Humidité du profil de sol", legende: "Humidité du profil de sol (0 à 1)", palette: "eau", dec: 2 },
  // Température de l'air
  T2M: { titre: "Température moyenne à 2 m", legende: "Température moyenne à 2 m (°C)", palette: "chaud" },
  T2M_MAX: { titre: "Température maximale à 2 m", legende: "Température maximale à 2 m (°C), extrême de l'année", palette: "chaud" },
  T2M_MIN: { titre: "Température minimale à 2 m", legende: "Température minimale à 2 m (°C), extrême de l'année", palette: "chaud" },
  T2M_RANGE: { titre: "Amplitude thermique à 2 m", legende: "Amplitude thermique à 2 m (°C)", palette: "chaud" },
  T2MDEW: { titre: "Point de rosée à 2 m", legende: "Point de rosée à 2 m (°C)", palette: "chaud" },
  T2MWET: { titre: "Température du thermomètre mouillé à 2 m", legende: "Température du thermomètre mouillé à 2 m (°C)", palette: "chaud" },
  // Température de la surface et du sol
  TS: { titre: "Température de surface du sol", legende: "Température de surface du sol (°C)", palette: "chaud" },
  TS_MAX: { titre: "Température maximale de surface", legende: "Température maximale de surface (°C), extrême de l'année", palette: "chaud" },
  TS_MIN: { titre: "Température minimale de surface", legende: "Température minimale de surface (°C), extrême de l'année", palette: "chaud" },
  TSURF: { titre: "Température de la couche de surface", legende: "Température de la couche de surface (°C)", palette: "chaud" },
  TSOIL1: { titre: "Température du sol, couche 1", legende: "Température du sol, couche 1 la plus proche de la surface (°C)", palette: "chaud" },
  TSOIL2: { titre: "Température du sol, couche 2", legende: "Température du sol, couche 2 (°C)", palette: "chaud" },
  TSOIL3: { titre: "Température du sol, couche 3", legende: "Température du sol, couche 3 (°C)", palette: "chaud" },
  TSOIL4: { titre: "Température du sol, couche 4", legende: "Température du sol, couche 4 (°C)", palette: "chaud" },
  TSOIL5: { titre: "Température du sol, couche 5", legende: "Température du sol, couche 5 (°C)", palette: "chaud" },
  TSOIL6: { titre: "Température du sol, couche 6", legende: "Température du sol, couche 6 la plus profonde (°C)", palette: "chaud" },
  // Humidité de l'air et pression
  RH2M: { titre: "Humidité relative à 2 m", legende: "Humidité relative à 2 m (%)", palette: "eau" },
  QV2M: { titre: "Humidité spécifique à 2 m", legende: "Humidité spécifique à 2 m (g/kg)", palette: "eau", dec: 2 },
  PS: { titre: "Pression de surface", legende: "Pression de surface (kPa)", palette: "vent", dec: 2 },
  // Vent
  WS2M: { titre: "Vitesse du vent à 2 m", legende: "Vitesse du vent à 2 m (m/s)", palette: "vent" },
  WS2M_MAX: { titre: "Vent maximal à 2 m", legende: "Vent maximal à 2 m (m/s), extrême de l'année", palette: "vent" },
  WS2M_MIN: { titre: "Vent minimal à 2 m", legende: "Vent minimal à 2 m (m/s), extrême de l'année", palette: "vent", dec: 2 },
  WS2M_RANGE: { titre: "Amplitude du vent à 2 m", legende: "Amplitude du vent à 2 m (m/s)", palette: "vent" },
  WS10M: { titre: "Vitesse du vent à 10 m", legende: "Vitesse du vent à 10 m (m/s)", palette: "vent" },
  WS10M_MAX: { titre: "Vent maximal à 10 m", legende: "Vent maximal à 10 m (m/s), extrême de l'année", palette: "vent" },
  WS10M_MIN: { titre: "Vent minimal à 10 m", legende: "Vent minimal à 10 m (m/s), extrême de l'année", palette: "vent", dec: 2 },
  // Rayonnement
  ALLSKY_SFC_SW_DWN: { titre: "Rayonnement solaire", legende: "Rayonnement solaire (MJ/m²/jour)", palette: "soleil" },
  ALLSKY_SFC_LW_DWN: { titre: "Rayonnement infrarouge reçu", legende: "Rayonnement infrarouge reçu (MJ/m²/jour)", palette: "soleil" },
  ALLSKY_SFC_SW_UP: { titre: "Rayonnement solaire réfléchi", legende: "Rayonnement solaire réfléchi (MJ/m²/jour)", palette: "soleil" },
  ALLSKY_SRF_ALB: { titre: "Albédo de surface", legende: "Albédo de surface (0 à 1)", palette: "sol", dec: 2 },
};

// Ordre et thèmes de la liste des paramètres.
const GROUPES = [
  ["Eau et sol", ["PRECTOTCORR", "EVLAND", "EVPTRNS", "PW", "GWETTOP", "GWETROOT", "GWETPROF"]],
  ["Température de l'air", ["T2M", "T2M_MAX", "T2M_MIN", "T2M_RANGE", "T2MDEW", "T2MWET"]],
  ["Température de la surface et du sol", ["TS", "TS_MAX", "TS_MIN", "TSURF", "TSOIL1", "TSOIL2", "TSOIL3", "TSOIL4", "TSOIL5", "TSOIL6"]],
  ["Humidité de l'air et pression", ["RH2M", "QV2M", "PS"]],
  ["Vent", ["WS2M", "WS2M_MAX", "WS2M_MIN", "WS2M_RANGE", "WS10M", "WS10M_MAX", "WS10M_MIN"]],
  ["Rayonnement", ["ALLSKY_SFC_SW_DWN", "ALLSKY_SFC_LW_DWN", "ALLSKY_SFC_SW_UP", "ALLSKY_SRF_ALB"]],
];

// Article et pluriel selon le type de division administrative (GADM).
const TYPES = {
  "arrondissement": ["de l'arrondissement", "arrondissements voisins"],
  "sous-préfecture": ["de la sous-préfecture", "sous-préfectures voisines"],
  "sous-prefecture": ["de la sous-préfecture", "sous-préfectures voisines"],
  "sub-prefecture": ["de la sous-préfecture", "sous-préfectures voisines"],
  "arrondissment": ["de l'arrondissement", "arrondissements voisins"],
  "municipality": ["du district", "districts voisins"],
  "metropolis": ["du district", "districts voisins"],
  "commune": ["de la commune", "communes voisines"],
  "commune rurale": ["de la commune", "communes voisines"],
  "commune urbaine": ["de la commune", "communes voisines"],
  "département": ["du département", "départements voisins"],
  "departement": ["du département", "départements voisins"],
  "district": ["du district", "districts voisins"],
  "municipal": ["du district", "districts voisins"],
  "metropolitan": ["du district", "districts voisins"],
  "chiefdom": ["de la chefferie", "chefferies voisines"],
  "canton": ["du canton", "cantons voisins"],
  "préfecture": ["de la préfecture", "préfectures voisines"],
  "prefecture": ["de la préfecture", "préfectures voisines"],
  "région": ["de la région", "régions voisines"],
  "region": ["de la région", "régions voisines"],
};

// Nom français du type, pour l'affichage.
const TYPES_FR = {
  "sub-prefecture": "Sous-préfecture", "arrondissment": "Arrondissement", "chiefdom": "Chefferie",
  "municipality": "District", "metropolis": "District", "municipal": "District", "metropolitan": "District",
  "na": "Commune", "": "Zone",
};

function typeFr(type) {
  return TYPES_FR[(type || "").toLowerCase().trim()] || type;
}

function typeInfo(type) {
  const t = (type || "").toLowerCase().trim();
  if (t === "na") return TYPES.commune;                // Bénin : communes sans type dans GADM
  return TYPES[t] || ["de la zone", "zones voisines"];
}

function deNom(nom) {
  // « de Doura », « d'Ansongo », mais « de Ouinerden » (Ou se prononce comme une consonne).
  return /^[AEIOUÉÈÂ]/i.test(nom) && !/^Ou/i.test(nom) ? `d'${nom}` : `de ${nom}`;
}

function nomComplet(zone) {
  return `${typeInfo(zone.t)[0]} ${deNom(zone.n)}`;
}
