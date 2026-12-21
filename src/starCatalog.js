const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

// Preset viewing locations (Chongqing default, plus major Chinese/global/southern-hemisphere presets)
export const CITY_PRESETS = [
  { id: 'chongqing', name: '重庆', lat: 29.56, lon: 106.55 },
  { id: 'beijing', name: '北京', lat: 39.9, lon: 116.4 },
  { id: 'shanghai', name: '上海', lat: 31.23, lon: 121.47 },
  { id: 'guangzhou', name: '广州', lat: 23.13, lon: 113.26 },
  { id: 'nanchang', name: '南昌', lat: 28.68, lon: 115.86 },
  { id: 'mohe', name: '漠河（极北）', lat: 52.97, lon: 122.54 },
  { id: 'tokyo', name: '东京', lat: 35.68, lon: 139.69 },
  { id: 'sydney', name: '悉尼（南半球）', lat: -33.87, lon: 151.21 },
];

// J2000 bright star catalog (~85 stars across major Northern, Winter, and Southern constellations)
// ra: Right Ascension in hours (0..24), dec: Declination in degrees (-90..+90), mag: visual magnitude
export const REAL_STARS = [
  // Orion (猎户座)
  { id: 'betelgeuse', ra: 5.9195, dec: 7.4071, mag: 0.42, color: 0xffb37a },
  { id: 'rigel', ra: 5.2423, dec: -8.2016, mag: 0.13, color: 0xb9d8ff },
  { id: 'bellatrix', ra: 5.4189, dec: 6.3497, mag: 1.64, color: 0xcbe2ff },
  { id: 'mintaka', ra: 5.5334, dec: -0.2991, mag: 2.23, color: 0xcce4ff },
  { id: 'alnilam', ra: 5.6036, dec: -1.2019, mag: 1.69, color: 0xcbe2ff },
  { id: 'alnitak', ra: 5.6793, dec: -1.9426, mag: 1.77, color: 0xcbe2ff },
  { id: 'saiph', ra: 5.7959, dec: -9.6696, mag: 2.09, color: 0xcde3ff },
  { id: 'meissa', ra: 5.5856, dec: 9.9342, mag: 3.39, color: 0xd0e6ff },

  // Canis Major (大犬座) & Canis Minor (小犬座)
  { id: 'sirius', ra: 6.7525, dec: -16.7161, mag: -1.46, color: 0xdbeeff },
  { id: 'mirzam', ra: 6.3783, dec: -17.9559, mag: 1.98, color: 0xcce3ff },
  { id: 'wezen', ra: 7.1399, dec: -26.3932, mag: 1.84, color: 0xfff3d8 },
  { id: 'adhara', ra: 6.9771, dec: -28.9721, mag: 1.5, color: 0xc8e0ff },
  { id: 'aludra', ra: 7.4016, dec: -29.3031, mag: 2.45, color: 0xd4e8ff },
  { id: 'procyon', ra: 7.655, dec: 5.225, mag: 0.34, color: 0xfff4df },
  { id: 'gomeisa', ra: 7.4525, dec: 8.2893, mag: 2.89, color: 0xd9ebff },

  // Taurus (金牛座)
  { id: 'aldebaran', ra: 4.5987, dec: 16.5093, mag: 0.86, color: 0xffbc78 },
  { id: 'elnath', ra: 5.4382, dec: 28.6075, mag: 1.65, color: 0xd1e5ff },
  { id: 'tianguan', ra: 5.6274, dec: 21.1425, mag: 3.0, color: 0xd6e8ff },
  { id: 'ain', ra: 4.477, dec: 19.1804, mag: 3.53, color: 0xffdba4 },
  { id: 'hyadum1', ra: 4.3299, dec: 15.6276, mag: 3.65, color: 0xffdba4 },
  { id: 'alcyone', ra: 3.7914, dec: 24.1051, mag: 2.87, color: 0xcbe4ff },

  // Auriga (御夫座)
  { id: 'capella', ra: 5.2782, dec: 45.998, mag: 0.08, color: 0xffebba },
  { id: 'menkalinan', ra: 5.9921, dec: 44.9474, mag: 1.9, color: 0xe6f0ff },
  { id: 'mahasim', ra: 5.9951, dec: 37.2126, mag: 2.62, color: 0xe6f0ff },
  { id: 'hassaleh', ra: 4.9499, dec: 33.1661, mag: 2.69, color: 0xffcf94 },

  // Gemini (双子座)
  { id: 'pollux', ra: 7.7553, dec: 28.0262, mag: 1.14, color: 0xffd59c },
  { id: 'castor', ra: 7.5767, dec: 31.8883, mag: 1.58, color: 0xe8f2ff },
  { id: 'alhena', ra: 6.6285, dec: 16.3993, mag: 1.93, color: 0xeaf3ff },
  { id: 'tejat', ra: 6.3827, dec: 22.5136, mag: 2.88, color: 0xffbe88 },
  { id: 'mebsuta', ra: 6.7322, dec: 25.1311, mag: 2.98, color: 0xffe4b8 },
  { id: 'wasat', ra: 7.3352, dec: 21.9823, mag: 3.53, color: 0xf4f7ff },

  // Ursa Major (大熊座 / 北斗七星)
  { id: 'dubhe', ra: 11.0621, dec: 61.751, mag: 1.79, color: 0xffd7a1 },
  { id: 'merak', ra: 11.0307, dec: 56.3824, mag: 2.37, color: 0xeaf2ff },
  { id: 'phecda', ra: 11.8972, dec: 53.6948, mag: 2.44, color: 0xeaf2ff },
  { id: 'megrez', ra: 12.257, dec: 57.0326, mag: 3.31, color: 0xeaf2ff },
  { id: 'alioth', ra: 12.9005, dec: 55.9598, mag: 1.77, color: 0xeaf2ff },
  { id: 'mizar', ra: 13.3988, dec: 54.9254, mag: 2.27, color: 0xeaf2ff },
  { id: 'alkaid', ra: 13.7923, dec: 49.3133, mag: 1.86, color: 0xd0e6ff },

  // Ursa Minor (小熊座 / 北极星)
  { id: 'polaris', ra: 2.5303, dec: 89.2641, mag: 1.98, color: 0xfff0cc },
  { id: 'yildun', ra: 17.5369, dec: 86.5865, mag: 4.35, color: 0xeaf2ff },
  { id: 'epsilon_umi', ra: 16.7662, dec: 82.0373, mag: 4.21, color: 0xffdfaa },
  { id: 'zeta_umi', ra: 15.7344, dec: 77.7945, mag: 4.29, color: 0xeaf2ff },
  { id: 'kochab', ra: 14.8451, dec: 74.1555, mag: 2.08, color: 0xffc688 },
  { id: 'pherkad', ra: 15.3455, dec: 71.834, mag: 3.05, color: 0xe8f2ff },
  { id: 'eta_umi', ra: 16.2924, dec: 75.7553, mag: 4.95, color: 0xf4f7ff },

  // Cassiopeia (仙后座)
  { id: 'caph', ra: 0.1529, dec: 59.1498, mag: 2.27, color: 0xfff3db },
  { id: 'schedar', ra: 0.6751, dec: 56.5373, mag: 2.23, color: 0xffcf94 },
  { id: 'gamma_cas', ra: 0.9451, dec: 60.7167, mag: 2.47, color: 0xcbe3ff },
  { id: 'ruchbah', ra: 1.4303, dec: 60.2353, mag: 2.68, color: 0xe8f2ff },
  { id: 'segin', ra: 1.9066, dec: 63.6701, mag: 3.37, color: 0xd0e6ff },

  // Perseus (英仙座)
  { id: 'mirfak', ra: 3.4054, dec: 49.8612, mag: 1.79, color: 0xfff1d4 },
  { id: 'algol', ra: 3.1361, dec: 40.9556, mag: 2.12, color: 0xd8ebff },
  { id: 'delta_per', ra: 3.7153, dec: 47.7875, mag: 3.01, color: 0xd4e8ff },
  { id: 'epsilon_per', ra: 3.9644, dec: 40.0102, mag: 2.89, color: 0xcce3ff },
  { id: 'zeta_per', ra: 3.9022, dec: 31.8836, mag: 2.85, color: 0xd0e6ff },

  // Pegasus (飞马座) & Andromeda (仙女座)
  { id: 'markab', ra: 23.0793, dec: 15.2053, mag: 2.49, color: 0xe2efff },
  { id: 'scheat', ra: 23.0629, dec: 28.0828, mag: 2.42, color: 0xffb982 },
  { id: 'algenib', ra: 0.2206, dec: 15.1836, mag: 2.83, color: 0xd0e6ff },
  { id: 'alpheratz', ra: 0.1398, dec: 29.0904, mag: 2.06, color: 0xdbeeff },
  { id: 'mirach', ra: 1.1622, dec: 35.6206, mag: 2.05, color: 0xffb982 },
  { id: 'almach', ra: 2.065, dec: 42.3297, mag: 2.1, color: 0xffcb8e },

  // Summer Triangle: Cygnus (天鹅座), Lyra (天琴座), Aquila (天鹰座)
  { id: 'deneb', ra: 20.6905, dec: 45.2803, mag: 1.25, color: 0xeef5ff },
  { id: 'sadr', ra: 20.3705, dec: 40.2567, mag: 2.2, color: 0xfff2d8 },
  { id: 'gienah_cyg', ra: 20.7702, dec: 33.9703, mag: 2.46, color: 0xffd7a1 },
  { id: 'delta_cyg', ra: 19.7496, dec: 45.1308, mag: 2.87, color: 0xe6f0ff },
  { id: 'albireo', ra: 19.512, dec: 27.9597, mag: 3.08, color: 0xffd7a1 },
  { id: 'vega', ra: 18.6156, dec: 38.7837, mag: 0.03, color: 0xdcecff },
  { id: 'altair', ra: 19.8464, dec: 8.8683, mag: 0.77, color: 0xedf4ff },
  { id: 'tarazed', ra: 19.771, dec: 10.6132, mag: 2.72, color: 0xffcf94 },
  { id: 'alshain', ra: 19.9219, dec: 6.4068, mag: 3.71, color: 0xffe4b8 },

  // Leo (狮子座)
  { id: 'regulus', ra: 10.1395, dec: 11.9672, mag: 1.35, color: 0xd6e8ff },
  { id: 'algieba', ra: 10.3329, dec: 19.8415, mag: 2.01, color: 0xffd59c },
  { id: 'zosma', ra: 11.2351, dec: 20.5237, mag: 2.56, color: 0xedf4ff },
  { id: 'denebola', ra: 11.8177, dec: 14.5721, mag: 2.14, color: 0xedf4ff },

  // Southern Hemisphere highlights: Crux (南十字座), Carina (船底座), Centaurus (半人马座), Scorpius (天蝎座)
  { id: 'acrux', ra: 12.4433, dec: -63.0991, mag: 0.77, color: 0xc8e2ff },
  { id: 'mimosa', ra: 12.7953, dec: -59.6888, mag: 1.25, color: 0xcce4ff },
  { id: 'gacrux', ra: 12.5194, dec: -57.1132, mag: 1.63, color: 0xffb57d },
  { id: 'imai', ra: 12.2524, dec: -58.7489, mag: 2.8, color: 0xd0e6ff },
  { id: 'canopus', ra: 6.3992, dec: -52.6957, mag: -0.74, color: 0xfff4df },
  { id: 'alpha_cen', ra: 14.6601, dec: -60.834, mag: -0.01, color: 0xffe8ba },
  { id: 'hadar', ra: 14.0637, dec: -60.373, mag: 0.61, color: 0xc8e2ff },
  { id: 'achernar', ra: 1.6286, dec: -57.2368, mag: 0.46, color: 0xcbe3ff },
  { id: 'fomalhaut', ra: 22.9608, dec: -29.6222, mag: 1.16, color: 0xebf3ff },
  { id: 'antares', ra: 16.4901, dec: -26.432, mag: 1.09, color: 0xff9e68 },
  { id: 'arcturus', ra: 14.261, dec: 19.1824, mag: -0.05, color: 0xffc688 },
  { id: 'spica', ra: 13.4199, dec: -11.1614, mag: 0.97, color: 0xcce3ff },
];

// Constellation stick-figure segments referencing star IDs above
export const CONSTELLATION_LINES = [
  // Orion
  ['betelgeuse', 'bellatrix'],
  ['bellatrix', 'mintaka'],
  ['mintaka', 'alnilam'],
  ['alnilam', 'alnitak'],
  ['alnitak', 'betelgeuse'],
  ['mintaka', 'rigel'],
  ['alnitak', 'saiph'],
  ['rigel', 'saiph'],
  ['betelgeuse', 'meissa'],
  ['bellatrix', 'meissa'],

  // Canis Major
  ['sirius', 'mirzam'],
  ['sirius', 'wezen'],
  ['wezen', 'adhara'],
  ['wezen', 'aludra'],

  // Canis Minor
  ['procyon', 'gomeisa'],

  // Taurus
  ['aldebaran', 'hyadum1'],
  ['hyadum1', 'ain'],
  ['aldebaran', 'tianguan'],
  ['ain', 'elnath'],

  // Auriga
  ['capella', 'menkalinan'],
  ['menkalinan', 'mahasim'],
  ['mahasim', 'elnath'],
  ['elnath', 'hassaleh'],
  ['hassaleh', 'capella'],

  // Gemini
  ['castor', 'pollux'],
  ['castor', 'mebsuta'],
  ['mebsuta', 'tejat'],
  ['pollux', 'wasat'],
  ['wasat', 'alhena'],

  // Ursa Major (Big Dipper)
  ['dubhe', 'merak'],
  ['merak', 'phecda'],
  ['phecda', 'megrez'],
  ['megrez', 'dubhe'],
  ['megrez', 'alioth'],
  ['alioth', 'mizar'],
  ['mizar', 'alkaid'],

  // Ursa Minor (Little Dipper)
  ['polaris', 'yildun'],
  ['yildun', 'epsilon_umi'],
  ['epsilon_umi', 'zeta_umi'],
  ['zeta_umi', 'kochab'],
  ['kochab', 'pherkad'],
  ['pherkad', 'eta_umi'],
  ['eta_umi', 'zeta_umi'],

  // Cassiopeia (W shape)
  ['caph', 'schedar'],
  ['schedar', 'gamma_cas'],
  ['gamma_cas', 'ruchbah'],
  ['ruchbah', 'segin'],

  // Perseus
  ['algol', 'mirfak'],
  ['mirfak', 'delta_per'],
  ['delta_per', 'epsilon_per'],
  ['epsilon_per', 'zeta_per'],

  // Pegasus + Andromeda
  ['alpheratz', 'scheat'],
  ['scheat', 'markab'],
  ['markab', 'algenib'],
  ['algenib', 'alpheratz'],
  ['alpheratz', 'mirach'],
  ['mirach', 'almach'],

  // Cygnus (Northern Cross)
  ['deneb', 'sadr'],
  ['sadr', 'albireo'],
  ['delta_cyg', 'sadr'],
  ['sadr', 'gienah_cyg'],

  // Aquila
  ['tarazed', 'altair'],
  ['altair', 'alshain'],

  // Leo
  ['regulus', 'algieba'],
  ['algieba', 'zosma'],
  ['zosma', 'denebola'],
  ['denebola', 'regulus'],

  // Crux (Southern Cross)
  ['gacrux', 'acrux'],
  ['imai', 'mimosa'],

  // Centaurus pointers
  ['alpha_cen', 'hadar'],
];

/**
 * Compute Local Sidereal Time in degrees (0..360) for a given Date and observer longitude (deg, East positive).
 */
export function getLocalSiderealTimeDeg(date, lonDeg) {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const d = jd - 2451545.0;
  const gmst = 280.46061837 + 360.98564736629 * d;
  return (((gmst + lonDeg) % 360) + 360) % 360;
}

/**
 * Convert equatorial (RA in hours, Dec in degrees) to local horizontal (altitude & azimuth in radians).
 * Azimuth is measured clockwise from North (0 = N, PI/2 = E, PI = S, 3PI/2 = W).
 */
export function equatorialToHorizontal(raHours, decDeg, latDeg, lstDeg) {
  const latRad = latDeg * DEG2RAD;
  const decRad = decDeg * DEG2RAD;
  const raDeg = raHours * 15;
  const haRad = (lstDeg - raDeg) * DEG2RAD;

  const sinAlt =
    Math.sin(latRad) * Math.sin(decRad) +
    Math.cos(latRad) * Math.cos(decRad) * Math.cos(haRad);
  const altRad = Math.asin(Math.max(-1, Math.min(1, sinAlt)));

  const y = -Math.cos(decRad) * Math.sin(haRad);
  const x =
    Math.sin(decRad) * Math.cos(latRad) -
    Math.cos(decRad) * Math.sin(latRad) * Math.cos(haRad);
  const azRad = Math.atan2(y, x);

  return { altRad, azRad };
}

/**
 * Map horizontal (altRad, azRad) to Three.js right-handed world coordinates:
 * South (-Z) behind the tree on initial camera view, North (+Z), West (+X), East (-X), Zenith (+Y).
 */
export function horizontalToWorld(altRad, azRad, radius = 1) {
  const cosAlt = Math.cos(altRad);
  return [
    -radius * cosAlt * Math.sin(azRad),
    radius * Math.sin(altRad),
    radius * cosAlt * Math.cos(azRad),
  ];
}

/**
 * Convert equatorial (RA hours, Dec deg) to a 3D unit vector in equatorial space:
 * X = (RA=0h, Dec=0°), Y = (RA=6h, Dec=0°), Z = North Celestial Pole (Dec=+90°).
 */
export function equatorialUnitVector(raHours, decDeg) {
  const raRad = raHours * 15 * DEG2RAD;
  const decRad = decDeg * DEG2RAD;
  const cosDec = Math.cos(decRad);
  return [
    cosDec * Math.cos(raRad),
    cosDec * Math.sin(raRad),
    Math.sin(decRad),
  ];
}

/**
 * Compute the right-handed orthonormal world basis { eX, eY, eZ } for the equatorial celestial sphere
 * at a given UTC Date and observer latitude/longitude, plus the real Galactic North Pole vector.
 */
export function computeCelestialBasis(date, latDeg, lonDeg) {
  const lstDeg = getLocalSiderealTimeDeg(date, lonDeg);

  const hX = equatorialToHorizontal(0, 0, latDeg, lstDeg);
  const hY = equatorialToHorizontal(6, 0, latDeg, lstDeg);
  const hZ = equatorialToHorizontal(0, 90, latDeg, lstDeg);

  // Galactic North Pole (J2000): RA = 12h 51.4m (12.857h), Dec = +27.13°
  const hGal = equatorialToHorizontal(12.857, 27.13, latDeg, lstDeg);

  return {
    lstDeg,
    eX: horizontalToWorld(hX.altRad, hX.azRad, 1),
    eY: horizontalToWorld(hY.altRad, hY.azRad, 1),
    eZ: horizontalToWorld(hZ.altRad, hZ.azRad, 1),
    galacticAxis: horizontalToWorld(hGal.altRad, hGal.azRad, 1),
  };
}

export function formatCoordLabel(lat, lon) {
  const latStr = `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'}`;
  const lonStr = `${Math.abs(lon).toFixed(1)}°${lon >= 0 ? 'E' : 'W'}`;
  return `${latStr}, ${lonStr}`;
}

export { DEG2RAD, RAD2DEG };
