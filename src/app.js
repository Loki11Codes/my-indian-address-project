import { encodeDigipin, formatDigipinDisplay } from './digipin.js';
import { ADDRESS_MODES, formatIndianAddress } from './address-formatter.js';
import {
  createSpatialResolver,
  DEMO_FALLBACK_GEOJSON,
  DEMO_LOCATIONS,
} from './spatial-resolver.js';

const resolver = createSpatialResolver({ basePath: '/data' });

const els = {
  presetButtons: document.getElementById('preset-buttons'),
  resolverModeBadge: document.getElementById('resolver-mode-badge'),
  coordReadout: document.getElementById('coord-readout'),
  digipinBadge: document.getElementById('digipin-badge'),
  digipinBare: document.getElementById('digipin-bare'),
  formattedAddress: document.getElementById('formatted-address'),
  spatialStatusNote: document.getElementById('spatial-status-note'),
  activeLocationPill: document.getElementById('active-location-pill'),
  copyAddressBtn: document.getElementById('copy-address-btn'),
  auditJson: document.getElementById('audit-json'),
  cadastral: document.getElementById('input-cadastral'),
  door: document.getElementById('input-door'),
  oldDoor: document.getElementById('input-old-door'),
  plot: document.getElementById('input-plot'),
  premise: document.getElementById('input-premise'),
  tower: document.getElementById('input-tower'),
  floor: document.getElementById('input-floor'),
  unit: document.getElementById('input-unit'),
  mode: document.getElementById('input-mode'),
  street: document.getElementById('input-street'),
  micro: document.getElementById('input-micro'),
  landmark: document.getElementById('input-landmark'),
  apoField: document.getElementById('apo-field'),
  apo: document.getElementById('input-apo'),
};

const state = {
  activePresetId: DEMO_LOCATIONS[0].id,
  lat: DEMO_LOCATIONS[0].lat,
  lon: DEMO_LOCATIONS[0].lon,
  spatial: { ...DEMO_LOCATIONS[0].properties, source: 'DEMO_FALLBACK', matched: true },
};

function updateDigipinDisplay(lat, lon) {
  try {
    const bare = encodeDigipin(lat, lon);
    const grouped = formatDigipinDisplay(bare, true);
    els.digipinBadge.textContent = grouped;
    els.digipinBare.textContent = `Raw metadata: ${bare}`;
  } catch (err) {
    els.digipinBadge.textContent = 'OUT OF BOUNDS';
    els.digipinBare.textContent = err.message;
  }
}

function setEditorFields(values = {}) {
  els.cadastral.value = values.cadastralNo || '';
  els.door.value = values.doorNo || '';
  els.oldDoor.value = values.oldDoorNo || '';
  els.plot.value = values.chaltaNo || values.siteNo || values.plotNo || '';
  els.premise.value = values.premiseName || '';
  els.tower.value = values.towerOrWing || '';
  els.floor.value = values.floor || '';
  els.unit.value = values.unit || '';
  els.street.value = values.street || '';
  els.micro.value = values.microLocality || '';
  els.landmark.value = values.landmark || '';
  els.mode.value = values.mode || ADDRESS_MODES.CIVILIAN;
  els.apo.value = values.apo || '56 APO';
  els.apoField.hidden = els.mode.value !== ADDRESS_MODES.MILITARY_POSTAL;
}

function readEditorFields() {
  const plotInput = els.plot.value.trim();
  const plotFields = {};
  if (/^chalta/i.test(plotInput)) {
    plotFields.chaltaNo = plotInput;
  } else if (/^site/i.test(plotInput)) {
    plotFields.siteNo = plotInput;
  } else if (plotInput) {
    plotFields.plotNo = plotInput;
  }

  return {
    cadastralNo: els.cadastral.value.trim(),
    doorNo: els.door.value.trim(),
    oldDoorNo: els.oldDoor.value.trim(),
    ...plotFields,
    premiseName: els.premise.value.trim(),
    towerOrWing: els.tower.value.trim(),
    floor: els.floor.value.trim(),
    unit: els.unit.value.trim(),
    street: els.street.value.trim(),
    microLocality: els.micro.value.trim(),
    landmark: els.landmark.value.trim(),
    mode: els.mode.value,
    apo: els.apo.value.trim() || '56 APO',
  };
}

function renderAddressAndAudit() {
  els.coordReadout.textContent = `${state.lat.toFixed(4)}°N, ${state.lon.toFixed(4)}°E`;
  updateDigipinDisplay(state.lat, state.lon);

  const editor = readEditorFields();
  els.apoField.hidden = editor.mode !== ADDRESS_MODES.MILITARY_POSTAL;

  if (!state.spatial || !state.spatial.matched) {
    els.formattedAddress.textContent = '(No administrative polygon matched at this coordinate)';
    els.spatialStatusNote.hidden = false;
    els.spatialStatusNote.textContent =
      'Outside built-in 5-location demo fallback polygons (add /data/districts.topojson for full India coverage).';
    els.auditJson.textContent = JSON.stringify(
      {
        spatial: state.spatial,
        metadata: {
          lat: state.lat,
          lon: state.lon,
          digipin: encodeDigipin(state.lat, state.lon),
        },
      },
      null,
      2
    );
    return;
  }

  els.spatialStatusNote.hidden = true;

  const payload = {
    ...editor,
    mainLocality: state.spatial.mainLocality || '',
    settlement: state.spatial.settlement,
    localBody: state.spatial.localBody,
    localBodyType: state.spatial.localBodyType,
    subDistrict: state.spatial.subDistrict,
    subDistrictType: state.spatial.subDistrictType,
    district: state.spatial.district,
    state: state.spatial.state,
    pin: editor.mode === ADDRESS_MODES.MILITARY_POSTAL ? state.spatial.militaryPin || '900383' : state.spatial.pin,
    lat: state.lat,
    lon: state.lon,
  };

  try {
    const result = formatIndianAddress(payload);
    els.formattedAddress.textContent = result.formatted;
    els.auditJson.textContent = JSON.stringify(
      {
        spatialSource: state.spatial.source,
        districtCode: state.spatial.districtCode || null,
        ...result,
      },
      null,
      2
    );
  } catch (err) {
    els.formattedAddress.textContent = `Formatting error: ${err.message}`;
    els.auditJson.textContent = JSON.stringify({ error: err.message }, null, 2);
  }
}

function updatePresetButtonStyles() {
  for (const btn of els.presetButtons.querySelectorAll('.preset-btn')) {
    btn.classList.toggle('is-active', btn.dataset.presetId === state.activePresetId);
  }
}

function updateResolverBadge(source) {
  if (source === 'TOPOJSON_SHARDED') {
    els.resolverModeBadge.textContent = 'Spatial Resolver: Two-Stage TopoJSON Shards';
    els.resolverModeBadge.className = 'pill pill--green';
  } else {
    els.resolverModeBadge.textContent = 'Spatial Resolver: 5-Location Demo Fallback';
    els.resolverModeBadge.className = 'pill pill--saffron';
  }
}

let map = null;
let marker = null;

async function applyCoordinates(lat, lon, preset = null) {
  state.lat = lat;
  state.lon = lon;

  if (marker) {
    marker.setLngLat([lon, lat]);
  }
  if (map && preset) {
    map.flyTo({ center: [lon, lat], zoom: 13.5, essential: true });
  }

  const resolved = await resolver.resolve(lat, lon);
  updateResolverBadge(resolved.source);

  if (preset) {
    state.activePresetId = preset.id;
    els.activeLocationPill.textContent = preset.label;
    state.spatial = resolved.matched
      ? resolved
      : { ...preset.properties, source: resolved.source, matched: true };
    setEditorFields({
      ...(preset.properties.sampleLine1 || {}),
      street: preset.properties.street,
      microLocality: preset.properties.microLocality,
      landmark: preset.properties.landmark,
      mode: preset.properties.mode || ADDRESS_MODES.CIVILIAN,
    });
  } else {
    state.activePresetId = null;
    state.spatial = resolved;
    els.activeLocationPill.textContent = resolved.matched
      ? resolved.label || `${resolved.settlement || resolved.district}`
      : 'Custom Point';
    if (resolved.matched) {
      setEditorFields({
        ...(resolved.sampleLine1 || {}),
        street: resolved.street ?? '',
        microLocality: resolved.microLocality ?? '',
        landmark: resolved.landmark ?? '',
        mode: resolved.mode || els.mode.value,
      });
    }
  }

  updatePresetButtonStyles();
  renderAddressAndAudit();
}

function initPresetButtons() {
  for (const loc of DEMO_LOCATIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-btn';
    btn.textContent = loc.label;
    btn.title = loc.shortDesc;
    btn.dataset.presetId = loc.id;
    btn.addEventListener('click', () => {
      applyCoordinates(loc.lat, loc.lon, loc);
    });
    els.presetButtons.appendChild(btn);
  }
}

function initEditorListeners() {
  const inputs = [
    els.cadastral,
    els.door,
    els.oldDoor,
    els.plot,
    els.premise,
    els.tower,
    els.floor,
    els.unit,
    els.mode,
    els.street,
    els.micro,
    els.landmark,
    els.apo,
  ];
  for (const input of inputs) {
    input.addEventListener('input', renderAddressAndAudit);
    input.addEventListener('change', renderAddressAndAudit);
  }

  els.copyAddressBtn.addEventListener('click', async () => {
    const text = els.formattedAddress.textContent || '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      els.copyAddressBtn.textContent = 'Copied!';
      setTimeout(() => {
        els.copyAddressBtn.textContent = 'Copy Address';
      }, 1400);
    } catch {
      els.copyAddressBtn.textContent = 'Copy failed';
    }
  });
}

function initMap() {
  if (typeof globalThis.maplibregl === 'undefined') {
    return;
  }

  const initial = DEMO_LOCATIONS[0];
  map = new globalThis.maplibregl.Map({
    container: 'map',
    style: 'https://tiles.openfreemap.org/styles/liberty',
    center: [initial.lon, initial.lat],
    zoom: 13.5,
  });

  map.addControl(new globalThis.maplibregl.NavigationControl(), 'top-right');

  marker = new globalThis.maplibregl.Marker({ color: '#0f5c4d', draggable: true })
    .setLngLat([initial.lon, initial.lat])
    .addTo(map);

  marker.on('dragend', () => {
    const { lng, lat } = marker.getLngLat();
    applyCoordinates(lat, lng, null);
  });

  map.on('click', (e) => {
    applyCoordinates(e.lngLat.lat, e.lngLat.lng, null);
  });

  map.on('load', () => {
    if (!map.getSource('demo-fallback-zones')) {
      map.addSource('demo-fallback-zones', {
        type: 'geojson',
        data: DEMO_FALLBACK_GEOJSON,
      });
      map.addLayer({
        id: 'demo-fallback-fill',
        type: 'fill',
        source: 'demo-fallback-zones',
        paint: {
          'fill-color': '#0f5c4d',
          'fill-opacity': 0.1,
        },
      });
      map.addLayer({
        id: 'demo-fallback-outline',
        type: 'line',
        source: 'demo-fallback-zones',
        paint: {
          'line-color': '#0f5c4d',
          'line-width': 1.5,
          'line-dasharray': [2, 2],
        },
      });
    }
  });
}

async function bootstrap() {
  initPresetButtons();
  initEditorListeners();
  initMap();
  await applyCoordinates(DEMO_LOCATIONS[0].lat, DEMO_LOCATIONS[0].lon, DEMO_LOCATIONS[0]);
}

bootstrap();
