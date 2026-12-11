/**
 * Two-Stage Static TopoJSON Spatial Resolver
 *
 * Stage 1: /data/districts.topojson -> district_code
 * Stage 2: /data/districts/{district_code}/{subdistricts,settlements,pins}.topojson
 *
 * Uses topojson-client, @turf/bbox, and @turf/boolean-point-in-polygon (loaded
 * via browser importmap or Node modules, with an offline-safe pure-JS fallback
 * for test environments without node_modules).
 *
 * Automatically activates built-in demo fallback polygons for 5 test locations
 * when /data/districts.topojson is absent.
 */

export const DEMO_LOCATIONS = Object.freeze([
  {
    id: 'gba-hq-bengaluru',
    label: 'GBA HQ Bengaluru',
    shortDesc: 'Umbrella metro collapse & corporate suppression',
    lat: 12.9669,
    lon: 77.5869,
    bounds: [77.55, 12.94, 77.63, 13.0],
    properties: {
      districtCode: 'KA-BLR-U',
      state: 'Karnataka',
      district: 'Bengaluru Urban',
      subDistrict: 'Bengaluru North',
      settlement: 'Bengaluru',
      localBody: 'Bengaluru Central City Corporation',
      localBodyType: 'MUNICIPAL_CORPORATION',
      microLocality: 'Sampangi Rama Nagar',
      street: 'Nrupathunga Road',
      landmark: 'Opposite Hudson Circle',
      pin: '560002',
      mode: 'STANDARD',
      sampleLine1: {
        cadastralNo: 'CTS No. 104',
        doorNo: 'No. 1',
        premiseName: 'GBA Headquarters, Annexe Building',
        towerOrWing: 'Central Wing',
        floor: '2nd Floor',
        unit: 'Room No. 204',
      },
    },
  },
  {
    id: 'kumbalgodu-bengaluru-south',
    label: 'Kumbalgodu Bengaluru South',
    shortDesc: 'Non-corporate town preserving Taluk label',
    lat: 12.8799,
    lon: 77.4465,
    bounds: [77.41, 12.85, 77.48, 12.91],
    properties: {
      districtCode: 'KA-BLR-U',
      state: 'Karnataka',
      district: 'Bengaluru Urban',
      subDistrict: 'Bengaluru South',
      settlement: 'Kumbalgodu',
      localBodyType: 'GRAM_PANCHAYAT',
      microLocality: 'Kumbalgodu Industrial Area',
      street: 'Mysuru Road',
      landmark: 'Near Kumbalgodu Gate',
      pin: '560074',
      mode: 'STANDARD',
      sampleLine1: {
        cadastralNo: 'Sy. No. 48/2',
        plotNo: 'Plot No. 14',
        premiseName: 'Kaveri Precision Works',
        floor: 'Ground Floor',
        unit: 'Unit No. 2',
      },
    },
  },
  {
    id: 'sriharikota-slp',
    label: 'Sriharikota Second Launch Pad',
    shortDesc: 'Andhra Pradesh Mandal & non-urban site',
    lat: 13.733,
    lon: 80.235,
    bounds: [80.18, 13.68, 80.28, 13.79],
    properties: {
      districtCode: 'AP-TPT',
      state: 'Andhra Pradesh',
      district: 'Tirupati',
      subDistrict: 'Sullurpeta',
      settlement: 'Sriharikota',
      localBodyType: 'SPECIAL_AREA',
      microLocality: 'SHAR Project Range',
      street: 'Launch Complex Road',
      landmark: 'Opposite Vehicle Assembly Building',
      pin: '524124',
      mode: 'STANDARD',
      sampleLine1: {
        cadastralNo: 'Sy. No. 12',
        plotNo: 'Site No. 2',
        premiseName: 'Second Launch Pad, SDSC SHAR',
        towerOrWing: 'Umbilical Tower',
      },
    },
  },
  {
    id: 'fatorda-margao-goa',
    label: 'Fatorda Margao Goa',
    shortDesc: 'Goa P.T. Sheet No. + Chalta No. & Taluk',
    lat: 15.2911,
    lon: 73.9625,
    bounds: [73.93, 15.26, 74.0, 15.32],
    properties: {
      districtCode: 'GA-SGO',
      state: 'Goa',
      district: 'South Goa',
      subDistrict: 'Salcete',
      settlement: 'Margao',
      localBodyType: 'MUNICIPAL_COUNCIL',
      microLocality: 'Fatorda',
      street: 'Dr. Miranda Road',
      landmark: 'Near Pandit Jawaharlal Nehru Stadium',
      pin: '403602',
      mode: 'STANDARD',
      sampleLine1: {
        cadastralNo: 'P.T. Sheet No. 42',
        chaltaNo: 'Chalta No. 15',
        premiseName: 'Casa da Silva',
        floor: '1st Floor',
        unit: 'Flat No. A-1',
      },
    },
  },
  {
    id: 'pandakkal-mahe',
    label: 'Pandakkal Mahe',
    shortDesc: 'UT Puducherry & Mahe Revenue Pair dedup',
    lat: 11.7479,
    lon: 75.5543,
    bounds: [75.52, 11.7, 75.59, 11.78],
    properties: {
      districtCode: 'PY-MAHE',
      state: 'Puducherry',
      district: 'Mahe',
      subDistrict: 'Mahe',
      settlement: 'Pandakkal',
      localBodyType: 'MUNICIPAL_COUNCIL',
      microLocality: 'Palloor',
      street: 'Pandakkal Main Road',
      landmark: 'Near Pandakkal Junction',
      pin: '673310',
      mode: 'STANDARD',
      sampleLine1: {
        cadastralNo: 'R.S. No. 74/3',
        doorNo: 'No. 18',
        premiseName: 'Nalanda House',
      },
    },
  },
]);

function makeRectPolygon([minX, minY, maxX, maxY], properties) {
  return {
    type: 'Feature',
    properties,
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [minX, minY],
          [maxX, minY],
          [maxX, maxY],
          [minX, maxY],
          [minX, minY],
        ],
      ],
    },
  };
}

export const DEMO_FALLBACK_GEOJSON = Object.freeze({
  type: 'FeatureCollection',
  features: DEMO_LOCATIONS.map((loc) =>
    makeRectPolygon(loc.bounds, { id: loc.id, label: loc.label, ...loc.properties })
  ),
});

// --- Lightweight offline-safe fallbacks when bare npm imports are unavailable in Node ---

function decodeArc(topology, arcIndex) {
  const reversed = arcIndex < 0;
  const idx = reversed ? ~arcIndex : arcIndex;
  const rawArc = topology.arcs[idx];
  const transform = topology.transform;
  const coords = [];
  let x = 0;
  let y = 0;
  for (const pt of rawArc) {
    if (transform) {
      x += pt[0];
      y += pt[1];
      coords.push([x * transform.scale[0] + transform.translate[0], y * transform.scale[1] + transform.translate[1]]);
    } else {
      coords.push([pt[0], pt[1]]);
    }
  }
  return reversed ? coords.reverse() : coords;
}

function decodeRing(topology, arcRefs) {
  const ring = [];
  for (const ref of arcRefs) {
    const pts = decodeArc(topology, ref);
    for (let i = 0; i < pts.length; i += 1) {
      if (ring.length > 0 && i === 0) continue;
      ring.push(pts[i]);
    }
  }
  return ring;
}

function fallbackTopojsonFeature(topology, object) {
  const toGeo = (geom) => {
    if (geom.type === 'Polygon') {
      return {
        type: 'Polygon',
        coordinates: geom.arcs.map((ring) => decodeRing(topology, ring)),
      };
    }
    if (geom.type === 'MultiPolygon') {
      return {
        type: 'MultiPolygon',
        coordinates: geom.arcs.map((poly) => poly.map((ring) => decodeRing(topology, ring))),
      };
    }
    return null;
  };

  if (object.type === 'GeometryCollection') {
    return {
      type: 'FeatureCollection',
      features: object.geometries.map((g) => ({
        type: 'Feature',
        id: g.id,
        properties: g.properties || {},
        geometry: toGeo(g),
      })),
    };
  }
  return {
    type: 'Feature',
    id: object.id,
    properties: object.properties || {},
    geometry: toGeo(object),
  };
}

function fallbackBbox(feature) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const visit = (coords) => {
    if (typeof coords[0] === 'number') {
      const [x, y] = coords;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    } else {
      for (const child of coords) visit(child);
    }
  };

  if (feature?.geometry?.coordinates) {
    visit(feature.geometry.coordinates);
  }
  return [minX, minY, maxX, maxY];
}

function pointInRing(pt, ring) {
  const [px, py] = pt;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const onEdge =
      (yi === py && yj === py && px >= Math.min(xi, xj) && px <= Math.max(xi, xj)) ||
      (xi === px && xj === px && py >= Math.min(yi, yj) && py <= Math.max(yi, yj));
    if (onEdge) return true;
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygonRings(pt, rings) {
  if (!rings.length || !pointInRing(pt, rings[0])) return false;
  for (let i = 1; i < rings.length; i += 1) {
    if (pointInRing(pt, rings[i])) return false;
  }
  return true;
}

function fallbackBooleanPointInPolygon(pt, feature) {
  const coords = Array.isArray(pt) ? pt : pt?.geometry?.coordinates;
  const geom = feature?.geometry;
  if (!coords || !geom) return false;
  if (geom.type === 'Polygon') {
    return pointInPolygonRings(coords, geom.coordinates);
  }
  if (geom.type === 'MultiPolygon') {
    return geom.coordinates.some((rings) => pointInPolygonRings(coords, rings));
  }
  return false;
}

async function loadGeoLibraries(overrides = {}) {
  let topojsonFeature = overrides.topojsonFeature;
  let turfBbox = overrides.turfBbox;
  let turfPointInPolygon = overrides.turfPointInPolygon;

  if (!topojsonFeature) {
    try {
      const mod = await import('topojson-client');
      topojsonFeature = mod.feature || mod.default?.feature;
    } catch {
      topojsonFeature = fallbackTopojsonFeature;
    }
  }
  if (!turfBbox) {
    try {
      const mod = await import('@turf/bbox');
      turfBbox = mod.default || mod.bbox;
    } catch {
      turfBbox = fallbackBbox;
    }
  }
  if (!turfPointInPolygon) {
    try {
      const mod = await import('@turf/boolean-point-in-polygon');
      turfPointInPolygon = mod.default || mod.booleanPointInPolygon;
    } catch {
      turfPointInPolygon = fallbackBooleanPointInPolygon;
    }
  }

  return { topojsonFeature, turfBbox, turfPointInPolygon };
}

/**
 * Create a cached two-stage static TopoJSON spatial resolver with automatic demo fallback.
 * @param {object} [options]
 * @param {string} [options.basePath='/data']
 * @param {typeof fetch} [options.fetchFn]
 */
export function createSpatialResolver(options = {}) {
  const basePath = (options.basePath || '/data').replace(/\/+$/, '');
  const fetchFn = options.fetchFn || ((...args) => globalThis.fetch(...args));

  let libsPromise = null;
  let stage1Promise = null;
  const districtShardCache = new Map();
  let demoIndexed = null;

  async function getLibs() {
    if (!libsPromise) {
      libsPromise = loadGeoLibraries(options);
    }
    return libsPromise;
  }

  function indexFeatures(features, turfBbox) {
    return features.map((feature) => ({
      feature,
      bbox: turfBbox(feature),
    }));
  }

  function findContainingFeature(indexedFeatures, lon, lat, turfPointInPolygon) {
    const pt = [lon, lat];
    for (const item of indexedFeatures) {
      const [minX, minY, maxX, maxY] = item.bbox;
      if (lon < minX || lon > maxX || lat < minY || lat > maxY) continue;
      if (turfPointInPolygon(pt, item.feature)) {
        return item.feature;
      }
    }
    return null;
  }

  async function fetchTopoLayer(url, turfBbox, topojsonFeature) {
    const res = await fetchFn(url);
    if (!res || !res.ok) {
      return null;
    }
    const topology = await res.json();
    const objectNames = Object.keys(topology?.objects || {});
    if (!objectNames.length) return null;
    const fc = topojsonFeature(topology, topology.objects[objectNames[0]]);
    const features = fc?.type === 'FeatureCollection' ? fc.features : [fc];
    return indexFeatures(features.filter(Boolean), turfBbox);
  }

  async function loadStage1() {
    if (!stage1Promise) {
      stage1Promise = (async () => {
        const { topojsonFeature, turfBbox } = await getLibs();
        try {
          const indexed = await fetchTopoLayer(
            `${basePath}/districts.topojson`,
            turfBbox,
            topojsonFeature
          );
          if (indexed) {
            return { mode: 'TOPOJSON_SHARDED', districts: indexed };
          }
        } catch {
          // Fall through to demo fallback when /data/districts.topojson is absent or unreachable
        }
        if (!demoIndexed) {
          demoIndexed = indexFeatures(DEMO_FALLBACK_GEOJSON.features, turfBbox);
        }
        return { mode: 'DEMO_FALLBACK', districts: demoIndexed };
      })();
    }
    return stage1Promise;
  }

  async function loadDistrictShards(districtCode) {
    if (districtShardCache.has(districtCode)) {
      return districtShardCache.get(districtCode);
    }
    const promise = (async () => {
      const { topojsonFeature, turfBbox } = await getLibs();
      const safeLoad = async (layer) => {
        try {
          return await fetchTopoLayer(
            `${basePath}/districts/${encodeURIComponent(districtCode)}/${layer}.topojson`,
            turfBbox,
            topojsonFeature
          );
        } catch {
          return null;
        }
      };
      const [subdistricts, settlements, pins] = await Promise.all([
        safeLoad('subdistricts'),
        safeLoad('settlements'),
        safeLoad('pins'),
      ]);
      return { subdistricts, settlements, pins };
    })();
    districtShardCache.set(districtCode, promise);
    return promise;
  }

  return {
    async resolve(lat, lon) {
      const { turfPointInPolygon } = await getLibs();
      const stage1 = await loadStage1();

      if (stage1.mode === 'DEMO_FALLBACK') {
        const match = findContainingFeature(stage1.districts, lon, lat, turfPointInPolygon);
        if (!match) {
          return {
            matched: false,
            source: 'DEMO_FALLBACK',
            lat,
            lon,
            reason: 'OUTSIDE_DEMO_POLYGONS',
          };
        }
        return {
          matched: true,
          source: 'DEMO_FALLBACK',
          lat,
          lon,
          ...match.properties,
        };
      }

      // Stage 1: District lookup
      const districtFeature = findContainingFeature(stage1.districts, lon, lat, turfPointInPolygon);
      if (!districtFeature) {
        return {
          matched: false,
          source: 'TOPOJSON_SHARDED',
          lat,
          lon,
          reason: 'OUTSIDE_DISTRICTS',
        };
      }

      const dProps = districtFeature.properties || {};
      const districtCode = dProps.district_code || dProps.districtCode || dProps.code;

      // Stage 2: Sharded subdistricts, settlements, pins
      let subProps = {};
      let setProps = {};
      let pinProps = {};

      if (districtCode) {
        const shards = await loadDistrictShards(districtCode);
        if (shards.subdistricts) {
          subProps =
            findContainingFeature(shards.subdistricts, lon, lat, turfPointInPolygon)?.properties ||
            {};
        }
        if (shards.settlements) {
          setProps =
            findContainingFeature(shards.settlements, lon, lat, turfPointInPolygon)?.properties ||
            {};
        }
        if (shards.pins) {
          pinProps =
            findContainingFeature(shards.pins, lon, lat, turfPointInPolygon)?.properties || {};
        }
      }

      return {
        matched: true,
        source: 'TOPOJSON_SHARDED',
        lat,
        lon,
        districtCode,
        state: dProps.state || dProps.state_name || setProps.state,
        district: dProps.district || dProps.district_name || dProps.name,
        subDistrict: subProps.subdistrict || subProps.subDistrict || subProps.name || '',
        subDistrictType: subProps.type || subProps.subdistrict_type || '',
        settlement: setProps.settlement || setProps.name || '',
        localBody: setProps.local_body || setProps.localBody || '',
        localBodyType: setProps.local_body_type || setProps.localBodyType || '',
        microLocality: setProps.micro_locality || setProps.microLocality || '',
        pin: pinProps.pin || pinProps.pincode || '',
        mode: pinProps.mode || setProps.mode || 'STANDARD',
      };
    },

    getDemoLocations() {
      return DEMO_LOCATIONS;
    },

    clearCache() {
      stage1Promise = null;
      districtShardCache.clear();
    },
  };
}
