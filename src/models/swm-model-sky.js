import SunCalc from 'suncalc';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const OBLIQUITY_J2000_RAD = 23.43928 * DEG2RAD;

export const HORIZON_BIN_COUNT = 72;

// JPL Standish J2000-2050 approximate orbital elements (Table 2a)
const ORBITAL_ELEMENTS = {
  earth: { a: [1.00000261, 0.00000562], e: [0.01671123, -0.00004392], I: [-0.00001531, -0.01294668], L: [100.46457166, 35999.37244981], wBar: [102.93768193, 0.32327364], O: [0.0, 0.0] },
  mercury: { id: 'mercury', name: 'Mercury', symbol: '☿', color: '#cbd5e1', mag0: -0.4, a: [0.38709927, 0.00000037], e: [0.20563593, 0.00001906], I: [7.00497902, -0.00594749], L: [252.2503235, 149472.67411175], wBar: [77.45779628, 0.16047689], O: [48.33076593, -0.12534081] },
  venus: { id: 'venus', name: 'Venus', symbol: '♀', color: '#fef08a', mag0: -4.1, a: [0.72333566, 0.0000039], e: [0.00677672, -0.00004107], I: [3.39467605, -0.0007889], L: [181.9790995, 58517.81538729], wBar: [131.60246718, 0.00268329], O: [76.67984255, -0.27769418] },
  mars: { id: 'mars', name: 'Mars', symbol: '♂', color: '#f87171', mag0: -0.6, a: [1.52371034, 0.00001847], e: [0.0933941, 0.00007882], I: [1.84969142, -0.00813131], L: [-4.55343205, 19140.30268499], wBar: [-23.94362959, 0.44441088], O: [49.55953891, -0.29257343] },
  jupiter: { id: 'jupiter', name: 'Jupiter', symbol: '♃', color: '#fdba74', mag0: -2.3, a: [5.202887, -0.00011607], e: [0.04838624, -0.00013253], I: [1.30439695, -0.00183714], L: [34.39644051, 3034.74612775], wBar: [14.72847983, 0.21252668], O: [100.47390909, 0.20469106], extra: [-0.00012452, 0.0606406, -0.35635438, 38.35125] },
  saturn: { id: 'saturn', name: 'Saturn', symbol: '♄', color: '#fde047', mag0: 0.4, a: [9.53667594, -0.0012506], e: [0.05386179, -0.00050991], I: [2.48599187, 0.00193609], L: [49.95424423, 1222.49362201], wBar: [92.59887831, -0.41897216], O: [113.66242448, -0.28867794], extra: [0.00025899, -0.13434469, 0.87320147, 38.35125] },
  uranus: { id: 'uranus', name: 'Uranus', symbol: '⛢', color: '#67e8f9', mag0: 5.7, a: [19.18916464, -0.00196176], e: [0.04725744, -0.00004397], I: [0.77263783, -0.00242939], L: [313.23810451, 428.48202785], wBar: [170.9542763, 0.40805281], O: [74.01692503, 0.04240589], extra: [0.00058331, -0.97731848, 0.17689245, 7.67025] },
  neptune: { id: 'neptune', name: 'Neptune', symbol: '♆', color: '#60a5fa', mag0: 7.8, a: [30.06992276, 0.00026291], e: [0.00859048, 0.00005105], I: [1.77004347, 0.00035372], L: [-55.12002969, 218.45945325], wBar: [44.96476227, -0.32241464], O: [131.78422574, -0.00508664], extra: [-0.00041348, 0.68346318, -0.10162547, 7.67025] },
};

const PLANET_KEYS = ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];

// J2000 bright navigational & constellation stars (RA/Dec degrees + V magnitude)
export const BRIGHT_STARS = [
  { id: 'polaris', name: 'Polaris', ra: 37.954, dec: 89.264, mag: 1.98 },
  { id: 'sirius', name: 'Sirius', ra: 101.287, dec: -16.716, mag: -1.46 },
  { id: 'canopus', name: 'Canopus', ra: 95.988, dec: -52.696, mag: -0.74 },
  { id: 'arcturus', name: 'Arcturus', ra: 213.915, dec: 19.182, mag: -0.05 },
  { id: 'vega', name: 'Vega', ra: 279.235, dec: 38.784, mag: 0.03 },
  { id: 'capella', name: 'Capella', ra: 79.172, dec: 45.998, mag: 0.08 },
  { id: 'rigel', name: 'Rigel', ra: 78.634, dec: -8.202, mag: 0.13 },
  { id: 'procyon', name: 'Procyon', ra: 114.825, dec: 5.225, mag: 0.34 },
  { id: 'achernar', name: 'Achernar', ra: 24.429, dec: -57.237, mag: 0.46 },
  { id: 'betelgeuse', name: 'Betelgeuse', ra: 88.793, dec: 7.407, mag: 0.5 },
  { id: 'altair', name: 'Altair', ra: 297.696, dec: 8.868, mag: 0.77 },
  { id: 'aldebaran', name: 'Aldebaran', ra: 68.98, dec: 16.509, mag: 0.86 },
  { id: 'antares', name: 'Antares', ra: 247.352, dec: -26.432, mag: 0.96 },
  { id: 'spica', name: 'Spica', ra: 201.298, dec: -11.161, mag: 0.97 },
  { id: 'pollux', name: 'Pollux', ra: 116.329, dec: 28.026, mag: 1.14 },
  { id: 'fomalhaut', name: 'Fomalhaut', ra: 344.413, dec: -29.622, mag: 1.16 },
  { id: 'deneb', name: 'Deneb', ra: 310.358, dec: 45.28, mag: 1.25 },
  { id: 'regulus', name: 'Regulus', ra: 152.093, dec: 11.967, mag: 1.35 },
  { id: 'castor', name: 'Castor', ra: 113.65, dec: 31.888, mag: 1.58 },
  // Orion belt & shoulders
  { id: 'bellatrix', name: 'Bellatrix', ra: 81.283, dec: 6.35, mag: 1.64 },
  { id: 'mintaka', name: 'Mintaka', ra: 83.002, dec: -0.299, mag: 2.23 },
  { id: 'alnilam', name: 'Alnilam', ra: 84.053, dec: -1.202, mag: 1.69 },
  { id: 'alnitak', name: 'Alnitak', ra: 85.19, dec: -1.943, mag: 1.77 },
  { id: 'saiph', name: 'Saiph', ra: 86.939, dec: -9.67, mag: 2.09 },
  // Big Dipper (Ursa Major)
  { id: 'dubhe', name: 'Dubhe', ra: 165.932, dec: 61.751, mag: 1.79 },
  { id: 'merak', name: 'Merak', ra: 165.46, dec: 56.382, mag: 2.37 },
  { id: 'phecda', name: 'Phecda', ra: 178.458, dec: 53.695, mag: 2.44 },
  { id: 'megrez', name: 'Megrez', ra: 183.857, dec: 57.033, mag: 3.31 },
  { id: 'alioth', name: 'Alioth', ra: 193.507, dec: 55.96, mag: 1.77 },
  { id: 'mizar', name: 'Mizar', ra: 200.981, dec: 54.925, mag: 2.27 },
  { id: 'alkaid', name: 'Alkaid', ra: 206.885, dec: 49.313, mag: 1.86 },
  // Cassiopeia
  { id: 'caph', name: 'Caph', ra: 2.295, dec: 59.15, mag: 2.27 },
  { id: 'schedar', name: 'Schedar', ra: 10.127, dec: 56.537, mag: 2.23 },
  { id: 'gamma_cas', name: 'Navi', ra: 14.177, dec: 60.717, mag: 2.47 },
  { id: 'ruchbah', name: 'Ruchbah', ra: 21.454, dec: 60.235, mag: 2.68 },
  { id: 'segin', name: 'Segin', ra: 28.599, dec: 63.67, mag: 3.37 },
  // Southern Cross (Crux)
  { id: 'acrux', name: 'Acrux', ra: 186.65, dec: -63.099, mag: 0.77 },
  { id: 'mimosa', name: 'Mimosa', ra: 191.93, dec: -59.689, mag: 1.25 },
  { id: 'gacrux', name: 'Gacrux', ra: 187.791, dec: -57.113, mag: 1.63 },
  { id: 'imai', name: 'Imai', ra: 183.786, dec: -58.749, mag: 2.8 },
  // Additional prominent stars across all hours of RA
  { id: 'alpheratz', name: 'Alpheratz', ra: 2.097, dec: 29.09, mag: 2.06 },
  { id: 'mirach', name: 'Mirach', ra: 17.433, dec: 35.62, mag: 2.05 },
  { id: 'algol', name: 'Algol', ra: 47.042, dec: 40.956, mag: 2.12 },
  { id: 'elnath', name: 'Elnath', ra: 81.573, dec: 28.607, mag: 1.65 },
  { id: 'adhara', name: 'Adhara', ra: 104.656, dec: -28.972, mag: 1.5 },
  { id: 'alphard', name: 'Alphard', ra: 141.897, dec: -8.659, mag: 1.98 },
  { id: 'denebola', name: 'Denebola', ra: 177.265, dec: 14.572, mag: 2.14 },
  { id: 'alphecca', name: 'Alphecca', ra: 233.672, dec: 26.715, mag: 2.23 },
  { id: 'rasalhague', name: 'Rasalhague', ra: 263.734, dec: 12.56, mag: 2.08 },
  { id: 'kaus_australis', name: 'Kaus Australis', ra: 276.043, dec: -34.385, mag: 1.85 },
  { id: 'nunki', name: 'Nunki', ra: 283.816, dec: -26.297, mag: 2.05 },
  { id: 'markab', name: 'Markab', ra: 346.19, dec: 15.205, mag: 2.49 },
];

export const CONSTELLATION_LINES = [
  ['betelgeuse', 'bellatrix'],
  ['bellatrix', 'mintaka'],
  ['mintaka', 'alnilam'],
  ['alnilam', 'alnitak'],
  ['alnitak', 'saiph'],
  ['saiph', 'rigel'],
  ['rigel', 'mintaka'],
  ['alnitak', 'betelgeuse'],
  ['dubhe', 'merak'],
  ['merak', 'phecda'],
  ['phecda', 'megrez'],
  ['megrez', 'dubhe'],
  ['megrez', 'alioth'],
  ['alioth', 'mizar'],
  ['mizar', 'alkaid'],
  ['caph', 'schedar'],
  ['schedar', 'gamma_cas'],
  ['gamma_cas', 'ruchbah'],
  ['ruchbah', 'segin'],
  ['vega', 'deneb'],
  ['deneb', 'altair'],
  ['altair', 'vega'],
  ['acrux', 'gacrux'],
  ['mimosa', 'imai'],
];

const _wrap360 = (deg) => ((deg % 360) + 360) % 360;
const _wrap180 = (deg) => {
  const w = _wrap360(deg);
  return w > 180 ? w - 360 : w;
};

export function julianDate(date = new Date()) {
  return date.getTime() / 86400000 + 2440587.5;
}

export function gmstDeg(jd) {
  const d = jd - 2451545.0;
  const t = d / 36525.0;
  return _wrap360(280.46061837 + 360.98564736629 * d + 0.000387933 * t * t - (t * t * t) / 38710000.0);
}

export function raDecToAltAz(raDeg, decDeg, date, lat, lon) {
  const jd = julianDate(date);
  const lst = _wrap360(gmstDeg(jd) + lon);
  const haRad = (lst - raDeg) * DEG2RAD;
  const latRad = lat * DEG2RAD;
  const decRad = decDeg * DEG2RAD;

  const sinAlt = Math.sin(decRad) * Math.sin(latRad) + Math.cos(decRad) * Math.cos(latRad) * Math.cos(haRad);
  const altRad = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const azRad = Math.atan2(
    -Math.cos(decRad) * Math.sin(haRad),
    Math.sin(decRad) * Math.cos(latRad) - Math.cos(decRad) * Math.sin(latRad) * Math.cos(haRad)
  );

  return {
    altitude: altRad * RAD2DEG,
    azimuth: _wrap360(azRad * RAD2DEG),
  };
}

function _heliocentricEclipticJ2000(el, tCenturies) {
  const a = el.a[0] + el.a[1] * tCenturies;
  const e = el.e[0] + el.e[1] * tCenturies;
  const I = (el.I[0] + el.I[1] * tCenturies) * DEG2RAD;
  const L = el.L[0] + el.L[1] * tCenturies;
  const wBar = el.wBar[0] + el.wBar[1] * tCenturies;
  const O = (el.O[0] + el.O[1] * tCenturies) * DEG2RAD;
  const w = (wBar * DEG2RAD - O);

  let Mdeg = L - wBar;
  if (el.extra) {
    const [b, c, s, f] = el.extra;
    Mdeg += b * tCenturies * tCenturies + c * Math.cos(f * tCenturies * DEG2RAD) + s * Math.sin(f * tCenturies * DEG2RAD);
  }
  const M = _wrap180(Mdeg) * DEG2RAD;

  let E = M + e * Math.sin(M);
  for (let i = 0; i < 6; i++) {
    const dM = M - (E - e * Math.sin(E));
    E += dM / (1 - e * Math.cos(E));
  }

  const xOrb = a * (Math.cos(E) - e);
  const yOrb = a * Math.sqrt(Math.max(0, 1 - e * e)) * Math.sin(E);

  const cosW = Math.cos(w);
  const sinW = Math.sin(w);
  const cosO = Math.cos(O);
  const sinO = Math.sin(O);
  const cosI = Math.cos(I);
  const sinI = Math.sin(I);

  return {
    x: (cosW * cosO - sinW * sinO * cosI) * xOrb + (-sinW * cosO - cosW * sinO * cosI) * yOrb,
    y: (cosW * sinO + sinW * cosO * cosI) * xOrb + (-sinW * sinO + cosW * cosO * cosI) * yOrb,
    z: sinW * sinI * xOrb + cosW * sinI * yOrb,
  };
}

export function computePlanetPositions(date = new Date(), location = null) {
  if (!location || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)) {
    return [];
  }
  const jd = julianDate(date);
  const T = (jd - 2451545.0) / 36525.0;
  const earth = _heliocentricEclipticJ2000(ORBITAL_ELEMENTS.earth, T);
  const cosEps = Math.cos(OBLIQUITY_J2000_RAD);
  const sinEps = Math.sin(OBLIQUITY_J2000_RAD);

  return PLANET_KEYS.map((key) => {
    const p = ORBITAL_ELEMENTS[key];
    const helio = _heliocentricEclipticJ2000(p, T);
    const dx = helio.x - earth.x;
    const dy = helio.y - earth.y;
    const dz = helio.z - earth.z;

    const xEq = dx;
    const yEq = cosEps * dy - sinEps * dz;
    const zEq = sinEps * dy + cosEps * dz;
    const distAu = Math.hypot(xEq, yEq, zEq) || 1;

    const raDeg = _wrap360(Math.atan2(yEq, xEq) * RAD2DEG);
    const decDeg = Math.asin(Math.max(-1, Math.min(1, zEq / distAu))) * RAD2DEG;
    const { altitude, azimuth } = raDecToAltAz(raDeg, decDeg, date, location.latitude, location.longitude);

    return {
      id: p.id,
      name: p.name,
      symbol: p.symbol,
      color: p.color,
      mag: p.mag0,
      raDeg,
      decDeg,
      altitude,
      azimuth,
      isVisible: altitude > 0,
    };
  });
}

// Local 360-degree horizon obstruction presets (72 bins @ 5 deg steps, North=0 clockwise)
export const HORIZON_PRESETS = {
  open: {
    id: 'open',
    label: 'Open Horizon (0°)',
    bins: Array(HORIZON_BIN_COUNT).fill(0),
  },
  suburban: {
    id: 'suburban',
    label: 'Suburban Trees & Rooflines',
    bins: Array.from({ length: HORIZON_BIN_COUNT }, (_, i) => {
      const deg = i * 5;
      const val = 10 + 5 * Math.sin((deg * Math.PI) / 60) + 3 * Math.cos((deg * Math.PI) / 45);
      return Math.round(Math.max(4, Math.min(20, val)));
    }),
  },
  backyard: {
    id: 'backyard',
    label: 'Backyard Treeline + Clearing',
    bins: Array.from({ length: HORIZON_BIN_COUNT }, (_, i) => {
      const deg = i * 5;
      // Lower viewing gap toward South (150-210 deg) with taller trees elsewhere
      if (deg >= 150 && deg <= 210) return 8;
      const val = 20 + 8 * Math.sin((deg * Math.PI) / 50) + 4 * Math.cos((deg * Math.PI) / 35);
      return Math.round(Math.max(10, Math.min(34, val)));
    }),
  },
};

export function normalizeHorizonBins(bins) {
  if (!Array.isArray(bins) || bins.length !== HORIZON_BIN_COUNT) return null;
  return bins.map((v) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(75, n)) : 0;
  });
}

export function getHorizonAltitudeAt(bins, azDeg) {
  const safeBins = Array.isArray(bins) && bins.length === HORIZON_BIN_COUNT ? bins : HORIZON_PRESETS.open.bins;
  const az = _wrap360(azDeg);
  const fIdx = az / 5;
  const i0 = Math.floor(fIdx) % HORIZON_BIN_COUNT;
  const i1 = (i0 + 1) % HORIZON_BIN_COUNT;
  const frac = fIdx - Math.floor(fIdx);
  return safeBins[i0] * (1 - frac) + safeBins[i1] * frac;
}

export function parseHorizonProfileText(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const trimmed = text.trim();

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed) ? parsed : parsed?.bins;
      return normalizeHorizonBins(arr);
    } catch {
      return null;
    }
  }

  // Stellarium two-column format: azimuth_deg altitude_deg
  const samples = [];
  for (const line of trimmed.split(/\r?\n/)) {
    const clean = line.trim();
    if (!clean || clean.startsWith('#')) continue;
    const parts = clean.split(/[\s,;]+/);
    if (parts.length < 2) continue;
    const az = parseFloat(parts[0]);
    const alt = parseFloat(parts[1]);
    if (Number.isFinite(az) && Number.isFinite(alt)) {
      samples.push({ az: _wrap360(az), alt: Math.max(0, Math.min(75, alt)) });
    }
  }
  if (samples.length < 2) return null;

  samples.sort((a, b) => a.az - b.az);
  return Array.from({ length: HORIZON_BIN_COUNT }, (_, idx) => {
    const targetAz = idx * 5;
    let upper = samples.findIndex((s) => s.az >= targetAz);
    let s0;
    let s1;
    let span;
    if (upper === -1) {
      s0 = samples[samples.length - 1];
      s1 = { az: samples[0].az + 360, alt: samples[0].alt };
      span = s1.az - s0.az;
      const frac = span > 0 ? (targetAz - s0.az) / span : 0;
      return Math.round(s0.alt * (1 - frac) + s1.alt * frac);
    }
    if (upper === 0) {
      s0 = { az: samples[samples.length - 1].az - 360, alt: samples[samples.length - 1].alt };
      s1 = samples[0];
      span = s1.az - s0.az;
      const frac = span > 0 ? (targetAz - s0.az) / span : 0;
      return Math.round(s0.alt * (1 - frac) + s1.alt * frac);
    }
    s0 = samples[upper - 1];
    s1 = samples[upper];
    span = s1.az - s0.az;
    const frac = span > 0 ? (targetAz - s0.az) / span : 0;
    return Math.round(s0.alt * (1 - frac) + s1.alt * frac);
  });
}

export function azimuthToCardinal(azDeg) {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const idx = Math.round(_wrap360(azDeg) / 22.5) % 16;
  return dirs[idx];
}

export function computeSkySnapshot(date = new Date(), location = null, horizonBins = null) {
  if (!location || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)) {
    return { planets: [], stars: [], constellationSegments: [], eclipticPoints: [], sun: null, moon: null };
  }

  const lat = location.latitude;
  const lon = location.longitude;

  const planets = computePlanetPositions(date, location).map((p) => {
    const horizonAlt = horizonBins ? getHorizonAltitudeAt(horizonBins, p.azimuth) : 0;
    return {
      ...p,
      horizonAlt,
      isObstructed: p.altitude > 0 && p.altitude < horizonAlt,
    };
  });

  const starById = new Map();
  const stars = BRIGHT_STARS.map((s) => {
    const { altitude, azimuth } = raDecToAltAz(s.ra, s.dec, date, lat, lon);
    const pt = { ...s, altitude, azimuth };
    starById.set(s.id, pt);
    return pt;
  });

  const constellationSegments = CONSTELLATION_LINES.map(([aId, bId]) => ({
    a: starById.get(aId),
    b: starById.get(bId),
  })).filter((seg) => seg.a && seg.b);

  const cosEps = Math.cos(OBLIQUITY_J2000_RAD);
  const sinEps = Math.sin(OBLIQUITY_J2000_RAD);
  const eclipticPoints = Array.from({ length: 72 }, (_, i) => {
    const lam = i * 5 * DEG2RAD;
    const raDeg = _wrap360(Math.atan2(Math.sin(lam) * cosEps, Math.cos(lam)) * RAD2DEG);
    const decDeg = Math.asin(Math.sin(lam) * sinEps) * RAD2DEG;
    const { altitude, azimuth } = raDecToAltAz(raDeg, decDeg, date, lat, lon);
    return { altitude, azimuth };
  });

  const sunRaw = SunCalc.getPosition(date, lat, lon);
  const moonRaw = SunCalc.getMoonPosition(date, lat, lon);
  const sunAlt = sunRaw.altitude * RAD2DEG;
  const sunAz = _wrap360(sunRaw.azimuth * RAD2DEG + 180);
  const moonAlt = moonRaw.altitude * RAD2DEG;
  const moonAz = _wrap360(moonRaw.azimuth * RAD2DEG + 180);
  const sunHorizonAlt = horizonBins ? getHorizonAltitudeAt(horizonBins, sunAz) : 0;
  const moonHorizonAlt = horizonBins ? getHorizonAltitudeAt(horizonBins, moonAz) : 0;

  return {
    planets,
    stars,
    constellationSegments,
    eclipticPoints,
    sun: {
      name: 'Sun',
      altitude: sunAlt,
      azimuth: sunAz,
      horizonAlt: sunHorizonAlt,
      isObstructed: sunAlt > 0 && horizonBins ? sunAlt < sunHorizonAlt : false,
    },
    moon: {
      name: 'Moon',
      altitude: moonAlt,
      azimuth: moonAz,
      horizonAlt: moonHorizonAlt,
      isObstructed: moonAlt > 0 && horizonBins ? moonAlt < moonHorizonAlt : false,
    },
  };
}
