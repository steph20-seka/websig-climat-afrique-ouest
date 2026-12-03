// Carte d'une zone au modèle de mise en page CCNTS (copie de la carte ECAU « Topographie et relief »).
// Page de 415 x 265 mm dessinée sur un canevas, puis exportée en PNG ou en PDF.
// Projection UTM de la zone (proj4), interpolation IDW (puissance 2) découpée sur le contour.
// Bibliothèques : proj4js 2.x, jsPDF 2.x (chargées dans index.html).

const PAGE = { w: 415, h: 265 };
const CADRE_CARTE = { x: 10.2142, y: 13.5534, w: 305.9, h: 241.497 };
const PT = 0.3528;                     // 1 point typographique en mm
const POLICE = "Arial, Helvetica, sans-serif";

function _utm(lon) {
  const zone = Math.floor((lon + 180) / 6) + 1;
  return `+proj=utm +zone=${zone} +datum=WGS84 +units=m +no_defs`;
}

function _rings(geom) {
  if (!geom) return [];
  if (geom.type === "Polygon") return [geom.coordinates];
  if (geom.type === "MultiPolygon") return geom.coordinates;
  return [];
}

function _bbox(geom) {
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const poly of _rings(geom)) for (const [x, y] of poly[0]) {
    b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
  }
  return b;
}

function _pointInRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function pointDansGeom(x, y, geom) {
  for (const poly of _rings(geom)) {
    if (_pointInRing(x, y, poly[0]) && !poly.slice(1).some((h) => _pointInRing(x, y, h))) return true;
  }
  return false;
}

function _fr(v, d) {
  return v.toFixed(d).replace(".", ",");
}

// 5 classes d'égale amplitude, bornes arrondies (même règle que les cartes QGIS).
function classesEgales(lo, hi) {
  const step = (hi - lo) / 5;
  if (!(step > 0)) return { breaks: [], decimals: 2 };
  let d = Math.max(0, -Math.floor(Math.log10(step)));
  const make = (dd) => {
    const out = [];
    for (let k = 1; k < 5; k++) {
      const b = +((lo + k * step).toFixed(dd));
      if ((!out.length || b > out[out.length - 1]) && b > lo && b < hi) out.push(b);
    }
    return out;
  };
  let breaks = make(d);
  if (!breaks.length) { d += 1; breaks = make(d); }
  return { breaks, decimals: d };
}

function libellesClasses(breaks, d) {
  const out = [`Moins de ${_fr(breaks[0], d)}`];
  for (let i = 0; i < breaks.length - 1; i++) out.push(`${_fr(breaks[i], d)} à ${_fr(breaks[i + 1], d)}`);
  out.push(`Plus de ${_fr(breaks[breaks.length - 1], d)}`);
  return out;
}

function couleursClasses(palette, n) {
  if (n === 1) return [palette[1]];
  return Array.from({ length: n }, (_, i) => palette[Math.round((i * 4) / (n - 1))]);
}

// Intervalle des graduations : 3 coordonnées par côté, pas trop près des coins ; à défaut 4, puis 2.
function _intervalle(lo, hi) {
  const marge = (hi - lo) * 0.06;
  const essais = [20, 30, 15, 10, 5, 40, 60, 2, 3, 1, 45, 90, 120];
  const compte = (m) => {
    const s = m / 60;
    let n = 0;
    for (let k = Math.ceil(lo / s); k <= Math.floor(hi / s); k++) if (k * s >= lo + marge && k * s <= hi - marge) n++;
    return n;
  };
  for (const voulu of [3, 4, 2]) {
    const m = essais.find((x) => compte(x) === voulu);
    if (m) return m / 60;
  }
  return 1 / 3;
}

function _dm(v, axe) {
  const hem = axe === "x" ? (v < 0 ? "W" : "E") : (v < 0 ? "S" : "N");
  let a = Math.abs(v), deg = Math.floor(a + 1e-9), min = Math.round((a - deg) * 60);
  if (min === 60) { deg += 1; min = 0; }
  return `${deg}°${min}'${hem}`;
}

function _wrap(ctx, text, maxW) {
  const lines = [];
  for (const part of text.split("\n")) {
    let line = "";
    for (const w of part.split(" ")) {
      const t = line ? `${line} ${w}` : w;
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    }
    lines.push(line);
  }
  return lines;
}

/**
 * Dessine la carte. options :
 *  zone {properties, geometry}, voisines [features], stations [{lon, lat, v}],
 *  param (clé de PARAMS), periode (texte), logo (Image), echelle px/mm (8 par défaut ~ 200 dpi).
 */
function dessinerCarte(o) {
  const k = o.echelle || 8;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(PAGE.w * k);
  canvas.height = Math.round(PAGE.h * k);
  const ctx = canvas.getContext("2d");
  const mm = (v) => v * k;
  const font = (pt, style = "") => `${style} ${pt * PT * k}px ${POLICE}`.trim();
  const meta = PARAMS[o.param];
  const z = o.zone.properties;

  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // ---------------------------------------------------------------- projection et emprise
  const bb = _bbox(o.zone.geometry);
  const utm = _utm((bb[0] + bb[2]) / 2);
  const proj = proj4("EPSG:4326", utm);
  const P = (lon, lat) => proj.forward([lon, lat]);
  let xs = [], ys = [];
  for (const poly of _rings(o.zone.geometry)) for (const [lon, lat] of poly[0]) {
    const [x, y] = P(lon, lat); xs.push(x); ys.push(y);
  }
  let [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const g = Math.max(x1 - x0, y1 - y0) * 0.01;
  x0 -= g; x1 += g; y0 -= g; y1 += g;
  const F = CADRE_CARTE;
  let echelle = Math.max((x1 - x0) / (F.w / 1000), (y1 - y0) / (F.h / 1000));
  echelle = Math.ceil(echelle / 5000) * 5000;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const demiW = (F.w / 1000) * echelle / 2, demiH = (F.h / 1000) * echelle / 2;
  const E = { x0: cx - demiW, x1: cx + demiW, y0: cy - demiH, y1: cy + demiH };
  const toPx = (x, y) => [mm(F.x) + ((x - E.x0) / (E.x1 - E.x0)) * mm(F.w), mm(F.y) + ((E.y1 - y) / (E.y1 - E.y0)) * mm(F.h)];
  const geoPx = (lon, lat) => toPx(...P(lon, lat));

  const tracer = (geom) => {
    ctx.beginPath();
    for (const poly of _rings(geom)) for (const ring of poly) {
      ring.forEach(([lon, lat], i) => { const [px, py] = geoPx(lon, lat); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
      ctx.closePath();
    }
  };

  ctx.save();
  ctx.beginPath();
  ctx.rect(mm(F.x), mm(F.y), mm(F.w), mm(F.h));
  ctx.clip();

  // ---------------------------------------------------------------- IDW découpé sur la zone
  const marge = 0.6;
  const pts = o.stations.filter((s) => s.v != null && s.lon >= bb[0] - marge && s.lon <= bb[2] + marge
    && s.lat >= bb[1] - marge && s.lat <= bb[3] + marge).map((s) => { const [x, y] = P(s.lon, s.lat); return { x, y, v: s.v }; });
  const cell = 0.6;                                   // taille d'un pixel de calcul, en mm
  const nx = Math.ceil(F.w / cell), ny = Math.ceil(F.h / cell);
  const grid = new Float64Array(nx * ny).fill(NaN);
  let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < ny; j++) {
    const y = E.y1 - ((j + 0.5) / ny) * (E.y1 - E.y0);
    for (let i = 0; i < nx; i++) {
      const x = E.x0 + ((i + 0.5) / nx) * (E.x1 - E.x0);
      const [lon, lat] = proj.inverse([x, y]);
      if (lon < bb[0] || lon > bb[2] || lat < bb[1] || lat > bb[3] || !pointDansGeom(lon, lat, o.zone.geometry)) continue;
      let num = 0, den = 0, exact = null;
      for (const p of pts) {
        const d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (d2 < 1) { exact = p.v; break; }
        num += p.v / d2; den += 1 / d2;
      }
      const v = exact != null ? exact : num / den;
      grid[j * nx + i] = v;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  const palette = PALETTES[meta.palette];
  const { breaks, decimals } = classesEgales(lo, hi);
  const couleurs = couleursClasses(palette, breaks.length + 1);
  const off = document.createElement("canvas");
  off.width = nx; off.height = ny;
  const octx = off.getContext("2d");
  const img = octx.createImageData(nx, ny);
  const rgb = couleurs.map((c) => [1, 3, 5].map((p) => parseInt(c.substr(p, 2), 16)));
  for (let q = 0; q < nx * ny; q++) {
    const v = grid[q];
    if (Number.isNaN(v)) continue;
    let c = breaks.findIndex((b) => v <= b);
    if (c < 0) c = breaks.length;
    const [r, gg, b] = rgb[c];
    img.data.set([r, gg, b, 255], q * 4);
  }
  octx.putImageData(img, 0, 0);
  ctx.save();
  tracer(o.zone.geometry);
  ctx.clip("evenodd");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(off, mm(F.x), mm(F.y), mm(F.w), mm(F.h));
  ctx.restore();

  // ---------------------------------------------------------------- voisines, limite, stations
  const tInfo = typeInfo(z.t);
  ctx.setLineDash([mm(1.2), mm(0.8)]);
  ctx.strokeStyle = "#6e6e6e";
  ctx.lineWidth = mm(0.35);
  for (const v of o.voisines) { tracer(v.geometry); ctx.stroke(); }
  ctx.setLineDash([]);
  ctx.strokeStyle = "#000";
  ctx.lineWidth = mm(0.8);
  tracer(o.zone.geometry);
  ctx.stroke();

  // noms des voisines, dans la partie visible de chacune
  ctx.font = font(13, "italic");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const [ex0, ey1] = proj.inverse([E.x0, E.y1]), [ex1, ey0] = proj.inverse([E.x1, E.y0]);
  for (const v of o.voisines) {
    const vb = _bbox(v.geometry);
    const ix0 = Math.max(vb[0], ex0), ix1 = Math.min(vb[2], ex1), iy0 = Math.max(vb[1], ey0), iy1 = Math.min(vb[3], ey1);
    if (ix0 >= ix1 || iy0 >= iy1) continue;
    const cand = [];
    for (let a = 1; a < 14; a++) for (let b = 1; b < 14; b++) {
      const lon = ix0 + ((ix1 - ix0) * a) / 14, lat = iy0 + ((iy1 - iy0) * b) / 14;
      if (pointDansGeom(lon, lat, v.geometry) && !pointDansGeom(lon, lat, o.zone.geometry)) cand.push([lon, lat]);
    }
    if (!cand.length) continue;
    const mx = cand.reduce((s, c) => s + c[0], 0) / cand.length, my = cand.reduce((s, c) => s + c[1], 0) / cand.length;
    cand.sort((p, q) => (p[0] - mx) ** 2 + (p[1] - my) ** 2 - ((q[0] - mx) ** 2 + (q[1] - my) ** 2));
    let [px, py] = geoPx(...cand[0]);
    if (px < mm(F.x) || px > mm(F.x + F.w) || py < mm(F.y + 4) || py > mm(F.y + F.h - 4)) continue;
    // nom gardé entier dans le cadre
    const demi = ctx.measureText(v.properties.n).width / 2;
    px = Math.min(Math.max(px, mm(F.x + 2) + demi), mm(F.x + F.w - 2) - demi);
    ctx.lineWidth = mm(0.8);
    ctx.strokeStyle = "#fff";
    ctx.strokeText(v.properties.n, px, py);
    ctx.fillStyle = "#4d4d4d";
    ctx.fillText(v.properties.n, px, py);
  }

  const triangle = (px, py, s) => {
    ctx.beginPath();
    ctx.moveTo(px, py - s * 0.6); ctx.lineTo(px + s * 0.55, py + s * 0.4); ctx.lineTo(px - s * 0.55, py + s * 0.4);
    ctx.closePath();
    ctx.fillStyle = "#800020"; ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = mm(0.4); ctx.stroke();
  };
  for (const s of o.stations) {
    const [px, py] = geoPx(s.lon, s.lat);
    if (px > mm(F.x) && px < mm(F.x + F.w) && py > mm(F.y) && py < mm(F.y + F.h)) triangle(px, py, mm(3));
  }

  // nord (avec le N) en haut à droite
  const nx0 = F.x + F.w - 16, ny0 = F.y + 4;
  ctx.fillStyle = "#000";
  ctx.font = font(11, "bold");
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText("N", mm(nx0 + 5.5), mm(ny0));
  ctx.beginPath();
  ctx.moveTo(mm(nx0 + 5.5), mm(ny0 + 5)); ctx.lineTo(mm(nx0 + 1), mm(ny0 + 14)); ctx.lineTo(mm(nx0 + 5.5), mm(ny0 + 11));
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(mm(nx0 + 5.5), mm(ny0 + 5)); ctx.lineTo(mm(nx0 + 10), mm(ny0 + 14)); ctx.lineTo(mm(nx0 + 5.5), mm(ny0 + 11));
  ctx.closePath(); ctx.fillStyle = "#fff"; ctx.fill();
  ctx.strokeStyle = "#000"; ctx.lineWidth = mm(0.35);
  ctx.beginPath();
  ctx.moveTo(mm(nx0 + 5.5), mm(ny0 + 5)); ctx.lineTo(mm(nx0 + 1), mm(ny0 + 14)); ctx.lineTo(mm(nx0 + 5.5), mm(ny0 + 11));
  ctx.lineTo(mm(nx0 + 10), mm(ny0 + 14)); ctx.closePath(); ctx.stroke();

  // échelle graphique : un tronçon d'environ 25 mm, en bas à gauche
  const cibleKm = echelle * 0.025 / 1000;
  const seg = [2, 5, 10, 20, 25, 50, 100].reduce((a, b) => (Math.abs(b - cibleKm) < Math.abs(a - cibleKm) ? b : a));
  const segMm = (seg * 1000 * 1000) / echelle;
  const bx = F.x + 5, by = F.y + F.h - 14;
  ctx.fillStyle = "#fff";
  ctx.fillRect(mm(bx - 1.5), mm(by - 1), mm(segMm + 12), mm(11));
  ctx.fillStyle = "#000";
  ctx.font = font(8);
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  ctx.fillText("0", mm(bx), mm(by + 3.5));
  ctx.textAlign = "center";
  ctx.fillText(`${seg} km`, mm(bx + segMm), mm(by + 3.5));
  ctx.fillRect(mm(bx), mm(by + 5), mm(segMm), mm(2));
  ctx.restore();

  // cadre de la carte et graduations en degrés et minutes (3 par côté)
  ctx.strokeStyle = "#000";
  ctx.lineWidth = mm(0.3);
  ctx.strokeRect(mm(F.x), mm(F.y), mm(F.w), mm(F.h));
  const corners = [proj.inverse([E.x0, E.y0]), proj.inverse([E.x1, E.y1]), proj.inverse([E.x0, E.y1]), proj.inverse([E.x1, E.y0])];
  const lons = corners.map((c) => c[0]), lats = corners.map((c) => c[1]);
  const ix = _intervalle(Math.min(...lons), Math.max(...lons)), iy = _intervalle(Math.min(...lats), Math.max(...lats));
  ctx.font = font(7);
  ctx.fillStyle = "#000";
  const N = 400;
  const bord = (fx, fy, axe, valeur) => {
    // position le long d'un bord où la longitude (ou la latitude) vaut « valeur »
    let prev = null;
    for (let s = 0; s <= N; s++) {
      const [x, y] = [fx(s / N), fy(s / N)];
      const [lon, lat] = proj.inverse([x, y]);
      const v = axe === "x" ? lon : lat;
      if (prev && (prev.v - valeur) * (v - valeur) <= 0 && prev.v !== v) {
        const t = (valeur - prev.v) / (v - prev.v);
        return [prev.x + t * (x - prev.x), prev.y + t * (y - prev.y)];
      }
      prev = { x, y, v };
    }
    return null;
  };
  const tick = 1.5;
  const lonMin = Math.min(...lons), lonMax = Math.max(...lons), latMin = Math.min(...lats), latMax = Math.max(...lats);
  for (let v = Math.ceil(lonMin / ix) * ix; v <= lonMax + 1e-9; v += ix) {
    for (const [yy, haut] of [[E.y1, true], [E.y0, false]]) {
      const p = bord((t) => E.x0 + t * (E.x1 - E.x0), () => yy, "x", v);
      if (!p) continue;
      const [px, py] = toPx(...p);
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py + (haut ? -mm(tick) : mm(tick))); ctx.stroke();
      ctx.textAlign = "center"; ctx.textBaseline = haut ? "bottom" : "top";
      ctx.fillText(_dm(v, "x"), px, py + (haut ? -mm(tick + 0.5) : mm(tick + 0.5)));
    }
  }
  for (let v = Math.ceil(latMin / iy) * iy; v <= latMax + 1e-9; v += iy) {
    for (const [xx, gauche] of [[E.x0, true], [E.x1, false]]) {
      const p = bord(() => xx, (t) => E.y0 + t * (E.y1 - E.y0), "y", v);
      if (!p) continue;
      const [px, py] = toPx(...p);
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + (gauche ? -mm(tick) : mm(tick)), py); ctx.stroke();
      ctx.save();
      ctx.translate(px + (gauche ? -mm(tick + 0.8) : mm(tick + 0.8)), py);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = "center"; ctx.textBaseline = gauche ? "bottom" : "top";
      ctx.fillText(_dm(v, "y"), 0, 0);
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------- panneau de droite
  ctx.lineWidth = mm(0.3);
  ctx.strokeRect(mm(324.9), mm(13.64), mm(81.81), mm(74.34));
  if (o.logo && o.logo.complete) ctx.drawImage(o.logo, mm(350.8), mm(17), mm(30), mm(30));
  const cxp = mm(324.9 + 81.81 / 2);
  ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillStyle = "#000";
  ctx.font = font(15, "bold");
  ctx.fillText("CCNTS", cxp, mm(49));
  ctx.font = font(8.5, "bold");
  ctx.fillText("Cabinet de Cartographie Numérique", cxp, mm(57.3));
  ctx.fillText("de Télédétection et de Statistique", cxp, mm(61.6));
  ctx.fillStyle = "#e8762c";
  ctx.fillRect(mm(329.75), mm(70.275), mm(74), mm(0.25));
  ctx.beginPath(); ctx.arc(mm(368.75), mm(70.4), mm(0.8), 0, 2 * Math.PI); ctx.fill();
  const titre = `${meta.titre} ${nomComplet(z)}`.toUpperCase();
  ctx.fillStyle = "#1f6b2c";
  ctx.font = font(8, "bold");
  _wrap(ctx, titre, mm(74)).slice(0, 3).forEach((l, i) => ctx.fillText(l, cxp, mm(74 + i * 4)));

  ctx.fillStyle = "#000";
  ctx.font = font(10);
  ctx.fillText("LEGENDE", cxp, mm(89.5));

  // légende
  const L = { x: 327.5, y: 97 };
  let y = L.y + 2;
  const groupe = (t) => { y += 4; ctx.font = font(12, "bold"); ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillStyle = "#000"; ctx.fillText(t, mm(L.x + 1), mm(y)); y += 12 * PT + 2; };
  const ligne = (draw, label) => {
    ctx.font = font(11);
    const lines = _wrap(ctx, label, mm(64));
    draw(mm(L.x + 1), mm(y), mm(11), mm(7));
    ctx.fillStyle = "#000"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    lines.forEach((l, i) => ctx.fillText(l, mm(L.x + 14), mm(y + 3.5 + (i - (lines.length - 1) / 2) * 4.2)));
    y += Math.max(7, lines.length * 4.2) + 2.2;
  };
  groupe("Stations");
  ligne((x, yy, w, h) => triangle(x + w / 2, yy + h / 2, mm(3)), "Station météorologique");
  groupe("Limites");
  ligne((x, yy, w, h) => { ctx.setLineDash([]); ctx.strokeStyle = "#000"; ctx.lineWidth = mm(0.8); ctx.beginPath(); ctx.moveTo(x, yy + h / 2); ctx.lineTo(x + w, yy + h / 2); ctx.stroke(); },
    `Limite ${typeInfo(z.t)[0]} ${deNom(z.n)}`);
  ligne((x, yy, w, h) => { ctx.setLineDash([mm(1.2), mm(0.8)]); ctx.strokeStyle = "#6e6e6e"; ctx.lineWidth = mm(0.35); ctx.beginPath(); ctx.moveTo(x, yy + h / 2); ctx.lineTo(x + w, yy + h / 2); ctx.stroke(); ctx.setLineDash([]); },
    `Limite des ${tInfo[1]}`);
  y += 4;
  ctx.font = font(12, "bold"); ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillStyle = "#000";
  const tl = _wrap(ctx, `${meta.legende}\n${o.periode}`, mm(76));
  tl.forEach((l, i) => ctx.fillText(l, mm(L.x + 1), mm(y + i * 4.6)));
  y += tl.length * 4.6 + 1.5;
  const labels = breaks.length ? libellesClasses(breaks, decimals) : [`${_fr(lo, lo === Math.round(lo) ? 0 : 2)} partout (valeur unique)`];
  labels.forEach((lab, i) => ligne((x, yy, w, h) => { ctx.fillStyle = couleurs[i]; ctx.fillRect(x, yy, w, h); ctx.strokeStyle = "#555"; ctx.lineWidth = mm(0.2); ctx.strokeRect(x, yy, w, h); }, lab));
  ctx.strokeStyle = "#000"; ctx.lineWidth = mm(0.3);
  ctx.strokeRect(mm(325.3), mm(94.8), mm(81.4), mm(y - 94.8 + 1));

  ctx.font = font(8); ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillStyle = "#000";
  ctx.fillText(`Echelle : 1 / ${echelle.toLocaleString("fr-FR").replace(/ | /g, " ")}`, cxp, mm(240.5));
  ctx.font = font(10, "italic bold");
  ctx.fillText("L'expertise fait la différence !", cxp, mm(254));

  // cadre général
  ctx.lineWidth = mm(1);
  ctx.strokeRect(mm(2.53), mm(2.58), mm(409.18), mm(259.84));

  return { canvas, titre: `${meta.titre} ${nomComplet(z)}`, lo, hi, echelle };
}

function exporterCarte(res, format, nomFichier) {
  if (format === "png") {
    res.canvas.toBlob((blob) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${nomFichier}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, "image/png");
  } else {
    const pdf = new jspdf.jsPDF({ orientation: "landscape", unit: "mm", format: [PAGE.w, PAGE.h] });
    pdf.addImage(res.canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, PAGE.w, PAGE.h);
    pdf.save(`${nomFichier}.pdf`);
  }
}
