import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DIGIPIN_BOUNDS,
  decodeDigipin,
  encodeDigipin,
  formatDigipinDisplay,
  isValidDigipin,
} from '../src/digipin.js';
import {
  ADDRESS_MODES,
  expandBannedShorthands,
  formatIndianAddress,
  getSubDistrictLabel,
} from '../src/address-formatter.js';
import { DEMO_LOCATIONS, createSpatialResolver } from '../src/spatial-resolver.js';

function formatDemoPreset(presetId) {
  const loc = DEMO_LOCATIONS.find((d) => d.id === presetId);
  assert.ok(loc, `Demo location ${presetId} must exist`);
  return formatIndianAddress({
    ...loc.properties,
    ...(loc.properties.sampleLine1 || {}),
    lat: loc.lat,
    lon: loc.lon,
  });
}

test('Demo 1: GBA HQ Bengaluru collapses umbrella metro sub-corporation and suppresses Taluk & CTS', () => {
  const res = formatDemoPreset('gba-hq-bengaluru');
  assert.equal(res.audit.mode, 'CIVILIAN');
  assert.equal(res.audit.collapsedCorporationFrom, 'Bengaluru Central City Corporation');
  assert.equal(res.audit.cadastralSuppressed, true);
  assert.equal(res.audit.suppressedCadastralNo, 'City Survey No. 104');
  assert.equal(res.audit.subDistrictSuppressed, true);

  assert.deepEqual(res.lines, [
    '1, GBA Headquarters, Annexe Building, Central Wing, 2nd Floor, Room 204,',
    'Nrupathunga Road (Opposite Hudson Circle),',
    'Sampangi Rama Nagar,',
    'Bengaluru,',
    'Bengaluru Urban (Dist.),',
    'Karnataka \u2013 560 002',
  ]);
  assert.ok(!res.formatted.includes(res.metadata.digipin));
});

test('Demo 2: Kumbalgodu Bengaluru South keeps Survey No. (dependent Plot No.) and Bengaluru South (Taluk)', () => {
  const res = formatDemoPreset('kumbalgodu-bengaluru-south');
  assert.equal(res.audit.cadastralSuppressed, false);
  assert.equal(res.audit.subDistrictSuppressed, false);

  assert.deepEqual(res.lines, [
    'Survey No. 48/2, Plot No. 14, Kaveri Precision Works, Ground Floor, Unit 2,',
    'Mysuru Road (Near Kumbalgodu Gate),',
    'Kumbalgodu Industrial Area,',
    'Kumbalgodu,',
    'Bengaluru South (Taluk), Bengaluru Urban (Dist.),',
    'Karnataka \u2013 560 074',
  ]);
});

test('Demo 3: Sriharikota Second Launch Pad uses exact coordinates (DIGIPIN 4TC 98T2 K5F), mainLocality, settlement, and Mandal', () => {
  const res = formatDemoPreset('sriharikota-slp');
  assert.equal(res.audit.mode, 'CIVILIAN');
  assert.equal(res.audit.cadastralSuppressed, false);
  assert.equal(res.metadata.digipin, '4TC98T2K5F');
  assert.equal(res.metadata.digipinFormatted, '4TC 98T2 K5F');
  assert.deepEqual(res.lines, [
    'Satish Dhawan Space Centre, Second Launch Pad,',
    'Sriharikota,',
    'Shar Project,',
    'Sullurpeta (Mandal), Tirupati (Dist.),',
    'Andhra Pradesh \u2013 524 124',
  ]);
});

test('Demo 4: Fatorda Margao Goa preserves P.T. Sheet No. + Chalta No. and uses Goa (Taluk)', () => {
  const res = formatDemoPreset('fatorda-margao-goa');
  assert.equal(res.audit.cadastralSuppressed, false);
  assert.deepEqual(res.lines, [
    'P.T. Sheet No. 42, Chalta No. 15, Casa da Silva, 1st Floor, Flat A-1,',
    'Dr. Miranda Road (Near Pandit Jawaharlal Nehru Stadium),',
    'Fatorda,',
    'Margao,',
    'Salcete (Taluk), South Goa (Dist.),',
    'Goa \u2013 403 602',
  ]);
});

test('Demo 5: Pandakkal Mahe deduplicates Mahe Taluk inside Mahe (Dist.) and formats UT Puducherry footer', () => {
  const res = formatDemoPreset('pandakkal-mahe');
  assert.equal(res.audit.cadastralSuppressed, true);
  assert.equal(res.audit.subDistrictSuppressed, true);
  assert.equal(res.audit.subDistrictSuppressionReason, 'REVENUE_PAIR_DEDUP');

  assert.deepEqual(res.lines, [
    '18, Nalanda House,',
    'Pandakkal Main Road (Near Pandakkal Junction),',
    'Palloor,',
    'Pandakkal,',
    'Mahe (Dist.),',
    'UT Puducherry \u2013 673 310',
  ]);
});

test('Chennai Old/New door numbers format cleanly and suppress T.S. No.', () => {
  const res = formatIndianAddress({
    cadastralNo: 'T.S. No. 142/1',
    doorNo: 'New No. 21',
    oldDoorNo: 'Old No. 10',
    premiseName: 'Kapaleeshwarar Enclave',
    unit: 'Flat No. B-2',
    street: 'Luz Church Rd',
    landmark: 'Near Mylapore Tank',
    microLocality: 'Mylapore',
    settlement: 'Chennai',
    localBodyType: 'MUNICIPAL_CORPORATION',
    subDistrict: 'Mylapore',
    district: 'Chennai',
    state: 'TN',
    pin: '600004',
  });

  assert.equal(res.audit.cadastralSuppressed, true);
  assert.equal(res.audit.suppressedCadastralNo, 'Town Survey No. 142/1');
  assert.deepEqual(res.lines, [
    '21 (Old No. 10), Kapaleeshwarar Enclave, Flat B-2,',
    'Luz Church Road (Near Mylapore Tank),',
    'Mylapore,',
    'Chennai,',
    'Chennai (Dist.),',
    'Tamil Nadu \u2013 600 004',
  ]);
});

test('Kerala dotless municipal codes (TC, CC, MC, VP) are whitelisted and preserved', () => {
  for (const code of ['TC 14/1234', 'CC 42/1890', 'MC 12/345', 'VP 5/210']) {
    const res = formatIndianAddress({
      cadastralNo: 'R.S. No. 102/4',
      doorNo: code,
      premiseName: 'Sree Nilayam',
      street: 'MG Rd',
      microLocality: 'Vazhuthacaud',
      settlement: 'Thiruvananthapuram',
      localBodyType: 'MUNICIPAL_CORPORATION',
      subDistrict: 'Thiruvananthapuram',
      district: 'Thiruvananthapuram',
      state: 'Kerala',
      pin: '695014',
    });
    assert.ok(res.lines[0].startsWith(`${code}, Sree Nilayam,`), `Expected ${code} preserved`);
    assert.equal(res.audit.cadastralSuppressed, true);
  }
});

test('Goa P.T. Sheet No. + Chalta No. remains visible even if a door number is also supplied', () => {
  const res = formatIndianAddress({
    cadastralNo: 'P.T. Sheet No. 19',
    chaltaNo: '8',
    doorNo: 'H.No. 102',
    premiseName: 'Villa Rodrigues',
    microLocality: 'Altinho',
    settlement: 'Panaji',
    subDistrict: 'Tiswadi',
    district: 'North Goa',
    state: 'Goa',
    pin: '403001',
  });

  assert.equal(res.audit.cadastralSuppressed, false);
  assert.equal(res.lines[0], 'P.T. Sheet No. 19, Chalta No. 8, House No. 102, Villa Rodrigues,');
  assert.equal(res.lines[3], 'Tiswadi (Taluk), North Goa (Dist.),');
  assert.equal(res.lines[4], 'Goa \u2013 403 001');
});

test('Maharashtra Gat No. + Plot No. keeps parent Gat No. and uses Taluka label', () => {
  const res = formatIndianAddress({
    cadastralNo: 'Gat No. 245',
    plotNo: '12',
    doorNo: 'No. 4',
    premiseName: 'Sahyadri Agro Park',
    microLocality: 'Hinjewadi Phase 2',
    landmark: 'Near Wipro Circle',
    settlement: 'Maan',
    subDistrict: 'Mulshi',
    district: 'Pune',
    state: 'Maharashtra',
    pin: '411057',
  });

  assert.equal(res.audit.cadastralSuppressed, false);
  assert.equal(res.audit.quarantinedLandmarkTarget, 'microLocality');
  assert.deepEqual(res.lines, [
    'Gat No. 245, Plot No. 12, 4, Sahyadri Agro Park,',
    'Hinjewadi Phase 2 (Near Wipro Circle),',
    'Maan,',
    'Mulshi (Taluka), Pune (Dist.),',
    'Maharashtra \u2013 411 057',
  ]);
});

test('Haryana/Punjab in UT Chandigarh: UT-Footer deduplication drops District and Chandigarh Tehsil', () => {
  const chandigarhRes = formatIndianAddress({
    doorNo: 'No. 142',
    premiseName: 'Punjab & Haryana Civil Secretariat Annexe',
    microLocality: 'Sector 1',
    settlement: 'Chandigarh',
    localBodyType: 'MUNICIPAL_CORPORATION',
    subDistrict: 'Chandigarh',
    district: 'Chandigarh',
    state: 'Chandigarh',
    pin: '160001',
  });

  assert.equal(chandigarhRes.audit.districtDroppedForUt, true);
  assert.equal(chandigarhRes.audit.subDistrictSuppressed, true);
  assert.deepEqual(chandigarhRes.lines, [
    '142, Punjab & Haryana Civil Secretariat Annexe,',
    'Sector 1,',
    'Chandigarh,',
    'UT Chandigarh \u2013 160 001',
  ]);

  // Also verify Haryana & Punjab outside Chandigarh use Tehsil and bare State names
  const haryanaRes = formatIndianAddress({
    doorNo: '45',
    settlement: 'Pinjore',
    subDistrict: 'Kalka',
    district: 'Panchkula',
    state: 'Haryana',
    pin: '134102',
  });
  assert.equal(haryanaRes.lines[1], 'Pinjore,');
  assert.equal(haryanaRes.lines[2], 'Kalka (Tehsil), Panchkula (Dist.),');
  assert.equal(haryanaRes.lines[3], 'Haryana \u2013 134 102');

  const punjabRes = formatIndianAddress({
    doorNo: '88',
    settlement: 'Mullanpur Garibdass',
    subDistrict: 'Kharar',
    district: 'SAS Nagar',
    state: 'Punjab',
    pin: '140901',
  });
  assert.equal(punjabRes.lines[2], 'Kharar (Tehsil), SAS Nagar (Dist.),');
  assert.equal(punjabRes.lines[3], 'Punjab \u2013 140 901');
});

test('NON_POSTAL mode emits [NO POSTAL DELIVERY] in Footer', () => {
  const res = formatIndianAddress({
    cadastralNo: 'Kh. No. 19',
    premiseName: 'Changthang Meteorological Outpost',
    microLocality: 'Hanle Valley',
    settlement: 'Hanle',
    subDistrict: 'Nyoma',
    district: 'Leh',
    state: 'Ladakh',
    mode: ADDRESS_MODES.NON_POSTAL,
  });

  assert.deepEqual(res.lines, [
    'Khasra No. 19, Changthang Meteorological Outpost,',
    'Hanle Valley,',
    'Hanle,',
    'Nyoma (Tehsil), Leh (Dist.),',
    'UT Ladakh \u2013 [NO POSTAL DELIVERY]',
  ]);
  assert.equal(res.metadata.pin, null);
});

test('MILITARY_POSTAL mode emits c/o 56 APO, and PIN – 900 383', () => {
  const res = formatIndianAddress({
    unit: 'Unit No. 14',
    premiseName: 'HQ 15 Corps Signals',
    apo: '56 APO',
    pin: '900383',
    mode: ADDRESS_MODES.MILITARY_POSTAL,
  });

  assert.deepEqual(res.lines, [
    'HQ 15 Corps Signals, Unit 14,',
    'c/o 56 APO,',
    'PIN \u2013 900 383',
  ]);
  assert.equal(res.metadata.pin, '900383');
});

test('Banned shorthand expansion preserves St. proper names and expands St/Rd/Cantt./R.F.', () => {
  assert.equal(expandBannedShorthands('MG Rd'), 'MG Road');
  assert.equal(expandBannedShorthands('Church St'), 'Church Street');
  assert.equal(expandBannedShorthands("St. Mark's Rd"), "St. Mark's Road");
  assert.equal(expandBannedShorthands('Ambala Cantt.'), 'Ambala Cantonment');
  assert.equal(expandBannedShorthands('Bannerghatta R.F.'), 'Bannerghatta Reserve Forest');
  assert.equal(expandBannedShorthands('Sy. No. 12'), 'Survey No. 12');
  assert.equal(expandBannedShorthands('R.S. No. 4/1'), 'Re-Survey No. 4/1');
  assert.equal(expandBannedShorthands('T.S. No. 88'), 'Town Survey No. 88');
  assert.equal(expandBannedShorthands('CTS No. 500'), 'City Survey No. 500');
  assert.equal(expandBannedShorthands('Kh. No. 9'), 'Khasra No. 9');
  assert.equal(expandBannedShorthands('H.No. 17'), 'House No. 17');
  assert.equal(expandBannedShorthands('P.T. Sheet No. 42'), 'P.T. Sheet No. 42');
});

test('Exact state sub-district labels, NCT Delhi footer, and qualifier/local-body suppressions', () => {
  assert.equal(getSubDistrictLabel('Assam'), 'Revenue Circle');
  assert.equal(getSubDistrictLabel('Arunachal Pradesh'), 'Circle');
  assert.equal(getSubDistrictLabel('Nagaland'), 'Circle');
  assert.equal(getSubDistrictLabel('Bihar'), 'C.D. Block');
  assert.equal(getSubDistrictLabel('West Bengal'), 'C.D. Block');
  assert.equal(getSubDistrictLabel('Mizoram'), 'R.D. Block');
  assert.equal(getSubDistrictLabel('Manipur'), 'Sub-Division');
  assert.equal(getSubDistrictLabel('Sikkim'), 'Sub-Division');
  assert.equal(getSubDistrictLabel('Tripura'), 'Sub-Division');
  assert.equal(getSubDistrictLabel('Lakshadweep'), 'Sub-Division');
  assert.equal(getSubDistrictLabel('Himachal Pradesh'), 'Tehsil');
  assert.equal(getSubDistrictLabel('Himachal Pradesh', 'Sub-Tehsil'), 'Sub-Tehsil');

  const delhiRes = formatIndianAddress({
    doorNo: 'No. 1',
    premiseName: 'Dak Bhawan',
    street: 'Sansad Marg',
    settlement: 'New Delhi',
    localBodyType: 'NOTIFIED_AREA_COMMITTEE',
    subDistrict: 'Parliament Street',
    district: 'New Delhi',
    state: 'Delhi',
    pin: '110001',
  });
  assert.equal(delhiRes.audit.subDistrictSuppressed, true);
  assert.equal(delhiRes.lines.at(-1), 'NCT Delhi \u2013 110 001');

  const rootMatchRes = formatIndianAddress({
    doorNo: '12',
    settlement: 'Agra',
    subDistrict: 'Agra Sadar',
    district: 'Agra',
    state: 'Uttar Pradesh',
    pin: '282001',
  });
  assert.equal(rootMatchRes.audit.subDistrictSuppressed, true);
  assert.equal(rootMatchRes.audit.subDistrictSuppressionReason, 'QUALIFIER_STRIPPED_ROOT_MATCH');
  assert.equal(rootMatchRes.lines[2], 'Agra (Dist.),');
});

test('DIGIPIN v2.0 round-trip encoding/decoding and 3-4-3 space formatting without hyphens', () => {
  for (const loc of DEMO_LOCATIONS) {
    const code = encodeDigipin(loc.lat, loc.lon);
    assert.equal(code.length, 10);
    assert.equal(isValidDigipin(code), true);
    assert.ok(!code.includes('-'));

    const grouped = formatDigipinDisplay(code, true);
    assert.match(grouped, /^[2-9CFJKLMPT]{3} [2-9CFJKLMPT]{4} [2-9CFJKLMPT]{3}$/);
    assert.ok(!grouped.includes('-'));

    const decoded = decodeDigipin(grouped);
    assert.equal(decoded.code, code);
    assert.ok(Math.abs(decoded.lat - loc.lat) < 0.0001, `lat diff too large for ${loc.id}`);
    assert.ok(Math.abs(decoded.lon - loc.lon) < 0.0001, `lon diff too large for ${loc.id}`);
    assert.ok(loc.lat >= decoded.bounds.minLat && loc.lat <= decoded.bounds.maxLat);
    assert.ok(loc.lon >= decoded.bounds.minLon && loc.lon <= decoded.bounds.maxLon);
  }

  assert.equal(isValidDigipin('39J-49L-L8T4'), false);
  assert.throws(() => formatDigipinDisplay('39J-49L-L8T4'), RangeError);
  assert.throws(() => encodeDigipin(DIGIPIN_BOUNDS.minLat - 0.1, 77.0), RangeError);
  assert.throws(() => encodeDigipin(12.9, DIGIPIN_BOUNDS.maxLon + 0.1), RangeError);
});

test('Spatial resolver automatically activates 5-location demo fallback with LGD numeric district codes', async () => {
  const expectedLgd = {
    'gba-hq-bengaluru': '525',
    'kumbalgodu-bengaluru-south': '525',
    'sriharikota-slp': '752',
    'fatorda-margao-goa': '552',
    'pandakkal-mahe': '599',
  };

  const resolver = createSpatialResolver({
    basePath: '/data',
    fetchFn: async () => ({ ok: false, status: 404 }),
  });

  for (const loc of DEMO_LOCATIONS) {
    const resolved = await resolver.resolve(loc.lat, loc.lon);
    assert.equal(resolved.matched, true);
    assert.equal(resolved.source, 'DEMO_FALLBACK');
    assert.equal(resolved.districtCode, expectedLgd[loc.id]);
    assert.equal(resolved.pin, loc.properties.pin);
  }

  const outside = await resolver.resolve(28.6139, 77.209);
  assert.equal(outside.matched, false);
  assert.equal(outside.source, 'DEMO_FALLBACK');
  assert.equal(outside.reason, 'OUTSIDE_DEMO_POLYGONS');
});

test('Spatial resolver executes two-stage TopoJSON sharding when /data shards exist', async () => {
  const makeSquareTopo = (objectName, minX, minY, maxX, maxY, props) => ({
    type: 'Topology',
    arcs: [
      [
        [minX, minY],
        [maxX, minY],
        [maxX, maxY],
        [minX, maxY],
        [minX, minY],
      ],
    ],
    objects: {
      [objectName]: {
        type: 'GeometryCollection',
        geometries: [{ type: 'Polygon', arcs: [[0]], properties: props }],
      },
    },
  });

  const mockFiles = {
    '/data/districts.topojson': makeSquareTopo('districts', 77.0, 12.5, 78.0, 13.5, {
      district_code: '525',
      state: 'Karnataka',
      district: 'Bengaluru Urban',
    }),
    '/data/districts/525/subdistricts.topojson': makeSquareTopo(
      'subdistricts',
      77.4,
      12.8,
      77.5,
      12.92,
      { subdistrict: 'Bengaluru South' }
    ),
    '/data/districts/525/settlements.topojson': makeSquareTopo(
      'settlements',
      77.42,
      12.86,
      77.47,
      12.9,
      { settlement: 'Kumbalgodu', local_body_type: 'GRAM_PANCHAYAT' }
    ),
    '/data/districts/525/pins.topojson': makeSquareTopo('pins', 77.42, 12.86, 77.47, 12.9, {
      pin: '560074',
    }),
  };

  const fetchedUrls = [];
  const resolver = createSpatialResolver({
    basePath: '/data',
    fetchFn: async (url) => {
      fetchedUrls.push(url);
      const data = mockFiles[url];
      if (!data) return { ok: false, status: 404 };
      return { ok: true, status: 200, json: async () => data };
    },
  });

  const first = await resolver.resolve(12.88, 77.446);
  assert.equal(first.matched, true);
  assert.equal(first.source, 'TOPOJSON_SHARDED');
  assert.equal(first.districtCode, '525');
  assert.equal(first.subDistrict, 'Bengaluru South');
  assert.equal(first.settlement, 'Kumbalgodu');
  assert.equal(first.pin, '560074');

  // Second query in same district must reuse cached Stage 1 and Stage 2 shards
  const beforeCount = fetchedUrls.length;
  await resolver.resolve(12.881, 77.447);
  assert.equal(fetchedUrls.length, beforeCount);
});
