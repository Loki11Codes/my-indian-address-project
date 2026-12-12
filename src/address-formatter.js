/**
 * Indian Address Specification (v1.4) Formatter & Auditor
 *
 * Enforces all locked v1.4 rules:
 *  1. Outside-In Line 1 with banned shorthand expansion, Kerala dotless municipal
 *     code whitelisting (TC, CC, MC, VP), Goa P.T. Sheet No. whitelisting,
 *     dependent-cadastral preservation vs. Municipal Door suppression, and
 *     bare "No." dropping on door numbers and interior units.
 *  2. Quarantined landmarks in parentheses at end of Street (or Micro-Locality).
 *  3. Strict Settlement vs. Revenue line separation.
 *  4. Exact state sub-district labels, Municipal/Industrial/NAC/root-match
 *     sub-district suppression, umbrella metro collapse, and Revenue/UT dedup.
 *  5. Standardized Footer (bare States, "UT " prefix, "NCT Delhi", " – " + 3+3 PIN,
 *     NON_POSTAL, and MILITARY_POSTAL), with trailing commas on all non-footer lines.
 *  6. DIGIPIN v2.0 stays strictly in metadata — never injected into postal text.
 */

import { encodeDigipin, formatDigipinDisplay } from './digipin.js';

export const ADDRESS_MODES = Object.freeze({
  CIVILIAN: 'CIVILIAN',
  NON_POSTAL: 'NON_POSTAL',
  MILITARY_POSTAL: 'MILITARY_POSTAL',
});

/**
 * Canonical State / UT registry (28 States + 7 UTs + NCT Delhi = 36).
 */
export const JURISDICTIONS = Object.freeze([
  // 28 States
  { code: 'AP', name: 'Andhra Pradesh', kind: 'STATE', subDistrictLabel: 'Mandal' },
  { code: 'AR', name: 'Arunachal Pradesh', kind: 'STATE', subDistrictLabel: 'Circle' },
  { code: 'AS', name: 'Assam', kind: 'STATE', subDistrictLabel: 'Revenue Circle' },
  { code: 'BR', name: 'Bihar', kind: 'STATE', subDistrictLabel: 'C.D. Block' },
  { code: 'CG', name: 'Chhattisgarh', kind: 'STATE', subDistrictLabel: 'Tehsil', aliases: ['CT'] },
  { code: 'GA', name: 'Goa', kind: 'STATE', subDistrictLabel: 'Taluk' },
  { code: 'GJ', name: 'Gujarat', kind: 'STATE', subDistrictLabel: 'Taluka' },
  { code: 'HR', name: 'Haryana', kind: 'STATE', subDistrictLabel: 'Tehsil' },
  { code: 'HP', name: 'Himachal Pradesh', kind: 'STATE', subDistrictLabel: 'Tehsil', allowSubTehsil: true },
  { code: 'JH', name: 'Jharkhand', kind: 'STATE', subDistrictLabel: 'C.D. Block' },
  { code: 'KA', name: 'Karnataka', kind: 'STATE', subDistrictLabel: 'Taluk' },
  { code: 'KL', name: 'Kerala', kind: 'STATE', subDistrictLabel: 'Taluk' },
  { code: 'MP', name: 'Madhya Pradesh', kind: 'STATE', subDistrictLabel: 'Tehsil' },
  { code: 'MH', name: 'Maharashtra', kind: 'STATE', subDistrictLabel: 'Taluka' },
  { code: 'MN', name: 'Manipur', kind: 'STATE', subDistrictLabel: 'Sub-Division' },
  { code: 'ML', name: 'Meghalaya', kind: 'STATE', subDistrictLabel: 'C.D. Block' },
  { code: 'MZ', name: 'Mizoram', kind: 'STATE', subDistrictLabel: 'R.D. Block' },
  { code: 'NL', name: 'Nagaland', kind: 'STATE', subDistrictLabel: 'Circle' },
  { code: 'OD', name: 'Odisha', kind: 'STATE', subDistrictLabel: 'Tehsil', aliases: ['OR', 'Orissa'] },
  { code: 'PB', name: 'Punjab', kind: 'STATE', subDistrictLabel: 'Tehsil' },
  { code: 'RJ', name: 'Rajasthan', kind: 'STATE', subDistrictLabel: 'Tehsil' },
  { code: 'SK', name: 'Sikkim', kind: 'STATE', subDistrictLabel: 'Sub-Division' },
  { code: 'TN', name: 'Tamil Nadu', kind: 'STATE', subDistrictLabel: 'Taluk' },
  { code: 'TS', name: 'Telangana', kind: 'STATE', subDistrictLabel: 'Mandal', aliases: ['TG'] },
  { code: 'TR', name: 'Tripura', kind: 'STATE', subDistrictLabel: 'Sub-Division' },
  { code: 'UP', name: 'Uttar Pradesh', kind: 'STATE', subDistrictLabel: 'Tehsil' },
  { code: 'UK', name: 'Uttarakhand', kind: 'STATE', subDistrictLabel: 'Tehsil', aliases: ['UA', 'UT'] },
  { code: 'WB', name: 'West Bengal', kind: 'STATE', subDistrictLabel: 'C.D. Block' },
  // 7 Union Territories
  {
    code: 'AN',
    name: 'Andaman and Nicobar Islands',
    kind: 'UT',
    subDistrictLabel: 'Tehsil',
    aliases: ['A&N Islands', 'Andaman & Nicobar Islands', 'UT Andaman and Nicobar Islands'],
  },
  {
    code: 'CH',
    name: 'Chandigarh',
    kind: 'UT',
    subDistrictLabel: 'Tehsil',
    aliases: ['UT Chandigarh'],
  },
  {
    code: 'DNHDD',
    name: 'Dadra and Nagar Haveli and Daman and Diu',
    kind: 'UT',
    subDistrictLabel: 'Taluka',
    aliases: [
      'DH',
      'DD',
      'DN',
      'DNH',
      'Daman and Diu',
      'Dadra & Nagar Haveli and Daman & Diu',
      'UT Dadra and Nagar Haveli and Daman and Diu',
    ],
  },
  {
    code: 'JK',
    name: 'Jammu and Kashmir',
    kind: 'UT',
    subDistrictLabel: 'Tehsil',
    aliases: ['J&K', 'Jammu & Kashmir', 'UT Jammu and Kashmir'],
  },
  {
    code: 'LA',
    name: 'Ladakh',
    kind: 'UT',
    subDistrictLabel: 'Tehsil',
    aliases: ['UT Ladakh'],
  },
  {
    code: 'LD',
    name: 'Lakshadweep',
    kind: 'UT',
    subDistrictLabel: 'Sub-Division',
    aliases: ['UT Lakshadweep'],
  },
  {
    code: 'PY',
    name: 'Puducherry',
    kind: 'UT',
    subDistrictLabel: 'Taluk',
    aliases: ['Pondicherry', 'UT Puducherry'],
  },
  // NCT Delhi
  {
    code: 'DL',
    name: 'Delhi',
    kind: 'NCT',
    subDistrictLabel: 'Tehsil',
    aliases: ['NCT Delhi', 'NCT of Delhi', 'National Capital Territory of Delhi', 'New Delhi'],
  },
]);

const JURISDICTION_LOOKUP = (() => {
  const map = new Map();
  for (const entry of JURISDICTIONS) {
    map.set(entry.code.toLowerCase(), entry);
    map.set(entry.name.toLowerCase(), entry);
    if (entry.kind === 'UT') {
      map.set(`ut ${entry.name.toLowerCase()}`, entry);
    }
    for (const alias of entry.aliases || []) {
      map.set(alias.toLowerCase(), entry);
    }
  }
  return map;
})();

const SUPPRESSED_LOCAL_BODY_TYPES = new Set([
  'MUNICIPAL_CORPORATION',
  'MUNICIPAL CORPORATION',
  'M.CORP',
  'CORPORATION',
  'INDUSTRIAL_TOWNSHIP',
  'INDUSTRIAL TOWNSHIP',
  'NOTIFIED_AREA_COMMITTEE',
  'NOTIFIED AREA COMMITTEE',
  'NAC',
]);

const UMBRELLA_METRO_COLLAPSE = [
  {
    pattern:
      /^(?:greater\s+bengaluru\s+authority|gba|bbmp|bruhat\s+bengaluru\s+mahanagara\s+palike|bengaluru\s+(?:central|north|south|east|west)\s+city\s+corporation)$/i,
    metro: 'Bengaluru',
  },
  {
    pattern:
      /^(?:municipal\s+corporation\s+of\s+delhi|mcd|(?:north|south|east)\s+delhi\s+municipal\s+corporation)$/i,
    metro: 'Delhi',
  },
  {
    pattern:
      /^(?:brihanmumbai\s+municipal\s+corporation|bmc|municipal\s+corporation\s+of\s+greater\s+mumbai)$/i,
    metro: 'Mumbai',
  },
  {
    pattern: /^(?:greater\s+chennai\s+corporation|gcc)$/i,
    metro: 'Chennai',
  },
  {
    pattern: /^(?:greater\s+hyderabad\s+municipal\s+corporation|ghmc)$/i,
    metro: 'Hyderabad',
  },
  {
    pattern: /^(?:kolkata\s+municipal\s+corporation|kmc)$/i,
    metro: 'Kolkata',
  },
  {
    pattern: /^(.+?)\s+(?:central|north|south|east|west|suburban)\s+city\s+corporation$/i,
    metroGroup: 1,
  },
];

const QUALIFIER_TOKENS = new Set([
  'city',
  'urban',
  'rural',
  'sadar',
  'town',
  'proper',
  'suburban',
  'east',
  'west',
  'north',
  'south',
  'central',
  'cantonment',
]);

const REVENUE_SUFFIX_RE =
  /\s*(?:\(\s*)?(?:revenue\s+circle|c\.?\s*d\.?\s*block|r\.?\s*d\.?\s*block|sub-?division|sub-?tehsil|taluka|taluk|mandal|circle|tehsil|district|dist\.?)(?:\s*\))?\s*$/i;

const KERALA_DOTLESS_CODE_RE = /^(?:TC|CC|MC|VP)\s+\S+/i;
const DEPENDENT_PLOT_RE = /\b(?:Plot|Site|Chalta)\s+No\.?\b/i;
const PARENT_CADASTRAL_RE = /\b(?:Gat|Survey|Re-?Survey|Town\s+Survey|P\.T\.\s*Sheet)\s+No\.?\b/i;

function cleanText(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\s+/g, ' ').trim();
}

/**
 * Expand banned shorthands while preserving whitelisted codes (TC, CC, MC, VP, P.T. Sheet No.).
 * @param {string} raw
 * @returns {string}
 */
export function expandBannedShorthands(raw) {
  const input = cleanText(raw);
  if (!input) return '';

  // Protect Goa's whitelisted "P.T. Sheet No." during replacements
  const PT_TOKEN = '__GOA_PT_SHEET_NO__';
  let text = input.replace(/\bP\.?\s*T\.?\s*Sheet\s+No\.?/gi, PT_TOKEN);

  // Cadastral & house shorthands
  text = text
    .replace(/\bSy\.?\s*No\.?/gi, 'Survey No.')
    .replace(/\bR\.?\s*S\.?\s*No\.?/gi, 'Re-Survey No.')
    .replace(/\bT\.?\s*S\.?\s*No\.?/gi, 'Town Survey No.')
    .replace(/\bC\.?\s*T\.?\s*S\.?\s*No\.?/gi, 'City Survey No.')
    .replace(/\bKh\.?\s*No\.?/gi, 'Khasra No.')
    .replace(/\bH\.?\s*No\.?/gi, 'House No.');

  // Thoroughfare & place shorthands
  text = text
    .replace(/\bRd\.?(?=$|[\s,)])/gi, 'Road')
    .replace(/\bSt\.?(?=$|\s*(?:[,)]|\(|Extn\b|Extension\b|Cross\b|Main\b))/gi, 'Street')
    .replace(/\bCantt\.?(?=$|[\s,)])/gi, 'Cantonment')
    .replace(/\bR\.?\s*F\.?(?=$|[\s,)])/g, 'Reserve Forest');

  text = text.replaceAll(PT_TOKEN, 'P.T. Sheet No.');
  return cleanText(text);
}

/**
 * Resolve canonical state/UT metadata.
 * @param {string} stateInput
 */
export function resolveJurisdiction(stateInput) {
  const cleaned = cleanText(stateInput);
  if (!cleaned) return null;
  return JURISDICTION_LOOKUP.get(cleaned.toLowerCase()) || null;
}

/**
 * Return exact sub-district label for a state/UT.
 * @param {string} stateInput
 * @param {string} [requestedType]
 * @returns {string}
 */
export function getSubDistrictLabel(stateInput, requestedType = '') {
  const jurisdiction = resolveJurisdiction(stateInput);
  if (!jurisdiction) {
    return 'Tehsil';
  }
  if (
    jurisdiction.allowSubTehsil &&
    /sub-?\s*tehsil/i.test(cleanText(requestedType))
  ) {
    return 'Sub-Tehsil';
  }
  return jurisdiction.subDistrictLabel;
}

/**
 * Normalize a door number, dropping bare "No." / "Door No." / "New No." while preserving
 * Kerala dotless codes (TC, CC, MC, VP) and House No. / Plot No. / Site No. / Chalta No.
 * @param {string} rawDoor
 * @returns {string}
 */
function normalizeDoorNumber(rawDoor) {
  let door = expandBannedShorthands(rawDoor);
  if (!door) return '';

  // Whitelisted Kerala dotless municipal codes (TC, CC, MC, VP)
  if (KERALA_DOTLESS_CODE_RE.test(door)) {
    return door.replace(/^(TC|CC|MC|VP)\s+/i, (_, pfx) => `${pfx.toUpperCase()} `);
  }

  // Strip bare Door / New prefixes on municipal door numbers
  door = door.replace(/^(?:New\s+Door\s+No\.?|New\s+No\.?|Door\s+No\.?|D\.?\s*No\.?|No\.?)\s+/i, '');
  return cleanText(door);
}

/**
 * Normalize an interior unit (Flat A-1, Room 101, etc.) by dropping bare "No.".
 * @param {string} rawUnit
 * @returns {string}
 */
function normalizeInteriorUnit(rawUnit) {
  let unit = expandBannedShorthands(rawUnit);
  if (!unit) return '';
  unit = unit.replace(
    /\b(Flat|Room|Shop|Suite|Unit|Apartment|Apt|Office|Cabin|Villa|Block|Wing|Tower)\s+No\.?\s+/gi,
    '$1 '
  );
  unit = unit.replace(/^No\.?\s+/i, '');
  return cleanText(unit);
}

/**
 * Normalize Old Door Number value into X for "(Old No. X)".
 * @param {string} rawOld
 * @returns {string}
 */
function normalizeOldDoorNumber(rawOld) {
  let oldVal = cleanText(rawOld);
  if (!oldVal) return '';
  oldVal = oldVal.replace(/^\(?\s*(?:Old\s+Door\s+No\.?|Old\s+No\.?|No\.?)\s*/i, '').replace(/\)$/, '');
  return cleanText(oldVal);
}

/**
 * Normalize a Plot / Site / Chalta designation.
 * @param {string} rawPlot
 * @param {'Plot'|'Site'|'Chalta'} kind
 * @returns {string}
 */
function normalizePlotDesignation(rawPlot, kind = 'Plot') {
  const expanded = expandBannedShorthands(rawPlot);
  if (!expanded) return '';
  if (DEPENDENT_PLOT_RE.test(expanded)) {
    return expanded.replace(/\b(Plot|Site|Chalta)\s+No\.?\s*/gi, (_, k) => {
      const title = k.charAt(0).toUpperCase() + k.slice(1).toLowerCase();
      return `${title} No. `;
    });
  }
  const stripped = expanded.replace(/^No\.?\s+/i, '');
  return `${kind} No. ${stripped}`;
}

/**
 * Collapse umbrella metro sub-corporations (e.g. Greater Bengaluru Authority's 5 city corporations)
 * to the parent metro name.
 * @param {string} name
 * @returns {{ name: string, collapsedFrom: string | null, isCorporation: boolean }}
 */
export function collapseUmbrellaMetro(name) {
  const cleaned = cleanText(name);
  if (!cleaned) return { name: '', collapsedFrom: null, isCorporation: false };

  for (const rule of UMBRELLA_METRO_COLLAPSE) {
    const match = cleaned.match(rule.pattern);
    if (match) {
      const metro = rule.metro || cleanText(match[rule.metroGroup]);
      return {
        name: metro,
        collapsedFrom: cleaned.toLowerCase() !== metro.toLowerCase() ? cleaned : null,
        isCorporation: true,
      };
    }
  }
  return { name: cleaned, collapsedFrom: null, isCorporation: false };
}

/**
 * Strip revenue labels and directional/status qualifiers for root matching.
 * @param {string} value
 * @returns {string}
 */
export function stripQualifiersAndLabels(value) {
  let s = cleanText(value);
  if (!s) return '';
  s = s.replace(REVENUE_SUFFIX_RE, '');
  const tokens = s.split(/\s+/).filter((tok) => !QUALIFIER_TOKENS.has(tok.toLowerCase()));
  return tokens.join(' ').trim().toLowerCase();
}

function stripRevenueLabelOnly(value) {
  return cleanText(value).replace(REVENUE_SUFFIX_RE, '').trim();
}

/**
 * Format 6-digit Indian PIN code with 3+3 space grouping (e.g. "560 002").
 * @param {string|number} pin
 * @returns {string}
 */
export function formatPinCode(pin) {
  const digits = String(pin ?? '').replace(/\D/g, '');
  if (digits.length !== 6) {
    throw new RangeError(`PIN code must contain exactly 6 digits; got "${pin}".`);
  }
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)}`;
}

/**
 * Format an address strictly according to Indian Address Specification (v1.4).
 *
 * @param {object} input
 * @returns {{
 *   formatted: string,
 *   lines: string[],
 *   audit: object,
 *   metadata: object,
 * }}
 */
export function formatIndianAddress(input = {}) {
  const mode = Object.values(ADDRESS_MODES).includes(input.mode)
    ? input.mode
    : ADDRESS_MODES.CIVILIAN;

  const audit = {
    specVersion: '1.4',
    mode,
    cadastralSuppressed: false,
    suppressedCadastralNo: null,
    collapsedCorporationFrom: null,
    subDistrictSuppressed: false,
    subDistrictSuppressionReason: null,
    districtDroppedForUt: false,
    quarantinedLandmarkTarget: null,
    warnings: [],
  };

  // --- DIGIPIN metadata (NEVER injected into printed postal lines) ---
  let digipin = null;
  let digipinFormatted = null;
  if (Number.isFinite(input.lat) && Number.isFinite(input.lon)) {
    digipin = encodeDigipin(input.lat, input.lon);
    digipinFormatted = formatDigipinDisplay(digipin, true);
  }

  // --- Line 1 (Outside-In) ---
  const cadastralExpanded = expandBannedShorthands(input.cadastralNo);
  const rawDoorNo = cleanText(input.doorNo);
  const normalizedDoor = normalizeDoorNumber(rawDoorNo);
  const oldDoor = normalizeOldDoorNumber(input.oldDoorNo);

  const explicitPlot = input.chaltaNo
    ? normalizePlotDesignation(input.chaltaNo, 'Chalta')
    : input.siteNo
      ? normalizePlotDesignation(input.siteNo, 'Site')
      : input.plotNo
        ? normalizePlotDesignation(input.plotNo, 'Plot')
        : '';

  const doorIsPlot = DEPENDENT_PLOT_RE.test(normalizedDoor);
  const plotPart = explicitPlot || (doorIsPlot ? normalizedDoor : '');
  const doorPart = doorIsPlot ? '' : normalizedDoor;

  let doorPlotCombined = '';
  if (plotPart && doorPart) {
    doorPlotCombined = oldDoor ? `${plotPart}, ${doorPart} (Old No. ${oldDoor})` : `${plotPart}, ${doorPart}`;
  } else if (plotPart) {
    doorPlotCombined = oldDoor ? `${plotPart} (Old No. ${oldDoor})` : plotPart;
  } else if (doorPart) {
    doorPlotCombined = oldDoor ? `${doorPart} (Old No. ${oldDoor})` : doorPart;
  }

  const hasMunicipalDoor = Boolean(doorPart);
  const hasDependentPlot = Boolean(plotPart);
  const isParentCadastral = PARENT_CADASTRAL_RE.test(cadastralExpanded);

  let includeCadastral = Boolean(cadastralExpanded);
  if (cadastralExpanded && hasMunicipalDoor && !(hasDependentPlot && isParentCadastral)) {
    includeCadastral = false;
    audit.cadastralSuppressed = true;
    audit.suppressedCadastralNo = cadastralExpanded;
  }

  const line1Parts = [];
  if (includeCadastral) line1Parts.push(cadastralExpanded);
  if (doorPlotCombined) line1Parts.push(doorPlotCombined);
  if (cleanText(input.premiseName)) line1Parts.push(expandBannedShorthands(input.premiseName));
  if (cleanText(input.towerOrWing)) line1Parts.push(normalizeInteriorUnit(input.towerOrWing));
  if (cleanText(input.floor)) line1Parts.push(expandBannedShorthands(input.floor));
  if (cleanText(input.unit)) line1Parts.push(normalizeInteriorUnit(input.unit));

  const line1 = line1Parts.join(', ');

  // --- MILITARY_POSTAL short-circuit after Line 1 ---
  if (mode === ADDRESS_MODES.MILITARY_POSTAL) {
    const apo = cleanText(input.apo || '56 APO').replace(/^c\/o\s+/i, '');
    const pinFormatted = formatPinCode(input.pin);
    const lines = [];
    if (line1) lines.push(`${line1},`);
    lines.push(`c/o ${apo},`);
    lines.push(`PIN \u2013 ${pinFormatted}`);

    return {
      formatted: lines.join('\n'),
      lines,
      audit,
      metadata: {
        digipin,
        digipinFormatted,
        lat: Number.isFinite(input.lat) ? input.lat : null,
        lon: Number.isFinite(input.lon) ? input.lon : null,
        pin: pinFormatted.replace(/\s+/g, ''),
        apo,
      },
    };
  }

  // --- Street, Micro-Locality, and Quarantined Landmark ---
  let street = expandBannedShorthands(input.street);
  let microLocality = expandBannedShorthands(input.microLocality);
  const rawLandmark = cleanText(input.landmark).replace(/^\((.*)\)$/, '$1').trim();
  const landmark = expandBannedShorthands(rawLandmark);

  if (landmark) {
    if (street) {
      street = `${street} (${landmark})`;
      audit.quarantinedLandmarkTarget = 'street';
    } else if (microLocality) {
      microLocality = `${microLocality} (${landmark})`;
      audit.quarantinedLandmarkTarget = 'microLocality';
    } else {
      audit.quarantinedLandmarkTarget = 'omitted_no_anchor';
      audit.warnings.push('Landmark omitted because neither Street nor Micro-Locality was provided.');
    }
  }

  // --- Settlement, Main Locality & Umbrella Metro Collapse ---
  const corpCollapse = collapseUmbrellaMetro(input.localBody || input.corporation || '');
  const settlementCollapse = collapseUmbrellaMetro(input.settlement || '');

  let settlement = settlementCollapse.name;
  let collapsedFrom = settlementCollapse.collapsedFrom || corpCollapse.collapsedFrom;
  let isUmbrellaCorporation = settlementCollapse.isCorporation || corpCollapse.isCorporation;

  if (!settlement && corpCollapse.name) {
    settlement = corpCollapse.name;
  }
  if (collapsedFrom) {
    audit.collapsedCorporationFrom = collapsedFrom;
  }

  const mainLocalityRaw = expandBannedShorthands(input.mainLocality);
  const mainLocality =
    mainLocalityRaw && mainLocalityRaw.toLowerCase() !== settlement.toLowerCase()
      ? mainLocalityRaw
      : '';

  // --- Jurisdiction & Revenue Line ---
  const jurisdiction = resolveJurisdiction(input.state);
  const stateDisplay = jurisdiction
    ? jurisdiction.kind === 'UT'
      ? `UT ${jurisdiction.name}`
      : jurisdiction.kind === 'NCT'
        ? 'NCT Delhi'
        : jurisdiction.name
    : cleanText(input.state);

  const localBodyTypeUpper = cleanText(input.localBodyType || input.settlementType).toUpperCase();
  const isSuppressedLocalBody =
    Boolean(input.isMunicipalCorporation) ||
    isUmbrellaCorporation ||
    SUPPRESSED_LOCAL_BODY_TYPES.has(localBodyTypeUpper);

  const subDistrictRaw = cleanText(input.subDistrict);
  const subDistrictBase = stripRevenueLabelOnly(subDistrictRaw);
  const subDistrictRoot = stripQualifiersAndLabels(subDistrictBase);
  const settlementRoot = stripQualifiersAndLabels(settlement);

  const districtRaw = cleanText(input.district);
  const districtBase = stripRevenueLabelOnly(districtRaw);

  let includeSubDistrict = Boolean(subDistrictBase);

  if (includeSubDistrict && isSuppressedLocalBody) {
    includeSubDistrict = false;
    audit.subDistrictSuppressed = true;
    audit.subDistrictSuppressionReason = localBodyTypeUpper || 'MUNICIPAL_CORPORATION';
  } else if (includeSubDistrict && settlementRoot && subDistrictRoot && subDistrictRoot === settlementRoot) {
    includeSubDistrict = false;
    audit.subDistrictSuppressed = true;
    audit.subDistrictSuppressionReason = 'QUALIFIER_STRIPPED_ROOT_MATCH';
  } else if (
    includeSubDistrict &&
    districtBase &&
    subDistrictBase.toLowerCase() === districtBase.toLowerCase()
  ) {
    includeSubDistrict = false;
    audit.subDistrictSuppressed = true;
    audit.subDistrictSuppressionReason = 'REVENUE_PAIR_DEDUP';
  }

  let subDistrictFormatted = '';
  if (includeSubDistrict) {
    const label = getSubDistrictLabel(input.state, input.subDistrictType || subDistrictRaw);
    subDistrictFormatted = `${subDistrictBase} (${label})`;
  }

  let includeDistrict = Boolean(districtBase);
  if (
    includeDistrict &&
    jurisdiction &&
    jurisdiction.kind === 'UT' &&
    districtBase.toLowerCase() === jurisdiction.name.toLowerCase()
  ) {
    includeDistrict = false;
    audit.districtDroppedForUt = true;
  }

  const districtFormatted = includeDistrict ? `${districtBase} (Dist.)` : '';
  const revenueParts = [];
  if (subDistrictFormatted) revenueParts.push(subDistrictFormatted);
  if (districtFormatted) revenueParts.push(districtFormatted);
  const revenueLine = revenueParts.join(', ');

  // --- Footer ---
  let footerSuffix = '[NO POSTAL DELIVERY]';
  let pinClean = null;
  if (mode !== ADDRESS_MODES.NON_POSTAL) {
    const pinFormatted = formatPinCode(input.pin);
    footerSuffix = pinFormatted;
    pinClean = pinFormatted.replace(/\s+/g, '');
  }
  const footerLine = `${stateDisplay} \u2013 ${footerSuffix}`;

  // --- Assemble Lines (all non-footer lines end with trailing comma) ---
  const lines = [];
  if (line1) lines.push(`${line1},`);
  if (street) lines.push(`${street},`);
  if (microLocality) lines.push(`${microLocality},`);
  if (mainLocality) lines.push(`${mainLocality},`);
  if (settlement) lines.push(`${settlement},`);
  if (revenueLine) lines.push(`${revenueLine},`);
  lines.push(footerLine);

  return {
    formatted: lines.join('\n'),
    lines,
    audit,
    metadata: {
      digipin,
      digipinFormatted,
      lat: Number.isFinite(input.lat) ? input.lat : null,
      lon: Number.isFinite(input.lon) ? input.lon : null,
      pin: pinClean,
      stateCode: jurisdiction ? jurisdiction.code : null,
      stateDisplay,
    },
  };
}
