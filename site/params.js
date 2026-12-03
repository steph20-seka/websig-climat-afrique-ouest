// Paramètres NASA POWER du web SIG : libellés, unités et couleurs (pâles, par thème).
// Valeurs annuelles 2001-2024 ; pluie et évaporation en cumul annuel (mm/an).
const PALETTES = {
  eau: ["#f0f7fc", "#d4e8f5", "#a9d0ea", "#7cb5dc", "#4f97c8"],
  chaud: ["#fff5d6", "#fde2a7", "#fcc27a", "#f79a5b", "#e8684a"],
  soleil: ["#fffbe0", "#fff0b0", "#fedf86", "#fdc45e", "#f6a33f"],
  vent: ["#f5f2fa", "#e0d9ee", "#c4b8de", "#a395c9", "#8070b3"],
};

const PARAMS = {
  PRECTOTCORR: { titre: "Précipitations", legende: "Précipitations (mm/an)", palette: "eau", nature: "cumul" },
  T2M: { titre: "Température moyenne à 2 m", legende: "Température moyenne à 2 m (°C)", palette: "chaud" },
  T2M_MAX: { titre: "Température maximale à 2 m", legende: "Température maximale à 2 m (°C), extrême de l'année", palette: "chaud" },
  T2M_MIN: { titre: "Température minimale à 2 m", legende: "Température minimale à 2 m (°C), extrême de l'année", palette: "chaud" },
  T2M_RANGE: { titre: "Amplitude thermique à 2 m", legende: "Amplitude thermique à 2 m (°C)", palette: "chaud" },
  RH2M: { titre: "Humidité relative à 2 m", legende: "Humidité relative à 2 m (%)", palette: "eau" },
  GWETROOT: { titre: "Humidité du sol de la zone racinaire", legende: "Humidité du sol de 0 à 100 cm", palette: "eau" },
  EVLAND: { titre: "Évaporation des terres", legende: "Évaporation des terres (mm/an)", palette: "eau", nature: "cumul" },
  WS2M: { titre: "Vitesse du vent à 2 m", legende: "Vitesse du vent à 2 m (m/s)", palette: "vent" },
  ALLSKY_SFC_SW_DWN: { titre: "Rayonnement solaire", legende: "Rayonnement solaire (MJ/m²/jour)", palette: "soleil" },
};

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
