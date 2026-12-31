import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {
  CAMPUS_BOUNDARY_RING,
  CAMPUS_ORIGIN,
  CAMPUS_SURROUNDING_ROADS,
  VIRTUAL_FOOTPRINT_BUILDINGS,
} from './campusData';
import {latLonToLocal} from './geoProjection';
import {
  DEFAULT_CAMPUS_LAYERS,
  type CampusBuilding,
  type CampusExplorationMode,
  type CampusGateNode,
  type CampusLandscapeFeature,
  type CampusLayerState,
  type CampusRestrictedZone,
  type CampusRoute,
  type GraphicsQuality,
  type PreviewCameraHeight,
  type RoutePreviewState,
  type WalkingPathSegment,
} from './campusTypes';

export interface ProjectedBuildingLabel {
  id: string;
  osmId?: number | null;
  text: string;
  x: number;
  y: number;
  isDest: boolean;
  isSelected: boolean;
  isVerified: boolean;
  isUnnamed?: boolean;
  isGate?: boolean;
  gateIndex?: number;
}

export interface VirtualCampusCallbacks {
  onSelectBuilding: (buildingId: string) => void;
  onSelectPath?: (pathId: string) => void;
  onProjectedLabels?: (labels: ProjectedBuildingLabel[]) => void;
  onFlyoverStateChange?: (state: {active: boolean; paused: boolean; label: string}) => void;
  onStreetStepChange?: (index: number, total: number) => void;
  onRoutePreviewStateChange?: (state: RoutePreviewState) => void;
  onWebglError?: (reason: string) => void;
}

// Reusable module-scope math helpers (zero GC inside animation loop)
const _vec3 = new THREE.Vector3();
const _vec3b = new THREE.Vector3();
const _vec3c = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function makeShapeFromLatLngRing(
  ring: [number, number][],
  centerX: number,
  centerZ: number,
): THREE.Shape | null {
  if (ring.length < 3) return null;
  const pts = ring.map(([lat, lng]) => {
    const p = latLonToLocal(lat, lng, CAMPUS_ORIGIN);
    return new THREE.Vector2(p.x - centerX, -(p.z - centerZ));
  });
  if (pts.length > 3 && pts[0].distanceTo(pts[pts.length - 1]) < 0.1) pts.pop();
  if (pts.length < 3) return null;
  const s = new THREE.Shape();
  s.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i].x, pts[i].y);
  s.closePath();
  return s;
}

/** Badass Obsidian X smoked dark glass curtain-wall facade with cyan & warm-amber lit floor strips */
function createArchitecturalFacadeTexture(
  maxAniso: number,
  variant: 'glass' | 'academic' | 'hospital',
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const baseColor =
    variant === 'academic' ? '#0e1726' : variant === 'hospital' ? '#101b2d' : '#0b1220';
  const bandColor =
    variant === 'academic' ? '#1e2c42' : variant === 'hospital' ? '#24344d' : '#182436';
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 512, 512);

  const floors = 8;
  const rowH = 512 / floors;
  const cols = 10;
  const colW = 512 / cols;

  for (let r = 0; r < floors; r++) {
    const y = r * rowH;
    // Brushed dark metallic floor slab cornice band
    ctx.fillStyle = bandColor;
    ctx.fillRect(0, y, 512, 11);
    // Razor-thin metallic silver/cyan architectural highlight strip
    ctx.fillStyle =
      r % 2 === 0
        ? variant === 'hospital'
          ? 'rgba(56,189,248,0.52)'
          : 'rgba(50,217,255,0.42)'
        : 'rgba(203,213,225,0.28)';
    ctx.fillRect(0, y, 512, 2);

    for (let col = 0; col < cols; col++) {
      const x = col * colW;
      // Sleek metallic pilaster mullion
      ctx.fillStyle = 'rgba(148,163,184,0.22)';
      ctx.fillRect(x, y + 11, 4, rowH - 11);

      const hash = (r * 23 + col * 37 + (variant === 'hospital' ? 7 : 3)) % 29;
      const isCyanLit = hash === 2 || hash === 13 || hash === 21;
      const isAmberLit = hash === 5 || hash === 17;
      const isSoftLit = hash === 8 || hash === 11 || hash === 24;

      if (isCyanLit) {
        ctx.fillStyle = 'rgba(50,217,255,0.55)';
      } else if (isAmberLit) {
        ctx.fillStyle = 'rgba(251,191,36,0.48)';
      } else if (isSoftLit) {
        ctx.fillStyle = 'rgba(148,197,235,0.28)';
      } else {
        ctx.fillStyle = (r + col) % 2 === 0 ? '#122036' : '#0f1a2d';
      }
      ctx.fillRect(x + 6, y + 16, colW - 12, rowH - 24);

      // Subtle glossy obsidian reflection gradient
      const grad = ctx.createLinearGradient(0, y + 16, 0, y + rowH - 8);
      grad.addColorStop(0, 'rgba(224,242,254,0.20)');
      grad.addColorStop(0.5, 'rgba(50,217,255,0.04)');
      grad.addColorStop(1, 'rgba(2,6,14,0.45)');
      ctx.fillStyle = grad;
      ctx.fillRect(x + 6, y + 16, colW - 12, rowH - 24);

      // Crisp thin vertical glazing divider
      ctx.fillStyle = 'rgba(148,163,184,0.24)';
      ctx.fillRect(x + colW / 2 - 1, y + 16, 1.5, rowH - 24);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.036, 0.05);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

/** Smooth natural matte parkland noise texture (ZERO stripes, ZERO harsh grids) */
function createSmoothGroundTexture(maxAniso: number, baseHex: string, grainAlpha: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  let s = 1337;
  const r = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = r() > 0.5 ? `rgba(255,255,255,${grainAlpha})` : `rgba(0,0,0,${grainAlpha * 1.2})`;
    const sz = 2 + r() * 3;
    ctx.fillRect(r() * 256, r() * 256, sz, sz);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Dramatic Obsidian X midnight-twilight sky dome matching the deep obsidian horizon */
function createSkyDome(): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#03050a');
  g.addColorStop(0.3, '#070d18');
  g.addColorStop(0.47, '#0d182b');
  g.addColorStop(0.54, '#16253c');
  g.addColorStop(0.62, '#0c1322');
  g.addColorStop(1.0, '#05080f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(2600, 24, 16),
    new THREE.MeshBasicMaterial({map: tex, side: THREE.BackSide, depthWrite: false, fog: false}),
  );
  return dome;
}

/** Deterministic point-in-polygon check for placing gardens & trees strictly inside NIU boundary */
function pointInPoly2D(x: number, z: number, poly: Array<{x: number; z: number}>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distToSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

/** Build an exact segmented polyline (NO Catmull-Rom corner cutting!) */
function buildExactRouteRibbon(
  points: THREE.Vector3[],
  width: number,
  yOffset: number,
): THREE.BufferGeometry | null {
  if (points.length < 2) return null;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const halfW = width * 0.5;
  let dist = 0;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (i > 0) dist += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z);

    // Mitered horizontal perpendicular vector clamped cleanly so sharp turns stay crisp
    let tx = 0;
    let tz = -1;
    if (i === 0) {
      tx = points[1].x - p.x;
      tz = points[1].z - p.z;
    } else if (i === points.length - 1) {
      tx = p.x - points[i - 1].x;
      tz = p.z - points[i - 1].z;
    } else {
      const t1x = p.x - points[i - 1].x;
      const t1z = p.z - points[i - 1].z;
      const l1 = Math.hypot(t1x, t1z) || 1;
      const t2x = points[i + 1].x - p.x;
      const t2z = points[i + 1].z - p.z;
      const l2 = Math.hypot(t2x, t2z) || 1;
      tx = t1x / l1 + t2x / l2;
      tz = t1z / l1 + t2z / l2;
      if (Math.hypot(tx, tz) < 0.05) {
        tx = t2x;
        tz = t2z;
      }
    }
    const len = Math.hypot(tx, tz) || 1;
    const nx = -tz / len;
    const nz = tx / len;

    positions.push(p.x + nx * halfW, yOffset, p.z + nz * halfW);
    positions.push(p.x - nx * halfW, yOffset, p.z - nz * halfW);
    uvs.push(0, dist * 0.1, 1, dist * 0.1);

    if (i < points.length - 1) {
      const v = i * 2;
      indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

interface FlyoverWaypoint {
  label: string;
  target: THREE.Vector3;
  pos: THREE.Vector3;
  durationSec: number;
}

/**
 * Obsidian X Virtual 3D Campus Map Engine (Three.js r188).
 * - Google Maps-style dark architectural aesthetic anchored to real NIU WGS84 geometry.
 * - Distinct roads with curbs & center markings, illuminated pedestrian pavers, lush turf & trees.
 * - Exact polyline route preview (Electric Crimson active route + subdued Cyan alternatives).
 * - Full 3D Route Preview camera animation along the exact route geometry.
 * - Eye-level Campus Street View with 360° look-around along any selected road/pathway.
 */
export class VirtualCampusEngine {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private isSoftwareGl: boolean;
  private gltfLoader = new GLTFLoader();

  private facadeTexGlass: THREE.CanvasTexture;
  private facadeTexAcademic: THREE.CanvasTexture;
  private facadeTexHospital: THREE.CanvasTexture;
  private turfTex: THREE.CanvasTexture;
  private groundTex: THREE.CanvasTexture;
  private shadowTex: THREE.CanvasTexture;
  private envTex: THREE.Texture;

  private skyDome: THREE.Mesh;
  private skyStars: THREE.Points;
  private surroundingRoadsGroup = new THREE.Group();
  private surroundingContextGroup = new THREE.Group();
  private campusBaseGroup = new THREE.Group();
  private landscapePolysGroup = new THREE.Group();
  private gardensGroup = new THREE.Group();
  private zonesGroup = new THREE.Group();
  private internalRoadsGroup = new THREE.Group();
  private pedestrianPathsGroup = new THREE.Group();
  private junctionsGroup = new THREE.Group();
  private streetFurnitureGroup = new THREE.Group();
  private treesGroup = new THREE.Group();
  private facilitiesGroup = new THREE.Group();
  private buildingsGroup = new THREE.Group();
  private gatesGroup = new THREE.Group();
  private altRoutesGroup = new THREE.Group();
  private routeGroup = new THREE.Group();
  private gpsGroup = new THREE.Group();
  private customGlbGroup = new THREE.Group();

  private gateOrbs: THREE.Mesh[] = [];
  private gateRings: THREE.Mesh[] = [];
  private animElapsed = 0;

  private boundaryLocal: Array<{x: number; z: number}> = [];
  private buildingMeshes: THREE.Object3D[] = [];
  private pathMeshes: THREE.Object3D[] = [];
  private labelAnchors: Array<{
    id: string;
    osmId?: number | null;
    text: string;
    pos: THREE.Vector3;
    isDest: boolean;
    isSelected: boolean;
    isVerified: boolean;
    isUnnamed?: boolean;
    isGate?: boolean;
    gateIndex?: number;
  }> = [];
  private gateLabelAnchors: Array<{
    id: string;
    text: string;
    pos: THREE.Vector3;
    gateIndex: number;
  }> = [];
  private namesLocked = false;

  // Route & Exact Polyline Geometry
  private routeArrows: Array<{mesh: THREE.Mesh; t: number}> = [];
  private routePts: THREE.Vector3[] = [];
  private routeCumLen: number[] = [];
  private routeTotalLen = 0;
  private routeTotalMetersReal = 0;
  private routeStepDistFrac: number[] = [0];
  private routeTravelerMarker: THREE.Mesh | null = null;
  private selectedPathId: string | null = null;

  // 3D Route Preview Animation State
  private previewActive = false;
  private previewPlaying = false;
  private previewProgress = 0;
  private previewSpeed = 1.0;
  private previewCameraHeight: PreviewCameraHeight = 'chase';
  private previewUserOrbiting = false;
  private lastPreviewEmitTs = 0;

  private lastPaths: WalkingPathSegment[] = [];
  private lastLandscape: CampusLandscapeFeature[] = [];
  private layers: CampusLayerState = {...DEFAULT_CAMPUS_LAYERS};
  private quality: GraphicsQuality = 'medium';
  private showUnidentifiedLabels = false;

  private rafId = 0;
  private destroyed = false;
  private mode: CampusExplorationMode = 'free';
  private transitioning = false;
  private desiredPos = new THREE.Vector3(-40, 480, 460);
  private desiredTarget = new THREE.Vector3(8, 0, 125);
  private desiredFov = 38;

  // Cinematic flyover state
  private flyoverActive = false;
  private flyoverPaused = false;
  private flyoverWaypoints: FlyoverWaypoint[] = [];
  private flyoverIdx = 0;
  private flyoverElapsed = 0;

  // Street View state (walks along selected pathway or default real campus road)
  private streetPathPts: THREE.Vector3[] = [];
  private streetIdx = 0;

  private lastTs = performance.now();
  private lastLabelEmitTs = 0;
  private resizeObs: ResizeObserver | null = null;
  private onPointerDownHandler: (e: PointerEvent) => void;
  private onPointerUpHandler: (e: PointerEvent) => void;
  private downXY = {x: 0, y: 0};

  constructor(
    private container: HTMLElement,
    private callbacks: VirtualCampusCallbacks,
    initialMode: '3d' | 'isometric' | 'aerial' = '3d',
  ) {
    this.isSoftwareGl = detectSoftwareGl();
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c1322');
    this.scene.fog = new THREE.Fog('#0c1322', 950, 2750);

    this.camera = new THREE.PerspectiveCamera(
      initialMode === 'isometric' ? 24 : initialMode === 'aerial' ? 34 : 38,
      width / height,
      1.5,
      4800,
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.32;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(width, height);

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.facadeTexGlass = createArchitecturalFacadeTexture(maxAniso, 'glass');
    this.facadeTexAcademic = createArchitecturalFacadeTexture(maxAniso, 'academic');
    this.facadeTexHospital = createArchitecturalFacadeTexture(maxAniso, 'hospital');
    // Smooth, unstriped rich emerald-obsidian turf & deep midnight obsidian outer terrain
    this.turfTex = createSmoothGroundTexture(maxAniso, '#0f2922', 0.022);
    this.groundTex = createSmoothGroundTexture(maxAniso, '#090d16', 0.014);
    this.shadowTex = createContactShadowTexture();

    // Studio environment map for realistic glass/metal reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    pmrem.dispose();

    this.skyDome = createSkyDome();
    this.scene.add(this.skyDome);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.03;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 1650;
    this.controls.target.set(8, 0, 125);
    this.controls.addEventListener('start', () => {
      this.transitioning = false;
      this.previewUserOrbiting = true;
      if (this.flyoverActive && !this.flyoverPaused) {
        this.flyoverPaused = true;
        this.callbacks.onFlyoverStateChange?.({
          active: true,
          paused: true,
          label: this.flyoverWaypoints[this.flyoverIdx]?.label || 'Paused',
        });
      }
    });
    this.controls.addEventListener('end', () => {
      if (this.previewActive && !this.previewPlaying) {
        this.previewUserOrbiting = true;
      }
    });

    // Obsidian X dramatic architectural twilight lighting with cool cyan rim
    this.hemiLight = new THREE.HemisphereLight(0xa5d8ff, 0x0b1f1a, 1.35);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xe0f2fe, 2.05);
    this.keyLight.position.set(300, 460, 280);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    const d = 540;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 40;
    this.keyLight.shadow.camera.far = 1500;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.04;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x32d9ff, 1.15);
    this.rimLight.position.set(-340, 200, -290);
    this.scene.add(this.rimLight);

    this.boundaryLocal = CAMPUS_BOUNDARY_RING.map(([lat, lng]) =>
      latLonToLocal(lat, lng, CAMPUS_ORIGIN),
    );

    this.skyStars = this.createSkyStars();
    this.scene.add(this.skyStars);

    this.buildExtendedGroundAndBoundary();
    this.buildSurroundingRoads();
    this.buildSurroundingContext();
    this.buildFlyoverWaypoints();

    this.scene.add(
      this.campusBaseGroup,
      this.surroundingRoadsGroup,
      this.surroundingContextGroup,
      this.landscapePolysGroup,
      this.gardensGroup,
      this.zonesGroup,
      this.internalRoadsGroup,
      this.pedestrianPathsGroup,
      this.junctionsGroup,
      this.streetFurnitureGroup,
      this.treesGroup,
      this.facilitiesGroup,
      this.buildingsGroup,
      this.customGlbGroup,
      this.gatesGroup,
      this.altRoutesGroup,
      this.routeGroup,
      this.gpsGroup,
    );

    this.onPointerDownHandler = (e) => {
      this.downXY = {x: e.clientX, y: e.clientY};
    };
    this.onPointerUpHandler = (e) => {
      if (Math.hypot(e.clientX - this.downXY.x, e.clientY - this.downXY.y) > 7) return;
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);

      // Prioritize clicking a 3D building first
      const bHits = this.raycaster.intersectObjects(this.buildingMeshes, false);
      if (bHits.length > 0) {
        const bId = bHits[0].object.userData?.buildingId;
        if (typeof bId === 'string') {
          this.callbacks.onSelectBuilding(bId);
          return;
        }
      }

      // Allow selecting any road or pedestrian pathway on the map
      if (this.callbacks.onSelectPath && this.pathMeshes.length > 0) {
        const pHits = this.raycaster.intersectObjects(this.pathMeshes, false);
        if (pHits.length > 0) {
          const pId = pHits[0].object.userData?.pathId;
          if (typeof pId === 'string') this.callbacks.onSelectPath(pId);
        }
      }
    };
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDownHandler);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUpHandler);

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.setExplorationMode(
      initialMode === 'isometric' ? 'isometric' : initialMode === 'aerial' ? 'aerial' : 'free',
      false,
    );
    this.animate();
  }

  private resize() {
    if (this.destroyed) return;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private clearGroup(g: THREE.Group) {
    while (g.children.length > 0) {
      const child = g.children.pop()!;
      g.remove(child);
      child.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry && m.userData?.sharedGeo !== true) {
          m.geometry.dispose();
        }
        if (m.material) {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) {
            if (mat.userData?.sharedMat !== true) mat.dispose();
          }
        }
      });
    }
  }

  private buildExtendedGroundAndBoundary() {
    // Deep matte midnight obsidian outer terrain
    const outerPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(5200, 5200),
      new THREE.MeshStandardMaterial({
        map: this.groundTex,
        color: '#0e1624',
        roughness: 0.94,
        metalness: 0.06,
      }),
    );
    outerPlane.rotation.x = -Math.PI / 2;
    outerPlane.position.y = -0.36;
    outerPlane.receiveShadow = true;
    this.scene.add(outerPlane);

    // Smooth, unstriped lush emerald-obsidian 75.4-acre NIU campus parcel
    const bShape = makeShapeFromLatLngRing(CAMPUS_BOUNDARY_RING, 0, 0);
    if (bShape) {
      const bGeo = new THREE.ShapeGeometry(bShape);
      bGeo.rotateX(-Math.PI / 2);
      const bMesh = new THREE.Mesh(
        bGeo,
        new THREE.MeshStandardMaterial({
          map: this.turfTex,
          color: '#1b4332',
          roughness: 0.92,
          metalness: 0.04,
        }),
      );
      bMesh.position.y = -0.14;
      bMesh.receiveShadow = true;
      this.campusBaseGroup.add(bMesh);

      // Raised metallic obsidian perimeter wall curb
      const curbPts = CAMPUS_BOUNDARY_RING.map(([lat, lng]) => {
        const p = latLonToLocal(lat, lng, CAMPUS_ORIGIN);
        return new THREE.Vector3(p.x, 0, p.z);
      });
      if (curbPts.length > 2) curbPts.push(curbPts[0].clone());
      const curbGeo = buildExactRouteRibbon(curbPts, 2.6, 0.1);
      if (curbGeo) {
        const curbMesh = new THREE.Mesh(
          curbGeo,
          new THREE.MeshStandardMaterial({color: '#1e293b', roughness: 0.52, metalness: 0.55}),
        );
        this.campusBaseGroup.add(curbMesh);
      }
    }

    // Crisp luminous Obsidian X cyan campus boundary glow line
    const linePts = CAMPUS_BOUNDARY_RING.map(([lat, lng]) => {
      const p = latLonToLocal(lat, lng, CAMPUS_ORIGIN);
      return new THREE.Vector3(p.x, 0.42, p.z);
    });
    const borderGeo = new THREE.BufferGeometry().setFromPoints(linePts);
    const borderLine = new THREE.LineLoop(
      borderGeo,
      new THREE.LineBasicMaterial({color: 0x32d9ff, transparent: true, opacity: 0.88}),
    );
    this.campusBaseGroup.add(borderLine);

    // Subtle secondary elevated beacon line for extra Obsidian X depth
    const topPts = linePts.map((v) => new THREE.Vector3(v.x, 1.85, v.z));
    const topLine = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(topPts),
      new THREE.LineBasicMaterial({color: 0x32d9ff, transparent: true, opacity: 0.34}),
    );
    this.campusBaseGroup.add(topLine);

    // Metallic brushed silver perimeter bollard posts with glowing cyan caps
    const postGeo = new THREE.CylinderGeometry(0.45, 0.58, 2.6, 8);
    const postMat = new THREE.MeshStandardMaterial({color: '#cbd5e1', metalness: 0.82, roughness: 0.22});
    const posts = new THREE.InstancedMesh(postGeo, postMat, CAMPUS_BOUNDARY_RING.length);
    const capGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.4, 8);
    const capMat = new THREE.MeshBasicMaterial({color: 0x32d9ff});
    const caps = new THREE.InstancedMesh(capGeo, capMat, CAMPUS_BOUNDARY_RING.length);
    CAMPUS_BOUNDARY_RING.forEach(([lat, lng], idx) => {
      const p = latLonToLocal(lat, lng, CAMPUS_ORIGIN);
      _mat4.makeTranslation(p.x, 1.2, p.z);
      posts.setMatrixAt(idx, _mat4);
      _mat4.makeTranslation(p.x, 2.6, p.z);
      caps.setMatrixAt(idx, _mat4);
    });
    posts.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    posts.computeBoundingSphere();
    caps.computeBoundingSphere();
    this.campusBaseGroup.add(posts, caps);
  }

  private buildSurroundingRoads() {
    // Real surrounding arterial & perimeter roads (asphalt + sidewalk shoulder + dashed lane center)
    for (const road of CAMPUS_SURROUNDING_ROADS) {
      const pts = road.coords.map(([lat, lng]) => {
        const p = latLonToLocal(lat, lng, CAMPUS_ORIGIN);
        return new THREE.Vector3(p.x, 0.04, p.z);
      });
      if (pts.length < 2) continue;
      const isMain = road.highway === 'secondary' || road.highway === 'tertiary';
      const roadW = isMain ? 12.5 : 8.2;

      const shoulderGeo = buildExactRouteRibbon(pts, roadW + 2.4, -0.02);
      if (shoulderGeo) {
        const shoulder = new THREE.Mesh(
          shoulderGeo,
          new THREE.MeshStandardMaterial({color: '#3c4b61', roughness: 0.88, metalness: 0.08}),
        );
        shoulder.receiveShadow = true;
        this.surroundingRoadsGroup.add(shoulder);
      }

      const roadGeo = buildExactRouteRibbon(pts, roadW, 0.02);
      if (roadGeo) {
        const mesh = new THREE.Mesh(
          roadGeo,
          new THREE.MeshStandardMaterial({
            color: isMain ? '#202938' : '#263244',
            roughness: 0.9,
            metalness: 0.08,
          }),
        );
        mesh.receiveShadow = true;
        this.surroundingRoadsGroup.add(mesh);
      }

      const centerLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineDashedMaterial({
          color: isMain ? 0xcbd5e1 : 0x64748b,
          dashSize: 6,
          gapSize: 5,
          transparent: true,
          opacity: isMain ? 0.58 : 0.35,
        }),
      );
      centerLine.computeLineDistances();
      centerLine.position.y = 0.09;
      this.surroundingRoadsGroup.add(centerLine);
    }
  }

  /** Crisp subtle twilight starfield above the Obsidian X horizon dome */
  private createSkyStars(): THREE.Points {
    const count = this.isSoftwareGl ? 180 : 420;
    const positions = new Float32Array(count * 3);
    let s = 424242;
    const r = () => {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      const theta = r() * Math.PI * 2;
      const phi = 0.08 + r() * 0.41; // keep stars cleanly above horizon
      const rad = 1950 + r() * 350;
      positions[i * 3] = Math.cos(theta) * Math.sin(phi * Math.PI) * rad;
      positions[i * 3 + 1] = Math.cos(phi * Math.PI) * rad + 220;
      positions[i * 3 + 2] = Math.sin(theta) * Math.sin(phi * Math.PI) * rad;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xbde8ff,
      size: 4.2,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      fog: false,
    });
    return new THREE.Points(geo, mat);
  }

  /** Subtle distant low-contrast urban context & boulevard streetlamps outside the NIU boundary */
  private buildSurroundingContext() {
    this.clearGroup(this.surroundingContextGroup);
    if (this.boundaryLocal.length < 3) return;

    // 1. Boulevard lamp posts along real surrounding arterial roads
    const lampPts: Array<{x: number; z: number}> = [];
    for (const road of CAMPUS_SURROUNDING_ROADS) {
      if (road.highway !== 'secondary' && road.highway !== 'tertiary' && road.highway !== 'residential') continue;
      for (let i = 0; i < road.coords.length - 1; i++) {
        const a = latLonToLocal(road.coords[i][0], road.coords[i][1], CAMPUS_ORIGIN);
        const b = latLonToLocal(road.coords[i + 1][0], road.coords[i + 1][1], CAMPUS_ORIGIN);
        const segLen = Math.hypot(b.x - a.x, b.z - a.z);
        const steps = Math.max(1, Math.floor(segLen / 55));
        const nx = -(b.z - a.z) / Math.max(segLen, 1);
        const nz = (b.x - a.x) / Math.max(segLen, 1);
        for (let st = 0; st < steps; st++) {
          const t = (st + 0.5) / steps;
          const lx = a.x + (b.x - a.x) * t + nx * 8.5;
          const lz = a.z + (b.z - a.z) * t + nz * 8.5;
          if (!pointInPoly2D(lx, lz, this.boundaryLocal) && Math.hypot(lx, lz) < 920) {
            lampPts.push({x: lx, z: lz});
          }
        }
      }
    }

    const cappedLamps = lampPts.slice(0, this.isSoftwareGl ? 60 : 120);
    if (cappedLamps.length > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.16, 0.24, 7.6, 5);
      const poleMat = new THREE.MeshStandardMaterial({color: '#475569', metalness: 0.72, roughness: 0.3});
      const bulbGeo = new THREE.SphereGeometry(0.55, 6, 6);
      const bulbMat = new THREE.MeshBasicMaterial({color: 0xfde68a});
      const poles = new THREE.InstancedMesh(poleGeo, poleMat, cappedLamps.length);
      const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, cappedLamps.length);
      cappedLamps.forEach((p, idx) => {
        _mat4.makeTranslation(p.x, 3.8, p.z);
        poles.setMatrixAt(idx, _mat4);
        _mat4.makeTranslation(p.x, 7.8, p.z);
        bulbs.setMatrixAt(idx, _mat4);
      });
      poles.instanceMatrix.needsUpdate = true;
      bulbs.instanceMatrix.needsUpdate = true;
      poles.computeBoundingSphere();
      bulbs.computeBoundingSphere();
      this.surroundingContextGroup.add(poles, bulbs);
    }

    // 2. Muted distant horizon city-block silhouettes (clearly outside NIU boundary, never labeled)
    const blocks: Array<{x: number; z: number; w: number; h: number; d: number}> = [];
    let s = 77711;
    const r = () => {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
    const count = this.isSoftwareGl ? 42 : 76;
    for (let i = 0; i < count * 5 && blocks.length < count; i++) {
      const ang = r() * Math.PI * 2;
      const dist = 560 + r() * 520;
      const x = Math.cos(ang) * dist;
      const z = 80 + Math.sin(ang) * dist;
      if (pointInPoly2D(x, z, this.boundaryLocal)) continue;
      if (blocks.some((b) => Math.hypot(b.x - x, b.z - z) < 62)) continue;
      blocks.push({
        x,
        z,
        w: 22 + r() * 34,
        h: 10 + r() * 24,
        d: 20 + r() * 30,
      });
    }
    if (blocks.length > 0) {
      const bGeo = new THREE.BoxGeometry(1, 1, 1);
      const bMat = new THREE.MeshStandardMaterial({
        color: '#111a2b',
        roughness: 0.72,
        metalness: 0.35,
      });
      const inst = new THREE.InstancedMesh(bGeo, bMat, blocks.length);
      blocks.forEach((b, idx) => {
        _euler.set(0, (idx * 0.43) % Math.PI, 0);
        _quat.setFromEuler(_euler);
        _vec3.set(b.x, b.h * 0.5, b.z);
        _scale.set(b.w, b.h, b.d);
        _mat4.compose(_vec3, _quat, _scale);
        inst.setMatrixAt(idx, _mat4);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      this.surroundingContextGroup.add(inst);
    }
  }

  private buildFlyoverWaypoints() {
    this.flyoverWaypoints = [
      {
        label: 'Verified 75.4-Acre NIU Boundary Overview',
        target: new THREE.Vector3(8, 0, 125),
        pos: new THREE.Vector3(-40, 460, 480),
        durationSec: 4.5,
      },
      {
        label: 'Verified Gate Corridor & West Road',
        target: new THREE.Vector3(-180, 4, 80),
        pos: new THREE.Vector3(-340, 130, 210),
        durationSec: 4.0,
      },
      {
        label: 'Verified Internal Pedestrian Network',
        target: new THREE.Vector3(20, 4, 95),
        pos: new THREE.Vector3(185, 135, 215),
        durationSec: 4.5,
      },
      {
        label: 'Verified Sports Court & North Boundary',
        target: new THREE.Vector3(-30, 4, -125),
        pos: new THREE.Vector3(110, 135, -270),
        durationSec: 4.0,
      },
    ];
  }

  setShowUnidentifiedLabels(show: boolean) {
    this.showUnidentifiedLabels = show;
  }

  setNamesLocked(locked: boolean) {
    this.namesLocked = locked;
  }

  setQuality(quality: GraphicsQuality) {
    this.quality = quality;
    const pr = this.isSoftwareGl
      ? 1
      : quality === 'low'
        ? 1
        : quality === 'medium'
          ? Math.min(window.devicePixelRatio || 1, 1.5)
          : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(pr);
    const shadowsOn = !this.isSoftwareGl && quality !== 'low';
    this.renderer.shadowMap.enabled = shadowsOn;
    this.keyLight.castShadow = shadowsOn;
    if (shadowsOn) {
      const sz = quality === 'high' ? 2048 : 1024;
      this.keyLight.shadow.mapSize.set(sz, sz);
      this.keyLight.shadow.map?.dispose();
      this.keyLight.shadow.map = null;
    }
    this.scene.fog = new THREE.Fog(
      '#0c1322',
      quality === 'low' ? 680 : 950,
      quality === 'low' ? 1850 : quality === 'high' ? 3100 : 2750,
    );
    this.rebuildVegetation(this.lastPaths, this.lastLandscape);
  }

  applyLayers(layers: CampusLayerState) {
    this.layers = {...layers};
    this.campusBaseGroup.visible = layers.terrain3d;
    this.surroundingRoadsGroup.visible = layers.internalRoads || layers.allRoutes;
    this.internalRoadsGroup.visible = layers.allRoutes && layers.internalRoads;
    this.pedestrianPathsGroup.visible = layers.allRoutes && layers.pedestrianRoutes;
    this.junctionsGroup.visible = layers.allRoutes;
    this.buildingsGroup.visible = layers.buildings;
    this.customGlbGroup.visible = layers.buildings;
    this.treesGroup.visible = layers.trees;
    this.gardensGroup.visible = layers.gardens || layers.greenSpaces;
    this.facilitiesGroup.visible = layers.facilities;
    this.syncLandscape(this.lastLandscape);
  }

  syncPaths(paths: WalkingPathSegment[], highlightedPathId: string | null = this.selectedPathId) {
    this.lastPaths = paths;
    this.selectedPathId = highlightedPathId;
    this.clearGroup(this.internalRoadsGroup);
    this.clearGroup(this.pedestrianPathsGroup);
    this.clearGroup(this.junctionsGroup);
    this.pathMeshes = [];
    this.streetPathPts = [];

    const nodeCounts = new Map<string, {x: number; z: number; count: number}>();
    const keyOf = (x: number, z: number) => `${Math.round(x * 0.4)}:${Math.round(z * 0.4)}`;

    for (const seg of paths) {
      if (seg.coords.length < 2) continue;
      const pts = seg.coords.map(([lat, lng]) => {
        const p = latLonToLocal(lat, lng, CAMPUS_ORIGIN);
        const k = keyOf(p.x, p.z);
        const rec = nodeCounts.get(k);
        if (rec) rec.count += 1;
        else nodeCounts.set(k, {x: p.x, z: p.z, count: 1});
        return new THREE.Vector3(p.x, 0, p.z);
      });

      const isRoad = seg.pathType === 'service_road';
      const isRestricted = seg.pathType === 'restricted';
      const isUnverified = seg.verificationStatus === 'unverified_suggested';
      const isPicked = seg.id === highlightedPathId;

      const surfaceW = isRoad ? 7.4 : seg.pathType === 'crossing' ? 5.2 : 3.8;
      const curbW = isRoad ? 9.4 : 5.0;

      const targetGroup = isRoad ? this.internalRoadsGroup : this.pedestrianPathsGroup;

      // Sidewalk curb backing beneath real roads & luminous walkways
      const curbGeo = buildExactRouteRibbon(pts, curbW, isRoad ? 0.06 : 0.14);
      if (curbGeo) {
        const curbMesh = new THREE.Mesh(
          curbGeo,
          new THREE.MeshStandardMaterial({
            color: isPicked ? '#ff174f' : isRoad ? '#334155' : '#083344',
            emissive: isPicked ? '#ff174f' : isRoad ? '#0f172a' : '#0891b2',
            emissiveIntensity: isPicked ? 0.65 : isRoad ? 0.15 : 0.45,
            roughness: 0.72,
            metalness: 0.25,
          }),
        );
        curbMesh.receiveShadow = true;
        targetGroup.add(curbMesh);
      }

      // Main exact-geometry surface ribbon — dark tarmac roads + electric cyan glowing walkways
      const surfaceColor = isPicked
        ? '#ff174f'
        : isRestricted
          ? '#be123c'
          : isUnverified
            ? '#d97706'
            : seg.pathType === 'ramp'
              ? '#10b981'
              : seg.pathType === 'stair'
                ? '#f97316'
                : seg.pathType === 'garden_path'
                  ? '#22c55e'
                  : seg.pathType === 'crossing'
                    ? '#e2e8f0'
                    : isRoad
                      ? '#243044'
                      : '#32d9ff';

      const surfGeo = buildExactRouteRibbon(pts, surfaceW, isRoad ? 0.16 : 0.24);
      if (surfGeo) {
        const surfMat = new THREE.MeshStandardMaterial({
          color: surfaceColor,
          roughness: isRoad ? 0.68 : 0.28,
          metalness: isRoad ? 0.18 : 0.35,
          emissive: isPicked
            ? '#ff174f'
            : isRestricted
              ? '#881337'
              : isRoad
                ? '#1e293b'
                : '#0ea5e9',
          emissiveIntensity: isPicked ? 0.75 : isRoad ? 0.18 : 0.58,
        });
        const surfMesh = new THREE.Mesh(surfGeo, surfMat);
        surfMesh.receiveShadow = true;
        surfMesh.userData = {pathId: seg.id};
        targetGroup.add(surfMesh);
        this.pathMeshes.push(surfMesh);
      }

      // Crisp centerline / edge readability stripe
      const linePts = pts.map((v) => new THREE.Vector3(v.x, isRoad ? 0.28 : 0.36, v.z));
      const lineMat = isRoad
        ? new THREE.LineDashedMaterial({
            color: isPicked ? 0xffffff : 0xf8fafc,
            dashSize: 5,
            gapSize: 4,
            transparent: true,
            opacity: isPicked ? 1 : 0.85,
          })
        : new THREE.LineBasicMaterial({
            color: isPicked ? 0xffffff : isRestricted ? 0xff174f : isUnverified ? 0xfde047 : 0xb8f4ff,
            transparent: true,
            opacity: isPicked ? 1 : 0.92,
          });
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(linePts), lineMat);
      if (lineMat instanceof THREE.LineDashedMaterial) line.computeLineDistances();
      targetGroup.add(line);

      if (isPicked) {
        this.streetPathPts = pts.map((p) => p.clone());
      } else if (!highlightedPathId && pts.length >= 3 && this.streetPathPts.length < 48 && !isRestricted) {
        for (const pt of pts) this.streetPathPts.push(pt.clone());
      }
    }

    // Highlight real intersections / junctions with crisp glowing cyan rings
    const jPts = Array.from(nodeCounts.values()).filter((n) => n.count >= 2);
    if (jPts.length > 0) {
      const jGeo = new THREE.CylinderGeometry(1.85, 1.85, 0.22, 16);
      const jMat = new THREE.MeshBasicMaterial({color: 0x32d9ff, transparent: true, opacity: 0.78});
      const inst = new THREE.InstancedMesh(jGeo, jMat, jPts.length);
      jPts.forEach((n, idx) => {
        _mat4.makeTranslation(n.x, 0.22, n.z);
        inst.setMatrixAt(idx, _mat4);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      this.junctionsGroup.add(inst);
    }

    this.internalRoadsGroup.visible = this.layers.allRoutes && this.layers.internalRoads;
    this.pedestrianPathsGroup.visible = this.layers.allRoutes && this.layers.pedestrianRoutes;
    this.junctionsGroup.visible = this.layers.allRoutes;
    this.rebuildVegetation(paths, this.lastLandscape);
  }

  syncLandscape(features: CampusLandscapeFeature[]) {
    this.lastLandscape = features;
    this.clearGroup(this.landscapePolysGroup);
    this.clearGroup(this.facilitiesGroup);

    const isVisibleByLayer = (kind: CampusLandscapeFeature['kind']) => {
      if (kind === 'garden') return this.layers.gardens;
      if (kind === 'lawn' || kind === 'green_space' || kind === 'open_ground' || kind === 'courtyard')
        return this.layers.greenSpaces;
      if (kind === 'sports_area') return this.layers.sportsAreas;
      if (kind === 'parking') return this.layers.parking;
      if (kind === 'water') return this.layers.greenSpaces || this.layers.gardens;
      if (kind === 'tree' || kind === 'tree_cluster') return this.layers.trees;
      return this.layers.facilities;
    };

    const colorFor = (kind: CampusLandscapeFeature['kind']) => {
      switch (kind) {
        case 'garden':
          return {fill: '#1e6b40', rim: 0x4ade80};
        case 'lawn':
        case 'green_space':
          return {fill: '#1c5a3a', rim: 0x34d399};
        case 'sports_area':
          return {fill: '#1d5d8f', rim: 0x38bdf8};
        case 'parking':
          return {fill: '#2b3446', rim: 0xcbd5e1};
        case 'water':
          return {fill: '#136b8e', rim: 0x38bdf8};
        case 'courtyard':
          return {fill: '#394154', rim: 0xe2e8f0};
        case 'open_ground':
          return {fill: '#234c38', rim: 0x86efac};
        default:
          return {fill: '#3a2a4c', rim: 0xf472b6};
      }
    };

    for (const f of features) {
      if (!isVisibleByLayer(f.kind)) continue;
      if (f.polygon && f.polygon.length >= 3) {
        const s = makeShapeFromLatLngRing(f.polygon, 0, 0);
        if (!s) continue;
        const geo = new THREE.ShapeGeometry(s);
        geo.rotateX(-Math.PI / 2);
        const pal = colorFor(f.kind);
        const mesh = new THREE.Mesh(
          geo,
          new THREE.MeshStandardMaterial({
            color: pal.fill,
            roughness: f.kind === 'water' ? 0.14 : 0.84,
            metalness: f.kind === 'water' ? 0.58 : 0.05,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
          }),
        );
        mesh.position.y = f.kind === 'sports_area' ? 0.12 : 0.06;
        mesh.receiveShadow = true;
        this.landscapePolysGroup.add(mesh);

        const outline = new THREE.LineLoop(
          new THREE.EdgesGeometry(geo),
          new THREE.LineBasicMaterial({color: pal.rim, transparent: true, opacity: 0.82}),
        );
        outline.position.y = 0.2;
        this.landscapePolysGroup.add(outline);

        // Full 3D Basketball Court upgrade (painted court markings, hoops, glass backboards & floodlights!)
        if (f.kind === 'sports_area' && f.polygon.length >= 4) {
          let minX = Infinity;
          let maxX = -Infinity;
          let minZ = Infinity;
          let maxZ = -Infinity;
          const pts = f.polygon.map(([lat, lng]) => {
            const p = latLonToLocal(lat, lng, CAMPUS_ORIGIN);
            minX = Math.min(minX, p.x);
            maxX = Math.max(maxX, p.x);
            minZ = Math.min(minZ, p.z);
            maxZ = Math.max(maxZ, p.z);
            return p;
          });
          const cx = (minX + maxX) * 0.5;
          const cz = (minZ + maxZ) * 0.5;
          const spanX = Math.max(8, maxX - minX);
          const spanZ = Math.max(8, maxZ - minZ);
          const majorX = spanX >= spanZ;
          const halfLen = (majorX ? spanX : spanZ) * 0.43;

          // Center line & center circle
          const cRing = new THREE.Mesh(
            new THREE.RingGeometry(2.6, 3.0, 28),
            new THREE.MeshBasicMaterial({color: 0xe0f2fe, side: THREE.DoubleSide}),
          );
          cRing.rotation.x = -Math.PI / 2;
          cRing.position.set(cx, 0.26, cz);
          this.facilitiesGroup.add(cRing);

          const midPts = majorX
            ? [new THREE.Vector3(cx, 0.27, cz - spanZ * 0.44), new THREE.Vector3(cx, 0.27, cz + spanZ * 0.44)]
            : [new THREE.Vector3(cx - spanX * 0.44, 0.27, cz), new THREE.Vector3(cx + spanX * 0.44, 0.27, cz)];
          this.facilitiesGroup.add(
            new THREE.Line(
              new THREE.BufferGeometry().setFromPoints(midPts),
              new THREE.LineBasicMaterial({color: 0xe0f2fe}),
            ),
          );

          // Dual basketball hoop stanchions & glass backboards
          const stanchMat = new THREE.MeshStandardMaterial({color: '#cbd5e1', metalness: 0.85, roughness: 0.2});
          const glassMat = new THREE.MeshStandardMaterial({
            color: '#e0f2fe',
            emissive: '#32d9ff',
            emissiveIntensity: 0.35,
            transparent: true,
            opacity: 0.72,
          });
          const rimMat = new THREE.MeshBasicMaterial({color: 0xff5a1f});
          for (const dir of [-1, 1]) {
            const hx = majorX ? cx + dir * halfLen : cx;
            const hz = majorX ? cz : cz + dir * halfLen;
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 4.2, 6), stanchMat);
            post.position.set(hx, 2.1, hz);
            const board = new THREE.Mesh(
              majorX ? new THREE.BoxGeometry(0.18, 1.8, 2.9) : new THREE.BoxGeometry(2.9, 1.8, 0.18),
              glassMat,
            );
            board.position.set(majorX ? hx - dir * 1.1 : hx, 4.1, majorX ? hz : hz - dir * 1.1);
            const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 6, 14), rimMat);
            hoop.rotation.x = Math.PI / 2;
            hoop.position.set(majorX ? hx - dir * 1.65 : hx, 3.6, majorX ? hz : hz - dir * 1.65);
            this.facilitiesGroup.add(post, board, hoop);
          }

          // Corner court floodlight poles (4 corners)
          const flPoleMat = new THREE.MeshStandardMaterial({color: '#334155', metalness: 0.75, roughness: 0.28});
          const flLampMat = new THREE.MeshBasicMaterial({color: 0xe0f2fe});
          pts.slice(0, 4).forEach((cp) => {
            const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 9.2, 6), flPoleMat);
            p.position.set(cp.x, 4.6, cp.z);
            const head = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 0.8), flLampMat);
            head.position.set(cp.x, 9.3, cp.z);
            this.facilitiesGroup.add(p, head);
          });
        }
      } else if (f.point && f.kind === 'facility') {
        const p = latLonToLocal(f.point[0], f.point[1], CAMPUS_ORIGIN);
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(1.4, 1.8, 5.2, 8),
          new THREE.MeshStandardMaterial({color: '#e2e8f0', metalness: 0.65, roughness: 0.25}),
        );
        pillar.position.set(p.x, 2.6, p.z);
        const cap = new THREE.Mesh(
          new THREE.OctahedronGeometry(1.7, 0),
          new THREE.MeshStandardMaterial({
            color: '#32d9ff',
            emissive: '#32d9ff',
            emissiveIntensity: 0.6,
          }),
        );
        cap.position.set(p.x, 6.4, p.z);
        this.facilitiesGroup.add(pillar, cap);
      }
    }

    this.rebuildVegetation(this.lastPaths, features);
  }

  /**
   * Obsidian X Landscape Presentation:
   * - Renders all verified/registered landscape polygons & trees.
   * - Adds manicured virtual campus gardens & multi-tone organic botanical trees
   *   strictly inside open clear pockets of the 75.4-acre NIU boundary, avoiding
   *   every real building footprint, road, pathway, and the Basketball Court pitch.
   * - Uses explicit non-white canopy base colors so software WebGL renders lush greens.
   */
  private rebuildVegetation(paths: WalkingPathSegment[], features: CampusLandscapeFeature[]) {
    this.clearGroup(this.treesGroup);
    this.clearGroup(this.gardensGroup);
    if (this.boundaryLocal.length < 3) return;

    // Precompute building footprint exclusion boxes (padded so nothing clips walls)
    const footprintBoxes = VIRTUAL_FOOTPRINT_BUILDINGS.map((b) => ({
      minX: b.x - Math.max(b.width, 20) * 0.62 - 9,
      maxX: b.x + Math.max(b.width, 20) * 0.62 + 9,
      minZ: b.z - Math.max(b.depth, 20) * 0.62 - 9,
      maxZ: b.z + Math.max(b.depth, 20) * 0.62 + 9,
    }));

    // Precompute landscape exclusion boxes (Basketball Court, etc.)
    const courtBoxes: Array<{minX: number; maxX: number; minZ: number; maxZ: number}> = [];
    for (const f of features) {
      if (f.kind === 'sports_area' && f.polygon && f.polygon.length >= 3) {
        let minX = Infinity;
        let maxX = -Infinity;
        let minZ = Infinity;
        let maxZ = -Infinity;
        for (const [lat, lng] of f.polygon) {
          const p = latLonToLocal(lat, lng, CAMPUS_ORIGIN);
          minX = Math.min(minX, p.x);
          maxX = Math.max(maxX, p.x);
          minZ = Math.min(minZ, p.z);
          maxZ = Math.max(maxZ, p.z);
        }
        courtBoxes.push({minX: minX - 8, maxX: maxX + 8, minZ: minZ - 8, maxZ: maxZ + 8});
      }
    }

    // Precompute real road/footpath local segments
    const roadSegs: Array<{ax: number; az: number; bx: number; bz: number; pad: number}> = [];
    for (const seg of paths) {
      const pad = seg.pathType === 'service_road' ? 8.5 : 5.8;
      for (let i = 0; i < seg.coords.length - 1; i++) {
        const a = latLonToLocal(seg.coords[i][0], seg.coords[i][1], CAMPUS_ORIGIN);
        const b = latLonToLocal(seg.coords[i + 1][0], seg.coords[i + 1][1], CAMPUS_ORIGIN);
        roadSegs.push({ax: a.x, az: a.z, bx: b.x, bz: b.z, pad});
      }
    }

    const isClear = (x: number, z: number, extraPad = 0): boolean => {
      if (!pointInPoly2D(x, z, this.boundaryLocal)) return false;
      for (const box of footprintBoxes) {
        if (
          x >= box.minX - extraPad &&
          x <= box.maxX + extraPad &&
          z >= box.minZ - extraPad &&
          z <= box.maxZ + extraPad
        ) {
          return false;
        }
      }
      for (const box of courtBoxes) {
        if (
          x >= box.minX - extraPad &&
          x <= box.maxX + extraPad &&
          z >= box.minZ - extraPad &&
          z <= box.maxZ + extraPad
        ) {
          return false;
        }
      }
      for (const r of roadSegs) {
        if (distToSegment2D(x, z, r.ax, r.az, r.bx, r.bz) < r.pad + extraPad) return false;
      }
      return true;
    };

    // Deterministic seeded PRNG for consistent architectural landscaping
    let seed = 90210;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    // Compute boundary bbox
    let bMinX = Infinity;
    let bMaxX = -Infinity;
    let bMinZ = Infinity;
    let bMaxZ = -Infinity;
    for (const pt of this.boundaryLocal) {
      bMinX = Math.min(bMinX, pt.x);
      bMaxX = Math.max(bMaxX, pt.x);
      bMinZ = Math.min(bMinZ, pt.z);
      bMaxZ = Math.max(bMaxZ, pt.z);
    }

    // 1. Manicured geometric campus garden beds & emerald courtyards in open clear pockets
    const gardenCenters: Array<{x: number; z: number; rx: number; rz: number; rot: number}> = [];
    for (let attempt = 0; attempt < 180 && gardenCenters.length < 10; attempt++) {
      const gx = bMinX + 25 + nextRand() * (bMaxX - bMinX - 50);
      const gz = bMinZ + 25 + nextRand() * (bMaxZ - bMinZ - 50);
      if (!isClear(gx, gz, 12)) continue;
      if (gardenCenters.some((g) => Math.hypot(g.x - gx, g.z - gz) < 58)) continue;
      const rx = 11 + nextRand() * 11;
      const rz = 8 + nextRand() * 9;
      gardenCenters.push({x: gx, z: gz, rx, rz, rot: nextRand() * Math.PI});
    }

    const bedMat = new THREE.MeshStandardMaterial({
      color: '#14532d',
      roughness: 0.88,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const innerBedMat = new THREE.MeshStandardMaterial({
      color: '#166534',
      roughness: 0.84,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const trimMat = new THREE.LineBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.65,
    });
    const planterMat = new THREE.MeshStandardMaterial({
      color: '#32d9ff',
      emissive: '#0891b2',
      emissiveIntensity: 0.42,
      roughness: 0.25,
      metalness: 0.5,
    });

    const benchMat = new THREE.MeshStandardMaterial({color: '#475569', metalness: 0.75, roughness: 0.3});
    const benchWoodMat = new THREE.MeshStandardMaterial({color: '#785032', roughness: 0.86});
    const hedgeMat = new THREE.MeshStandardMaterial({color: '#0f4c35', roughness: 0.9, metalness: 0.03});
    const waterMat = new THREE.MeshStandardMaterial({
      color: '#0ea5e9',
      emissive: '#0284c7',
      emissiveIntensity: 0.52,
      roughness: 0.12,
      metalness: 0.72,
    });

    for (const g of gardenCenters) {
      const grp = new THREE.Group();
      grp.position.set(g.x, 0.05, g.z);
      grp.rotation.y = g.rot;

      const lawnGeo = new THREE.BoxGeometry(g.rx * 2, 0.2, g.rz * 2);
      const lawnMesh = new THREE.Mesh(lawnGeo, bedMat);
      lawnMesh.receiveShadow = true;
      grp.add(lawnMesh);

      const lawnEdges = new THREE.LineSegments(new THREE.EdgesGeometry(lawnGeo), trimMat);
      lawnEdges.position.y = 0.08;
      grp.add(lawnEdges);

      // Low trimmed emerald hedge borders along opposite edges
      const hLong = new THREE.BoxGeometry(g.rx * 1.86, 0.9, 1.0);
      const h1 = new THREE.Mesh(hLong, hedgeMat);
      h1.position.set(0, 0.5, g.rz - 0.7);
      const h2 = new THREE.Mesh(hLong, hedgeMat);
      h2.position.set(0, 0.5, -(g.rz - 0.7));
      grp.add(h1, h2);

      const innerGeo = new THREE.BoxGeometry(g.rx * 1.15, 0.28, g.rz * 1.15);
      const innerMesh = new THREE.Mesh(innerGeo, innerBedMat);
      innerMesh.position.y = 0.08;
      grp.add(innerMesh);

      // Stepped stone courtyard center fountain with glowing cyan water basin
      const stoneBase = new THREE.Mesh(
        new THREE.CylinderGeometry(3.2, 3.6, 0.45, 16),
        new THREE.MeshStandardMaterial({color: '#334155', metalness: 0.45, roughness: 0.55}),
      );
      stoneBase.position.y = 0.3;
      const waterPool = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.22, 16), waterMat);
      waterPool.position.y = 0.56;
      const centerOrb = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.95, 1.5, 12), planterMat);
      centerOrb.position.y = 1.0;
      const topSpark = new THREE.Mesh(
        new THREE.TorusGeometry(1.5, 0.12, 6, 20),
        new THREE.MeshBasicMaterial({color: 0x32d9ff}),
      );
      topSpark.rotation.x = Math.PI / 2;
      topSpark.position.y = 0.7;
      grp.add(stoneBase, waterPool, centerOrb, topSpark);

      // Pair of architectural park benches flanking each garden plaza
      for (const side of [-1, 1]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 0.85), benchWoodMat);
        seat.position.set(0, 0.72, side * (g.rz * 0.58));
        const leg = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.5, 0.5), benchMat);
        leg.position.set(0, 0.38, side * (g.rz * 0.58));
        grp.add(seat, leg);
      }

      this.gardensGroup.add(grp);
    }
    this.gardensGroup.visible = this.layers.gardens || this.layers.greenSpaces;

    // 1b. Streetlamps along real internal service roads & glowing cyan bollard lights along walkways
    this.clearGroup(this.streetFurnitureGroup);
    const roadLampPts: Array<{x: number; z: number}> = [];
    const bollardPts: Array<{x: number; z: number}> = [];
    for (const seg of paths) {
      const isRoad = seg.pathType === 'service_road';
      for (let i = 0; i < seg.coords.length - 1; i++) {
        const a = latLonToLocal(seg.coords[i][0], seg.coords[i][1], CAMPUS_ORIGIN);
        const b = latLonToLocal(seg.coords[i + 1][0], seg.coords[i + 1][1], CAMPUS_ORIGIN);
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (len < 6) continue;
        const nx = -(b.z - a.z) / len;
        const nz = (b.x - a.x) / len;
        const spacing = isRoad ? 34 : 26;
        const offset = isRoad ? 5.6 : 2.9;
        const steps = Math.max(1, Math.floor(len / spacing));
        for (let st = 0; st < steps; st++) {
          const t = (st + 0.5) / steps;
          const px = a.x + (b.x - a.x) * t + nx * offset * (st % 2 === 0 ? 1 : -1);
          const pz = a.z + (b.z - a.z) * t + nz * offset * (st % 2 === 0 ? 1 : -1);
          if (isRoad) roadLampPts.push({x: px, z: pz});
          else bollardPts.push({x: px, z: pz});
        }
      }
    }

    const maxRoadLamps = this.isSoftwareGl ? 65 : 130;
    const maxBollards = this.isSoftwareGl ? 75 : 150;
    const rLamps = roadLampPts.slice(0, maxRoadLamps);
    const bLamps = bollardPts.slice(0, maxBollards);

    if (rLamps.length > 0) {
      const pGeo = new THREE.CylinderGeometry(0.14, 0.22, 7.2, 6);
      const pMat = new THREE.MeshStandardMaterial({color: '#64748b', metalness: 0.85, roughness: 0.22});
      const hGeo = new THREE.BoxGeometry(1.1, 0.26, 0.55);
      const hMat = new THREE.MeshBasicMaterial({color: 0xbae6fd});
      const poles = new THREE.InstancedMesh(pGeo, pMat, rLamps.length);
      const heads = new THREE.InstancedMesh(hGeo, hMat, rLamps.length);
      rLamps.forEach((pt, idx) => {
        _mat4.makeTranslation(pt.x, 3.6, pt.z);
        poles.setMatrixAt(idx, _mat4);
        _mat4.makeTranslation(pt.x, 7.3, pt.z);
        heads.setMatrixAt(idx, _mat4);
      });
      poles.instanceMatrix.needsUpdate = true;
      heads.instanceMatrix.needsUpdate = true;
      poles.computeBoundingSphere();
      heads.computeBoundingSphere();
      this.streetFurnitureGroup.add(poles, heads);
    }

    if (bLamps.length > 0) {
      const bolGeo = new THREE.CylinderGeometry(0.22, 0.28, 1.45, 6);
      const bolMat = new THREE.MeshStandardMaterial({color: '#1e293b', metalness: 0.78, roughness: 0.28});
      const glowGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.32, 6);
      const glowMat = new THREE.MeshBasicMaterial({color: 0x32d9ff});
      const bols = new THREE.InstancedMesh(bolGeo, bolMat, bLamps.length);
      const glows = new THREE.InstancedMesh(glowGeo, glowMat, bLamps.length);
      bLamps.forEach((pt, idx) => {
        _mat4.makeTranslation(pt.x, 0.72, pt.z);
        bols.setMatrixAt(idx, _mat4);
        _mat4.makeTranslation(pt.x, 1.38, pt.z);
        glows.setMatrixAt(idx, _mat4);
      });
      bols.instanceMatrix.needsUpdate = true;
      glows.instanceMatrix.needsUpdate = true;
      bols.computeBoundingSphere();
      glows.computeBoundingSphere();
      this.streetFurnitureGroup.add(bols, glows);
    }

    // 2. Collect registered trees + lush organic multi-tone botanical trees inside clear campus pockets
    const placements: Array<{x: number; z: number; s: number; tone: 0 | 1 | 2}> = [];
    for (const f of features) {
      if ((f.kind === 'tree' || f.kind === 'tree_cluster') && f.point) {
        const p = latLonToLocal(f.point[0], f.point[1], CAMPUS_ORIGIN);
        placements.push({
          x: p.x,
          z: p.z,
          s: f.kind === 'tree_cluster' ? 1.4 : 1.08,
          tone: (placements.length % 3) as 0 | 1 | 2,
        });
      }
    }

    // Ring trees gracefully around each manicured garden bed
    for (const g of gardenCenters) {
      const count = 4;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + g.rot;
        const tx = g.x + Math.cos(ang) * (g.rx * 0.72);
        const tz = g.z + Math.sin(ang) * (g.rz * 0.72);
        if (isClear(tx, tz, 1.5)) {
          placements.push({
            x: tx,
            z: tz,
            s: 0.88 + nextRand() * 0.36,
            tone: ((i + Math.floor(nextRand() * 3)) % 3) as 0 | 1 | 2,
          });
        }
      }
    }

    // Populate natural campus groves inside clear pockets (scaled by graphics quality)
    const maxTrees = this.isSoftwareGl ? 135 : this.quality === 'low' ? 110 : this.quality === 'high' ? 220 : 175;
    for (let attempt = 0; attempt < 900 && placements.length < maxTrees; attempt++) {
      const tx = bMinX + 12 + nextRand() * (bMaxX - bMinX - 24);
      const tz = bMinZ + 12 + nextRand() * (bMaxZ - bMinZ - 24);
      if (!isClear(tx, tz, 2.2)) continue;
      if (placements.some((p) => Math.hypot(p.x - tx, p.z - tz) < 10.5)) continue;
      placements.push({
        x: tx,
        z: tz,
        s: 0.78 + nextRand() * 0.58,
        tone: Math.floor(nextRand() * 3) as 0 | 1 | 2,
      });
    }

    if (placements.length === 0) return;

    // Tapered trunks
    const trunkGeo = new THREE.CylinderGeometry(0.42, 0.72, 4.4, 7);
    const trunkMat = new THREE.MeshStandardMaterial({color: '#4a3728', roughness: 0.94});
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, placements.length);

    // 3 explicit non-white botanical canopy color groups (safe for software WebGL!)
    const toneColors = ['#14532d', '#166534', '#15803d'];
    const lowGeo = new THREE.DodecahedronGeometry(3.4, 1);
    const topGeo = new THREE.DodecahedronGeometry(2.35, 1);

    const byTone: Array<Array<{x: number; z: number; s: number; rot: number}>> = [[], [], []];
    placements.forEach((p, idx) => {
      const rot = (idx * 1.91) % (Math.PI * 2);
      byTone[p.tone].push({x: p.x, z: p.z, s: p.s, rot});

      _euler.set(0, rot, 0);
      _quat.setFromEuler(_euler);
      _vec3.set(p.x, 2.2 * p.s, p.z);
      _scale.set(p.s, p.s, p.s);
      _mat4.compose(_vec3, _quat, _scale);
      trunkInst.setMatrixAt(idx, _mat4);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    trunkInst.castShadow = !this.isSoftwareGl && this.quality === 'high';
    trunkInst.computeBoundingSphere();
    this.treesGroup.add(trunkInst);

    byTone.forEach((group, tIdx) => {
      if (group.length === 0) return;
      const lowMat = new THREE.MeshStandardMaterial({
        color: toneColors[tIdx],
        roughness: 0.86,
        metalness: 0.03,
      });
      const topMat = new THREE.MeshStandardMaterial({
        color: tIdx === 2 ? '#22c55e' : tIdx === 1 ? '#1f8a52' : '#1b6b43',
        roughness: 0.82,
        metalness: 0.03,
      });
      const lowInst = new THREE.InstancedMesh(lowGeo, lowMat, group.length);
      const topInst = new THREE.InstancedMesh(topGeo, topMat, group.length);
      group.forEach((p, idx) => {
        _euler.set(0, p.rot, 0);
        _quat.setFromEuler(_euler);

        _vec3.set(p.x, 5.5 * p.s, p.z);
        _scale.set(p.s * 1.12, p.s * 0.82, p.s * 1.12);
        _mat4.compose(_vec3, _quat, _scale);
        lowInst.setMatrixAt(idx, _mat4);

        _vec3.set(p.x + 0.35 * p.s, 7.9 * p.s, p.z - 0.3 * p.s);
        _scale.set(p.s * 0.96, p.s * 0.88, p.s * 0.96);
        _mat4.compose(_vec3, _quat, _scale);
        topInst.setMatrixAt(idx, _mat4);
      });
      lowInst.instanceMatrix.needsUpdate = true;
      topInst.instanceMatrix.needsUpdate = true;
      lowInst.castShadow = !this.isSoftwareGl && this.quality !== 'low';
      lowInst.computeBoundingSphere();
      topInst.computeBoundingSphere();
      this.treesGroup.add(lowInst, topInst);
    });

    // 3. Layered deep-emerald shrub clusters tucked beneath tree groves (non-white base color!)
    const shrubCount = Math.min(placements.length, this.isSoftwareGl ? 65 : 110);
    if (shrubCount > 0) {
      const shrubGeo = new THREE.DodecahedronGeometry(1.45, 0);
      const shrubMat = new THREE.MeshStandardMaterial({
        color: '#115e38',
        roughness: 0.9,
        metalness: 0.02,
      });
      const shrubInst = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubCount);
      for (let i = 0; i < shrubCount; i++) {
        const p = placements[i];
        const ang = (i * 2.39) % (Math.PI * 2);
        _euler.set(0, ang, 0);
        _quat.setFromEuler(_euler);
        _vec3.set(p.x + Math.cos(ang) * 2.8, 0.82, p.z + Math.sin(ang) * 2.8);
        _scale.set(1.15, 0.65, 1.0);
        _mat4.compose(_vec3, _quat, _scale);
        shrubInst.setMatrixAt(i, _mat4);
      }
      shrubInst.instanceMatrix.needsUpdate = true;
      shrubInst.computeBoundingSphere();
      this.treesGroup.add(shrubInst);
    }

    this.treesGroup.visible = this.layers.trees;
  }

  syncGates(gates: CampusGateNode[]) {
    this.clearGroup(this.gatesGroup);
    this.gateLabelAnchors = [];
    this.gateOrbs = [];
    this.gateRings = [];
    const pillarGeo = new THREE.BoxGeometry(1.9, 9.6, 1.9);
    const beamGeo = new THREE.BoxGeometry(14.6, 1.8, 2.4);
    const capGeo = new THREE.BoxGeometry(16.0, 0.6, 3.0);
    const ringGeo = new THREE.RingGeometry(4.8, 6.4, 24);
    const spireGeo = new THREE.CylinderGeometry(0.18, 0.35, 11.5, 8);
    const orbGeo = new THREE.OctahedronGeometry(1.6, 0);

    const silverMat = new THREE.MeshStandardMaterial({color: '#e2e8f0', metalness: 0.85, roughness: 0.2});
    const crimsonMat = new THREE.MeshStandardMaterial({
      color: '#ff174f',
      emissive: '#ff174f',
      emissiveIntensity: 0.82,
      roughness: 0.22,
      metalness: 0.35,
    });
    const emeraldRingMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const emeraldGlowMat = new THREE.MeshStandardMaterial({
      color: '#34d399',
      emissive: '#10b981',
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });

    gates.forEach((gate, idx) => {
      const p = latLonToLocal(gate.lat, gate.lon, CAMPUS_ORIGIN);
      const grp = new THREE.Group();

      const ring = new THREE.Mesh(ringGeo, emeraldRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.28;
      grp.add(ring);
      this.gateRings.push(ring);

      const left = new THREE.Mesh(pillarGeo, silverMat);
      left.position.set(-6.1, 4.8, 0);
      left.castShadow = !this.isSoftwareGl;
      const right = new THREE.Mesh(pillarGeo, silverMat);
      right.position.set(6.1, 4.8, 0);
      right.castShadow = !this.isSoftwareGl;
      const top = new THREE.Mesh(beamGeo, crimsonMat);
      top.position.set(0, 9.8, 0);
      const roof = new THREE.Mesh(capGeo, silverMat);
      roof.position.set(0, 10.9, 0);

      const spire = new THREE.Mesh(spireGeo, silverMat);
      spire.position.set(0, 16.5, 0);
      const orb = new THREE.Mesh(orbGeo, emeraldGlowMat);
      orb.position.set(0, 23.0, 0);
      this.gateOrbs.push(orb);

      grp.add(left, right, top, roof, spire, orb);
      grp.position.set(p.x, 0, p.z);
      this.gatesGroup.add(grp);

      // Slight height staggering so close gate pairs (1/2 and 3/4) read cleanly in 3D overview
      const labelHeight = 27.5 + (idx % 2) * 14;
      this.gateLabelAnchors.push({
        id: `gate-lbl-${gate.osmId || idx}`,
        text: gate.label || `Gate No. ${idx + 1}`,
        pos: new THREE.Vector3(p.x, labelHeight, p.z),
        gateIndex: idx,
      });
    });
  }

  syncRestrictedZones(zones: CampusRestrictedZone[]) {
    this.clearGroup(this.zonesGroup);
    for (const z of zones) {
      if (z.polygon.length < 3) continue;
      const s = makeShapeFromLatLngRing(z.polygon, 0, 0);
      if (!s) continue;
      const geo = new THREE.ShapeGeometry(s);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          color: 0xff174f,
          transparent: true,
          opacity: 0.26,
          side: THREE.DoubleSide,
        }),
      );
      mesh.position.y = 0.24;
      this.zonesGroup.add(mesh);
    }
  }

  syncBuildings(
    namedBuildings: CampusBuilding[],
    selectedBuildingId: string | null,
    destinationBuildingId: string | null,
  ) {
    this.clearGroup(this.buildingsGroup);
    this.buildingMeshes = [];
    this.labelAnchors = [];

    const assignedByOsm = new Map<number, CampusBuilding>();
    for (const nb of namedBuildings) {
      if (nb.isPlacedOnMap && nb.osmId) assignedByOsm.set(nb.osmId, nb);
    }

    const renderList: CampusBuilding[] = VIRTUAL_FOOTPRINT_BUILDINGS.map(
      (fp) => (fp.osmId ? assignedByOsm.get(fp.osmId) || fp : fp),
    );
    for (const nb of namedBuildings) {
      if (!nb.isPlacedOnMap || nb.latitude === null || nb.longitude === null) continue;
      if (nb.osmId && VIRTUAL_FOOTPRINT_BUILDINGS.some((v) => v.osmId === nb.osmId)) continue;
      renderList.push(nb);
    }

    renderList.forEach((b, idx) => {
      const isSelected = b.id === selectedBuildingId;
      const isDest = b.id === destinationBuildingId;
      const isUnnamed = !b.shortName || b.officialName === 'Unassigned Footprint';
      const accent = isDest || isSelected ? 0xff174f : isUnnamed ? 0x64748b : 0x32d9ff;
      const height =
        b.heightMeters ?? Math.min(30, Math.max(15, Math.sqrt(b.footprintAreaM2 || 950) * 0.31));
      const tex = /hospital|niims/i.test(b.officialName)
        ? this.facadeTexHospital
        : /newton|sohs|academic|library|admin/i.test(b.officialName)
          ? this.facadeTexAcademic
          : idx % 2 === 0
            ? this.facadeTexAcademic
            : this.facadeTexGlass;

      const bodyTint = isDest
        ? '#ff85a2'
        : isSelected
          ? '#a5f3fc'
          : isUnnamed
            ? '#cbd5e1'
            : '#e0f2fe';

      if (b.footprintPolygon && b.footprintPolygon.length >= 3) {
        const s = makeShapeFromLatLngRing(b.footprintPolygon, b.x, b.z);
        if (s) {
          // 1. Soft radial contact shadow
          const shadowPlane = new THREE.Mesh(
            new THREE.PlaneGeometry(Math.max(b.width, 22) * 1.45, Math.max(b.depth, 22) * 1.45),
            new THREE.MeshBasicMaterial({
              map: this.shadowTex,
              transparent: true,
              depthWrite: false,
              opacity: 0.65,
            }),
          );
          shadowPlane.rotation.x = -Math.PI / 2;
          shadowPlane.position.set(b.x, 0.02, b.z);
          this.buildingsGroup.add(shadowPlane);

          // 2. Grounded obsidian-slate architectural plinth with subtle rim
          const plinthGeo = new THREE.ExtrudeGeometry(s, {depth: 1.8, bevelEnabled: false});
          plinthGeo.rotateX(-Math.PI / 2);
          plinthGeo.scale(1.04, 1, 1.04);
          const plinth = new THREE.Mesh(
            plinthGeo,
            new THREE.MeshStandardMaterial({
              color: '#0f172a',
              roughness: 0.5,
              metalness: 0.55,
            }),
          );
          plinth.position.set(b.x, 0, b.z);
          plinth.receiveShadow = true;
          this.buildingsGroup.add(plinth);

          // 3. Smoked obsidian-glass architectural mass (clickable to name permanently!)
          const bodyGeo = new THREE.ExtrudeGeometry(s, {
            depth: height - 1.8,
            bevelEnabled: true,
            bevelThickness: 0.35,
            bevelSize: 0.25,
            bevelSegments: 1,
          });
          bodyGeo.rotateX(-Math.PI / 2);
          const bodyMat = new THREE.MeshStandardMaterial({
            map: tex,
            color: bodyTint,
            metalness: 0.62,
            roughness: 0.24,
            emissive: isDest || isSelected ? '#ff174f' : isUnnamed ? '#0b1220' : '#083344',
            emissiveIntensity: isDest || isSelected ? 0.32 : isUnnamed ? 0.14 : 0.28,
          });
          const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
          bodyMesh.position.set(b.x, 1.8, b.z);
          bodyMesh.castShadow = !this.isSoftwareGl;
          bodyMesh.receiveShadow = true;
          bodyMesh.userData = {buildingId: b.id, osmId: b.osmId};
          this.buildingsGroup.add(bodyMesh);
          this.buildingMeshes.push(bodyMesh);

          // 4. Brushed metallic silver roof slab
          const roofGeo = new THREE.ShapeGeometry(s);
          roofGeo.rotateX(-Math.PI / 2);
          const roof = new THREE.Mesh(
            roofGeo,
            new THREE.MeshStandardMaterial({
              color: isDest || isSelected ? '#be123c' : '#1e293b',
              roughness: 0.42,
              metalness: 0.68,
              polygonOffset: true,
              polygonOffsetFactor: -1,
            }),
          );
          roof.position.set(b.x, height + 0.42, b.z);
          this.buildingsGroup.add(roof);

          // 5. Stepped brushed-silver rooftop penthouse & glowing cyan/crimson skylight
          const pentW = Math.max(6, b.width * 0.3);
          const pentD = Math.max(6, b.depth * 0.28);
          const pent = new THREE.Mesh(
            new THREE.BoxGeometry(pentW, 3.2, pentD),
            new THREE.MeshStandardMaterial({color: '#94a3b8', metalness: 0.85, roughness: 0.2}),
          );
          pent.position.set(b.x, height + 2.0, b.z);
          pent.castShadow = !this.isSoftwareGl;
          this.buildingsGroup.add(pent);

          const skylight = new THREE.Mesh(
            new THREE.BoxGeometry(pentW * 0.68, 0.6, pentD * 0.68),
            new THREE.MeshStandardMaterial({
              color: isDest || isSelected ? '#ff174f' : '#32d9ff',
              emissive: isDest || isSelected ? '#ff174f' : isUnnamed ? '#475569' : '#32d9ff',
              emissiveIntensity: isDest || isSelected ? 0.95 : isUnnamed ? 0.35 : 0.78,
              roughness: 0.14,
              metalness: 0.6,
            }),
          );
          skylight.position.set(b.x, height + 3.85, b.z);
          this.buildingsGroup.add(skylight);

          // 5b. Rooftop solar panel arrays, HVAC units & architectural communications spire
          const solarMat = new THREE.MeshStandardMaterial({
            color: '#0c2748',
            emissive: '#0369a1',
            emissiveIntensity: 0.25,
            metalness: 0.85,
            roughness: 0.18,
          });
          const hvacMat = new THREE.MeshStandardMaterial({color: '#64748b', metalness: 0.72, roughness: 0.34});
          const solarOffsetX = pentW * 0.78;
          for (const side of [-1, 1]) {
            const panel = new THREE.Mesh(
              new THREE.BoxGeometry(Math.max(3.5, b.width * 0.16), 0.25, Math.max(2.5, b.depth * 0.18)),
              solarMat,
            );
            panel.position.set(b.x + side * solarOffsetX, height + 1.1, b.z);
            panel.rotation.z = side * 0.16;
            this.buildingsGroup.add(panel);

            const hvac = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 2.2), hvacMat);
            hvac.position.set(b.x + side * (pentW * 0.32), height + 1.2, b.z + pentD * 0.72);
            this.buildingsGroup.add(hvac);
          }

          if ((b.footprintAreaM2 || 0) > 1500 || !isUnnamed) {
            const mast = new THREE.Mesh(
              new THREE.CylinderGeometry(0.14, 0.28, 7.5, 6),
              new THREE.MeshStandardMaterial({color: '#cbd5e1', metalness: 0.88, roughness: 0.18}),
            );
            mast.position.set(b.x, height + 7.6, b.z);
            const tip = new THREE.Mesh(
              new THREE.SphereGeometry(0.45, 8, 8),
              new THREE.MeshBasicMaterial({color: isDest || isSelected ? 0xff174f : 0x32d9ff}),
            );
            tip.position.set(b.x, height + 11.5, b.z);
            this.buildingsGroup.add(mast, tip);
          }

          // 5c. Ground-level illuminated cyan entrance collar trim around plinth
          const plinthEdges = new THREE.LineSegments(
            new THREE.EdgesGeometry(plinthGeo),
            new THREE.LineBasicMaterial({
              color: isDest || isSelected ? 0xff174f : 0x32d9ff,
              transparent: true,
              opacity: isDest || isSelected ? 0.95 : 0.42,
            }),
          );
          plinthEdges.position.set(b.x, 0.04, b.z);
          this.buildingsGroup.add(plinthEdges);

          // 6. Signature Obsidian X glowing perimeter wireframe highlight
          const edges = new THREE.LineSegments(
            new THREE.EdgesGeometry(bodyGeo),
            new THREE.LineBasicMaterial({
              color: accent,
              transparent: true,
              opacity: isDest || isSelected ? 1 : isUnnamed ? 0.55 : 0.85,
            }),
          );
          edges.position.set(b.x, 1.82, b.z);
          this.buildingsGroup.add(edges);

          this.labelAnchors.push({
            id: b.id,
            osmId: b.osmId ?? null,
            text: isUnnamed ? '+ Name' : b.shortName,
            pos: new THREE.Vector3(b.x, height + 9.5, b.z),
            isDest,
            isSelected,
            isVerified: b.verificationStatus === 'verified_geo' || b.verificationStatus === 'verified_model',
            isUnnamed,
          });
        }
      } else if (b.latitude !== null && b.longitude !== null) {
        const local = latLonToLocal(b.latitude, b.longitude, CAMPUS_ORIGIN);
        const grp = new THREE.Group();
        const podium = new THREE.Mesh(
          new THREE.BoxGeometry(30, 2.2, 24),
          new THREE.MeshStandardMaterial({color: '#0f172a', roughness: 0.52, metalness: 0.55}),
        );
        podium.position.y = 1.1;
        const towerGeo = new THREE.BoxGeometry(25, height, 19);
        const tower = new THREE.Mesh(
          towerGeo,
          new THREE.MeshStandardMaterial({
            map: tex,
            color: bodyTint,
            metalness: 0.62,
            roughness: 0.24,
          }),
        );
        tower.position.y = height / 2 + 2.2;
        tower.castShadow = !this.isSoftwareGl;
        tower.userData = {buildingId: b.id, osmId: b.osmId};
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(towerGeo),
          new THREE.LineBasicMaterial({color: accent}),
        );
        edges.position.copy(tower.position);
        const crown = new THREE.Mesh(
          new THREE.BoxGeometry(11, 2.8, 8.5),
          new THREE.MeshStandardMaterial({color: '#94a3b8', metalness: 0.85, roughness: 0.2}),
        );
        crown.position.y = height + 3.6;
        grp.add(podium, tower, edges, crown);
        grp.position.set(local.x, 0, local.z);
        this.buildingsGroup.add(grp);
        this.buildingMeshes.push(tower);

        this.labelAnchors.push({
          id: b.id,
          osmId: b.osmId ?? null,
          text: isUnnamed ? '+ Name' : b.shortName,
          pos: new THREE.Vector3(local.x, height + 10.5, local.z),
          isDest,
          isSelected,
          isVerified: b.verificationStatus === 'verified_geo',
          isUnnamed,
        });
      }

      // Highlight verified pedestrian entrances with static crisp canopies
      for (const ent of b.entrances) {
        const ep = latLonToLocal(ent.lat, ent.lon, CAMPUS_ORIGIN);
        const canopy = new THREE.Mesh(
          new THREE.BoxGeometry(6.2, 0.6, 4.2),
          new THREE.MeshStandardMaterial({
            color: ent.verified ? '#32d9ff' : '#f59e0b',
            emissive: ent.verified ? '#32d9ff' : '#f59e0b',
            emissiveIntensity: 0.65,
            roughness: 0.22,
          }),
        );
        canopy.position.set(ep.x, 3.8, ep.z);
        this.buildingsGroup.add(canopy);
      }
    });
  }

  async attachCustomGlb(building: CampusBuilding, arrayBuffer: ArrayBuffer): Promise<void> {
    if (building.latitude === null || building.longitude === null) return;
    const p = latLonToLocal(building.latitude, building.longitude, CAMPUS_ORIGIN);
    await new Promise<void>((resolve, reject) => {
      this.gltfLoader.parse(
        arrayBuffer.slice(0),
        '',
        (gltf) => {
          const obj = gltf.scene;
          obj.position.set(p.x, 0, p.z);
          obj.userData = {buildingId: building.id};
          this.customGlbGroup.add(obj);
          resolve();
        },
        (err) => reject(err),
      );
    });
  }

  /**
   * Renders the active route in prominent ELECTRIC CRIMSON (#FF174F) and any
   * alternative real routes in subdued CYAN (#32D9FF), strictly following exact
   * polyline vertices (ZERO corner cutting through buildings or gardens!).
   */
  syncRoute(route: CampusRoute | null, alternativeRoutes: CampusRoute[] = []) {
    this.clearGroup(this.routeGroup);
    this.clearGroup(this.altRoutesGroup);
    this.routeArrows = [];
    this.routePts = [];
    this.routeCumLen = [];
    this.routeTotalLen = 0;
    this.routeTotalMetersReal = 0;
    this.routeStepDistFrac = [0];
    this.routeTravelerMarker = null;

    // 1. Subdued cyan alternative routes
    for (const alt of alternativeRoutes) {
      if (alt.points.length < 2) continue;
      const pts = alt.points.map((p) => new THREE.Vector3(p.x, 0, p.z));
      const rib = buildExactRouteRibbon(pts, 2.4, 0.42);
      if (rib) {
        this.altRoutesGroup.add(
          new THREE.Mesh(
            rib,
            new THREE.MeshBasicMaterial({
              color: 0x32d9ff,
              transparent: true,
              opacity: 0.48,
              depthWrite: false,
            }),
          ),
        );
      }
      const linePts = pts.map((v) => new THREE.Vector3(v.x, 0.56, v.z));
      this.altRoutesGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(linePts),
          new THREE.LineBasicMaterial({color: 0x32d9ff, transparent: true, opacity: 0.72}),
        ),
      );
    }

    if (!route || route.points.length < 2) {
      this.stopRoutePreview();
      return;
    }

    // 2. Active selected route — exact polyline geometry (Electric Crimson)
    const pts = route.points.map((p) => new THREE.Vector3(p.x, 0, p.z));
    this.routePts = pts;
    this.routeTotalMetersReal = route.totalDistanceMeters;
    this.routeCumLen = [0];
    for (let i = 1; i < pts.length; i++) {
      this.routeTotalLen += pts[i].distanceTo(pts[i - 1]);
      this.routeCumLen.push(this.routeTotalLen);
    }

    // Map turn step approximate fractional distances along the exact polyline
    const stepFracs: number[] = [0];
    let accum = 0;
    const totalStepSum =
      route.steps.reduce((acc, s) => acc + Math.max(0, s.distanceMeters), 0) || 1;
    for (let i = 1; i < route.steps.length - 1; i++) {
      accum += Math.max(0, route.steps[i].distanceMeters);
      stepFracs.push(Math.min(0.99, accum / totalStepSum));
    }
    stepFracs.push(1);
    this.routeStepDistFrac = stepFracs;

    // Outer subtle glow skirt
    const outerRib = buildExactRouteRibbon(pts, 5.2, 0.52);
    if (outerRib) {
      this.routeGroup.add(
        new THREE.Mesh(
          outerRib,
          new THREE.MeshBasicMaterial({
            color: route.containsUnverifiedConnector ? 0xf59e0b : 0xff174f,
            transparent: true,
            opacity: 0.34,
            depthWrite: false,
          }),
        ),
      );
    }
    // Crisp solid core Electric Crimson ribbon
    const coreRib = buildExactRouteRibbon(pts, 2.7, 0.64);
    if (coreRib) {
      this.routeGroup.add(
        new THREE.Mesh(
          coreRib,
          new THREE.MeshBasicMaterial({
            color: route.containsUnverifiedConnector ? 0xfbbf24 : 0xff174f,
          }),
        ),
      );
    }

    // Start marker (emerald green puck)
    const startP = pts[0];
    const startBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 4.2, 1.3, 20),
      new THREE.MeshStandardMaterial({color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.5}),
    );
    startBeacon.position.set(startP.x, 0.85, startP.z);
    this.routeGroup.add(startBeacon);

    // Destination ring + pin (electric crimson)
    const endP = pts[pts.length - 1];
    const endRing = new THREE.Mesh(
      new THREE.TorusGeometry(7.2, 1.0, 10, 32),
      new THREE.MeshBasicMaterial({color: 0xff174f}),
    );
    endRing.rotation.x = Math.PI / 2;
    endRing.position.set(endP.x, 1.4, endP.z);
    this.routeGroup.add(endRing);

    const endPin = new THREE.Mesh(
      new THREE.ConeGeometry(4.6, 11.5, 10),
      new THREE.MeshStandardMaterial({color: 0xff174f, emissive: 0xff174f, emissiveIntensity: 0.45}),
    );
    endPin.rotation.x = Math.PI;
    endPin.position.set(endP.x, 12.2, endP.z);
    this.routeGroup.add(endPin);

    // White moving directional chevron arrows along exact segments
    const arrowGeo = new THREE.ConeGeometry(2.1, 4.6, 4);
    arrowGeo.rotateX(Math.PI / 2);
    const arrowMat = new THREE.MeshBasicMaterial({color: 0xffffff});
    const arrowCount = Math.min(14, Math.max(3, Math.floor(route.totalDistanceMeters / 42)));
    for (let i = 0; i < arrowCount; i++) {
      const m = new THREE.Mesh(arrowGeo, arrowMat);
      this.routeGroup.add(m);
      this.routeArrows.push({mesh: m, t: i / arrowCount});
    }

    // Traveler avatar orb shown during 3D Route Preview playback
    const traveler = new THREE.Mesh(
      new THREE.SphereGeometry(2.4, 16, 16),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x32d9ff,
        emissiveIntensity: 0.9,
      }),
    );
    traveler.visible = this.previewActive;
    traveler.position.set(startP.x, 2.8, startP.z);
    this.routeTravelerMarker = traveler;
    this.routeGroup.add(traveler);
  }

  /** Samples exact position & forward tangent at distance fraction t (0..1) along the real polyline */
  private sampleExactRoute(t: number, outPos: THREE.Vector3, outDir: THREE.Vector3) {
    const clamped = Math.max(0, Math.min(1, t));
    const targetDist = clamped * this.routeTotalLen;
    let idx = 0;
    while (idx < this.routeCumLen.length - 2 && this.routeCumLen[idx + 1] < targetDist) {
      idx++;
    }
    const segStart = this.routeCumLen[idx];
    const segLen = Math.max(1e-5, this.routeCumLen[idx + 1] - segStart);
    const frac = Math.max(0, Math.min(1, (targetDist - segStart) / segLen));
    const a = this.routePts[idx];
    const b = this.routePts[idx + 1];
    outPos.lerpVectors(a, b, frac);
    outDir.subVectors(b, a);
    if (outDir.lengthSq() < 1e-6) outDir.set(0, 0, -1);
    outDir.normalize();
  }

  private emitPreviewState(force = false) {
    if (!this.callbacks.onRoutePreviewStateChange) return;
    const now = performance.now();
    if (!force && now - this.lastPreviewEmitTs < 100) return;
    this.lastPreviewEmitTs = now;
    let stepIdx = 0;
    for (let i = 0; i < this.routeStepDistFrac.length; i++) {
      if (this.previewProgress >= this.routeStepDistFrac[i]) stepIdx = i;
    }
    this.callbacks.onRoutePreviewStateChange({
      active: this.previewActive,
      playing: this.previewPlaying,
      progress: this.previewProgress,
      speed: this.previewSpeed,
      cameraHeight: this.previewCameraHeight,
      stepIndex: stepIdx,
      distanceTraveledMeters: Math.round(this.previewProgress * this.routeTotalMetersReal),
    });
  }

  // ===== 3D ROUTE PREVIEW PUBLIC CONTROLS =====
  startRoutePreview(height: PreviewCameraHeight = this.previewCameraHeight) {
    if (this.routePts.length < 2) return;
    this.stopFlyover();
    this.previewActive = true;
    this.previewPlaying = true;
    this.previewProgress = 0;
    this.previewCameraHeight = height;
    this.previewUserOrbiting = false;
    this.transitioning = false;
    if (this.routeTravelerMarker) this.routeTravelerMarker.visible = true;
    this.applyPreviewCameraAt(0, 1, true);
    this.emitPreviewState(true);
  }

  pauseRoutePreview() {
    this.previewPlaying = false;
    this.emitPreviewState(true);
  }

  resumeRoutePreview() {
    if (!this.previewActive) {
      this.startRoutePreview(this.previewCameraHeight);
      return;
    }
    if (this.previewProgress >= 0.995) this.previewProgress = 0;
    this.previewPlaying = true;
    this.previewUserOrbiting = false;
    this.emitPreviewState(true);
  }

  restartRoutePreview() {
    if (this.routePts.length < 2) return;
    this.previewActive = true;
    this.previewPlaying = true;
    this.previewProgress = 0;
    this.previewUserOrbiting = false;
    if (this.routeTravelerMarker) this.routeTravelerMarker.visible = true;
    this.applyPreviewCameraAt(0, 1, true);
    this.emitPreviewState(true);
  }

  stopRoutePreview() {
    this.previewActive = false;
    this.previewPlaying = false;
    this.previewUserOrbiting = false;
    if (this.routeTravelerMarker) this.routeTravelerMarker.visible = false;
    this.emitPreviewState(true);
  }

  setRoutePreviewSpeed(speed: number) {
    this.previewSpeed = Math.max(0.25, Math.min(6, speed));
    this.emitPreviewState(true);
  }

  setRoutePreviewCameraHeight(h: PreviewCameraHeight) {
    this.previewCameraHeight = h;
    this.previewUserOrbiting = false;
    if (this.previewActive) this.applyPreviewCameraAt(this.previewProgress, 1, false);
    this.emitPreviewState(true);
  }

  seekRoutePreview(progress: number) {
    if (this.routePts.length < 2) return;
    this.previewActive = true;
    this.previewProgress = Math.max(0, Math.min(1, progress));
    this.previewUserOrbiting = false;
    if (this.routeTravelerMarker) this.routeTravelerMarker.visible = true;
    this.applyPreviewCameraAt(this.previewProgress, 1, true);
    this.emitPreviewState(true);
  }

  jumpRoutePreviewSection(delta: number) {
    if (this.routePts.length < 2 || this.routeStepDistFrac.length < 2) return;
    let cur = 0;
    for (let i = 0; i < this.routeStepDistFrac.length; i++) {
      if (this.previewProgress + 0.005 >= this.routeStepDistFrac[i]) cur = i;
    }
    const next = Math.max(0, Math.min(this.routeStepDistFrac.length - 1, cur + delta));
    this.seekRoutePreview(this.routeStepDistFrac[next]);
  }

  private applyPreviewCameraAt(t: number, dt: number, snap = false) {
    if (this.routePts.length < 2) return;
    this.sampleExactRoute(t, _vec3, _vec3b);
    if (this.routeTravelerMarker) {
      this.routeTravelerMarker.position.set(_vec3.x, 2.8, _vec3.z);
    }
    if (this.previewUserOrbiting) return;

    const backDist =
      this.previewCameraHeight === 'street' ? 14 : this.previewCameraHeight === 'chase' ? 48 : 115;
    const camY =
      this.previewCameraHeight === 'street' ? 7.2 : this.previewCameraHeight === 'chase' ? 32 : 125;
    const lookAhead = this.previewCameraHeight === 'street' ? 36 : 28;
    const targetFov = this.previewCameraHeight === 'street' ? 60 : 44;

    _vec3c.set(_vec3.x - _vec3b.x * backDist, camY, _vec3.z - _vec3b.z * backDist);
    const lookX = _vec3.x + _vec3b.x * lookAhead;
    const lookY = this.previewCameraHeight === 'street' ? 5.2 : 3.5;
    const lookZ = _vec3.z + _vec3b.z * lookAhead;

    if (snap) {
      this.camera.position.copy(_vec3c);
      this.controls.target.set(lookX, lookY, lookZ);
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
      this.controls.update();
    } else {
      const a = 1 - Math.exp(-3.4 * dt);
      this.camera.position.lerp(_vec3c, a);
      this.controls.target.lerp(_vec3.set(lookX, lookY, lookZ), a);
      if (Math.abs(this.camera.fov - targetFov) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4, dt);
        this.camera.updateProjectionMatrix();
      }
    }
  }

  /** Jump Campus Street View straight onto a specific real road/pathway by ID */
  enterStreetViewForPath(pathId: string) {
    const seg = this.lastPaths.find((p) => p.id === pathId);
    if (!seg || seg.coords.length < 2) return;
    this.stopRoutePreview();
    this.stopFlyover();
    this.streetPathPts = seg.coords.map(([lat, lng]) => {
      const p = latLonToLocal(lat, lng, CAMPUS_ORIGIN);
      return new THREE.Vector3(p.x, 0, p.z);
    });
    this.mode = 'street';
    this.streetIdx = 0;
    this.syncPaths(this.lastPaths, pathId);
    this.moveToStreetStep(0, true);
  }

  fitRouteOverview(route: CampusRoute) {
    if (!route || route.points.length < 2) return;
    this.stopFlyover();
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of route.points) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    }
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const span = Math.max(120, Math.hypot(maxX - minX, maxZ - minZ));
    this.desiredTarget.set(cx, 0, cz);
    this.desiredPos.set(cx - span * 0.25, span * 0.95, cz + span * 0.65);
    this.desiredFov = 40;
    this.transitioning = true;
  }

  syncGpsUser(pos: {lat: number; lng: number; accuracy: number} | null) {
    this.clearGroup(this.gpsGroup);
    if (!pos) return;
    const p = latLonToLocal(pos.lat, pos.lng, CAMPUS_ORIGIN);
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(2.8, 16, 16),
      new THREE.MeshBasicMaterial({color: 0x38bdf8}),
    );
    dot.position.set(p.x, 2.8, p.z);
    const acc = new THREE.Mesh(
      new THREE.CircleGeometry(Math.min(Math.max(pos.accuracy, 4), 45), 32),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
      }),
    );
    acc.rotation.x = -Math.PI / 2;
    acc.position.set(p.x, 0.4, p.z);
    this.gpsGroup.add(dot, acc);
  }

  setExplorationMode(mode: CampusExplorationMode, animate = true) {
    this.mode = mode;
    if (mode !== 'flyover' && this.flyoverActive) {
      this.flyoverActive = false;
      this.flyoverPaused = false;
      this.callbacks.onFlyoverStateChange?.({active: false, paused: false, label: ''});
    }
    if (this.previewActive && mode !== 'free') {
      this.stopRoutePreview();
    }

    if (mode === 'aerial') {
      // Google Maps top-down view framing the entire 75.4-acre NIU campus
      this.desiredFov = 34;
      this.desiredTarget.set(8, 0, 120);
      this.desiredPos.set(8, 820, 138);
    } else if (mode === 'isometric') {
      this.desiredFov = 23;
      this.desiredTarget.set(8, 0, 125);
      this.desiredPos.set(-410, 520, 640);
    } else if (mode === 'landscape') {
      this.desiredFov = 42;
      this.desiredTarget.set(-10, 0, 105);
      this.desiredPos.set(275, 250, -230);
    } else if (mode === 'building') {
      const fp = VIRTUAL_FOOTPRINT_BUILDINGS[0];
      this.desiredFov = 40;
      this.desiredTarget.set(fp.x, 12, fp.z);
      this.desiredPos.set(fp.x + 120, 82, fp.z + 135);
    } else if (mode === 'street') {
      this.streetIdx = 0;
      this.moveToStreetStep(0, animate);
      return;
    } else if (mode === 'flyover') {
      this.startFlyover();
      return;
    } else {
      // Default CAMPUS EXPLORE: gorgeous Google Maps-style angled top-down 3D overview
      this.desiredFov = 38;
      this.desiredTarget.set(8, 0, 125);
      this.desiredPos.set(-45, 455, 445);
    }

    if (animate) {
      this.transitioning = true;
    } else {
      this.camera.fov = this.desiredFov;
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(this.desiredPos);
      this.controls.target.copy(this.desiredTarget);
      this.controls.update();
    }
  }

  private moveToStreetStep(idx: number, animate = true) {
    if (this.streetPathPts.length < 2) return;
    const clamped =
      ((idx % this.streetPathPts.length) + this.streetPathPts.length) % this.streetPathPts.length;
    this.streetIdx = clamped;
    const cur = this.streetPathPts[clamped];
    const nxt = this.streetPathPts[(clamped + 1) % this.streetPathPts.length];
    _vec3.subVectors(nxt, cur).normalize();
    if (_vec3.lengthSq() < 0.01) _vec3.set(0, 0, -1);
    this.desiredFov = 60;
    // Pedestrian eye-level perspective looking down the real campus pathway
    this.desiredPos.set(cur.x - _vec3.x * 12, 6.2, cur.z - _vec3.z * 12);
    this.desiredTarget.set(cur.x + _vec3.x * 38, 4.4, cur.z + _vec3.z * 38);
    if (animate) this.transitioning = true;
    else {
      this.camera.fov = this.desiredFov;
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(this.desiredPos);
      this.controls.target.copy(this.desiredTarget);
      this.controls.update();
    }
    this.callbacks.onStreetStepChange?.(clamped + 1, this.streetPathPts.length);
  }

  stepStreet(delta: number) {
    this.moveToStreetStep(this.streetIdx + delta, true);
  }

  startFlyover() {
    if (this.flyoverWaypoints.length === 0) return;
    this.stopRoutePreview();
    this.mode = 'flyover';
    this.flyoverActive = true;
    this.flyoverPaused = false;
    this.flyoverIdx = 0;
    this.flyoverElapsed = 0;
    this.transitioning = false;
    this.callbacks.onFlyoverStateChange?.({
      active: true,
      paused: false,
      label: this.flyoverWaypoints[0].label,
    });
  }

  toggleFlyoverPause() {
    if (!this.flyoverActive) return;
    this.flyoverPaused = !this.flyoverPaused;
    this.callbacks.onFlyoverStateChange?.({
      active: true,
      paused: this.flyoverPaused,
      label: this.flyoverWaypoints[this.flyoverIdx]?.label || '',
    });
  }

  stopFlyover() {
    this.flyoverActive = false;
    this.flyoverPaused = false;
    this.callbacks.onFlyoverStateChange?.({active: false, paused: false, label: ''});
  }

  focusLatLng(lat: number, lng: number, dist = 185) {
    const p = latLonToLocal(lat, lng, CAMPUS_ORIGIN);
    this.stopFlyover();
    this.previewUserOrbiting = true;
    this.desiredTarget.set(p.x, 8, p.z);
    this.desiredPos.set(
      p.x - dist * 0.42,
      this.mode === 'isometric' ? dist * 1.1 : dist * 0.78,
      p.z + dist * 0.75,
    );
    this.transitioning = true;
  }

  rotateBy(deg: number) {
    this.stopFlyover();
    this.previewUserOrbiting = true;
    _vec3.copy(this.camera.position).sub(this.controls.target);
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const nx = _vec3.x * cos - _vec3.z * sin;
    const nz = _vec3.x * sin + _vec3.z * cos;
    _vec3.x = nx;
    _vec3.z = nz;
    this.camera.position.copy(this.controls.target).add(_vec3);
    this.controls.update();
  }

  zoomFactor(dir: 'in' | 'out') {
    this.stopFlyover();
    this.previewUserOrbiting = true;
    _vec3.copy(this.camera.position).sub(this.controls.target);
    _vec3.multiplyScalar(dir === 'in' ? 0.76 : 1.28);
    if (_vec3.length() < 12) _vec3.setLength(12);
    if (_vec3.length() > 1600) _vec3.setLength(1600);
    this.camera.position.copy(this.controls.target).add(_vec3);
    this.controls.update();
  }

  private emitProjectedLabels(now: number) {
    if (!this.callbacks.onProjectedLabels) return;
    if (now - this.lastLabelEmitTs < 85) return;
    this.lastLabelEmitTs = now;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w < 10 || h < 10) return;

    const camDist = this.camera.position.distanceTo(this.controls.target);
    const placedBoxes: Array<{x1: number; y1: number; x2: number; y2: number}> = [];
    const out: ProjectedBuildingLabel[] = [];

    // 1. Always project all 5 real NIU Campus Gates prominently on the 3D Twin
    for (const g of this.gateLabelAnchors) {
      _vec3b.copy(g.pos).project(this.camera);
      if (_vec3b.z > 1 || _vec3b.z < -1) continue;
      const sx = (_vec3b.x * 0.5 + 0.5) * w;
      let sy = (-_vec3b.y * 0.5 + 0.5) * h;
      if (sx < -40 || sx > w + 40 || sy < -20 || sy > h + 20) continue;

      const halfW = 36;
      const halfH = 11;
      // Nudge vertically if overlapping an adjacent gate chip (Gate 1/2 & Gate 3/4 sit close on west wall)
      let guard = 0;
      while (
        guard < 4 &&
        placedBoxes.some(
          (b) => !(sx + halfW < b.x1 || sx - halfW > b.x2 || sy + halfH < b.y1 || sy - halfH > b.y2),
        )
      ) {
        sy -= 22;
        guard++;
      }

      placedBoxes.push({x1: sx - halfW, y1: sy - halfH, x2: sx + halfW, y2: sy + halfH});
      out.push({
        id: g.id,
        text: g.text,
        x: Math.round(sx),
        y: Math.round(sy),
        isDest: false,
        isSelected: false,
        isVerified: true,
        isGate: true,
        gateIndex: g.gateIndex,
      });
    }

    // 2. Project building labels (hide "+ Name" prompts once building names are finalized/locked)
    if (this.layers.buildingLabels && this.layers.buildings) {
      const sorted = [...this.labelAnchors].sort((a, b) => {
        const score = (x: typeof a) =>
          (x.isDest ? 100 : 0) + (x.isSelected ? 80 : 0) + (x.isVerified ? 40 : 0) + (x.isUnnamed ? 0 : 25);
        return score(b) - score(a);
      });

      for (const a of sorted) {
        const isUnnamed = Boolean(a.isUnnamed) || a.text === '+ Name';
        if (isUnnamed && this.namesLocked && !a.isSelected && !a.isDest) {
          continue;
        }
        if (isUnnamed && !this.showUnidentifiedLabels && camDist > 1250 && !a.isSelected && !a.isDest) {
          continue;
        }

        _vec3b.copy(a.pos).project(this.camera);
        if (_vec3b.z > 1 || _vec3b.z < -1) continue;
        const sx = (_vec3b.x * 0.5 + 0.5) * w;
        const sy = (-_vec3b.y * 0.5 + 0.5) * h;
        if (sx < -40 || sx > w + 40 || sy < -20 || sy > h + 20) continue;

        const halfW = Math.max(28, a.text.length * 3.6 + 10);
        const halfH = 12;
        const box = {x1: sx - halfW, y1: sy - halfH, x2: sx + halfW, y2: sy + halfH};
        const overlaps = placedBoxes.some(
          (b) => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2),
        );
        if (overlaps && !a.isDest && !a.isSelected && !isUnnamed) continue;

        placedBoxes.push(box);
        out.push({
          id: a.id,
          osmId: a.osmId ?? null,
          text: a.text,
          x: Math.round(sx),
          y: Math.round(sy),
          isDest: a.isDest,
          isSelected: a.isSelected,
          isVerified: a.isVerified,
          isUnnamed,
        });
      }
    }

    this.callbacks.onProjectedLabels(out);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.destroyed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.rafId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.rafId = window.setTimeout(cb, 80);
        }
      };
      this.rafId = window.setTimeout(poll, 5);
    } else {
      this.rafId = window.setTimeout(cb, 80);
    }
  }

  private animate = () => {
    if (this.destroyed) return;
    const now = performance.now();
    const dt = Math.min((now - this.lastTs) / 1000, 0.08);
    this.lastTs = now;

    if (this.previewActive && this.previewPlaying && this.routePts.length >= 2 && this.routeTotalLen > 1) {
      const metersPerSec = 26 * this.previewSpeed;
      this.previewProgress += (metersPerSec * dt) / Math.max(this.routeTotalLen, 10);
      if (this.previewProgress >= 1) {
        this.previewProgress = 1;
        this.previewPlaying = false;
        this.applyPreviewCameraAt(1, dt, false);
        this.emitPreviewState(true);
      } else {
        this.applyPreviewCameraAt(this.previewProgress, dt, false);
        this.emitPreviewState(false);
      }
    } else if (this.flyoverActive && !this.flyoverPaused && this.flyoverWaypoints.length > 0) {
      const wp = this.flyoverWaypoints[this.flyoverIdx];
      this.flyoverElapsed += dt;
      this.camera.position.lerp(wp.pos, 1 - Math.exp(-1.5 * dt));
      this.controls.target.lerp(wp.target, 1 - Math.exp(-1.7 * dt));
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 40, 3, dt);
      this.camera.updateProjectionMatrix();
      if (this.flyoverElapsed >= wp.durationSec) {
        this.flyoverElapsed = 0;
        this.flyoverIdx = (this.flyoverIdx + 1) % this.flyoverWaypoints.length;
        this.callbacks.onFlyoverStateChange?.({
          active: true,
          paused: false,
          label: this.flyoverWaypoints[this.flyoverIdx].label,
        });
      }
    } else if (this.transitioning) {
      const alpha = 1 - Math.exp(-5 * dt);
      this.camera.position.lerp(this.desiredPos, alpha);
      this.controls.target.lerp(this.desiredTarget, alpha);
      if (Math.abs(this.camera.fov - this.desiredFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.desiredFov, 5, dt);
        this.camera.updateProjectionMatrix();
      }
      if (this.camera.position.distanceTo(this.desiredPos) < 1.2) {
        this.transitioning = false;
      }
    }

    // Move white directional chevron arrows along exact route polyline segments
    if (this.routeArrows.length > 0 && this.routePts.length >= 2 && this.routeTotalLen > 0) {
      for (const a of this.routeArrows) {
        a.t = (a.t + dt * 0.12) % 1;
        this.sampleExactRoute(a.t, _vec3, _vec3b);
        a.mesh.position.set(_vec3.x, 1.8, _vec3.z);
        a.mesh.lookAt(_vec3.x + _vec3b.x * 4, 1.8, _vec3.z + _vec3b.z * 4);
      }
    }

    // Subtle living pulse on all 5 real NIU gate beacon orbs & ground rings
    this.animElapsed += dt;
    for (let i = 0; i < this.gateOrbs.length; i++) {
      const orb = this.gateOrbs[i];
      orb.rotation.y += dt * 1.4;
      orb.position.y = 23.0 + Math.sin(this.animElapsed * 2.4 + i * 0.9) * 0.9;
    }
    for (let i = 0; i < this.gateRings.length; i++) {
      const s = 1 + Math.sin(this.animElapsed * 2.2 + i * 0.8) * 0.11;
      this.gateRings[i].scale.set(s, s, 1);
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.emitProjectedLabels(now);

    if (this.isSoftwareGl) this.afterDraw(this.animate);
    else this.rafId = requestAnimationFrame(this.animate);
  };

  dispose() {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.rafId);
    this.resizeObs?.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownHandler);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUpHandler);
    this.facadeTexGlass.dispose();
    this.facadeTexAcademic.dispose();
    this.facadeTexHospital.dispose();
    this.turfTex.dispose();
    this.groundTex.dispose();
    this.shadowTex.dispose();
    this.envTex.dispose();
    this.skyDome.geometry.dispose();
    (this.skyDome.material as THREE.Material).dispose();
    this.skyStars.geometry.dispose();
    (this.skyStars.material as THREE.Material).dispose();
    this.clearGroup(this.streetFurnitureGroup);
    this.clearGroup(this.surroundingContextGroup);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
