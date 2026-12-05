// J2000 bright stars & 18-constellation stick-figure catalog (RA/Dec in degrees, visual mag V)
export const BRIGHT_STARS = [
  // Ursa Minor
  { id: 'polaris', name: 'Polaris', ra: 37.954, dec: 89.264, mag: 1.98 },
  { id: 'yildun', name: 'Yildun', ra: 263.054, dec: 86.586, mag: 4.35 },
  { id: 'epsilon_umi', name: 'ε UMi', ra: 251.493, dec: 82.037, mag: 4.21 },
  { id: 'zeta_umi', name: 'ζ UMi', ra: 236.015, dec: 77.794, mag: 4.29 },
  { id: 'kochab', name: 'Kochab', ra: 222.676, dec: 74.156, mag: 2.07 },
  { id: 'pherkad', name: 'Pherkad', ra: 230.182, dec: 71.834, mag: 3.0 },
  { id: 'eta_umi', name: 'η UMi', ra: 244.376, dec: 75.755, mag: 4.95 },

  // Ursa Major (Big Dipper)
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

  // Orion
  { id: 'betelgeuse', name: 'Betelgeuse', ra: 88.793, dec: 7.407, mag: 0.5 },
  { id: 'bellatrix', name: 'Bellatrix', ra: 81.283, dec: 6.35, mag: 1.64 },
  { id: 'mintaka', name: 'Mintaka', ra: 83.002, dec: -0.299, mag: 2.23 },
  { id: 'alnilam', name: 'Alnilam', ra: 84.053, dec: -1.202, mag: 1.69 },
  { id: 'alnitak', name: 'Alnitak', ra: 85.19, dec: -1.943, mag: 1.77 },
  { id: 'saiph', name: 'Saiph', ra: 86.939, dec: -9.67, mag: 2.09 },
  { id: 'rigel', name: 'Rigel', ra: 78.634, dec: -8.202, mag: 0.13 },

  // Taurus
  { id: 'aldebaran', name: 'Aldebaran', ra: 68.98, dec: 16.509, mag: 0.86 },
  { id: 'elnath', name: 'Elnath', ra: 81.573, dec: 28.607, mag: 1.65 },
  { id: 'zeta_tau', name: 'Tianguan', ra: 84.411, dec: 21.143, mag: 2.97 },
  { id: 'gamma_tau', name: 'Hyadum I', ra: 64.948, dec: 15.628, mag: 3.65 },
  { id: 'theta2_tau', name: 'Chamukuy', ra: 67.166, dec: 15.871, mag: 3.4 },
  { id: 'alcyone', name: 'Pleiades', ra: 56.871, dec: 24.105, mag: 2.87 },

  // Gemini
  { id: 'castor', name: 'Castor', ra: 113.65, dec: 31.888, mag: 1.58 },
  { id: 'pollux', name: 'Pollux', ra: 116.329, dec: 28.026, mag: 1.14 },
  { id: 'alhena', name: 'Alhena', ra: 99.428, dec: 16.399, mag: 1.93 },
  { id: 'wasat', name: 'Wasat', ra: 110.031, dec: 21.982, mag: 3.53 },
  { id: 'mebsuta', name: 'Mebsuta', ra: 100.983, dec: 25.131, mag: 3.06 },
  { id: 'tejat', name: 'Tejat', ra: 95.74, dec: 22.514, mag: 2.87 },

  // Canis Major
  { id: 'sirius', name: 'Sirius', ra: 101.287, dec: -16.716, mag: -1.46 },
  { id: 'mirzam', name: 'Mirzam', ra: 95.675, dec: -17.956, mag: 1.98 },
  { id: 'adhara', name: 'Adhara', ra: 104.656, dec: -28.972, mag: 1.5 },
  { id: 'wezen', name: 'Wezen', ra: 107.098, dec: -26.393, mag: 1.83 },
  { id: 'aludra', name: 'Aludra', ra: 111.024, dec: -29.303, mag: 2.45 },

  // Auriga
  { id: 'capella', name: 'Capella', ra: 79.172, dec: 45.998, mag: 0.08 },
  { id: 'menkalinan', name: 'Menkalinan', ra: 89.882, dec: 44.947, mag: 1.9 },
  { id: 'mahasim', name: 'Mahasim', ra: 89.93, dec: 37.213, mag: 2.65 },
  { id: 'hassaleh', name: 'Hassaleh', ra: 74.248, dec: 33.166, mag: 2.69 },

  // Leo
  { id: 'regulus', name: 'Regulus', ra: 152.093, dec: 11.967, mag: 1.35 },
  { id: 'eta_leo', name: 'η Leo', ra: 151.833, dec: 16.763, mag: 3.48 },
  { id: 'algieba', name: 'Algieba', ra: 154.993, dec: 19.841, mag: 2.01 },
  { id: 'adhafera', name: 'Adhafera', ra: 154.173, dec: 23.417, mag: 3.44 },
  { id: 'zosma', name: 'Zosma', ra: 168.527, dec: 20.524, mag: 2.56 },
  { id: 'chertan', name: 'Chertan', ra: 168.56, dec: 15.43, mag: 3.33 },
  { id: 'denebola', name: 'Denebola', ra: 177.265, dec: 14.572, mag: 2.14 },

  // Bootes
  { id: 'arcturus', name: 'Arcturus', ra: 213.915, dec: 19.182, mag: -0.05 },
  { id: 'muphrid', name: 'Muphrid', ra: 208.671, dec: 18.398, mag: 2.68 },
  { id: 'izar', name: 'Izar', ra: 221.247, dec: 27.074, mag: 2.35 },
  { id: 'seginus', name: 'Seginus', ra: 218.019, dec: 38.308, mag: 3.04 },
  { id: 'nekkar', name: 'Nekkar', ra: 225.486, dec: 40.391, mag: 3.49 },
  { id: 'rho_boo', name: 'ρ Boo', ra: 217.957, dec: 30.371, mag: 3.57 },

  // Virgo
  { id: 'spica', name: 'Spica', ra: 201.298, dec: -11.161, mag: 0.97 },
  { id: 'zavijava', name: 'Zavijava', ra: 177.674, dec: 1.765, mag: 3.59 },
  { id: 'porrima', name: 'Porrima', ra: 190.415, dec: -1.449, mag: 2.74 },
  { id: 'auva', name: 'Auva', ra: 193.901, dec: 3.397, mag: 3.38 },
  { id: 'vindemiatrix', name: 'Vindemiatrix', ra: 195.544, dec: 10.959, mag: 2.85 },
  { id: 'heze', name: 'Heze', ra: 203.673, dec: -0.596, mag: 3.38 },

  // Cygnus
  { id: 'deneb', name: 'Deneb', ra: 310.358, dec: 45.28, mag: 1.25 },
  { id: 'sadr', name: 'Sadr', ra: 305.557, dec: 40.257, mag: 2.23 },
  { id: 'gienah_cyg', name: 'Gienah', ra: 311.553, dec: 33.97, mag: 2.48 },
  { id: 'delta_cyg', name: 'Fawaris', ra: 296.244, dec: 45.131, mag: 2.86 },
  { id: 'albireo', name: 'Albireo', ra: 292.68, dec: 27.96, mag: 3.05 },

  // Lyra
  { id: 'vega', name: 'Vega', ra: 279.235, dec: 38.784, mag: 0.03 },
  { id: 'sheliak', name: 'Sheliak', ra: 282.52, dec: 33.363, mag: 3.52 },
  { id: 'sulafat', name: 'Sulafat', ra: 284.736, dec: 32.69, mag: 3.25 },
  { id: 'zeta_lyr', name: 'ζ Lyr', ra: 281.193, dec: 37.605, mag: 4.34 },

  // Aquila
  { id: 'altair', name: 'Altair', ra: 297.696, dec: 8.868, mag: 0.77 },
  { id: 'tarazed', name: 'Tarazed', ra: 296.565, dec: 10.613, mag: 2.72 },
  { id: 'alshain', name: 'Alshain', ra: 298.828, dec: 6.407, mag: 3.71 },
  { id: 'delta_aql', name: 'δ Aql', ra: 291.375, dec: 3.115, mag: 3.36 },
  { id: 'theta_aql', name: 'θ Aql', ra: 302.826, dec: -0.821, mag: 3.24 },
  { id: 'lambda_aql', name: 'λ Aql', ra: 286.562, dec: -4.883, mag: 3.43 },

  // Scorpius
  { id: 'antares', name: 'Antares', ra: 247.352, dec: -26.432, mag: 0.96 },
  { id: 'acrab', name: 'Acrab', ra: 241.359, dec: -19.805, mag: 2.56 },
  { id: 'dschubba', name: 'Dschubba', ra: 240.083, dec: -22.622, mag: 2.29 },
  { id: 'larawag', name: 'Larawag', ra: 252.541, dec: -34.293, mag: 2.29 },
  { id: 'sargas', name: 'Sargas', ra: 264.33, dec: -42.998, mag: 1.86 },
  { id: 'shaula', name: 'Shaula', ra: 263.402, dec: -37.104, mag: 1.62 },

  // Sagittarius (Teapot)
  { id: 'kaus_australis', name: 'Kaus Australis', ra: 276.043, dec: -34.385, mag: 1.85 },
  { id: 'kaus_media', name: 'Kaus Media', ra: 275.249, dec: -29.828, mag: 2.72 },
  { id: 'kaus_borealis', name: 'Kaus Borealis', ra: 276.993, dec: -25.422, mag: 2.82 },
  { id: 'nunki', name: 'Nunki', ra: 283.816, dec: -26.297, mag: 2.05 },
  { id: 'ascella', name: 'Ascella', ra: 285.653, dec: -29.88, mag: 2.6 },
  { id: 'alnasl', name: 'Alnasl', ra: 271.452, dec: -30.424, mag: 2.98 },
  { id: 'phi_sgr', name: 'φ Sgr', ra: 281.414, dec: -26.991, mag: 3.17 },

  // Pegasus
  { id: 'markab', name: 'Markab', ra: 346.19, dec: 15.205, mag: 2.49 },
  { id: 'scheat', name: 'Scheat', ra: 345.944, dec: 28.083, mag: 2.44 },
  { id: 'algenib', name: 'Algenib', ra: 3.309, dec: 15.184, mag: 2.83 },
  { id: 'alpheratz', name: 'Alpheratz', ra: 2.097, dec: 29.09, mag: 2.06 },
  { id: 'enif', name: 'Enif', ra: 326.046, dec: 9.875, mag: 2.38 },

  // Crux (Southern Cross)
  { id: 'acrux', name: 'Acrux', ra: 186.65, dec: -63.099, mag: 0.77 },
  { id: 'mimosa', name: 'Mimosa', ra: 191.93, dec: -59.689, mag: 1.25 },
  { id: 'gacrux', name: 'Gacrux', ra: 187.791, dec: -57.113, mag: 1.63 },
  { id: 'imai', name: 'Imai', ra: 183.786, dec: -58.749, mag: 2.8 },

  // Additional bright navigational markers
  { id: 'canopus', name: 'Canopus', ra: 95.988, dec: -52.696, mag: -0.74 },
  { id: 'procyon', name: 'Procyon', ra: 114.825, dec: 5.225, mag: 0.34 },
  { id: 'achernar', name: 'Achernar', ra: 24.429, dec: -57.237, mag: 0.46 },
  { id: 'fomalhaut', name: 'Fomalhaut', ra: 344.413, dec: -29.622, mag: 1.16 },
  { id: 'alphard', name: 'Alphard', ra: 141.897, dec: -8.659, mag: 1.98 },
  { id: 'mirach', name: 'Mirach', ra: 17.433, dec: 35.62, mag: 2.05 },
  { id: 'algol', name: 'Algol', ra: 47.042, dec: 40.956, mag: 2.12 },
  { id: 'alphecca', name: 'Alphecca', ra: 233.672, dec: 26.715, mag: 2.23 },
  { id: 'rasalhague', name: 'Rasalhague', ra: 263.734, dec: 12.56, mag: 2.08 },
];

export const CONSTELLATIONS = [
  {
    id: 'ursa_major',
    name: 'Ursa Major',
    lines: [
      ['dubhe', 'merak'],
      ['merak', 'phecda'],
      ['phecda', 'megrez'],
      ['megrez', 'dubhe'],
      ['megrez', 'alioth'],
      ['alioth', 'mizar'],
      ['mizar', 'alkaid'],
    ],
  },
  {
    id: 'ursa_minor',
    name: 'Ursa Minor',
    lines: [
      ['polaris', 'yildun'],
      ['yildun', 'epsilon_umi'],
      ['epsilon_umi', 'zeta_umi'],
      ['zeta_umi', 'kochab'],
      ['kochab', 'pherkad'],
      ['pherkad', 'eta_umi'],
      ['eta_umi', 'zeta_umi'],
    ],
  },
  {
    id: 'cassiopeia',
    name: 'Cassiopeia',
    lines: [
      ['caph', 'schedar'],
      ['schedar', 'gamma_cas'],
      ['gamma_cas', 'ruchbah'],
      ['ruchbah', 'segin'],
    ],
  },
  {
    id: 'orion',
    name: 'Orion',
    lines: [
      ['betelgeuse', 'bellatrix'],
      ['bellatrix', 'mintaka'],
      ['mintaka', 'alnilam'],
      ['alnilam', 'alnitak'],
      ['alnitak', 'saiph'],
      ['saiph', 'rigel'],
      ['rigel', 'mintaka'],
      ['alnitak', 'betelgeuse'],
    ],
  },
  {
    id: 'taurus',
    name: 'Taurus',
    lines: [
      ['aldebaran', 'theta2_tau'],
      ['theta2_tau', 'gamma_tau'],
      ['aldebaran', 'zeta_tau'],
      ['gamma_tau', 'elnath'],
      ['gamma_tau', 'alcyone'],
    ],
  },
  {
    id: 'gemini',
    name: 'Gemini',
    lines: [
      ['castor', 'pollux'],
      ['castor', 'mebsuta'],
      ['mebsuta', 'tejat'],
      ['pollux', 'wasat'],
      ['wasat', 'alhena'],
    ],
  },
  {
    id: 'canis_major',
    name: 'Canis Major',
    lines: [
      ['mirzam', 'sirius'],
      ['sirius', 'wezen'],
      ['wezen', 'adhara'],
      ['wezen', 'aludra'],
    ],
  },
  {
    id: 'auriga',
    name: 'Auriga',
    lines: [
      ['capella', 'menkalinan'],
      ['menkalinan', 'mahasim'],
      ['mahasim', 'elnath'],
      ['elnath', 'hassaleh'],
      ['hassaleh', 'capella'],
    ],
  },
  {
    id: 'leo',
    name: 'Leo',
    lines: [
      ['regulus', 'eta_leo'],
      ['eta_leo', 'algieba'],
      ['algieba', 'adhafera'],
      ['algieba', 'zosma'],
      ['zosma', 'denebola'],
      ['denebola', 'chertan'],
      ['chertan', 'regulus'],
    ],
  },
  {
    id: 'bootes',
    name: 'Boötes',
    lines: [
      ['muphrid', 'arcturus'],
      ['arcturus', 'izar'],
      ['izar', 'nekkar'],
      ['nekkar', 'seginus'],
      ['seginus', 'rho_boo'],
      ['rho_boo', 'arcturus'],
    ],
  },
  {
    id: 'virgo',
    name: 'Virgo',
    lines: [
      ['zavijava', 'porrima'],
      ['porrima', 'auva'],
      ['auva', 'vindemiatrix'],
      ['auva', 'heze'],
      ['heze', 'spica'],
      ['porrima', 'spica'],
    ],
  },
  {
    id: 'cygnus',
    name: 'Cygnus',
    lines: [
      ['deneb', 'sadr'],
      ['sadr', 'albireo'],
      ['delta_cyg', 'sadr'],
      ['sadr', 'gienah_cyg'],
    ],
  },
  {
    id: 'lyra',
    name: 'Lyra',
    lines: [
      ['vega', 'zeta_lyr'],
      ['zeta_lyr', 'sheliak'],
      ['sheliak', 'sulafat'],
      ['sulafat', 'zeta_lyr'],
    ],
  },
  {
    id: 'aquila',
    name: 'Aquila',
    lines: [
      ['tarazed', 'altair'],
      ['altair', 'alshain'],
      ['altair', 'delta_aql'],
      ['delta_aql', 'lambda_aql'],
      ['altair', 'theta_aql'],
    ],
  },
  {
    id: 'scorpius',
    name: 'Scorpius',
    lines: [
      ['acrab', 'dschubba'],
      ['dschubba', 'antares'],
      ['antares', 'larawag'],
      ['larawag', 'sargas'],
      ['sargas', 'shaula'],
    ],
  },
  {
    id: 'sagittarius',
    name: 'Sagittarius',
    lines: [
      ['alnasl', 'kaus_media'],
      ['kaus_media', 'kaus_australis'],
      ['kaus_australis', 'alnasl'],
      ['kaus_media', 'kaus_borealis'],
      ['kaus_borealis', 'phi_sgr'],
      ['phi_sgr', 'nunki'],
      ['nunki', 'ascella'],
      ['ascella', 'kaus_australis'],
      ['kaus_borealis', 'ascella'],
    ],
  },
  {
    id: 'pegasus',
    name: 'Pegasus',
    lines: [
      ['markab', 'scheat'],
      ['scheat', 'alpheratz'],
      ['alpheratz', 'algenib'],
      ['algenib', 'markab'],
      ['markab', 'enif'],
    ],
  },
  {
    id: 'crux',
    name: 'Crux',
    lines: [
      ['acrux', 'gacrux'],
      ['mimosa', 'imai'],
    ],
  },
];

export const CONSTELLATION_LINES = CONSTELLATIONS.flatMap((c) => c.lines);
