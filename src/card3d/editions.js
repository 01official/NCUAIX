/**
 * Collectible 3D Greeting Card Editions:
 *   - 6 vintage Christmas Postcard editions inspired by illustrated winter postcards
 *   - 1 layered paper-cutout Winter Moonlight edition (dongliang1993/3d-card-master)
 *
 * Each edition defines its cover theme, postcard vignette/stamp crop regions,
 * paired inside-page stationery border, poetic motto, lighting accent, and
 * sculpted 3D wax seal & satin ribbon palette.
 */

export const CARD_EDITIONS = [
  {
    id: 'nutcracker',
    label: '胡桃夹子',
    mode: 'postcard',
    artSrc: './card-art/editions/nutcracker.jpg',
    vignetteCrop: [0.22, 0.04, 0.56, 0.92],
    stampCrop: [0.08, 0.14, 0.34, 0.78],
    coverStyle: 'ivory-bows',
    titleLine: 'Christmas Post',
    subtitleLine: 'NO. 01 · NUTCRACKER & PINE',
    motto: 'A little Christmas magic, just for you.',
    stampDenom: '25¢',
    inkHex: '#2c1f18',
    accentHex: '#9a242c',
    glowColor: '#ffd27a',
    particlesKind: 'gold',
    wax: {
      colorHex: '#841821',
      deepHex: '#4f0c12',
      goldHex: '#e7c77a',
      ribbonHex: '#9e242c',
      emblem: 'star',
    },
  },
  {
    id: 'postoffice',
    label: '红砖邮局',
    mode: 'postcard',
    artSrc: './card-art/editions/postoffice.jpg',
    vignetteCrop: [0.14, 0.06, 0.54, 0.90],
    stampCrop: [0.58, 0.12, 0.36, 0.80],
    coverStyle: 'candy-crimson',
    titleLine: 'Christmas Post',
    subtitleLine: 'NO. 02 · WINTER POST OFFICE',
    motto: 'Wishing you a cozy winter.',
    stampDenom: '18¢',
    inkHex: '#23272c',
    accentHex: '#a8222e',
    glowColor: '#ffe099',
    particlesKind: 'snow',
    wax: {
      colorHex: '#1d4b3a',
      deepHex: '#102b20',
      goldHex: '#e8cd82',
      ribbonHex: '#a8222e',
      emblem: 'pine',
    },
  },
  {
    id: 'polarbear',
    label: '极地白熊',
    mode: 'postcard',
    artSrc: './card-art/editions/polarbear.jpg',
    vignetteCrop: [0.46, 0.08, 0.48, 0.88],
    stampCrop: [0.52, 0.34, 0.36, 0.56],
    coverStyle: 'lace-crimson',
    titleLine: 'Christmas Post',
    subtitleLine: 'NO. 03 · NORTHERN HUGS',
    motto: 'Warm wishes and bear hugs this Christmas.',
    stampDenom: '30¢',
    inkHex: '#2b201c',
    accentHex: '#a8202c',
    glowColor: '#ffd480',
    particlesKind: 'gold',
    wax: {
      colorHex: '#9d1c26',
      deepHex: '#5c0b12',
      goldHex: '#ecc979',
      ribbonHex: '#b82430',
      emblem: 'snowflake',
    },
  },
  {
    id: 'window',
    label: '暖窗松影',
    mode: 'postcard',
    artSrc: './card-art/editions/window.jpg',
    vignetteCrop: [0.28, 0.06, 0.46, 0.84],
    stampCrop: [0.46, 0.16, 0.28, 0.66],
    coverStyle: 'botanical-toile',
    titleLine: 'Christmas Post',
    subtitleLine: 'NO. 04 · HEARTHSIDE WINDOW',
    motto: 'May a warm light welcome you home.',
    stampDenom: '20¢',
    inkHex: '#232833',
    accentHex: '#4b5b78',
    glowColor: '#ffcb74',
    particlesKind: 'snow',
    wax: {
      colorHex: '#223b62',
      deepHex: '#122139',
      goldHex: '#ebd493',
      ribbonHex: '#3b5478',
      emblem: 'star',
    },
  },
  {
    id: 'woodland',
    label: '森林红伞',
    mode: 'postcard',
    artSrc: './card-art/editions/woodland.jpg',
    vignetteCrop: [0.18, 0.06, 0.64, 0.88],
    stampCrop: [0.26, 0.10, 0.48, 0.72],
    coverStyle: 'dusty-rose',
    titleLine: 'Christmas Post',
    subtitleLine: 'NO. 05 · WOODLAND BIRDSONG',
    motto: 'May your Christmas begin with birdsong.',
    stampDenom: '15¢',
    inkHex: '#2e2422',
    accentHex: '#8d534f',
    glowColor: '#ffe3a8',
    particlesKind: 'snow',
    wax: {
      colorHex: '#9c7435',
      deepHex: '#5c4119',
      goldHex: '#f5dc96',
      ribbonHex: '#8a5a56',
      emblem: 'holly',
    },
  },
  {
    id: 'kittens',
    label: '绒猫饰松',
    mode: 'postcard',
    artSrc: './card-art/editions/kittens.jpg',
    vignetteCrop: [0.16, 0.06, 0.68, 0.88],
    stampCrop: [0.22, 0.14, 0.54, 0.76],
    coverStyle: 'blush-stripe',
    titleLine: 'Christmas Post',
    subtitleLine: 'NO. 06 · KITTENS & TREE',
    motto: 'Merry Christmas! Warm love from the winter pine.',
    stampDenom: '24¢',
    inkHex: '#2e2223',
    accentHex: '#a34853',
    glowColor: '#ffd991',
    particlesKind: 'gold',
    wax: {
      colorHex: '#9b3a4a',
      deepHex: '#5a1d28',
      goldHex: '#efd08a',
      ribbonHex: '#a64652',
      emblem: 'bell',
    },
  },
  {
    id: 'moonlight',
    label: '寒夜月华',
    mode: 'papercut',
    artSrc: null,
    vignetteCrop: [0.18, 0.12, 0.64, 0.68],
    stampCrop: [0.22, 0.18, 0.56, 0.56],
    coverStyle: 'papercut',
    titleLine: 'Winter Moonlight',
    subtitleLine: 'NO. 07 · SILENT NIGHT',
    motto: 'Silent night, starlight & evergreen.',
    stampDenom: '35¢',
    inkHex: '#232833',
    accentHex: '#8c6e42',
    glowColor: '#ffd27a',
    particlesKind: 'snow',
    wax: {
      colorHex: '#6d1d34',
      deepHex: '#3c0c1b',
      goldHex: '#edd082',
      ribbonHex: '#8b2d44',
      emblem: 'snowflake',
    },
  },
];

export function getEditionById(id) {
  return CARD_EDITIONS.find((ed) => ed.id === id) || CARD_EDITIONS[0];
}

export function getNextEditionId(id) {
  const idx = CARD_EDITIONS.findIndex((ed) => ed.id === id);
  const next = idx >= 0 ? (idx + 1) % CARD_EDITIONS.length : 0;
  return CARD_EDITIONS[next].id;
}

export function resolveEditionForWish(wish, index = -1) {
  if (typeof index === 'number' && index >= 0) {
    return CARD_EDITIONS[index % CARD_EDITIONS.length];
  }
  const seedStr = `${wish?.id || ''}|${wish?.text || ''}`;
  let hash = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  return CARD_EDITIONS[hash % CARD_EDITIONS.length];
}
