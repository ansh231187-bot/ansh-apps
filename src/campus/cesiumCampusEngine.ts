import {CAMPUS_BOUNDARY_RING, CAMPUS_TARGET} from './campusData';
import type {CampusBuilding} from './campusTypes';

const CESIUM_CDN_BASE = 'https://cdn.jsdelivr.net/npm/cesium@1.124.0/Build/Cesium/';

export function buildPhotorealistic3DTilesUrl(apiKey: string): string {
  return `https://tile.googleapis.com/v1/3dtiles/root.json?key=${encodeURIComponent(apiKey.trim())}`;
}

export type Tiles3DStatus =
  | {state: 'loading'; message: string}
  | {state: 'ready'; message: string}
  | {state: 'unavailable'; reason: string}
  | {state: 'quota_exceeded'; reason: string}
  | {state: 'no_webgl'; reason: string};

interface CesiumGlobal {
  // Minimal structural typing for dynamically loaded CesiumJS CDN runtime
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

declare global {
  interface Window {
    Cesium?: CesiumGlobal;
    CESIUM_BASE_URL?: string;
  }
}

let cesiumLoadPromise: Promise<CesiumGlobal> | null = null;

function hasWebGL2(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

export function loadCesiumFromCdn(): Promise<CesiumGlobal> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('CesiumJS requires a browser environment.'));
  }
  if (window.Cesium) {
    return Promise.resolve(window.Cesium);
  }
  if (cesiumLoadPromise) {
    return cesiumLoadPromise;
  }

  cesiumLoadPromise = new Promise<CesiumGlobal>((resolve, reject) => {
    window.CESIUM_BASE_URL = CESIUM_CDN_BASE;

    if (!document.querySelector('link[data-cesium-widgets]')) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = `${CESIUM_CDN_BASE}Widgets/widgets.css`;
      link.setAttribute('data-cesium-widgets', 'true');
      document.head.appendChild(link);
    }

    const existingScript = document.querySelector('script[data-cesium-runtime]') as HTMLScriptElement | null;
    if (existingScript) {
      existingScript.addEventListener('load', () => {
        if (window.Cesium) resolve(window.Cesium);
        else reject(new Error('CesiumJS loaded without global Cesium namespace.'));
      });
      existingScript.addEventListener('error', () => {
        cesiumLoadPromise = null;
        reject(new Error('Unable to load CesiumJS 3D engine from CDN.'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = `${CESIUM_CDN_BASE}Cesium.js`;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.setAttribute('data-cesium-runtime', 'true');
    script.onload = () => {
      if (window.Cesium) resolve(window.Cesium);
      else reject(new Error('CesiumJS initialized without global Cesium namespace.'));
    };
    script.onerror = () => {
      cesiumLoadPromise = null;
      reject(new Error('Unable to load CesiumJS 3D engine. Check network connectivity.'));
    };
    document.head.appendChild(script);
  });

  return cesiumLoadPromise;
}

function dispatchQuotaExceeded() {
  if (typeof window === 'undefined' || window.__gmpQuotaNotified) return;
  window.__gmpQuotaNotified = true;
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
}

export interface CesiumCampusCallbacks {
  onStatus: (status: Tiles3DStatus) => void;
  onSelectBuilding: (buildingId: string) => void;
}

export class CesiumCampusEngine {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private viewer: any = null;
  private Cesium: CesiumGlobal | null = null;
  private disposed = false;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private markerEntities = new Map<string, any>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private handler: any = null;
  private loadTimer: number | null = null;
  private activeTilesCount = 0;
  private settled = false;

  constructor(
    private host: HTMLElement,
    private apiKey: string,
    private callbacks: CesiumCampusCallbacks,
  ) {}

  async init(): Promise<void> {
    if (!this.apiKey) {
      this.callbacks.onStatus({
        state: 'unavailable',
        reason: 'Google Maps API key is not configured for Photorealistic 3D Tiles.',
      });
      return;
    }

    if (!hasWebGL2()) {
      this.callbacks.onStatus({
        state: 'no_webgl',
        reason: '3D WebGL is unavailable on this device. Switching to real satellite view.',
      });
      return;
    }

    this.callbacks.onStatus({
      state: 'loading',
      message: 'Loading Google Photorealistic 3D Tiles for Noida International University…',
    });

    try {
      // Google Map Tiles API /v1/3dtiles/root.json strictly accepts ?key=API_KEY.
      // Extra query parameters like solution_id or unexpected custom headers trigger HTTP 400 INVALID_ARGUMENT.
      const rootUrl = buildPhotorealistic3DTilesUrl(this.apiKey);

      const probe = await fetch(rootUrl, {method: 'GET'});
      if (this.disposed) return;

      if (probe.status === 429) {
        dispatchQuotaExceeded();
        this.callbacks.onStatus({
          state: 'quota_exceeded',
          reason: 'Google Maps 3D Tiles quota reached (HTTP 429). Showing real satellite map instead.',
        });
        return;
      }
      if (!probe.ok) {
        let detail = '';
        try {
          const ct = probe.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            const errJson = (await probe.json()) as {
              error?: {message?: string; status?: string; code?: number};
            };
            const msg = errJson?.error?.message?.trim();
            const status = errJson?.error?.status?.trim();
            if (msg || status) {
              detail = ` — ${[status, msg].filter(Boolean).join(': ')}`;
            }
          } else {
            const txt = (await probe.text()).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            if (txt) detail = ` — ${txt.slice(0, 180)}`;
          }
        } catch {
          // ignore body parse failure
        }
        this.callbacks.onStatus({
          state: 'unavailable',
          reason: `Photorealistic 3D Tiles returned HTTP ${probe.status}${detail}. Check Map Tiles API activation, billing, and allowed HTTP referrer restrictions. Using real satellite + virtual 3D twin.`,
        });
        return;
      }

      const Cesium = await loadCesiumFromCdn();
      if (this.disposed) return;
      this.Cesium = Cesium;

      // Optimize concurrent Google 3D tile requests per official guidelines
      if (Cesium.RequestScheduler?.requestsByServer) {
        Cesium.RequestScheduler.requestsByServer['tile.googleapis.com:443'] = 18;
      }

      const viewer = new Cesium.Viewer(this.host, {
        baseLayer: false,
        baseLayerPicker: false,
        geocoder: false,
        homeButton: false,
        sceneModePicker: false,
        navigationHelpButton: false,
        timeline: false,
        animation: false,
        fullscreenButton: false,
        infoBox: false,
        selectionIndicator: false,
        requestRenderMode: true,
        maximumRenderTimeChange: Infinity,
        shadows: false,
      });
      this.viewer = viewer;

      // Hide default Cesium globe so only Google Photorealistic 3D Tiles render
      viewer.scene.globe.show = false;
      viewer.scene.skyAtmosphere.show = true;
      viewer.scene.backgroundColor = Cesium.Color.fromCssColorString('#050609');

      // Subtle campus boundary outline anchored over the real terrain/tiles
      this.addCampusBoundaryOutline();

      // Attach click picking for verified building pins
      this.handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      this.handler.setInputAction((movement: any) => {
        const picked = viewer.scene.pick(movement.position);
        const bId = picked?.id?._niuBuildingId;
        if (typeof bId === 'string') {
          this.callbacks.onSelectBuilding(bId);
        }
      }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

      // Load Photorealistic 3D Tileset with mandatory on-screen credits
      // Note: Do NOT attach custom CORS headers or extra query params; Google returns session tokens in child tile URIs.
      const resource = new Cesium.Resource({
        url: rootUrl,
      });

      const tileset = await Cesium.Cesium3DTileset.fromUrl(resource, {
        showCreditsOnScreen: true,
        maximumScreenSpaceError: 12,
      });
      if (this.disposed) {
        tileset.destroy?.();
        return;
      }

      viewer.scene.primitives.add(tileset);

      tileset.tileLoad.addEventListener(() => {
        if (this.disposed) return;
        this.activeTilesCount += 1;
        if (!this.settled && this.activeTilesCount >= 1) {
          this.settled = true;
          if (this.loadTimer !== null) {
            window.clearTimeout(this.loadTimer);
            this.loadTimer = null;
          }
          this.callbacks.onStatus({
            state: 'ready',
            message: 'Photorealistic 3D Tiles active',
          });
        }
        viewer.scene.requestRender();
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      tileset.tileFailed.addEventListener((evt: any) => {
        if (this.disposed) return;
        const msg = String(evt?.message || '');
        if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
          dispatchQuotaExceeded();
          if (!this.settled) {
            this.settled = true;
            this.callbacks.onStatus({
              state: 'quota_exceeded',
              reason: '3D Tiles quota limit reached. Switching to satellite imagery.',
            });
          }
        }
      });

      // Frame Noida International University cleanly on load
      this.flyToCampusOverview(false);

      // Timeout safeguard: if tiles never arrive for NIU coordinates, fall back cleanly
      this.loadTimer = window.setTimeout(() => {
        if (this.disposed || this.settled) return;
        this.settled = true;
        this.callbacks.onStatus({
          state: 'unavailable',
          reason:
            'Photorealistic 3D tile coverage timed out at Noida International University. Showing real satellite map instead.',
        });
      }, 14_000);
    } catch (err) {
      if (this.disposed) return;
      const reason =
        err instanceof Error ? err.message : 'Unable to initialize Photorealistic 3D Tiles.';
      this.callbacks.onStatus({
        state: 'unavailable',
        reason: `${reason} Showing real satellite imagery instead.`,
      });
    }
  }

  private addCampusBoundaryOutline() {
    if (!this.viewer || !this.Cesium) return;
    const Cesium = this.Cesium;
    const flatDegrees: number[] = [];
    for (const [lat, lng] of CAMPUS_BOUNDARY_RING) {
      flatDegrees.push(lng, lat);
    }
    this.viewer.entities.add({
      id: 'niu-campus-boundary-line',
      polyline: {
        positions: Cesium.Cartesian3.fromDegreesArray(flatDegrees),
        clampToGround: true,
        width: 2.5,
        material: new Cesium.PolylineOutlineMaterialProperty({
          color: Cesium.Color.fromCssColorString('#32D9FF').withAlpha(0.9),
          outlineWidth: 1,
          outlineColor: Cesium.Color.BLACK.withAlpha(0.65),
        }),
      },
    });
  }

  syncVerifiedMarkers(buildings: CampusBuilding[], selectedId: string | null) {
    if (!this.viewer || !this.Cesium || this.disposed) return;
    const Cesium = this.Cesium;

    // Remove stale markers
    const keepIds = new Set(
      buildings
        .filter((b) => b.isPlacedOnMap && b.latitude !== null && b.longitude !== null)
        .map((b) => b.id),
    );
    for (const [id, ent] of this.markerEntities.entries()) {
      if (!keepIds.has(id)) {
        this.viewer.entities.remove(ent);
        this.markerEntities.delete(id);
      }
    }

    for (const b of buildings) {
      if (!b.isPlacedOnMap || b.latitude === null || b.longitude === null) continue;
      const isSelected = b.id === selectedId;
      const position = Cesium.Cartesian3.fromDegrees(b.longitude, b.latitude, 20);
      const existing = this.markerEntities.get(b.id);
      if (existing) {
        existing.position = position;
        existing.point.pixelSize = isSelected ? 14 : 10;
        existing.point.color = Cesium.Color.fromCssColorString(isSelected ? '#FF174F' : '#32D9FF');
        existing.label.show = isSelected; // Only show floating label for selected building to avoid overlap
        existing.label.text = b.shortName;
        continue;
      }

      const ent = this.viewer.entities.add({
        id: `niu-pin-${b.id}`,
        position,
        point: {
          pixelSize: isSelected ? 14 : 10,
          color: Cesium.Color.fromCssColorString(isSelected ? '#FF174F' : '#32D9FF'),
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 2,
          heightReference: Cesium.HeightReference.RELATIVE_TO_GROUND,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        label: {
          show: isSelected,
          text: b.shortName,
          font: '600 13px sans-serif',
          fillColor: Cesium.Color.WHITE,
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#050609').withAlpha(0.9),
          pixelOffset: new Cesium.Cartesian2(0, -24),
          heightReference: Cesium.HeightReference.RELATIVE_TO_GROUND,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      });
      ent._niuBuildingId = b.id;
      this.markerEntities.set(b.id, ent);
    }

    this.viewer.scene.requestRender();
  }

  flyToCampusOverview(animate = true) {
    if (!this.viewer || !this.Cesium) return;
    const Cesium = this.Cesium;
    const center = Cesium.Cartesian3.fromDegrees(CAMPUS_TARGET.lng, CAMPUS_TARGET.lat, 0);
    const boundingSphere = new Cesium.BoundingSphere(center, 420);
    this.viewer.camera.flyToBoundingSphere(boundingSphere, {
      duration: animate ? 1.4 : 0,
      offset: new Cesium.HeadingPitchRange(
        Cesium.Math.toRadians(18),
        Cesium.Math.toRadians(-42),
        820,
      ),
    });
    this.viewer.scene.requestRender();
  }

  flyToTopDown() {
    if (!this.viewer || !this.Cesium) return;
    const Cesium = this.Cesium;
    const center = Cesium.Cartesian3.fromDegrees(CAMPUS_TARGET.lng, CAMPUS_TARGET.lat, 0);
    const boundingSphere = new Cesium.BoundingSphere(center, 420);
    this.viewer.camera.flyToBoundingSphere(boundingSphere, {
      duration: 1.1,
      offset: new Cesium.HeadingPitchRange(0, Cesium.Math.toRadians(-88), 960),
    });
    this.viewer.scene.requestRender();
  }

  flyToBuilding(lat: number, lng: number, range = 220) {
    if (!this.viewer || !this.Cesium) return;
    const Cesium = this.Cesium;
    const target = Cesium.Cartesian3.fromDegrees(lng, lat, 12);
    const boundingSphere = new Cesium.BoundingSphere(target, 60);
    this.viewer.camera.flyToBoundingSphere(boundingSphere, {
      duration: 1.3,
      offset: new Cesium.HeadingPitchRange(
        this.viewer.camera.heading,
        Cesium.Math.toRadians(-38),
        range,
      ),
    });
    this.viewer.scene.requestRender();
  }

  rotateBy(degrees: number) {
    if (!this.viewer || !this.Cesium) return;
    const Cesium = this.Cesium;
    this.viewer.camera.rotateRight(Cesium.Math.toRadians(degrees));
    this.viewer.scene.requestRender();
  }

  zoomFactor(inOrOut: 'in' | 'out') {
    if (!this.viewer) return;
    const height = this.viewer.camera.positionCartographic?.height || 500;
    const amount = Math.max(40, height * 0.25);
    if (inOrOut === 'in') this.viewer.camera.zoomIn(amount);
    else this.viewer.camera.zoomOut(amount);
    this.viewer.scene.requestRender();
  }

  dispose() {
    this.disposed = true;
    if (this.loadTimer !== null) {
      window.clearTimeout(this.loadTimer);
      this.loadTimer = null;
    }
    try {
      this.handler?.destroy?.();
    } catch {
      // ignore teardown errors
    }
    this.handler = null;
    this.markerEntities.clear();
    try {
      this.viewer?.destroy?.();
    } catch {
      // ignore teardown errors
    }
    this.viewer = null;
  }
}
