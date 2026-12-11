/**
 * India Post DIGIPIN v2.0 Encoder / Decoder
 *
 * Offline 10-level 4x4 hierarchical grid over:
 *   Latitude:  2.5°N to 38.5°N
 *   Longitude: 63.5°E to 99.5°E
 *
 * Stores bare 10-character code in metadata and formats display with
 * optional 3-4-3 space grouping (no hyphens).
 */

export const DIGIPIN_BOUNDS = Object.freeze({
  minLat: 2.5,
  maxLat: 38.5,
  minLon: 63.5,
  maxLon: 99.5,
});

export const DIGIPIN_LEVELS = 10;

export const DIGIPIN_GRID = Object.freeze([
  Object.freeze(['F', 'C', '9', '8']),
  Object.freeze(['J', '3', '2', '7']),
  Object.freeze(['K', '4', '5', '6']),
  Object.freeze(['L', 'M', 'P', 'T']),
]);

const CHAR_TO_POS = (() => {
  const map = new Map();
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      map.set(DIGIPIN_GRID[r][c], { row: r, col: c });
    }
  }
  return map;
})();

/**
 * Normalize a DIGIPIN string by removing spaces and uppercasing.
 * Note: DIGIPIN v2.0 uses space grouping rather than hyphens.
 * @param {string} code
 * @returns {string}
 */
export function normalizeDigipin(code) {
  if (typeof code !== 'string') {
    throw new TypeError('DIGIPIN must be a string.');
  }
  return code.replace(/\s+/g, '').toUpperCase();
}

/**
 * Validate whether a string is a valid 10-character DIGIPIN v2.0 code.
 * @param {string} code
 * @returns {boolean}
 */
export function isValidDigipin(code) {
  if (typeof code !== 'string') return false;
  if (code.includes('-')) return false;
  const clean = normalizeDigipin(code);
  if (clean.length !== DIGIPIN_LEVELS) return false;
  for (const ch of clean) {
    if (!CHAR_TO_POS.has(ch)) return false;
  }
  return true;
}

/**
 * Format a 10-character DIGIPIN for display with optional 3-4-3 space grouping (no hyphens).
 * @param {string} code
 * @param {boolean} [grouped=true]
 * @returns {string}
 */
export function formatDigipinDisplay(code, grouped = true) {
  if (typeof code !== 'string' || code.includes('-')) {
    throw new RangeError('Invalid DIGIPIN: hyphens are not allowed in DIGIPIN v2.0.');
  }
  const clean = normalizeDigipin(code);
  if (!isValidDigipin(clean)) {
    throw new RangeError(`Invalid DIGIPIN code: "${code}".`);
  }
  if (!grouped) return clean;
  return `${clean.slice(0, 3)} ${clean.slice(3, 7)} ${clean.slice(7, 10)}`;
}

/**
 * Encode latitude and longitude into a bare 10-character DIGIPIN v2.0 code.
 * @param {number} lat
 * @param {number} lon
 * @returns {string}
 */
export function encodeDigipin(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new TypeError('Latitude and longitude must be finite numbers.');
  }
  if (lat < DIGIPIN_BOUNDS.minLat || lat > DIGIPIN_BOUNDS.maxLat) {
    throw new RangeError(
      `Latitude ${lat} out of DIGIPIN range [${DIGIPIN_BOUNDS.minLat}, ${DIGIPIN_BOUNDS.maxLat}].`
    );
  }
  if (lon < DIGIPIN_BOUNDS.minLon || lon > DIGIPIN_BOUNDS.maxLon) {
    throw new RangeError(
      `Longitude ${lon} out of DIGIPIN range [${DIGIPIN_BOUNDS.minLon}, ${DIGIPIN_BOUNDS.maxLon}].`
    );
  }

  let { minLat, maxLat, minLon, maxLon } = DIGIPIN_BOUNDS;
  let code = '';

  for (let level = 0; level < DIGIPIN_LEVELS; level += 1) {
    const latDiv = (maxLat - minLat) / 4;
    const lonDiv = (maxLon - minLon) / 4;

    let row = 3 - Math.floor((lat - minLat) / latDiv);
    let col = Math.floor((lon - minLon) / lonDiv);

    if (row < 0) row = 0;
    if (row > 3) row = 3;
    if (col < 0) col = 0;
    if (col > 3) col = 3;

    code += DIGIPIN_GRID[row][col];

    const nextMaxLat = minLat + latDiv * (4 - row);
    const nextMinLat = minLat + latDiv * (3 - row);
    const nextMinLon = minLon + lonDiv * col;
    const nextMaxLon = nextMinLon + lonDiv;

    minLat = nextMinLat;
    maxLat = nextMaxLat;
    minLon = nextMinLon;
    maxLon = nextMaxLon;
  }

  return code;
}

/**
 * Decode a 10-character DIGIPIN v2.0 code (bare or space-grouped) into center coordinates and cell bounds.
 * @param {string} code
 * @returns {{ code: string, lat: number, lon: number, bounds: { minLat: number, maxLat: number, minLon: number, maxLon: number } }}
 */
export function decodeDigipin(code) {
  if (typeof code !== 'string' || code.includes('-')) {
    throw new RangeError('Invalid DIGIPIN: hyphens are not allowed in DIGIPIN v2.0.');
  }
  const clean = normalizeDigipin(code);
  if (!isValidDigipin(clean)) {
    throw new RangeError(`Invalid DIGIPIN code: "${code}".`);
  }

  let { minLat, maxLat, minLon, maxLon } = DIGIPIN_BOUNDS;

  for (const ch of clean) {
    const pos = CHAR_TO_POS.get(ch);
    const latDiv = (maxLat - minLat) / 4;
    const lonDiv = (maxLon - minLon) / 4;

    const nextMaxLat = minLat + latDiv * (4 - pos.row);
    const nextMinLat = minLat + latDiv * (3 - pos.row);
    const nextMinLon = minLon + lonDiv * pos.col;
    const nextMaxLon = nextMinLon + lonDiv;

    minLat = nextMinLat;
    maxLat = nextMaxLat;
    minLon = nextMinLon;
    maxLon = nextMaxLon;
  }

  return {
    code: clean,
    lat: Number(((minLat + maxLat) / 2).toFixed(6)),
    lon: Number(((minLon + maxLon) / 2).toFixed(6)),
    bounds: { minLat, maxLat, minLon, maxLon },
  };
}
