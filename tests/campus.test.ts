import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildCampusNavGraph,
  CAMPUS_BOUNDARY_RING,
  CAMPUS_GATES,
  CAMPUS_ORIGIN,
  CAMPUS_SURROUNDING_ROADS,
  CAMPUS_TARGET,
  CONFIRMED_NIU_LANDMARKS,
  createBuildingFromGeoJson,
  haversineMeters,
  INITIAL_BUILDINGS,
  INITIAL_LANDSCAPE_FEATURES,
  isLatLngInsideCampusBoundary,
  VIRTUAL_FOOTPRINT_BUILDINGS,
} from '../src/campus/campusData';
import {buildPhotorealistic3DTilesUrl} from '../src/campus/cesiumCampusEngine';
import {
  computePolygonAreaM2,
  latLonToLocal,
  localToLatLon,
  parseFootprintsGeoJson,
} from '../src/campus/geoProjection';
import {
  buildInitialOsmWalkingPaths,
  buildRealWalkingGraph,
  computeGpsTrackDistance,
  distanceFromRouteMeters,
  exportCampusGeoJson,
  parseLandscapeFeaturesGeoJson,
  parseWalkingPathsGeoJson,
  snapGpsToWalkingNetwork,
  solveRealWalkingRoute,
  solveRouteOptions,
  validateWalkingNetwork,
} from '../src/campus/walkingNetwork';
import {
  DEFAULT_CAMPUS_LAYERS,
  TWIN_VERIFICATION_LABELS,
  type CampusBuilding,
  type CampusRestrictedZone,
  type WalkingPathSegment,
} from '../src/campus/campusTypes';
import {planNovaCommand} from '../src/utils/novaCommands';
import {
  BUILDING_ARCHITECTURAL_PROFILES,
  OFFICIAL_NIU_REFERENCES,
} from '../src/campus/niuReferences';

// 1. Real NIU target coordinates & campus boundary sanity (~75 acres = ~305,000 m²)
assert.equal(CAMPUS_TARGET.lat, 28.37387);
assert.equal(CAMPUS_TARGET.lng, 77.54132);
const boundaryArea = computePolygonAreaM2(CAMPUS_BOUNDARY_RING, CAMPUS_ORIGIN);
assert(
  boundaryArea > 280_000 && boundaryArea < 340_000,
  `Expected real NIU boundary area ~305k m², got ${boundaryArea}`,
);

// 2. Campus boundary check accepts NIU center and rejects nearby Galgotias University
assert.equal(
  isLatLngInsideCampusBoundary(CAMPUS_TARGET.lat, CAMPUS_TARGET.lng, 0),
  true,
  'NIU center must be inside boundary polygon',
);
assert.equal(
  isLatLngInsideCampusBoundary(28.3673, 77.5416, 45),
  false,
  'Neighboring Galgotias University must be rejected outside NIU boundary',
);
assert(
  haversineMeters(CAMPUS_TARGET.lat, CAMPUS_TARGET.lng, 28.3673, 77.5416) > 650,
  'Distance check to Galgotias University should be > 650 m',
);

// 3. Zero placeholder "Structure A-G", zero numbered "Building 1-9", and zero raw OSM Way IDs in student directory
for (const b of [...INITIAL_BUILDINGS, ...VIRTUAL_FOOTPRINT_BUILDINGS]) {
  assert(
    !/Structure\s+[A-G]/i.test(b.officialName) && !/Structure\s+[A-G]/i.test(b.shortName),
    `Placeholder Structure label must not exist: ${b.officialName}`,
  );
  assert(
    !/\bBuilding\s+[1-9]\b/i.test(b.officialName) && !/\bBuilding\s+[1-9]\b/i.test(b.shortName),
    `Generic numbered Building label must not exist: ${b.officialName} / ${b.shortName}`,
  );
  assert(
    !/OSM\s*#\d+/i.test(b.officialName) && !/OSM\s*#\d+/i.test(b.subtitle),
    `Raw OSM Way ID must not appear in student directory: ${b.officialName}`,
  );
}
const unnamedGeoBuilding = createBuildingFromGeoJson({
  idx: 0,
  polygon: [
    [28.373, 77.541],
    [28.3731, 77.541],
    [28.3731, 77.5411],
  ],
});
assert(
  !/\bBuilding\s+[1-9]\b/i.test(unnamedGeoBuilding.officialName),
  'GeoJSON fallback must never generate numbered Building 1-9 labels',
);

// 4. ONLY the 6 approved official NIU directory entries exist with zero invented coordinates
const expectedNames = [
  'Administration Block',
  'NIIMS Hospital',
  'Newton Block',
  'NIIMS Academic Block',
  'Charles Darwin Central Library',
  'SOAHS (School of Allied Health Sciences)',
];
assert.equal(
  CONFIRMED_NIU_LANDMARKS.length,
  6,
  `Expected strictly 6 official NIU buildings, got ${CONFIRMED_NIU_LANDMARKS.length}`,
);
for (const name of expectedNames) {
  const found = CONFIRMED_NIU_LANDMARKS.find((b) => b.officialName === name);
  assert(found, `Missing official NIU directory entry: ${name}`);
  assert.equal(found.latitude, null, `${name} must not have invented latitude`);
  assert.equal(found.longitude, null, `${name} must not have invented longitude`);
  assert.equal(found.isPlacedOnMap, false, `${name} must stay unpinned until verified`);
  assert.equal(found.floors.length, 0, `${name} must not invent interior rooms`);
}

// 5. Unknown surveyed footprints must stay unlabeled in student view
for (const fp of VIRTUAL_FOOTPRINT_BUILDINGS) {
  assert.equal(fp.shortName, '', `Unknown footprint ${fp.id} must not guess a short label`);
  assert.equal(fp.officialName, 'Unassigned Footprint');
}

// 6. Real OSM walking network has 28 internal walkable ways & 1 connected component covering all 5 gates
const osmPaths = buildInitialOsmWalkingPaths();
assert(osmPaths.length >= 25, `Expected real internal OSM walking paths (>=25), got ${osmPaths.length}`);
assert.equal(CAMPUS_GATES.length, 5, 'Expected 5 real campus perimeter gates');
for (const p of osmPaths) {
  assert(p.coords.length >= 2, `Path ${p.id} must have >=2 real coordinates`);
  assert.equal(p.verificationStatus, 'verified_path');
}

const graph = buildRealWalkingGraph({
  paths: osmPaths,
  gates: CAMPUS_GATES,
  buildings: INITIAL_BUILDINGS,
});
assert.equal(graph.gateNodeIds.length, 5, 'All 5 real gates must be in walking graph');
const junctionCount = Object.values(graph.nodes).filter((n) => n.kind === 'junction').length;
assert(junctionCount > 0, 'Real walking network must identify intersections/junctions');
assert(
  Object.values(graph.nodes).every((n) => n.kind !== 'room_door'),
  'Graph must not contain fabricated indoor rooms',
);

// 7. Connected multi-turn walking route between real Gate No. 1 and Gate No. 5
const gate1Id = graph.gateNodeIds[0];
const gate5Id = graph.gateNodeIds[4];
const gateRoute = solveRealWalkingRoute({
  fromNodeId: gate1Id,
  toNodeId: gate5Id,
  graph,
});
assert(gateRoute, 'Route between real Gate No. 1 and Gate No. 5 must exist on real walking network');
assert(gateRoute.totalDistanceMeters > 100, `Expected >100m gate route, got ${gateRoute.totalDistanceMeters}`);
assert(gateRoute.geoPath && gateRoute.geoPath.length >= 3, 'Route must contain real WGS84 polyline vertices');
assert.equal(gateRoute.steps[0].turn, 'start');
assert.equal(gateRoute.steps[gateRoute.steps.length - 1].turn, 'arrive');
assert.equal(gateRoute.verificationStatus, 'verified_path');

// Check every gate is connected to Gate No. 1 (single connected real walking network)
for (const gid of graph.gateNodeIds.slice(1)) {
  const r = solveRealWalkingRoute({fromNodeId: gate1Id, toNodeId: gid, graph});
  assert(r, `Real gate node ${gid} must be connected to Gate No. 1`);
}

// 8. Building entrance routing: unpinned block returns null (NO straight-line fallback),
//    while a building placed on a real surveyed footprint with an entrance routes to that entrance.
assert.equal(
  solveRealWalkingRoute({
    fromNodeId: gate1Id,
    toNodeId: 'ent-landmark-newton-block',
    graph,
  }),
  null,
  'Unpinned Newton Block must return null (no fabricated straight-line route)',
);

const sampleFootprint = VIRTUAL_FOOTPRINT_BUILDINGS[0];
assert(sampleFootprint.latitude !== null && sampleFootprint.longitude !== null);
const testPlacedBlock: CampusBuilding = {
  ...INITIAL_BUILDINGS[0],
  isPlacedOnMap: true,
  latitude: sampleFootprint.latitude,
  longitude: sampleFootprint.longitude,
  entrances: [
    {
      id: 'ent-test-main',
      label: 'Main Pedestrian Entrance',
      lat: sampleFootprint.latitude,
      lon: sampleFootprint.longitude,
      accessible: true,
      verified: true,
    },
  ],
};
const graphWithBlock = buildRealWalkingGraph({
  paths: osmPaths,
  gates: CAMPUS_GATES,
  buildings: [testPlacedBlock],
});
const blockRoute = solveRealWalkingRoute({
  fromNodeId: gate1Id,
  toNodeId: testPlacedBlock.entranceNodeId,
  graph: graphWithBlock,
});
assert(blockRoute, 'Route from real Gate No. 1 to a placed verified entrance must exist');
assert(blockRoute.geoPath && blockRoute.geoPath.length >= 2);
const lastPt = blockRoute.geoPath[blockRoute.geoPath.length - 1];
assert(
  haversineMeters(lastPt[0], lastPt[1], sampleFootprint.latitude, sampleFootprint.longitude) < 1,
  'Route must terminate at the exact pedestrian entrance coordinate',
);

// 9. Restricted zone blocks edges inside polygon
const midPt = gateRoute.geoPath[Math.floor(gateRoute.geoPath.length / 2)];
const delta = 0.002;
const bigBlockZone: CampusRestrictedZone = {
  id: 'zone-test-block',
  label: 'Blocked Construction Zone',
  reason: 'Safety test',
  createdAt: Date.now(),
  polygon: [
    [midPt[0] - delta, midPt[1] - delta],
    [midPt[0] - delta, midPt[1] + delta],
    [midPt[0] + delta, midPt[1] + delta],
    [midPt[0] + delta, midPt[1] - delta],
  ],
};
const blockedGraph = buildRealWalkingGraph({
  paths: osmPaths,
  gates: CAMPUS_GATES,
  buildings: [],
  restrictedZones: [bigBlockZone],
});
const lockedEdges = blockedGraph.edges.filter((e) => e.locked);
assert(lockedEdges.length > 0, 'Restricted zone polygon must lock enclosed path edges');

// 10. Stairs / accessible-only filtering excludes non-accessible stair paths
const stairOnlyPaths: WalkingPathSegment[] = [
  {
    id: 'test-stair',
    label: 'North Staircase',
    coords: [
      [28.3735, 77.5410],
      [28.3736, 77.5412],
    ],
    pathType: 'stair',
    accessible: false,
    verificationStatus: 'verified_path',
    source: 'admin_trace',
    lastUpdated: '2026-12-29',
  },
];
const stairGraph = buildRealWalkingGraph({
  paths: stairOnlyPaths,
  gates: [],
  buildings: [],
});
const stairNodes = Object.keys(stairGraph.nodes);
assert.equal(stairNodes.length, 2);
assert(
  solveRealWalkingRoute({
    fromNodeId: stairNodes[0],
    toNodeId: stairNodes[1],
    graph: stairGraph,
    accessibleOnly: false,
  })?.usesStairs === true,
  'Standard route should flag usesStairs=true',
);
assert.equal(
  solveRealWalkingRoute({
    fromNodeId: stairNodes[0],
    toNodeId: stairNodes[1],
    graph: stairGraph,
    accessibleOnly: true,
  }),
  null,
  'Accessible-only route must exclude stair segments',
);

// 11. GPS snapping accuracy threshold & deviation distance calculation
const gate1Coords = CAMPUS_GATES[0];
assert.equal(
  snapGpsToWalkingNetwork(gate1Coords.lat, gate1Coords.lon, 55, graph),
  null,
  'Poor GPS accuracy (>35m) must be rejected',
);
const snapped = snapGpsToWalkingNetwork(gate1Coords.lat, gate1Coords.lon, 12, graph);
assert(snapped, 'Good GPS accuracy (<=35m) near Gate No. 1 must snap');
assert(snapped.distanceMeters <= 5, `Expected snap within 5m of Gate No. 1, got ${snapped.distanceMeters}m`);

assert(
  distanceFromRouteMeters(gateRoute.geoPath[0][0], gateRoute.geoPath[0][1], gateRoute.geoPath) < 1,
  'On-route point must have ~0m deviation',
);
assert(
  distanceFromRouteMeters(
    gateRoute.geoPath[0][0] + 0.0005,
    gateRoute.geoPath[0][1],
    gateRoute.geoPath,
  ) > 20,
  'Off-route point (~55m north) must exceed 20m deviation threshold',
);

const trackDist = computeGpsTrackDistance([
  {lat: 28.3735, lng: 77.5410, accuracy: 8, timestamp: 1},
  {lat: 28.3740, lng: 77.5410, accuracy: 9, timestamp: 2},
]);
assert(trackDist > 45 && trackDist < 65, `Expected ~55m track distance, got ${trackDist}m`);

// 12. Projection round-trip & GeoJSON importers (footprints + walking paths)
const sampleLat = 28.373122;
const sampleLon = 77.541346;
const local = latLonToLocal(sampleLat, sampleLon, CAMPUS_ORIGIN);
const back = localToLatLon(local.x, local.z, CAMPUS_ORIGIN);
assert(Math.abs(back.lat - sampleLat) < 1e-6);
assert(Math.abs(back.lon - sampleLon) < 1e-6);

const parsedGeo = parseFootprintsGeoJson(
  JSON.stringify({
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {name: 'Verified Block', 'building:levels': 4},
        geometry: {
          type: 'Polygon',
          coordinates: [[[77.541, 28.373], [77.542, 28.373], [77.542, 28.374], [77.541, 28.374], [77.541, 28.373]]],
        },
      },
    ],
  }),
);
assert.equal(parsedGeo.length, 1);
assert.equal(parsedGeo[0].polygon[0][0], 28.373);

const parsedPaths = parseWalkingPathsGeoJson(
  JSON.stringify({
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {name: 'Library Walkway', pathType: 'footpath', verified: true},
        geometry: {
          type: 'LineString',
          coordinates: [
            [77.5410, 28.3735],
            [77.5415, 28.3738],
          ],
        },
      },
    ],
  }),
);
assert.equal(parsedPaths.length, 1);
assert.equal(parsedPaths[0].coords[0][0], 28.3735);
assert.equal(parsedPaths[0].coords[0][1], 77.5410);
assert.equal(parsedPaths[0].verificationStatus, 'verified_path');

// Legacy graph builder remains free of fabricated rooms
const legacyGraph = buildCampusNavGraph(INITIAL_BUILDINGS);
assert(Object.values(legacyGraph.nodes).every((n) => n.kind !== 'room_door'));

// 13. NOVA voice navigation commands (where am I, NIIMS ambiguity, honest unpinned replies)
const emptyStats = {
  chess: {gameId: 'chess' as const, matchesPlayed: 0, wins: 0, losses: 0, draws: 0, bestScore: 0},
  tictactoe: {gameId: 'tictactoe' as const, matchesPlayed: 0, wins: 0, losses: 0, draws: 0, bestScore: 0},
  armwrestling: {gameId: 'armwrestling' as const, matchesPlayed: 0, wins: 0, losses: 0, draws: 0, bestScore: 0},
  taprace: {gameId: 'taprace' as const, matchesPlayed: 0, wins: 0, losses: 0, draws: 0, bestScore: 0},
  shootingduel: {gameId: 'shootingduel' as const, matchesPlayed: 0, wins: 0, losses: 0, draws: 0, bestScore: 0},
  whackamole: {gameId: 'whackamole' as const, matchesPlayed: 0, wins: 0, losses: 0, draws: 0, bestScore: 0},
};
const ctx = {
  userName: 'Ansh',
  files: [],
  storage: {usageBytes: 0, quotaBytes: 0, databankBytes: 0, fileCount: 0},
  battery: {supported: false, level: null, charging: null, chargingTime: null, dischargingTime: null},
  peers: [],
  gameStats: emptyStats,
};

const wherePlan = planNovaCommand('Where am I on campus?', ctx);
assert.equal(wherePlan.intent, 'campus_guide');
assert.equal(wherePlan.payload?.campusAction?.kind, 'where_am_i');

const niimsAmbigPlan = planNovaCommand('Show the route to NIIMS', ctx);
assert.equal(niimsAmbigPlan.intent, 'campus_guide');
assert(/two official NIIMS entries/i.test(niimsAmbigPlan.reply));

const newtonPlan = planNovaCommand('Take me to Newton Block', ctx);
assert.equal(newtonPlan.intent, 'campus_guide');
assert.equal(newtonPlan.payload?.campusAction?.buildingId, 'landmark-newton-block');
assert(/accurate pedestrian route not yet available/i.test(newtonPlan.reply));
assert(!/OSM/i.test(newtonPlan.reply));

const sohsPlan = planNovaCommand('Find SOHS Block', ctx);
assert.equal(sohsPlan.payload?.campusAction?.buildingId, 'landmark-sohs-block');

const libPlan = planNovaCommand('Navigate to the library', ctx);
assert.equal(libPlan.payload?.campusAction?.buildingId, 'landmark-charles-darwin-library');

// 14. Photorealistic 3D Tiles URL fix (no invalid solution_id query param)
const tilesUrl = buildPhotorealistic3DTilesUrl('TEST_KEY');
assert.equal(
  tilesUrl,
  'https://tile.googleapis.com/v1/3dtiles/root.json?key=TEST_KEY',
  'Photorealistic 3D Tiles URL must only pass ?key= without invalid solution_id param',
);
assert(!/solution_id/i.test(tilesUrl), 'Must not include solution_id query param');

// 15. Surrounding perimeter roads & real surveyed landscape feature (Basketball Court)
assert(
  CAMPUS_SURROUNDING_ROADS.length >= 5,
  `Expected real surrounding perimeter/arterial roads (>=5), got ${CAMPUS_SURROUNDING_ROADS.length}`,
);
const basketballCourt = INITIAL_LANDSCAPE_FEATURES.find((f) =>
  /basketball/i.test(f.label),
);
assert(basketballCourt, 'Real surveyed Basketball Court pitch must be in INITIAL_LANDSCAPE_FEATURES');
assert.equal(basketballCourt.verificationStatus, 'verified_geo_feature');

// 16. All 13 layer toggles & 8 twin verification statuses exist
const layerKeys = Object.keys(DEFAULT_CAMPUS_LAYERS);
assert.equal(layerKeys.length, 13, `Expected 13 default campus layer toggles, got ${layerKeys.length}`);
assert.equal(
  Object.keys(TWIN_VERIFICATION_LABELS).length,
  8,
  'Expected exact 8 verification statuses in TWIN_VERIFICATION_LABELS',
);

// 17. Network validation report confirms single connected real network across all 5 gates
const report = validateWalkingNetwork({
  paths: osmPaths,
  graph,
  buildings: INITIAL_BUILDINGS,
});
assert.equal(report.isValid, true, 'Real NIU walking network should validate with zero fatal errors');
assert.equal(report.connectedComponents, 1, 'All internal walking paths must form 1 connected component');
assert.equal(report.gatesConnectedToMain, 5, 'All 5 real gates must connect to the main network');
assert(report.junctionCount > 0, 'Network validation report must count junctions');

// 18. Landscape GeoJSON importer parses Polygon (garden) & Point (tree) with [lon, lat] -> [lat, lon] swap
const parsedLandscape = parseLandscapeFeaturesGeoJson(
  JSON.stringify({
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {name: 'Central Garden', leisure: 'garden'},
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [77.5410, 28.3735],
              [77.5414, 28.3735],
              [77.5414, 28.3739],
              [77.5410, 28.3739],
              [77.5410, 28.3735],
            ],
          ],
        },
      },
      {
        type: 'Feature',
        properties: {name: 'Neem Tree', natural: 'tree'},
        geometry: {
          type: 'Point',
          coordinates: [77.5412, 28.3737],
        },
      },
    ],
  }),
);
assert.equal(parsedLandscape.length, 2, 'Expected both Polygon garden and Point tree parsed');
const parsedGarden = parsedLandscape.find((f) => f.kind === 'garden');
const parsedTree = parsedLandscape.find((f) => f.kind === 'tree');
assert(parsedGarden && parsedGarden.polygon && parsedGarden.polygon[0][0] === 28.3735 && parsedGarden.polygon[0][1] === 77.541);
assert(parsedTree && parsedTree.point && parsedTree.point[0] === 28.3737 && parsedTree.point[1] === 77.5412);

// 19. New NOVA digital twin commands
assert.equal(planNovaCommand('Start campus flyover', ctx).payload?.campusAction?.kind, 'start_flyover');
assert.equal(planNovaCommand('Show all campus roads', ctx).payload?.campusAction?.kind, 'show_roads');
assert.equal(planNovaCommand('Show all walking pathways', ctx).payload?.campusAction?.kind, 'show_all_routes');
assert.equal(planNovaCommand('Hide all routes', ctx).payload?.campusAction?.kind, 'hide_all_routes');
assert.equal(planNovaCommand('Show the gardens', ctx).payload?.campusAction?.kind, 'landscape_mode');
assert.equal(planNovaCommand('Show all campus buildings', ctx).payload?.campusAction?.kind, 'building_mode');
assert.equal(planNovaCommand('Find the nearest campus entrance', ctx).payload?.campusAction?.kind, 'nearest_entrance');

// 20. Multi-route option solver returns shortest route (and only genuine distinct alternatives)
const gateOptions = solveRouteOptions({
  fromNodeId: gate1Id,
  toNodeId: gate5Id,
  graph,
});
assert(gateOptions.length >= 1, 'Expected at least 1 real route option between Gate No. 1 and Gate No. 5');
assert.equal(gateOptions[0].kind, 'shortest');
assert(gateOptions[0].route.totalDistanceMeters > 100);
for (const opt of gateOptions) {
  assert(opt.route.geoPath && opt.route.geoPath.length >= 2, 'Every route option must follow real geo vertices');
}
assert.equal(
  solveRouteOptions({
    fromNodeId: gate1Id,
    toNodeId: 'ent-landmark-newton-block',
    graph,
  }).length,
  0,
  'Unpinned block must return zero route options (never invent a route)',
);

// 21. Full campus GeoJSON export produces valid FeatureCollection containing boundary, footprints, routes & gates
const exportedRaw = exportCampusGeoJson({
  boundary: CAMPUS_BOUNDARY_RING,
  buildings: INITIAL_BUILDINGS,
  footprints: VIRTUAL_FOOTPRINT_BUILDINGS,
  paths: osmPaths,
  gates: CAMPUS_GATES,
  landscapeFeatures: INITIAL_LANDSCAPE_FEATURES,
});
const exported = JSON.parse(exportedRaw) as {type: string; features: Array<{properties: {featureType: string}}>};
assert.equal(exported.type, 'FeatureCollection');
assert(exported.features.some((f) => f.properties.featureType === 'campus_boundary'));
assert(exported.features.filter((f) => f.properties.featureType === 'building_footprint').length === 7);
assert(exported.features.filter((f) => f.properties.featureType === 'route_segment').length === osmPaths.length);
assert(exported.features.filter((f) => f.properties.featureType === 'campus_gate').length === 5);

// 22. Virtual 3D engine must NOT contain striped turf texture or white tree canopy materials
const engineSrc = fs.readFileSync('src/campus/virtualCampusEngine.ts', 'utf8');
assert(!/createCampusTurfTexture|mowing stripes/i.test(engineSrc), 'Striped turf texture must stay removed');
assert(!/createOuterTerrainTexture/i.test(engineSrc), 'Dark grid outer terrain must stay removed');
assert(
  !/color:\s*'#ffffff'/.test(engineSrc.slice(engineSrc.indexOf('private rebuildVegetation'))),
  'Tree canopy materials must never use white base color',
);
assert(
  /gardensGroup/.test(engineSrc) && /#14532d/.test(engineSrc),
  'Obsidian X 3D presentation must include lush emerald gardens and multi-tone botanical trees',
);

// 23. Obsidian X 3D Twin default, BuildingNameModal permanent naming & Verification Dashboard wiring
const campusViewSrc = fs.readFileSync('src/components/campus/Campus3DView.tsx', 'utf8');
assert(
  /useState<CampusViewMode>\('3d'\)/.test(campusViewSrc),
  'Campus3DView must default to Obsidian X 3D Twin presentation',
);
assert(
  /BuildingNameModal/.test(campusViewSrc) && /loadFootprintNames/.test(campusViewSrc),
  'Campus3DView must wire BuildingNameModal with persistent loadFootprintNames storage',
);
assert(
  /VerificationDashboardPanel/.test(campusViewSrc),
  'Campus3DView must render VerificationDashboardPanel',
);
assert(
  /BuildingShowcaseModal/.test(campusViewSrc) && /NiuReferencesPanel/.test(campusViewSrc),
  'Campus3DView must wire Level 2 BuildingShowcaseModal and NiuReferencesPanel',
);

// 24. Official NIU references & distinct Level 2 architectural building profiles
const requiredUrls = [
  'https://niu.edu.in/',
  'https://niu.edu.in/about-noida-international-university/',
  'https://niu.edu.in/wp-content/uploads/2024/12/aerial-view-1024x392.webp',
  'https://niu.edu.in/files/virtualtour/',
  'https://niu.edu.in/bscagri2026/',
  'https://niims.edu.in/wp-content/uploads/2026/03/NIIMS-PROSPECTUS-2026.pdf',
  'https://www.youtube.com/watch?v=58BO1PpG9E0',
];
for (const u of requiredUrls) {
  assert(
    OFFICIAL_NIU_REFERENCES.some((r) => r.url === u),
    `Missing required official NIU reference URL: ${u}`,
  );
}
const distinctIds = [
  'landmark-admin-block',
  'landmark-niims-hospital',
  'landmark-newton-block',
  'landmark-niims-academic',
  'landmark-charles-darwin-library',
  'landmark-sohs-block',
];
assert.equal(
  Object.keys(BUILDING_ARCHITECTURAL_PROFILES).length,
  6,
  'Architectural profiles must match strictly the 6 official buildings',
);
const seenArchetypes = new Set<string>();
for (const id of distinctIds) {
  const p = BUILDING_ARCHITECTURAL_PROFILES[id];
  assert(p, `Missing architectural profile for ${id}`);
  assert(!seenArchetypes.has(p.archetype), `Duplicate generic archetype for ${id}: ${p.archetype}`);
  seenArchetypes.add(p.archetype);
}

// 25. Student map hides Unidentified labels by default & flyover avoids mislabeling unverified blocks
assert(
  /private showUnidentifiedLabels = false;/.test(engineSrc),
  'Unidentified labels must stay hidden by default in student mode',
);
assert(
  !/Central Academic Complex|Main Gate & West Corridor/.test(engineSrc),
  'Flyover waypoints must not pretend unverified blocks are named landmarks',
);

console.log('ALL REAL NIU DIGITAL TWIN MASTER REBUILD TESTS PASSED (25/25)', {
  target: CAMPUS_TARGET,
  boundaryAreaM2: Math.round(boundaryArea),
  osmWalkingWays: osmPaths.length,
  surroundingRoads: CAMPUS_SURROUNDING_ROADS.length,
  landscapeFeatures: INITIAL_LANDSCAPE_FEATURES.length,
  gates: graph.gateNodeIds.length,
  junctions: junctionCount,
  connectedComponents: report.connectedComponents,
  routeOptionsBetweenGates: gateOptions.length,
  exportedGeoJsonFeatures: exported.features.length,
  officialReferences: OFFICIAL_NIU_REFERENCES.length,
  distinctBuildingArchetypes: seenArchetypes.size,
  layerCount: layerKeys.length,
  sampleGateRouteMeters: gateRoute.totalDistanceMeters,
  sampleGateSteps: gateRoute.steps.length,
  lockedEdgesInTestZone: lockedEdges.length,
  directoryEntries: INITIAL_BUILDINGS.length,
  virtualFootprints: VIRTUAL_FOOTPRINT_BUILDINGS.length,
});
