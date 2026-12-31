import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import type {
  BaseMapMode,
  CameraPreset,
  CampusBuilding,
  CampusCategory,
  CampusMapOverlayConfig,
  CampusRoute,
  GraphicsQuality,
  InteriorMode,
  LightingMode,
} from './campusTypes';
import {CAMPUS_GATES, CAMPUS_ORIGIN, FLOOR_HEIGHT} from './campusData';
import {latLonToLocal} from './geoProjection';
import {
  buildBuildingAssembly,
  buildCalibratedOverlayMesh,
  buildCampusGround,
  buildTiledBaseMapMesh,
  type BuildingMeshBundle,
} from './campusGeometry';

export interface ProjectedLabel {
  id: string;
  text: string;
  subtext?: string;
  x: number;
  y: number;
  kind: 'building' | 'selected' | 'qr_here' | 'verified';
  visible: boolean;
}

export interface CampusEngineCallbacks {
  onSelectBuilding: (buildingId: string) => void;
  onSelectRoom: (buildingId: string, floorIndex: number, roomId: string) => void;
  onLabelsUpdate: (labels: ProjectedLabel[]) => void;
  onBaseMapStatus?: (status: {mode: BaseMapMode; loaded: boolean; error?: string}) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

const _projVec = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class CampusEngine {
  private container: HTMLElement;
  private callbacks: CampusEngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private groundBundle: ReturnType<typeof buildCampusGround>;
  private bundles = new Map<string, BuildingMeshBundle>();
  private routeGroup = new THREE.Group();
  private qrBeaconGroup = new THREE.Group();
  private destBeaconGroup = new THREE.Group();
  private baseMapMesh: THREE.Mesh | null = null;
  private baseMapCache = new Map<'satellite' | 'osm', THREE.Mesh>();
  private overlayMesh: THREE.Mesh | null = null;
  private baseMapMode: BaseMapMode = 'satellite';

  private buildings: CampusBuilding[] = [];
  private selectedBuildingId: string | null = null;
  private enteredBuildingId: string | null = null;
  private selectedRoomId: string | null = null;
  private isolatedFloorIndex: number | null = null;
  private hiddenFloorIds = new Set<string>();
  private activeCategory: CampusCategory | null = null;
  private activeRoute: CampusRoute | null = null;
  private qrMarkerPos: {buildingId: string; x: number; y: number; z: number; label: string} | null =
    null;
  private interiorMode: InteriorMode = 'orbit';
  private explodeFactor = 0;
  private currentExplode = 0;
  private quality: GraphicsQuality = 'medium';
  private massingOpacity = 0.86;

  // Camera scaled to real ~1.0 km x 0.55 km NIU campus bounds, centered on the main building cluster
  private transitioning = false;
  private desiredCamPos = new THREE.Vector3(-40, 440, 560);
  private desiredTarget = new THREE.Vector3(10, 0, 140);

  private walkKeys = new Set<string>();
  private walkPad = {x: 0, y: 0};

  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private lastTickTime = performance.now();
  private destroyed = false;
  private lastLabelEmit = 0;

  private downX = 0;
  private downY = 0;

  constructor(
    container: HTMLElement,
    buildings: CampusBuilding[],
    callbacks: CampusEngineCallbacks,
    initialLighting: LightingMode = 'obsidian',
    initialQuality: GraphicsQuality = 'medium',
    initialBaseMap: BaseMapMode = 'satellite',
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.buildings = buildings;
    this.quality = initialQuality;
    this.baseMapMode = initialBaseMap;
    this.isSoftwareGl = detectSoftwareGl();

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      44,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      1,
      3600,
    );
    this.camera.position.copy(this.desiredCamPos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && initialQuality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.applyPixelRatio();
    this.renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && initialQuality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // Procedural RoomEnvironment for crisp metallic/matte response
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Lighting rig sized for the real ~1 km campus extent
    this.hemiLight = new THREE.HemisphereLight(0xa7c7f0, 0x1a2030, 0.85);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1dc, 1.85);
    this.keyLight.position.set(280, 420, 260);
    this.keyLight.castShadow = !this.isSoftwareGl && initialQuality !== 'low';
    this.keyLight.shadow.mapSize.set(
      initialQuality === 'high' ? 2048 : 1024,
      initialQuality === 'high' ? 2048 : 1024,
    );
    const d = 520;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 40;
    this.keyLight.shadow.camera.far = 1400;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x32d9ff, 0.55);
    this.rimLight.position.set(-340, 220, -340);
    this.scene.add(this.rimLight);

    // Real georeferenced ground plane, boundary, roads, gates
    this.groundBundle = buildCampusGround();
    this.scene.add(this.groundBundle.group);

    this.syncBuildings(buildings);

    this.scene.add(this.routeGroup);
    this.scene.add(this.qrBeaconGroup);
    this.scene.add(this.destBeaconGroup);
    this.buildStaticBeacons();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 18;
    this.controls.maxDistance = 1500;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.04;
    this.controls.target.copy(this.desiredTarget);
    this.controls.addEventListener('change', () => this.requestRender());
    this.controls.addEventListener('start', () => {
      this.transitioning = false;
    });

    this.raycaster.layers.set(1);

    this.applyLighting(initialLighting);
    this.bindEvents();
    void this.setBaseMapMode(initialBaseMap);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.requestRender();
  }

  private buildStaticBeacons() {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.5, 6.2, 32),
      new THREE.MeshBasicMaterial({color: 0x32d9ff, side: THREE.DoubleSide, transparent: true, opacity: 0.92}),
    );
    ring.rotation.x = -Math.PI / 2;
    const pin = new THREE.Mesh(
      new THREE.OctahedronGeometry(2.8, 0),
      new THREE.MeshStandardMaterial({color: 0x32d9ff, emissive: 0x32d9ff, emissiveIntensity: 0.7}),
    );
    pin.position.y = 8;
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.35, 7.2, 8),
      new THREE.MeshBasicMaterial({color: 0x32d9ff}),
    );
    stem.position.y = 3.6;
    this.qrBeaconGroup.add(ring, pin, stem);
    this.qrBeaconGroup.visible = false;

    const dRing = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 5.8, 32),
      new THREE.MeshBasicMaterial({color: 0xff174f, side: THREE.DoubleSide, transparent: true, opacity: 0.95}),
    );
    dRing.rotation.x = -Math.PI / 2;
    const dCone = new THREE.Mesh(
      new THREE.ConeGeometry(3.0, 7.5, 4),
      new THREE.MeshStandardMaterial({color: 0xff174f, emissive: 0xff174f, emissiveIntensity: 0.75}),
    );
    dCone.rotation.x = Math.PI;
    dCone.position.y = 10;
    this.destBeaconGroup.add(dRing, dCone);
    this.destBeaconGroup.visible = false;
  }

  public async setBaseMapMode(mode: BaseMapMode) {
    this.baseMapMode = mode;
    if (this.baseMapMesh) {
      this.scene.remove(this.baseMapMesh);
      this.baseMapMesh = null;
    }

    if (mode === 'obsidian') {
      this.groundBundle.gridHelper.visible = true;
      this.groundBundle.basePlaneMat.color.set(0x0b0f17);
      this.callbacks.onBaseMapStatus?.({mode, loaded: true});
      this.requestRender();
      return;
    }

    let cached = this.baseMapCache.get(mode);
    if (!cached) {
      const built = await buildTiledBaseMapMesh(mode);
      if (this.destroyed) return;
      if (!built) {
        this.groundBundle.gridHelper.visible = true;
        this.callbacks.onBaseMapStatus?.({
          mode,
          loaded: false,
          error: 'Could not reach live map tile server (offline or blocked). Showing verified OSM vector grid.',
        });
        this.requestRender();
        return;
      }
      cached = built;
      this.baseMapCache.set(mode, built);
    }

    if (this.baseMapMode !== mode) return;
    this.baseMapMesh = cached;
    this.groundBundle.gridHelper.visible = false;
    this.scene.add(this.baseMapMesh);
    this.callbacks.onBaseMapStatus?.({mode, loaded: true});
    this.requestRender();
  }

  public setMassingOpacity(opacity: number) {
    this.massingOpacity = Math.max(0.15, Math.min(1, opacity));
    this.bundles.forEach((b) => {
      if (b.building.isPitch) return;
      b.massingMat.transparent = this.massingOpacity < 0.99;
      b.massingMat.opacity = this.massingOpacity;
      b.roofMat.transparent = this.massingOpacity < 0.99;
      b.roofMat.opacity = this.massingOpacity;
    });
    this.requestRender();
  }

  public setMapOverlay(overlay: CampusMapOverlayConfig | null) {
    if (this.overlayMesh) {
      this.scene.remove(this.overlayMesh);
      this.overlayMesh.geometry.dispose();
      (this.overlayMesh.material as THREE.Material).dispose();
      this.overlayMesh = null;
    }
    if (!overlay) {
      this.requestRender();
      return;
    }
    const built = buildCalibratedOverlayMesh(overlay);
    if (built) {
      this.overlayMesh = built;
      this.scene.add(built);
    }
    this.requestRender();
  }

  private applyPixelRatio() {
    const cap = this.isSoftwareGl ? 1 : this.quality === 'low' ? 1 : this.quality === 'medium' ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  }

  private bindEvents() {
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.handlePointerDown);
    el.addEventListener('pointerup', this.handlePointerUp);
    el.addEventListener('webglcontextlost', this.handleContextLost);
    el.addEventListener('webglcontextrestored', this.handleContextRestored);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost?.();
  };

  private handleContextRestored = () => {
    this.callbacks.onContextRestored?.();
    this.requestRender();
  };

  private handleResize = () => {
    if (this.destroyed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.requestRender();
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.downX = e.clientX;
    this.downY = e.clientY;
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (Math.hypot(e.clientX - this.downX, e.clientY - this.downY) > 6) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    if (this.enteredBuildingId) {
      const bundle = this.bundles.get(this.enteredBuildingId);
      if (bundle) {
        const candidates: THREE.Object3D[] = [];
        for (const f of bundle.floors) {
          if (!f.group.visible) continue;
          f.roomMeshes.forEach((m) => candidates.push(m));
        }
        const roomHits = this.raycaster.intersectObjects(candidates, false);
        if (roomHits.length > 0) {
          const d = roomHits[0].object.userData;
          if (d?.type === 'room') {
            this.callbacks.onSelectRoom(d.buildingId, d.floorIndex, d.roomId);
            return;
          }
        }
      }
      return;
    }

    const proxies: THREE.Object3D[] = [];
    this.bundles.forEach((b) => proxies.push(b.proxyMesh));
    const hits = this.raycaster.intersectObjects(proxies, false);
    if (hits.length > 0) {
      const bId = hits[0].object.userData?.buildingId;
      if (typeof bId === 'string') {
        this.callbacks.onSelectBuilding(bId);
      }
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (this.interiorMode !== 'walk') return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      this.walkKeys.add(e.code);
      this.requestRender();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.walkKeys.delete(e.code);
  };

  public setWalkPad(x: number, y: number) {
    this.walkPad.x = x;
    this.walkPad.y = y;
    if (x !== 0 || y !== 0) this.requestRender();
  }

  public syncBuildings(buildings: CampusBuilding[]) {
    this.buildings = buildings;
    for (const [id, bundle] of this.bundles) {
      const match = buildings.find((b) => b.id === id && b.isPlacedOnMap);
      if (!match) {
        this.scene.remove(bundle.root);
        this.bundles.delete(id);
      }
    }
    const castShadow = !this.isSoftwareGl && this.quality !== 'low';
    for (const b of buildings) {
      if (!b.isPlacedOnMap || b.latitude === null || b.longitude === null) continue;
      const existing = this.bundles.get(b.id);
      if (existing) {
        this.scene.remove(existing.root);
      }
      const bundle = buildBuildingAssembly(b, castShadow);
      if (!b.isPitch) {
        bundle.massingMat.transparent = this.massingOpacity < 0.99;
        bundle.massingMat.opacity = this.massingOpacity;
        bundle.roofMat.transparent = this.massingOpacity < 0.99;
        bundle.roofMat.opacity = this.massingOpacity;
      }
      this.bundles.set(b.id, bundle);
      this.scene.add(bundle.root);
    }
    this.refreshVisualStates();
    this.requestRender();
  }

  public async attachCustomGlb(buildingId: string, buffer: ArrayBuffer): Promise<boolean> {
    const bundle = this.bundles.get(buildingId);
    if (!bundle) return false;
    return new Promise((resolve) => {
      const loader = new GLTFLoader();
      loader.parse(
        buffer,
        '',
        (gltf) => {
          if (bundle.customGlbGroup) bundle.root.remove(bundle.customGlbGroup);
          const model = gltf.scene;
          const box = new THREE.Box3().setFromObject(model);
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const maxFoot = Math.max(size.x, size.z, 0.001);
          const targetFoot = Math.max(bundle.building.width, bundle.building.depth, 10) * 0.95;
          const scale = targetFoot / maxFoot;
          model.scale.setScalar(scale);
          model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
          const wrap = new THREE.Group();
          wrap.add(model);
          bundle.customGlbGroup = wrap;
          bundle.exteriorGroup.visible = false;
          bundle.root.add(wrap);
          this.requestRender();
          resolve(true);
        },
        () => resolve(false),
      );
    });
  }

  public applyLighting(mode: LightingMode) {
    if (mode === 'day') {
      this.scene.background = new THREE.Color(0xc4d8ec);
      this.scene.fog = new THREE.FogExp2(0xc4d8ec, 0.00045);
      this.keyLight.color.set(0xfff4df);
      this.keyLight.intensity = 2.0;
      this.hemiLight.intensity = 1.05;
      this.rimLight.intensity = 0.35;
      if (this.baseMapMode === 'obsidian') this.groundBundle.basePlaneMat.color.set(0xdde4ec);
    } else if (mode === 'evening') {
      this.scene.background = new THREE.Color(0x231b30);
      this.scene.fog = new THREE.FogExp2(0x231b30, 0.00055);
      this.keyLight.color.set(0xff9b54);
      this.keyLight.intensity = 1.7;
      this.hemiLight.intensity = 0.72;
      this.rimLight.intensity = 0.55;
      if (this.baseMapMode === 'obsidian') this.groundBundle.basePlaneMat.color.set(0x1b1526);
    } else if (mode === 'night') {
      this.scene.background = new THREE.Color(0x060912);
      this.scene.fog = new THREE.FogExp2(0x060912, 0.0006);
      this.keyLight.color.set(0x9cb8ff);
      this.keyLight.intensity = 1.0;
      this.hemiLight.intensity = 0.58;
      this.rimLight.intensity = 0.45;
      if (this.baseMapMode === 'obsidian') this.groundBundle.basePlaneMat.color.set(0x090c14);
    } else {
      this.scene.background = new THREE.Color(0x050609);
      this.scene.fog = new THREE.FogExp2(0x050609, 0.00038);
      this.keyLight.color.set(0xe8eef6);
      this.keyLight.intensity = 1.65;
      this.hemiLight.intensity = 0.8;
      this.rimLight.intensity = 0.65;
      if (this.baseMapMode === 'obsidian') this.groundBundle.basePlaneMat.color.set(0x0b0f17);
    }
    this.requestRender();
  }

  public setQuality(q: GraphicsQuality) {
    this.quality = q;
    this.applyPixelRatio();
    const enableShadows = !this.isSoftwareGl && q !== 'low';
    this.renderer.shadowMap.enabled = enableShadows;
    this.keyLight.castShadow = enableShadows;
    this.keyLight.shadow.mapSize.set(q === 'high' ? 2048 : 1024, q === 'high' ? 2048 : 1024);
    this.keyLight.shadow.map?.dispose();
    this.keyLight.shadow.map = null;
    this.requestRender();
  }

  public setState(state: {
    selectedBuildingId: string | null;
    enteredBuildingId: string | null;
    selectedRoomId: string | null;
    isolatedFloorIndex: number | null;
    hiddenFloorIds: string[];
    activeCategory: CampusCategory | null;
    explodeFactor: number;
    interiorMode: InteriorMode;
    route: CampusRoute | null;
    qrLocation: {buildingId: string; x: number; y: number; z: number; label: string} | null;
  }) {
    const prevEntered = this.enteredBuildingId;
    const prevRoute = this.activeRoute;
    this.selectedBuildingId = state.selectedBuildingId;
    this.enteredBuildingId = state.enteredBuildingId;
    this.selectedRoomId = state.selectedRoomId;
    this.isolatedFloorIndex = state.isolatedFloorIndex;
    this.hiddenFloorIds = new Set(state.hiddenFloorIds);
    this.activeCategory = state.activeCategory;
    this.explodeFactor = state.explodeFactor;
    this.interiorMode = state.interiorMode;
    this.activeRoute = state.route;
    this.qrMarkerPos = state.qrLocation;

    this.refreshVisualStates();

    if (prevRoute !== state.route) {
      this.rebuildRouteMesh(state.route);
    }

    if (this.qrMarkerPos) {
      this.qrBeaconGroup.visible = true;
      this.qrBeaconGroup.position.set(this.qrMarkerPos.x, this.qrMarkerPos.y + 0.15, this.qrMarkerPos.z);
    } else {
      this.qrBeaconGroup.visible = false;
    }

    if (state.route && state.route.points.length > 0) {
      const end = state.route.points[state.route.points.length - 1];
      this.destBeaconGroup.visible = true;
      this.destBeaconGroup.position.set(end.x, end.y + 0.2, end.z);
    } else if (state.selectedBuildingId && !state.enteredBuildingId) {
      const b = this.bundles.get(state.selectedBuildingId);
      if (b) {
        this.destBeaconGroup.visible = true;
        this.destBeaconGroup.position.set(b.building.x, b.heightUsed + 3, b.building.z);
      } else {
        this.destBeaconGroup.visible = false;
      }
    } else {
      this.destBeaconGroup.visible = false;
    }

    if (prevEntered !== state.enteredBuildingId && state.enteredBuildingId) {
      this.focusBuilding(state.enteredBuildingId, true);
    }

    this.requestRender();
  }

  private refreshVisualStates() {
    this.bundles.forEach((bundle, id) => {
      const b = bundle.building;
      const isSelected = id === this.selectedBuildingId;
      const isEntered = id === this.enteredBuildingId;
      const matchesCat = !this.activeCategory || b.categories.includes(this.activeCategory);
      const hasEnteredOther = this.enteredBuildingId !== null && !isEntered;

      if (isEntered && b.floorPlanVerified && b.enterable) {
        bundle.exteriorGroup.visible = false;
        if (bundle.customGlbGroup) bundle.customGlbGroup.visible = false;
        bundle.interiorRoot.visible = true;
      } else {
        bundle.exteriorGroup.visible = !bundle.customGlbGroup;
        if (bundle.customGlbGroup) bundle.customGlbGroup.visible = true;
        bundle.interiorRoot.visible = false;
      }

      if (!b.isPitch) {
        const op = hasEnteredOther ? 0.16 : matchesCat ? this.massingOpacity : 0.28;
        bundle.massingMat.transparent = op < 0.99;
        bundle.massingMat.opacity = op;
        bundle.roofMat.transparent = op < 0.99;
        bundle.roofMat.opacity = op;
      }

      for (const f of bundle.floors) {
        const hidden = this.hiddenFloorIds.has(f.floor.id);
        const isolatedOut =
          this.isolatedFloorIndex !== null && f.floor.levelIndex !== this.isolatedFloorIndex;
        f.group.visible = !hidden && !isolatedOut;

        f.roomMeshes.forEach((mesh, rId) => {
          const mat = mesh.material as THREE.MeshStandardMaterial;
          const baseColor = mesh.userData.baseColor as number;
          if (rId === this.selectedRoomId) {
            mat.color.setHex(0xff174f);
            mat.emissive.setHex(0xff174f);
            mat.emissiveIntensity = 0.72;
            mat.opacity = 0.95;
          } else {
            mat.color.setHex(baseColor);
            mat.emissive.setHex(baseColor);
            mat.emissiveIntensity = 0.12;
            mat.opacity = 0.65;
          }
        });
      }

      const hiMat = bundle.highlightOutline.material as THREE.LineBasicMaterial;
      hiMat.opacity = isSelected || isEntered ? 1.0 : 0.0;
    });
  }

  private rebuildRouteMesh(route: CampusRoute | null) {
    while (this.routeGroup.children.length > 0) {
      const c = this.routeGroup.children.pop() as THREE.Mesh;
      c.geometry?.dispose();
      (c.material as THREE.Material)?.dispose();
    }
    if (!route || route.points.length < 2) return;

    const pts = route.points.map((p) => {
      const extraY =
        this.enteredBuildingId && p.buildingId === this.enteredBuildingId && typeof p.floorIndex === 'number'
          ? p.floorIndex * this.explodeFactor * 5.2
          : 0;
      return new THREE.Vector3(p.x, p.y + 1.1 + extraY, p.z);
    });

    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.08);
    const tubeGeo = new THREE.TubeGeometry(curve, Math.max(32, pts.length * 8), 1.35, 8, false);
    const tubeMat = new THREE.MeshBasicMaterial({color: 0x32d9ff, transparent: true, opacity: 0.95});
    this.routeGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

    const sleeveGeo = new THREE.TubeGeometry(curve, Math.max(32, pts.length * 8), 2.4, 8, false);
    const sleeveMat = new THREE.MeshBasicMaterial({
      color: 0x32d9ff,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.routeGroup.add(new THREE.Mesh(sleeveGeo, sleeveMat));
  }

  public setCameraPreset(preset: CameraPreset) {
    this.transitioning = true;
    const firstGate = CAMPUS_GATES[0];
    const gatePos = firstGate
      ? latLonToLocal(firstGate.lat, firstGate.lon, CAMPUS_ORIGIN)
      : {x: -160, z: 160};

    switch (preset) {
      case 'overview':
        this.desiredCamPos.set(-40, 440, 560);
        this.desiredTarget.set(10, 0, 140);
        break;
      case 'isometric':
        this.desiredCamPos.set(420, 390, 460);
        this.desiredTarget.set(0, 0, 150);
        break;
      case 'topdown':
        // Strict north-up nadir view ideal for comparing directly against aerial satellite imagery
        this.desiredCamPos.set(0, 1180, 10);
        this.desiredTarget.set(0, 0, 0);
        break;
      case 'entrance':
        this.desiredCamPos.set(gatePos.x - 180, 95, gatePos.z + 110);
        this.desiredTarget.set(gatePos.x + 80, 8, gatePos.z);
        break;
    }
    this.requestRender();
  }

  public focusBuilding(buildingId: string, interiorView = false) {
    const bundle = this.bundles.get(buildingId);
    if (!bundle) return;
    const b = bundle.building;
    const span = Math.max(b.width, b.depth, 35);
    const dist = interiorView ? span * 1.45 : span * 2.1;
    this.desiredTarget.set(b.x, bundle.heightUsed * 0.4, b.z);
    this.desiredCamPos.set(b.x + dist * 0.45, bundle.heightUsed + dist * 0.72, b.z + dist * 0.9);
    this.transitioning = true;
    this.requestRender();
  }

  public enterWalkMode(buildingId: string, floorIndex = 0) {
    const bundle = this.bundles.get(buildingId);
    if (!bundle) return;
    const b = bundle.building;
    const y = floorIndex * FLOOR_HEIGHT + 2.2;
    this.camera.position.set(b.x, y, b.z + Math.max(6, b.depth * 0.35));
    this.controls.target.set(b.x, y - 0.1, b.z - 8);
    this.transitioning = false;
    this.controls.update();
    this.requestRender();
  }

  public zoomBy(factor: number) {
    const dir = _targetPos.subVectors(this.camera.position, this.controls.target);
    dir.multiplyScalar(factor);
    const len = dir.length();
    if (len < this.controls.minDistance || len > this.controls.maxDistance) return;
    this.camera.position.copy(this.controls.target).add(dir);
    this.transitioning = false;
    this.requestRender();
  }

  private emitProjectedLabels() {
    const now = performance.now();
    if (now - this.lastLabelEmit < 60) return;
    this.lastLabelEmit = now;

    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const labels: ProjectedLabel[] = [];

    if (this.enteredBuildingId) {
      const bundle = this.bundles.get(this.enteredBuildingId);
      if (bundle) {
        const b = bundle.building;
        for (const f of bundle.floors) {
          if (!f.group.visible) continue;
          const fy = f.group.position.y;
          for (const r of f.floor.rooms) {
            _projVec.set(b.x + r.localX, fy + 2.5, b.z + r.localZ);
            _projVec.project(this.camera);
            const vis = _projVec.z < 1 && Math.abs(_projVec.x) < 1 && Math.abs(_projVec.y) < 1;
            labels.push({
              id: r.id,
              text: r.name,
              subtext: f.floor.shortLabel,
              x: ((_projVec.x + 1) / 2) * w,
              y: ((-_projVec.y + 1) / 2) * h,
              kind: r.id === this.selectedRoomId ? 'selected' : 'building',
              visible: vis,
            });
          }
        }
      }
    } else {
      this.bundles.forEach((bundle) => {
        const b = bundle.building;
        _projVec.set(b.x, bundle.heightUsed + 8, b.z);
        _projVec.project(this.camera);
        const vis = _projVec.z < 1 && Math.abs(_projVec.x) < 0.96 && Math.abs(_projVec.y) < 0.92;
        const isSel = b.id === this.selectedBuildingId;
        labels.push({
          id: b.id,
          text: b.shortName,
          subtext: b.footprintAreaM2 ? `${Math.round(b.footprintAreaM2)} m²` : undefined,
          x: ((_projVec.x + 1) / 2) * w,
          y: ((-_projVec.y + 1) / 2) * h,
          kind: isSel ? 'selected' : b.verificationStatus === 'verified_model' ? 'verified' : 'building',
          visible: vis,
        });
      });
    }

    if (this.qrMarkerPos) {
      _projVec.set(this.qrMarkerPos.x, this.qrMarkerPos.y + 12, this.qrMarkerPos.z);
      _projVec.project(this.camera);
      labels.push({
        id: 'qr-here-label',
        text: 'YOU ARE HERE',
        subtext: this.qrMarkerPos.label,
        x: ((_projVec.x + 1) / 2) * w,
        y: ((-_projVec.y + 1) / 2) * h,
        kind: 'qr_here',
        visible: _projVec.z < 1 && Math.abs(_projVec.x) < 1 && Math.abs(_projVec.y) < 1,
      });
    }

    this.callbacks.onLabelsUpdate(labels);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.destroyed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) this.frameId = window.setTimeout(poll, 5);
      else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public requestRender() {
    if (this.destroyed) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.destroyed) return;
      this.renderDirty = false;

      const now = performance.now();
      const dt = Math.min(0.08, Math.max(0.001, (now - this.lastTickTime) / 1000));
      this.lastTickTime = now;

      let needsMore = false;

      if (this.transitioning) {
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.desiredCamPos.x, 5.2, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.desiredCamPos.y, 5.2, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.desiredCamPos.z, 5.2, dt);
        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.desiredTarget.x, 5.2, dt);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.desiredTarget.y, 5.2, dt);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.desiredTarget.z, 5.2, dt);
        if (
          this.camera.position.distanceTo(this.desiredCamPos) < 0.6 &&
          this.controls.target.distanceTo(this.desiredTarget) < 0.6
        ) {
          this.transitioning = false;
        } else {
          needsMore = true;
        }
      }

      if (Math.abs(this.currentExplode - this.explodeFactor) > 0.004) {
        this.currentExplode = THREE.MathUtils.damp(this.currentExplode, this.explodeFactor, 6.5, dt);
        needsMore = true;
        if (this.enteredBuildingId) {
          const bundle = this.bundles.get(this.enteredBuildingId);
          if (bundle) {
            for (const f of bundle.floors) {
              f.group.position.y = f.baseY + f.floor.levelIndex * this.currentExplode * 6.5;
            }
          }
        }
        if (this.activeRoute) this.rebuildRouteMesh(this.activeRoute);
      }

      if (this.interiorMode === 'walk') {
        let moveZ = this.walkPad.y;
        let moveX = this.walkPad.x;
        if (this.walkKeys.has('KeyW') || this.walkKeys.has('ArrowUp')) moveZ += 1;
        if (this.walkKeys.has('KeyS') || this.walkKeys.has('ArrowDown')) moveZ -= 1;
        if (this.walkKeys.has('KeyD') || this.walkKeys.has('ArrowRight')) moveX += 1;
        if (this.walkKeys.has('KeyA') || this.walkKeys.has('ArrowLeft')) moveX -= 1;
        if (moveX !== 0 || moveZ !== 0) {
          this.camera.getWorldDirection(_forward);
          _forward.y = 0;
          _forward.normalize();
          _right.crossVectors(_forward, _up).normalize();
          const speed = 16 * dt;
          _targetLook.set(0, 0, 0).addScaledVector(_forward, moveZ * speed).addScaledVector(_right, moveX * speed);
          this.camera.position.add(_targetLook);
          this.controls.target.add(_targetLook);
          needsMore = true;
        }
      }

      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      this.emitProjectedLabels();

      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty || needsMore) this.requestRender();
      };
      if (this.isSoftwareGl) this.afterDraw(done);
      else done();
    });
  }

  public dispose() {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.handlePointerDown);
    el.removeEventListener('pointerup', this.handlePointerUp);
    el.removeEventListener('webglcontextlost', this.handleContextLost);
    el.removeEventListener('webglcontextrestored', this.handleContextRestored);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);

    this.controls.dispose();
    this.baseMapCache.forEach((m) => {
      m.geometry.dispose();
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.map?.dispose();
      mat.dispose();
    });
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => mat?.dispose?.());
      }
    });
    this.renderer.dispose();
    if (el.parentElement === this.container) {
      this.container.removeChild(el);
    }
  }
}
