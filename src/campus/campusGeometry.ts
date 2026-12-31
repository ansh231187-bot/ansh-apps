import * as THREE from 'three';
import type {
  CampusBuilding,
  CampusFloor,
  CampusMapOverlayConfig,
  CampusRoom,
  GraphicsQuality,
  RoomKind,
  VerificationStatus,
} from './campusTypes';
import {
  CAMPUS_BOUNDS,
  CAMPUS_BOUNDARY_RING,
  CAMPUS_GATES,
  CAMPUS_ORIGIN,
  CAMPUS_ROADS,
  FLOOR_HEIGHT,
  UNVERIFIED_MASSING_HEIGHT,
} from './campusData';
import {
  computeTwoPointCalibration,
  latLonToLocal,
  latLonToTileXY,
  tileXYToLatLon,
} from './geoProjection';

export interface FloorMeshBundle {
  floor: CampusFloor;
  group: THREE.Group;
  roomMeshes: Map<string, THREE.Mesh>;
  baseY: number;
  planOverlay?: THREE.Mesh;
}

export interface BuildingMeshBundle {
  building: CampusBuilding;
  root: THREE.Group;
  exteriorGroup: THREE.Group;
  interiorRoot: THREE.Group;
  floors: FloorMeshBundle[];
  proxyMesh: THREE.Mesh;
  edgeLines: THREE.LineSegments;
  massingMat: THREE.MeshStandardMaterial;
  roofMat: THREE.MeshStandardMaterial;
  highlightOutline: THREE.LineLoop;
  heightUsed: number;
  customGlbGroup?: THREE.Group;
}

const STATUS_EDGE_COLORS: Record<VerificationStatus, number> = {
  verified_geo: 0x10b981, // Emerald: real surveyed footprint
  verified_model: 0x32d9ff, // Cyan: verified architectural model/floor plan
  approximate_model: 0xf59e0b, // Amber: approximate height/model
  awaiting_official: 0x94a3b8,
};

const ROOM_COLORS: Record<RoomKind, number> = {
  entrance: 0x32d9ff,
  reception: 0x38bdf8,
  classroom: 0x3b82f6,
  computer_lab: 0x06b6d4,
  science_lab: 0x10b981,
  faculty_office: 0x94a3b8,
  meeting_room: 0xa78bfa,
  staircase: 0xf59e0b,
  lift: 0xfbbf24,
  washroom: 0x64748b,
  reading_area: 0x0ea5e9,
  common_area: 0x6366f1,
  auditorium: 0xff174f,
  dining: 0xf97316,
  clinic: 0xef4444,
  admin_office: 0xe2e8f0,
  gym: 0x22c55e,
};

/**
 * Converts a [lat, lon] ring into a Three.js Shape in local building coordinates
 * (pre-rotated onto the XZ ground plane via rotateX(Math.PI / 2)).
 *
 * When a Shape is rotated by -Math.PI/2 around X:
 *   shape.x -> world +x (East)
 *   shape.y -> world -z (North)
 * So we pass shape.x = localX, shape.y = -localZ!
 */
function ringToLocalShape(
  ring: [number, number][],
  centerX: number,
  centerZ: number,
): THREE.Shape | null {
  if (ring.length < 3) return null;
  const pts = ring.map(([lat, lon]) => {
    const p = latLonToLocal(lat, lon, CAMPUS_ORIGIN);
    return new THREE.Vector2(p.x - centerX, -(p.z - centerZ));
  });
  // Drop closing duplicate vertex if present
  if (pts.length > 3 && pts[0].distanceTo(pts[pts.length - 1]) < 0.01) {
    pts.pop();
  }
  if (pts.length < 3) return null;
  const shape = new THREE.Shape(pts);
  shape.closePath();
  return shape;
}

function buildFloorGroup(
  b: CampusBuilding,
  floor: CampusFloor,
  castShadow: boolean,
): FloorMeshBundle {
  const fg = new THREE.Group();
  const baseY = floor.levelIndex * FLOOR_HEIGHT;
  fg.position.y = baseY;
  const roomMeshes = new Map<string, THREE.Mesh>();

  // Slab uses the exact real footprint polygon whenever available
  let slabGeo: THREE.BufferGeometry;
  const shape = b.footprintPolygon ? ringToLocalShape(b.footprintPolygon, b.x, b.z) : null;
  if (shape) {
    slabGeo = new THREE.ExtrudeGeometry(shape, {depth: 0.32, bevelEnabled: false});
    slabGeo.rotateX(-Math.PI / 2);
  } else {
    slabGeo = new THREE.BoxGeometry(Math.max(4, b.width), 0.32, Math.max(4, b.depth));
    slabGeo.translate(0, 0.16, 0);
  }

  const slabMat = new THREE.MeshStandardMaterial({
    color: 0x1e2533,
    roughness: 0.85,
    metalness: 0.12,
  });
  const slab = new THREE.Mesh(slabGeo, slabMat);
  slab.receiveShadow = true;
  slab.castShadow = castShadow;
  fg.add(slab);

  // Subtle crimson/silver floor perimeter highlight
  const edgeGeo = new THREE.EdgesGeometry(slabGeo, 25);
  const edgeMat = new THREE.LineBasicMaterial({
    color: floor.levelIndex === 0 ? 0xff174f : 0x32d9ff,
    transparent: true,
    opacity: 0.75,
  });
  fg.add(new THREE.LineSegments(edgeGeo, edgeMat));

  // Real uploaded architectural floor plan calibrated across footprint bounding box
  let planOverlay: THREE.Mesh | undefined;
  if (floor.planImageDataUrl) {
    const tex = new THREE.TextureLoader().load(floor.planImageDataUrl);
    tex.colorSpace = THREE.SRGBColorSpace;
    const pMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    planOverlay = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.max(4, b.width), Math.max(4, b.depth)),
      pMat,
    );
    planOverlay.rotation.x = -Math.PI / 2;
    planOverlay.position.y = 0.36;
    fg.add(planOverlay);
  }

  // ONLY render rooms that were explicitly verified & added by admin (zero fake rooms!)
  for (const r of floor.rooms) {
    const color = ROOM_COLORS[r.kind] ?? 0x32d9ff;
    const roomH = r.kind === 'staircase' || r.kind === 'lift' ? 2.6 : 1.7;
    const rMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.45,
      metalness: 0.25,
      transparent: true,
      opacity: 0.68,
      emissive: color,
      emissiveIntensity: 0.12,
    });
    const rMesh = new THREE.Mesh(new THREE.BoxGeometry(r.width, roomH, r.depth), rMat);
    rMesh.position.set(r.localX, 0.34 + roomH / 2, r.localZ);
    rMesh.userData = {
      type: 'room',
      buildingId: b.id,
      floorId: floor.id,
      floorIndex: floor.levelIndex,
      roomId: r.id,
      baseColor: color,
    };
    rMesh.layers.enable(1);
    fg.add(rMesh);
    roomMeshes.set(r.id, rMesh);
  }

  return {floor, group: fg, roomMeshes, baseY, planOverlay};
}

export function buildBuildingAssembly(
  b: CampusBuilding,
  castShadow: boolean,
): BuildingMeshBundle {
  const root = new THREE.Group();
  root.position.set(b.x, 0, b.z);

  const exteriorGroup = new THREE.Group();
  const interiorRoot = new THREE.Group();
  interiorRoot.visible = false;

  const isPitch = Boolean(b.isPitch);
  const heightUsed = isPitch
    ? 0.22
    : typeof b.heightMeters === 'number' && b.heightMeters > 0
      ? b.heightMeters
      : typeof b.floorCount === 'number' && b.floorCount > 0
        ? b.floorCount * FLOOR_HEIGHT
        : UNVERIFIED_MASSING_HEIGHT;

  const shape = b.footprintPolygon ? ringToLocalShape(b.footprintPolygon, b.x, b.z) : null;
  let massGeo: THREE.BufferGeometry;
  if (shape) {
    massGeo = new THREE.ExtrudeGeometry(shape, {
      depth: heightUsed,
      bevelEnabled: !isPitch,
      bevelThickness: isPitch ? 0 : 0.18,
      bevelSize: isPitch ? 0 : 0.12,
      bevelSegments: 1,
    });
    massGeo.rotateX(-Math.PI / 2);
  } else {
    massGeo = new THREE.BoxGeometry(Math.max(4, b.width), heightUsed, Math.max(4, b.depth));
    massGeo.translate(0, heightUsed / 2, 0);
  }

  const massingMat = new THREE.MeshStandardMaterial({
    color: isPitch ? 0x1a5680 : new THREE.Color(b.facadeColor).getHex(),
    roughness: isPitch ? 0.85 : 0.68,
    metalness: isPitch ? 0.08 : 0.28,
    transparent: !isPitch,
    opacity: isPitch ? 0.92 : 0.86,
  });

  const roofMat = new THREE.MeshStandardMaterial({
    color: isPitch ? 0x1f6b99 : 0x303848,
    roughness: 0.55,
    metalness: 0.35,
  });

  // Assign roof material to top cap via ExtrudeGeometry material groups
  const massMesh = new THREE.Mesh(massGeo, shape ? [roofMat, massingMat] : massingMat);
  massMesh.position.y = isPitch ? 0.12 : 0.05;
  massMesh.castShadow = !isPitch && castShadow;
  massMesh.receiveShadow = true;
  exteriorGroup.add(massMesh);

  // Subtle architectural outline edges color-coded by verification status
  const statusColor = STATUS_EDGE_COLORS[b.verificationStatus] ?? 0x94a3b8;
  const edgeGeo = new THREE.EdgesGeometry(massGeo, 20);
  const edgeLines = new THREE.LineSegments(
    edgeGeo,
    new THREE.LineBasicMaterial({
      color: isPitch ? 0x32d9ff : statusColor,
      transparent: true,
      opacity: 0.85,
    }),
  );
  edgeLines.position.y = isPitch ? 0.13 : 0.06;
  exteriorGroup.add(edgeLines);

  // Render subtle real floor datum bands ONLY if admin has verified floorCount
  if (!isPitch && typeof b.floorCount === 'number' && b.floorCount > 1 && shape) {
    const bandMat = new THREE.LineBasicMaterial({
      color: 0xd3d8e1,
      transparent: true,
      opacity: 0.28,
    });
    const ringPts = shape.getPoints().map((pt) => new THREE.Vector3(pt.x, 0, -pt.y));
    for (let fl = 1; fl < b.floorCount; fl++) {
      const y = (fl / b.floorCount) * heightUsed + 0.06;
      const linePts = ringPts.map((p) => new THREE.Vector3(p.x, y, p.z));
      const bandGeo = new THREE.BufferGeometry().setFromPoints(linePts);
      exteriorGroup.add(new THREE.Line(bandGeo, bandMat));
    }
  }

  // Render verified entrance pins strictly where official coordinates were entered
  for (const ent of b.entrances) {
    const ep = latLonToLocal(ent.lat, ent.lon, CAMPUS_ORIGIN);
    const pin = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.5, 0.5, 16),
      new THREE.MeshBasicMaterial({color: ent.verified ? 0x32d9ff : 0xf59e0b}),
    );
    pin.position.set(ep.x - b.x, 0.35, ep.z - b.z);
    exteriorGroup.add(pin);
  }

  // Highlight ground outline following exact real footprint polygon
  const outlinePts: THREE.Vector3[] = [];
  if (b.footprintPolygon && b.footprintPolygon.length >= 3) {
    for (const [lat, lon] of b.footprintPolygon) {
      const p = latLonToLocal(lat, lon, CAMPUS_ORIGIN);
      outlinePts.push(new THREE.Vector3(p.x - b.x, 0.45, p.z - b.z));
    }
  } else {
    const hw = Math.max(4, b.width) / 2 + 1.5;
    const hd = Math.max(4, b.depth) / 2 + 1.5;
    outlinePts.push(
      new THREE.Vector3(-hw, 0.45, -hd),
      new THREE.Vector3(hw, 0.45, -hd),
      new THREE.Vector3(hw, 0.45, hd),
      new THREE.Vector3(-hw, 0.45, hd),
    );
  }
  const highlightOutline = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(outlinePts),
    new THREE.LineBasicMaterial({color: 0xff174f, transparent: true, opacity: 0.0}),
  );
  root.add(highlightOutline);

  root.add(exteriorGroup);

  // Build indoor stack ONLY when a verified floor plan has been uploaded
  const floors: FloorMeshBundle[] = [];
  if (b.floorPlanVerified && b.floors.length > 0) {
    for (const f of b.floors) {
      if (!f.planVerified) continue;
      const fb = buildFloorGroup(b, f, castShadow);
      interiorRoot.add(fb.group);
      floors.push(fb);
    }
  }
  root.add(interiorRoot);

  // Invisible raycast proxy on layer 1 (matches extruded footprint geometry directly!)
  const proxyMesh = new THREE.Mesh(
    massGeo.clone(),
    new THREE.MeshBasicMaterial({visible: false}),
  );
  proxyMesh.position.y = isPitch ? 0.12 : 0.05;
  proxyMesh.layers.set(1);
  proxyMesh.userData = {type: 'building', buildingId: b.id};
  root.add(proxyMesh);

  return {
    building: b,
    root,
    exteriorGroup,
    interiorRoot,
    floors,
    proxyMesh,
    edgeLines,
    massingMat,
    roofMat,
    highlightOutline,
    heightUsed,
  };
}

/**
 * Builds the georeferenced real ground foundation for Noida International University:
 * - Obsidian metric coordinate grid (always available offline)
 * - Exact OpenStreetMap NIU campus boundary polygon (way #977331672, 75.4 acres)
 * - Exact OpenStreetMap internal service roads, footpaths, and frontage roads
 * - Exact OpenStreetMap perimeter barrier gates
 * - Optional georeferenced satellite/OSM tile mesh plane (toggled separately)
 */
export function buildCampusGround(): {
  group: THREE.Group;
  basePlaneMat: THREE.MeshStandardMaterial;
  gridHelper: THREE.GridHelper;
  boundaryLine: THREE.LineLoop;
  roadGroup: THREE.Group;
} {
  const group = new THREE.Group();

  // Wide ground receiver plane covering NIU campus + surrounding context
  const basePlaneMat = new THREE.MeshStandardMaterial({
    color: 0x0b0f17,
    roughness: 0.96,
    metalness: 0.04,
  });
  const basePlane = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), basePlaneMat);
  basePlane.rotation.x = -Math.PI / 2;
  basePlane.position.y = -0.1;
  basePlane.receiveShadow = true;
  group.add(basePlane);

  // Metric coordinate grid (1000m / 50m minor divisions)
  const gridHelper = new THREE.GridHelper(1400, 56, 0x263144, 0x151b26);
  gridHelper.position.y = -0.02;
  group.add(gridHelper);

  // Exact real OpenStreetMap campus boundary polygon (75.4 acres)
  const boundaryPts = CAMPUS_BOUNDARY_RING.map(([lat, lon]) => {
    const p = latLonToLocal(lat, lon, CAMPUS_ORIGIN);
    return new THREE.Vector3(p.x, 0.25, p.z);
  });
  const boundaryLine = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(boundaryPts),
    new THREE.LineBasicMaterial({color: 0xff174f, transparent: true, opacity: 0.95}),
  );
  group.add(boundaryLine);

  // Subtle shaded campus parcel fill inside the true boundary polygon
  const parcelShape = ringToLocalShape(CAMPUS_BOUNDARY_RING, 0, 0);
  if (parcelShape) {
    const parcelGeo = new THREE.ShapeGeometry(parcelShape);
    parcelGeo.rotateX(-Math.PI / 2);
    const parcelMat = new THREE.MeshBasicMaterial({
      color: 0xff174f,
      transparent: true,
      opacity: 0.05,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const parcelFill = new THREE.Mesh(parcelGeo, parcelMat);
    parcelFill.position.y = 0.02;
    group.add(parcelFill);
  }

  // Real OpenStreetMap roads, service drives, and pedestrian footpaths
  const roadGroup = new THREE.Group();
  const roadColors: Record<string, {color: number; y: number; width: number}> = {
    motorway: {color: 0x475569, y: 0.06, width: 10},
    secondary: {color: 0x64748b, y: 0.07, width: 7.5},
    tertiary: {color: 0x64748b, y: 0.07, width: 6},
    unclassified: {color: 0x475569, y: 0.07, width: 5},
    service: {color: 0x3b485c, y: 0.09, width: 3.6},
    path: {color: 0x32d9ff, y: 0.11, width: 1.5},
    footway: {color: 0x32d9ff, y: 0.11, width: 1.5},
  };

  for (const r of CAMPUS_ROADS) {
    if (r.coords.length < 2) continue;
    const style = roadColors[r.highway] || {color: 0x475569, y: 0.08, width: 2.2};
    const isFoot = r.highway === 'path' || r.highway === 'footway';

    // Crisp centerlines for footpaths and dashed/thin visual clarity over satellite
    const linePts = r.coords.map(([lat, lon]) => {
      const p = latLonToLocal(lat, lon, CAMPUS_ORIGIN);
      return new THREE.Vector3(p.x, style.y + 0.08, p.z);
    });
    const lineMat = new THREE.LineBasicMaterial({
      color: r.insideCampus ? (isFoot ? 0x32d9ff : 0xcbd5e1) : 0x64748b,
      transparent: true,
      opacity: r.insideCampus ? (isFoot ? 0.85 : 0.72) : 0.4,
    });
    roadGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(linePts), lineMat));

    // Flat ribbon segments for internal service drives & major frontage roads
    if (!isFoot) {
      for (let i = 0; i < r.coords.length - 1; i++) {
        const a = latLonToLocal(r.coords[i][0], r.coords[i][1], CAMPUS_ORIGIN);
        const b = latLonToLocal(r.coords[i + 1][0], r.coords[i + 1][1], CAMPUS_ORIGIN);
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (len < 0.2) continue;
        const ribbonGeo = new THREE.PlaneGeometry(len, style.width);
        const ribbonMat = new THREE.MeshBasicMaterial({
          color: r.insideCampus ? style.color : 0x334155,
          transparent: true,
          opacity: r.insideCampus ? 0.55 : 0.3,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        });
        const seg = new THREE.Mesh(ribbonGeo, ribbonMat);
        seg.rotation.x = -Math.PI / 2;
        seg.rotation.z = -Math.atan2(b.z - a.z, b.x - a.x);
        seg.position.set((a.x + b.x) / 2, style.y, (a.z + b.z) / 2);
        roadGroup.add(seg);
      }
    }
  }
  group.add(roadGroup);

  // Real OpenStreetMap perimeter barrier gates
  const gateGeo = new THREE.CylinderGeometry(1.8, 2.2, 1.2, 8);
  const gateMat = new THREE.MeshBasicMaterial({color: 0xf59e0b});
  for (const g of CAMPUS_GATES) {
    const p = latLonToLocal(g.lat, g.lon, CAMPUS_ORIGIN);
    const marker = new THREE.Mesh(gateGeo, gateMat);
    marker.position.set(p.x, 0.6, p.z);
    group.add(marker);
  }

  // Subtle North indicator arrow positioned safely outside northern campus boundary
  const northPt = latLonToLocal(CAMPUS_BOUNDS.maxLat + 0.0005, CAMPUS_ORIGIN.lon, CAMPUS_ORIGIN);
  const northArrow = new THREE.Mesh(
    new THREE.ConeGeometry(7, 22, 4),
    new THREE.MeshBasicMaterial({color: 0xff174f, transparent: true, opacity: 0.78}),
  );
  northArrow.rotation.x = -Math.PI / 2;
  northArrow.position.set(northPt.x, 1.2, northPt.z);
  group.add(northArrow);

  return {group, basePlaneMat, gridHelper, boundaryLine, roadGroup};
}

/**
 * Stitches real Web Mercator satellite or OpenStreetMap raster tiles onto a
 * properly georeferenced Three.js mesh covering NIU's exact bounding box.
 * Never uses AI-generated imagery. Fails cleanly when offline.
 */
export async function buildTiledBaseMapMesh(
  provider: 'satellite' | 'osm',
): Promise<THREE.Mesh | null> {
  const zoom = 17;
  const padLat = 0.0015;
  const padLon = 0.002;
  const tl = latLonToTileXY(CAMPUS_BOUNDS.maxLat + padLat, CAMPUS_BOUNDS.minLon - padLon, zoom);
  const br = latLonToTileXY(CAMPUS_BOUNDS.minLat - padLat, CAMPUS_BOUNDS.maxLon + padLon, zoom);

  const cols = br.x - tl.x + 1;
  const rows = br.y - tl.y + 1;
  if (cols <= 0 || rows <= 0 || cols * rows > 42) return null;

  const tileSize = 256;
  const canvas = document.createElement('canvas');
  canvas.width = cols * tileSize;
  canvas.height = rows * tileSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#0b0f17';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  let loadedCount = 0;
  const loadTile = (tx: number, ty: number) =>
    new Promise<void>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        ctx.drawImage(img, (tx - tl.x) * tileSize, (ty - tl.y) * tileSize, tileSize, tileSize);
        loadedCount++;
        resolve();
      };
      img.onerror = () => resolve();
      img.src =
        provider === 'satellite'
          ? `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${tx}`
          : `https://tile.openstreetmap.org/${zoom}/${tx}/${ty}.png`;
    });

  const tasks: Promise<void>[] = [];
  for (let ty = tl.y; ty <= br.y; ty++) {
    for (let tx = tl.x; tx <= br.x; tx++) {
      tasks.push(loadTile(tx, ty));
    }
  }
  await Promise.all(tasks);
  if (loadedCount === 0) return null;

  // Compute exact metric corners of the stitched tile mosaic
  const nwLatLon = tileXYToLatLon(tl.x, tl.y, zoom);
  const seLatLon = tileXYToLatLon(br.x + 1, br.y + 1, zoom);
  const nw = latLonToLocal(nwLatLon.lat, nwLatLon.lon, CAMPUS_ORIGIN);
  const se = latLonToLocal(seLatLon.lat, seLatLon.lon, CAMPUS_ORIGIN);
  const widthM = Math.abs(se.x - nw.x);
  const depthM = Math.abs(se.z - nw.z);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(widthM, depthM),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: false,
      depthWrite: true,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set((nw.x + se.x) / 2, -0.05, (nw.z + se.z) / 2);
  mesh.name = `basemap-${provider}`;
  return mesh;
}

/**
 * Builds the georeferenced admin-uploaded official campus map overlay mesh
 * using exact two-point reference anchor calibration.
 */
export function buildCalibratedOverlayMesh(overlay: CampusMapOverlayConfig): THREE.Mesh | null {
  const placement = computeTwoPointCalibration(
    overlay.anchor1,
    overlay.anchor2,
    overlay.imageAspect,
    CAMPUS_ORIGIN,
  );
  if (!placement) return null;

  const tex = new THREE.TextureLoader().load(overlay.imageDataUrl);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: overlay.opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(placement.widthMeters, placement.depthMeters),
    mat,
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.y = placement.rotationY;
  mesh.position.set(placement.centerX, 0.04, placement.centerZ);
  mesh.visible = overlay.visible;
  mesh.name = 'admin-calibrated-overlay';
  return mesh;
}
