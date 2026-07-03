const ORS_URL = "https://api.openrouteservice.org/v2/directions/foot-walking/geojson";
const GEOCODE_URL = "https://api.openrouteservice.org/geocode/search";
const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
const COLORS = ["#a9ff68", "#68d9ff", "#ffd166", "#f78c6b", "#c792ea", "#82aaff", "#ff6b9d", "#8be9fd"];

let map;
let startMarker;
let targetMarker;
let activeTileLayer;
let routeLayers = [];
let trafficLightLayer;
let startPoint = null;
let targetPoint = null;
let selectedRoute = null;
let routes = [];

const apiKeyInput = document.querySelector("#api-key");
const startAddressInput = document.querySelector("#start-address");
const targetAddressInput = document.querySelector("#target-address");
const startLabel = document.querySelector("#start-label");
const targetLabel = document.querySelector("#target-label");
const statusLabel = document.querySelector("#status");
const distanceInput = document.querySelector("#distance");
const variantsInput = document.querySelector("#variants");
const variantsLabel = document.querySelector("#variants-label");
const targetField = document.querySelector("#target-field");
const distanceField = document.querySelector("#distance-field");
const variantsField = document.querySelector("#variants-field");
const routeList = document.querySelector("#route-list");
const exportButton = document.querySelector("#export-gpx");
const shareButton = document.querySelector("#share-route");
const settingsDialog = document.querySelector("#settings-dialog");

init();

function init() {
  initMap();
  apiKeyInput.value = localStorage.getItem("runroute.orsKey") || "";
  variantsLabel.textContent = `${variantsInput.value} Routen`;

  document.querySelector("#settings-button").addEventListener("click", () => settingsDialog.showModal());
  document.querySelector("#save-api-key").addEventListener("click", saveApiKey);
  document.querySelector("#clear-api-key").addEventListener("click", clearApiKey);
  document.querySelector("#use-location").addEventListener("click", useCurrentLocation);
  document.querySelector("#use-map-center").addEventListener("click", () => setStart(map.getCenter()));
  document.querySelector("#use-map-center-target").addEventListener("click", () => setTarget(map.getCenter()));
  document.querySelector("#search-start").addEventListener("click", () => searchAddress("start"));
  document.querySelector("#search-target").addEventListener("click", () => searchAddress("target"));
  document.querySelector("#distance-minus").addEventListener("click", () => adjustDistance(-1));
  document.querySelector("#distance-plus").addEventListener("click", () => adjustDistance(1));
  document.querySelector("#generate").addEventListener("click", generateRoutes);
  document.querySelector("#export-gpx").addEventListener("click", exportGpx);
  document.querySelector("#share-route").addEventListener("click", shareRoute);
  document.querySelectorAll("input[name='routeMode']").forEach((input) => {
    input.addEventListener("change", syncRouteMode);
  });
  startAddressInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      searchAddress("start");
    }
  });
  targetAddressInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      searchAddress("target");
    }
  });
  variantsInput.addEventListener("input", () => {
    variantsLabel.textContent = `${variantsInput.value} Routen`;
  });
  syncRouteMode();
}

function initMap() {
  map = L.map("map", {
    zoomControl: true,
    preferCanvas: true,
    tap: false
  }).setView([50.1109, 8.6821], 13);
  const carto = L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
    maxZoom: 19,
    updateWhenIdle: true,
    keepBuffer: 2,
    attribution: "&copy; OpenStreetMap &copy; CARTO"
  });
  const osmDe = L.tileLayer("https://tile.openstreetmap.de/{z}/{x}/{y}.png", {
    maxZoom: 19,
    updateWhenIdle: true,
    keepBuffer: 2,
    attribution: "&copy; OpenStreetMap"
  });
  const osm = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    updateWhenIdle: true,
    keepBuffer: 2,
    attribution: "&copy; OpenStreetMap"
  });
  activeTileLayer = carto;
  activeTileLayer.addTo(map);
  activeTileLayer.on("tileerror", () => switchTileLayer(osmDe));
  L.control.layers({
    "Stabile Karte": carto,
    "OSM Deutschland": osmDe,
    "OSM Standard": osm
  }).addTo(map);
  map.on("click", handleMapClick);
  scheduleMapResize();
  window.addEventListener("resize", scheduleMapResize);
}

function switchTileLayer(nextLayer) {
  if (activeTileLayer === nextLayer) return;
  if (activeTileLayer) activeTileLayer.remove();
  activeTileLayer = nextLayer;
  activeTileLayer.addTo(map);
  setStatus("Kartenquelle gewechselt, weil die vorherige langsam oder unvollständig geladen hat.");
  scheduleMapResize();
}

function scheduleMapResize() {
  [80, 250, 700].forEach((delay) => {
    setTimeout(() => {
      if (map) map.invalidateSize({ animate: false });
    }, delay);
  });
}

function handleMapClick(event) {
  if (getRouteMode() === "point") {
    if (!startPoint) {
      setStart(event.latlng);
      return;
    }
    setTarget(event.latlng);
    return;
  }
  setStart(event.latlng);
}

function setStart(latlng) {
  startPoint = { lat: latlng.lat, lng: latlng.lng };
  if (!startMarker) {
    startMarker = L.marker([startPoint.lat, startPoint.lng], { draggable: true }).addTo(map);
    startMarker.on("dragend", () => setStart(startMarker.getLatLng()));
  } else {
    startMarker.setLatLng([startPoint.lat, startPoint.lng]);
  }
  startLabel.textContent = `${startPoint.lat.toFixed(5)}, ${startPoint.lng.toFixed(5)}`;
}

function setTarget(latlng) {
  targetPoint = { lat: latlng.lat, lng: latlng.lng };
  if (!targetMarker) {
    targetMarker = L.marker([targetPoint.lat, targetPoint.lng], { draggable: true }).addTo(map);
    targetMarker.on("dragend", () => setTarget(targetMarker.getLatLng()));
  } else {
    targetMarker.setLatLng([targetPoint.lat, targetPoint.lng]);
  }
  targetLabel.textContent = `${targetPoint.lat.toFixed(5)}, ${targetPoint.lng.toFixed(5)}`;
}

function useCurrentLocation() {
  if (!navigator.geolocation) {
    setStatus("Geolocation ist in diesem Browser nicht verfügbar.");
    return;
  }
  setStatus("Position wird ermittelt...");
  navigator.geolocation.getCurrentPosition(
    (position) => {
      const latlng = { lat: position.coords.latitude, lng: position.coords.longitude };
      setStart(latlng);
      map.setView([latlng.lat, latlng.lng], 15);
      setStatus("Startpunkt gesetzt.");
    },
    () => setStatus("Position konnte nicht gelesen werden.")
  );
}

function adjustDistance(delta) {
  const next = clamp(Number(distanceInput.value || 15) + delta, 3, 42);
  distanceInput.value = next;
}

async function searchAddress(kind) {
  const apiKey = localStorage.getItem("runroute.orsKey") || apiKeyInput.value.trim();
  const input = kind === "start" ? startAddressInput : targetAddressInput;
  const query = input.value.trim();
  if (!apiKey) {
    settingsDialog.showModal();
    setStatus("API-Key fehlt. Die Adresssuche läuft über openrouteservice.");
    return;
  }
  if (!query) {
    setStatus(kind === "start" ? "Startadresse fehlt." : "Zieladresse fehlt.");
    return;
  }

  setStatus("Adresse wird gesucht...");
  try {
    const point = await geocodeAddress(apiKey, query);
    if (kind === "start") {
      setStart(point);
    } else {
      setTarget(point);
    }
    map.setView([point.lat, point.lng], 15);
    setStatus("Adresse gesetzt.");
  } catch (error) {
    console.warn(error);
    setStatus("Adresse nicht gefunden. Versuche Ort, Straße und Stadt.");
  }
}

async function geocodeAddress(apiKey, query) {
  const center = map.getCenter();
  const params = new URLSearchParams({
    api_key: apiKey,
    text: query,
    size: "1",
    lang: "de",
    "focus.point.lat": center.lat.toString(),
    "focus.point.lon": center.lng.toString()
  });
  const response = await fetch(`${GEOCODE_URL}?${params.toString()}`);
  if (!response.ok) throw new Error(`Geocode ${response.status}`);
  const data = await response.json();
  const coords = data.features?.[0]?.geometry?.coordinates;
  if (!coords) throw new Error("No geocode result");
  return { lng: coords[0], lat: coords[1] };
}

async function saveApiKey() {
  const apiKey = apiKeyInput.value.trim();
  if (!apiKey) {
    setStatus("API-Key fehlt.");
    return;
  }

  setStatus("API-Key wird geprüft...");
  try {
    await verifyApiKey(apiKey);
    localStorage.setItem("runroute.orsKey", apiKey);
    setStatus("API-Key ist korrekt und wurde lokal gespeichert.");
    settingsDialog.close();
  } catch (error) {
    console.warn(error);
    setStatus("API-Key wurde abgelehnt. Bitte prüfe den Key bei openrouteservice.");
  }
}

function clearApiKey() {
  localStorage.removeItem("runroute.orsKey");
  apiKeyInput.value = "";
  setStatus("API-Key gelöscht.");
}

async function verifyApiKey(apiKey) {
  const params = new URLSearchParams({
    api_key: apiKey,
    text: "Berlin",
    size: "1"
  });
  const response = await fetch(`${GEOCODE_URL}?${params.toString()}`);
  if (!response.ok) throw new Error(`API key check ${response.status}`);
  const data = await response.json();
  if (!data.features?.length) throw new Error("API key check failed");
}

async function generateRoutes() {
  const apiKey = localStorage.getItem("runroute.orsKey") || apiKeyInput.value.trim();
  if (!apiKey) {
    settingsDialog.showModal();
    setStatus("API-Key fehlt.");
    return;
  }
  if (!startPoint) {
    setStatus("Startpunkt fehlt. Klicke in die Karte oder nutze aktuelle Position.");
    return;
  }
  const mode = getRouteMode();
  if (mode === "point" && !targetPoint) {
    setStatus("Zielpunkt fehlt. Suche eine Zieladresse oder nutze die Kartenmitte.");
    return;
  }

  clearRoutes();
  setStatus(mode === "roundtrip" ? "Routen werden generiert..." : "Route wird berechnet...");

  const preferences = readPreferences();
  const variants = mode === "roundtrip" ? Number(variantsInput.value) : 1;
  const generated = [];
  const rejected = [];
  let usedFallbackRoutes = false;

  const maxAttempts = mode === "roundtrip" ? Math.min(48, variants * 8) : 1;
  for (let attempt = 0; generated.length < variants && attempt < maxAttempts; attempt += 1) {
    try {
      const route = mode === "roundtrip"
        ? await requestRoundTrip(apiKey, preferences, attempt)
        : await requestPointRoute(apiKey, preferences, attempt);
      if (mode === "point" || isDistanceAcceptable(route, preferences)) {
        generated.push(route);
      } else {
        rejected.push(route);
      }
      setStatus(mode === "roundtrip"
        ? `${generated.length}/${variants} passende Routen gefunden...`
        : "Route berechnet...");
    } catch (error) {
      console.warn(error);
    }
  }

  if (!generated.length && rejected.length) {
    generated.push(...closestRoutes(rejected, preferences).slice(0, Math.min(variants, 3)));
    usedFallbackRoutes = true;
  }

  if (!generated.length) {
    setStatus("Keine passende Route berechnet. Prüfe API-Key, Startpunkt oder wähle eine andere Länge.");
    return;
  }

  setStatus("Ampeln und Routeigenschaften werden bewertet...");
  const trafficLights = preferences.avoidLights ? await fetchTrafficLights(generated) : [];
  routes = generated.map((route, index) => scoreRoute(route, preferences, trafficLights, index))
    .sort((a, b) => b.score - a.score);

  renderRoutes(trafficLights);
  selectRoute(routes[0].id);
  if (usedFallbackRoutes) {
    setStatus("Keine exakt passende Route gefunden. Angezeigt werden die nächsten Treffer.");
  } else {
    setStatus(mode === "roundtrip" ? `${routes.length} passende Varianten berechnet.` : "Start-Ziel-Route berechnet.");
  }
}

function readPreferences() {
  const data = new FormData(document.querySelector("#route-form"));
  return {
    mode: getRouteMode(),
    distanceKm: clamp(Number(data.get("distance") || 15), 3, 42),
    avoidLights: data.has("avoidLights"),
    avoidAsphalt: data.has("avoidAsphalt"),
    avoidUnpaved: data.has("avoidUnpaved"),
    avoidHills: data.has("avoidHills"),
    preferGreen: data.has("preferGreen")
  };
}

function getRouteMode() {
  return document.querySelector("input[name='routeMode']:checked")?.value || "roundtrip";
}

function isDistanceAcceptable(route, preferences) {
  const distanceKm = route.distance / 1000;
  const toleranceKm = distanceToleranceKm(preferences.distanceKm);
  return Math.abs(distanceKm - preferences.distanceKm) <= toleranceKm;
}

function closestRoutes(routeCandidates, preferences) {
  return [...routeCandidates].sort((a, b) =>
    Math.abs(a.distance / 1000 - preferences.distanceKm) - Math.abs(b.distance / 1000 - preferences.distanceKm)
  );
}

function distanceToleranceKm(targetKm) {
  return Math.max(1.2, targetKm * 0.16);
}

function syncRouteMode() {
  const isPointRoute = getRouteMode() === "point";
  targetField.hidden = !isPointRoute;
  distanceField.hidden = isPointRoute;
  variantsField.hidden = isPointRoute;
  if (isPointRoute) {
    variantsLabel.textContent = "1 Route";
    setStatus("Start und Ziel setzen. Karte: erster Klick Start, zweiter Klick Ziel.");
  } else {
    variantsLabel.textContent = `${variantsInput.value} Routen`;
    setStatus("Setze einen Startpunkt und wähle deine Rundenlänge.");
  }
  scheduleMapResize();
}

async function requestPointRoute(apiKey, preferences, index) {
  const body = {
    coordinates: [[startPoint.lng, startPoint.lat], [targetPoint.lng, targetPoint.lat]],
    elevation: true,
    instructions: false,
    geometry_simplify: false,
    extra_info: ["surface", "waytype", "steepness"],
    options: {
      profile_params: {
        weightings: {
          green: preferences.preferGreen ? 0.75 : 0.25,
          quiet: preferences.preferGreen ? 0.75 : 0.35
        }
      }
    }
  };

  const response = await fetch(ORS_URL, {
    method: "POST",
    headers: {
      "Authorization": apiKey,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });
  if (!response.ok) throw new Error(`ORS ${response.status}`);
  const data = await response.json();
  const feature = data.features?.[0];
  if (!feature) throw new Error("No route feature");
  return normalizeRoute(feature, index);
}

async function requestRoundTrip(apiKey, preferences, index) {
  const body = {
    coordinates: [[startPoint.lng, startPoint.lat]],
    elevation: true,
    instructions: false,
    geometry_simplify: false,
    extra_info: ["surface", "waytype", "steepness"],
    options: {
      round_trip: {
        length: Math.round(preferences.distanceKm * 1000),
        points: 4 + (index % 3),
        seed: 1000 + index * 137
      },
      profile_params: {
        weightings: {
          green: preferences.preferGreen ? 0.75 : 0.25,
          quiet: preferences.preferGreen ? 0.75 : 0.35
        }
      }
    }
  };

  const response = await fetch(ORS_URL, {
    method: "POST",
    headers: {
      "Authorization": apiKey,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });
  if (!response.ok) throw new Error(`ORS ${response.status}`);
  const data = await response.json();
  const feature = data.features?.[0];
  if (!feature) throw new Error("No route feature");
  return normalizeRoute(feature, index);
}

function normalizeRoute(feature, index) {
  const coords = feature.geometry.coordinates.map(([lng, lat, elevation]) => ({ lat, lng, elevation }));
  const summary = feature.properties.summary || {};
  const extras = feature.properties.extras || {};
  return {
    id: `route-${index}-${Date.now()}`,
    index,
    coords,
    distance: summary.distance || routeDistance(coords),
    duration: summary.duration || 0,
    extras,
    bbox: boundsForCoords(coords)
  };
}

async function fetchTrafficLights(routeCandidates) {
  const bbox = combinedBounds(routeCandidates.map((route) => route.bbox), 0.004);
  const query = `
    [out:json][timeout:18];
    (
      node["highway"="traffic_signals"](${bbox.south},${bbox.west},${bbox.north},${bbox.east});
    );
    out body;
  `;
  try {
    const response = await fetch(OVERPASS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: new URLSearchParams({ data: query })
    });
    if (!response.ok) throw new Error(`Overpass ${response.status}`);
    const data = await response.json();
    return (data.elements || []).map((node) => ({ lat: node.lat, lng: node.lon }));
  } catch (error) {
    console.warn(error);
    setStatus("Ampelprüfung nicht verfügbar. Routen werden ohne Ampel-Score bewertet.");
    return [];
  }
}

function scoreRoute(route, preferences, trafficLights, sortedIndex) {
  const distanceKm = route.distance / 1000;
  const distancePenalty = preferences.mode === "roundtrip" ? Math.abs(distanceKm - preferences.distanceKm) * 8 : 0;
  const lightCount = preferences.avoidLights ? countNearbyTrafficLights(route.coords, trafficLights) : 0;
  const surfaceStats = summarizeExtra(route.extras.surface);
  const steepStats = summarizeExtra(route.extras.steepness);
  const asphaltRatio = ratioByNames(surfaceStats, ["Asphalt"]);
  const unpavedRatio = ratioByNames(surfaceStats, ["Unpaved", "Gravel", "Dirt", "Ground", "Earth", "Grass"]);
  const steepRatio = ratioByNames(steepStats, ["10-15%", "15%+", "16%+"]);

  let score = 100;
  score -= distancePenalty;
  if (preferences.avoidLights) score -= lightCount * 7;
  if (preferences.avoidAsphalt) score -= asphaltRatio * 30;
  if (preferences.avoidUnpaved) score -= unpavedRatio * 35;
  if (preferences.avoidHills) score -= steepRatio * 35;

  return {
    ...route,
    sortedIndex,
    score: Math.max(0, Math.round(score)),
    lightCount,
    asphaltRatio,
    unpavedRatio,
    steepRatio
  };
}

function renderRoutes(trafficLights) {
  const isPointRoute = getRouteMode() === "point";
  const targetKm = Number(distanceInput.value || 0);
  routeList.replaceChildren(...routes.map((route, index) => {
    const routeKm = route.distance / 1000;
    const distanceLabel = isPointRoute
      ? `${routeKm.toFixed(2)} km`
      : `${routeKm.toFixed(2)} km · Ziel ${targetKm.toFixed(0)} km`;
    const card = document.createElement("article");
    card.className = "route-card";
    card.dataset.routeId = route.id;
    card.innerHTML = `
      <h3>${isPointRoute ? "Start-Ziel-Route" : `Variante ${index + 1}`} · Score ${route.score}</h3>
      <div class="score-grid">
        <div class="score-item"><strong>Distanz</strong><span>${distanceLabel}</span></div>
        <div class="score-item"><strong>Ampeln</strong><span>${route.lightCount}</span></div>
        <div class="score-item"><strong>Asphalt</strong><span>${Math.round(route.asphaltRatio * 100)}%</span></div>
        <div class="score-item"><strong>Unbefestigt</strong><span>${Math.round(route.unpavedRatio * 100)}%</span></div>
      </div>
      <div class="tag-row">
        <span>Steil: ${Math.round(route.steepRatio * 100)}%</span>
        <span>${Math.round(route.duration / 60)} Min. grob</span>
      </div>
      <button class="secondary-button" type="button">Route anzeigen</button>
    `;
    card.querySelector("button").addEventListener("click", () => selectRoute(route.id));
    return card;
  }));

  drawRoutes();
  drawTrafficLights(trafficLights);
}

function drawRoutes() {
  routeLayers.forEach((layer) => layer.remove());
  routeLayers = routes.map((route, index) => {
    const layer = L.polyline(route.coords.map((point) => [point.lat, point.lng]), {
      color: COLORS[index % COLORS.length],
      weight: index === 0 ? 6 : 4,
      opacity: index === 0 ? 0.95 : 0.55
    }).addTo(map);
    layer.on("click", () => selectRoute(route.id));
    return layer;
  });
  if (routes[0]) {
    map.fitBounds(routeLayers[0].getBounds(), { padding: [24, 24] });
    scheduleMapResize();
  }
}

function drawTrafficLights(trafficLights) {
  if (trafficLightLayer) trafficLightLayer.remove();
  trafficLightLayer = L.layerGroup();
  trafficLights.slice(0, 200).forEach((light) => {
    L.circleMarker([light.lat, light.lng], {
      radius: 4,
      color: "#ff6b5f",
      fillColor: "#ff6b5f",
      fillOpacity: 0.8,
      weight: 1
    }).addTo(trafficLightLayer);
  });
  trafficLightLayer.addTo(map);
}

function selectRoute(routeId) {
  selectedRoute = routes.find((route) => route.id === routeId) || null;
  document.querySelectorAll(".route-card").forEach((card) => {
    card.classList.toggle("active", card.dataset.routeId === routeId);
  });
  routeLayers.forEach((layer, index) => {
    const route = routes[index];
    layer.setStyle({
      weight: route?.id === routeId ? 7 : 4,
      opacity: route?.id === routeId ? 1 : 0.35
    });
    if (route?.id === routeId) layer.bringToFront();
  });
  exportButton.disabled = !selectedRoute;
  shareButton.disabled = !selectedRoute;
}

function clearRoutes() {
  routes = [];
  selectedRoute = null;
  routeLayers.forEach((layer) => layer.remove());
  routeLayers = [];
  if (trafficLightLayer) trafficLightLayer.remove();
  routeList.innerHTML = `<div class="empty">Routen werden geladen...</div>`;
  exportButton.disabled = true;
  shareButton.disabled = true;
}

function exportGpx() {
  if (!selectedRoute) return;
  const gpx = buildGpx(selectedRoute);
  const blob = new Blob([gpx], { type: "application/gpx+xml" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `runroute-${(selectedRoute.distance / 1000).toFixed(1)}km.gpx`;
  link.click();
  URL.revokeObjectURL(url);
}

async function shareRoute() {
  if (!selectedRoute) return;
  const gpx = buildGpx(selectedRoute);
  const file = new File([gpx], `runroute-${(selectedRoute.distance / 1000).toFixed(1)}km.gpx`, {
    type: "application/gpx+xml"
  });
  if (navigator.canShare?.({ files: [file] }) && navigator.share) {
    await navigator.share({
      title: "RunRoute GPX",
      text: "GPX-Route aus RunRoute",
      files: [file]
    });
    return;
  }
  exportGpx();
}

function buildGpx(route) {
  const points = route.coords.map((point) => {
    const ele = Number.isFinite(point.elevation) ? `<ele>${escapeXml(String(point.elevation))}</ele>` : "";
    return `      <trkpt lat="${point.lat.toFixed(7)}" lon="${point.lng.toFixed(7)}">${ele}</trkpt>`;
  }).join("\n");
  const name = `${(route.distance / 1000).toFixed(1)} km RunRoute`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="RunRoute" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${escapeXml(name)}</name>
  </metadata>
  <trk>
    <name>${escapeXml(name)}</name>
    <trkseg>
${points}
    </trkseg>
  </trk>
</gpx>`;
}

function countNearbyTrafficLights(coords, lights) {
  if (!lights.length) return 0;
  let count = 0;
  for (const light of lights) {
    if (coords.some((point, index) => index % 4 === 0 && distanceMeters(point, light) <= 35)) {
      count += 1;
    }
  }
  return count;
}

function summarizeExtra(extra) {
  if (Array.isArray(extra?.summary) && extra.summary.length) {
    const summary = {};
    let total = 0;
    extra.summary.forEach((entry) => {
      const label = entry.description || entry.value?.toString?.() || String(entry.value);
      const distance = Number(entry.distance || entry.amount || 0);
      summary[label] = (summary[label] || 0) + distance;
      total += distance;
    });
    return { summary, total: total || 1 };
  }

  const values = extra?.values || [];
  const summary = {};
  values.forEach((row) => {
    const length = Math.max(0, row[1] - row[0]);
    const label = row[2]?.toString?.() || String(row[2]);
    summary[label] = (summary[label] || 0) + length;
  });
  const total = Object.values(summary).reduce((sum, value) => sum + value, 0) || 1;
  return { summary, total };
}

function ratioByNames(stats, names) {
  let value = 0;
  Object.entries(stats.summary).forEach(([label, count]) => {
    if (names.some((name) => label.toLowerCase().includes(name.toLowerCase()))) {
      value += count;
    }
  });
  return value / stats.total;
}

function boundsForCoords(coords) {
  return coords.reduce((bounds, point) => ({
    north: Math.max(bounds.north, point.lat),
    south: Math.min(bounds.south, point.lat),
    east: Math.max(bounds.east, point.lng),
    west: Math.min(bounds.west, point.lng)
  }), { north: -90, south: 90, east: -180, west: 180 });
}

function combinedBounds(boundsList, padding) {
  const bounds = boundsList.reduce((acc, bounds) => ({
    north: Math.max(acc.north, bounds.north),
    south: Math.min(acc.south, bounds.south),
    east: Math.max(acc.east, bounds.east),
    west: Math.min(acc.west, bounds.west)
  }), { north: -90, south: 90, east: -180, west: 180 });
  return {
    north: bounds.north + padding,
    south: bounds.south - padding,
    east: bounds.east + padding,
    west: bounds.west - padding
  };
}

function routeDistance(coords) {
  let total = 0;
  for (let index = 1; index < coords.length; index += 1) {
    total += distanceMeters(coords[index - 1], coords[index]);
  }
  return total;
}

function distanceMeters(a, b) {
  const radius = 6371000;
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * radius * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function toRad(value) {
  return value * Math.PI / 180;
}

function escapeXml(value) {
  return value.replace(/[<>&'"]/g, (char) => ({
    "<": "&lt;",
    ">": "&gt;",
    "&": "&amp;",
    "'": "&apos;",
    '"': "&quot;"
  }[char]));
}

function setStatus(message) {
  statusLabel.textContent = message;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
