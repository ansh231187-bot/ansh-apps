import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import type {BuildingArchetype} from './niuReferences';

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

function makeArchitecturalWindowTexture(
  baseHex: string,
  glassHex: string,
  bandHex: string,
  rows: number,
  cols: number,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  const rh = 512 / rows;
  const cw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    ctx.fillStyle = bandHex;
    ctx.fillRect(0, y, 512, Math.max(6, rh * 0.16));
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillRect(0, y, 512, 2);
    for (let col = 0; col < cols; col++) {
      const x = col * cw;
      ctx.fillStyle = glassHex;
      ctx.fillRect(x + cw * 0.14, y + rh * 0.24, cw * 0.72, rh * 0.62);
      const grad = ctx.createLinearGradient(0, y + rh * 0.24, 0, y + rh * 0.86);
      grad.addColorStop(0, 'rgba(224,242,254,0.38)');
      grad.addColorStop(0.55, 'rgba(255,255,255,0.06)');
      grad.addColorStop(1, 'rgba(15,23,42,0.22)');
      ctx.fillStyle = grad;
      ctx.fillRect(x + cw * 0.14, y + rh * 0.24, cw * 0.72, rh * 0.62);
      ctx.fillStyle = 'rgba(203,213,225,0.5)';
      ctx.fillRect(x + cw * 0.5 - 1, y + rh * 0.24, 2, rh * 0.62);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  return tex;
}

export type ShowcaseAngle = 'front' | 'aerial' | 'courtyard';

/**
 * Level 2: Dedicated interactive 3D architectural building explorer.
 * Renders distinct, recognizable conceptual 3D models for each NIU block —
 * NEVER identical extruded boxes, NEVER placed at invented map coordinates.
 */
export class BuildingShowcaseEngine {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private envTex: THREE.Texture;
  private modelGroup = new THREE.Group();
  private ownedTextures: THREE.Texture[] = [];
  private isSoftwareGl: boolean;
  private autoRotate = true;
  private rafId = 0;
  private destroyed = false;
  private resizeObs: ResizeObserver | null = null;
  private lastTs = performance.now();
  private transitioning = false;
  private desiredPos = new THREE.Vector3(44, 22, 48);
  private desiredTarget = new THREE.Vector3(0, 7, 0);

  constructor(private container: HTMLElement, initialArchetype: BuildingArchetype) {
    this.isSoftwareGl = detectSoftwareGl();
    const w = Math.max(container.clientWidth, 280);
    const h = Math.max(container.clientHeight, 260);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0f1726');
    this.scene.fog = new THREE.Fog('#0f1726', 90, 210);

    this.camera = new THREE.PerspectiveCamera(38, w / h, 0.5, 420);
    this.camera.position.set(44, 22, 48);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(w, h);

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    pmrem.dispose();

    // Architectural studio lighting
    this.scene.add(new THREE.HemisphereLight(0xf1f5f9, 0x283546, 1.45));
    const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
    sun.position.set(45, 62, 38);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -45;
    sun.shadow.camera.right = 45;
    sun.shadow.camera.top = 45;
    sun.shadow.camera.bottom = -45;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.75);
    rim.position.set(-40, 28, -36);
    this.scene.add(rim);

    // Clean matte architectural presentation plinth & courtyard ground (ZERO stripes!)
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(140, 64),
      new THREE.MeshStandardMaterial({color: '#1b2638', roughness: 0.96, metalness: 0.02}),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const plazaRing = new THREE.Mesh(
      new THREE.RingGeometry(27, 27.6, 64),
      new THREE.MeshBasicMaterial({color: 0x32d9ff, transparent: true, opacity: 0.42, side: THREE.DoubleSide}),
    );
    plazaRing.rotation.x = -Math.PI / 2;
    plazaRing.position.y = 0.03;
    this.scene.add(plazaRing);

    const plazaPad = new THREE.Mesh(
      new THREE.CylinderGeometry(27, 27.8, 0.4, 48),
      new THREE.MeshStandardMaterial({color: '#303e52', roughness: 0.88, metalness: 0.08}),
    );
    plazaPad.position.y = 0.2;
    plazaPad.receiveShadow = true;
    this.scene.add(plazaPad);

    this.scene.add(this.modelGroup);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.autoRotate = !this.isSoftwareGl;
    this.controls.autoRotateSpeed = 0.75;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.04;
    this.controls.minDistance = 16;
    this.controls.maxDistance = 95;
    this.controls.target.set(0, 7, 0);
    this.controls.addEventListener('start', () => {
      this.transitioning = false;
      this.autoRotate = false;
      this.controls.autoRotate = false;
    });

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);

    this.setArchetype(initialArchetype);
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

  private clearModel() {
    while (this.modelGroup.children.length > 0) {
      const child = this.modelGroup.children.pop()!;
      this.modelGroup.remove(child);
      child.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          const arr = Array.isArray(m.material) ? m.material : [m.material];
          arr.forEach((mat) => mat.dispose());
        }
      });
    }
    this.ownedTextures.forEach((t) => t.dispose());
    this.ownedTextures = [];
  }

  setAutoRotate(on: boolean) {
    this.autoRotate = on;
    this.controls.autoRotate = on && !this.isSoftwareGl;
  }

  setAngle(angle: ShowcaseAngle) {
    if (angle === 'aerial') {
      this.desiredPos.set(16, 48, 36);
      this.desiredTarget.set(0, 5, 0);
    } else if (angle === 'courtyard') {
      this.desiredPos.set(-28, 12, 34);
      this.desiredTarget.set(0, 6.5, 0);
    } else {
      this.desiredPos.set(42, 18, 44);
      this.desiredTarget.set(0, 7, 0);
    }
    this.transitioning = true;
  }

  private box(
    w: number,
    h: number,
    d: number,
    color: string,
    x: number,
    y: number,
    z: number,
    opts?: {metalness?: number; roughness?: number; map?: THREE.Texture; emissive?: string; emissiveIntensity?: number},
  ) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({
        color,
        map: opts?.map,
        metalness: opts?.metalness ?? 0.16,
        roughness: opts?.roughness ?? 0.48,
        emissive: opts?.emissive,
        emissiveIntensity: opts?.emissiveIntensity ?? 0,
      }),
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = !this.isSoftwareGl;
    mesh.receiveShadow = true;
    this.modelGroup.add(mesh);
    return mesh;
  }

  private addEntranceWalkway(width = 7, length = 14, zStart = 8) {
    this.box(width, 0.25, length, '#475569', 0, 0.48, zStart + length / 2, {
      roughness: 0.78,
      metalness: 0.08,
    });
    // Subtle cyan arrival guide strips
    this.box(0.28, 0.28, length, '#32d9ff', -width / 2 + 0.16, 0.5, zStart + length / 2, {
      emissive: '#32d9ff',
      emissiveIntensity: 0.45,
    });
    this.box(0.28, 0.28, length, '#32d9ff', width / 2 - 0.16, 0.5, zStart + length / 2, {
      emissive: '#32d9ff',
      emissiveIntensity: 0.45,
    });
  }

  setArchetype(arch: BuildingArchetype) {
    this.clearModel();

    if (arch === 'administration') {
      const tex = makeArchitecturalWindowTexture('#d8d2c6', '#3e5770', '#beb5a6', 4, 8);
      this.ownedTextures.push(tex);
      // Raised stepped granite podium
      this.box(34, 1.4, 18, '#64748b', 0, 1.0, 0);
      this.box(14, 0.9, 6, '#94a3b8', 0, 0.75, 11);
      // Main symmetrical executive facade
      this.box(32, 13, 15, '#ffffff', 0, 8.2, -0.5, {map: tex, roughness: 0.46});
      // Center raised cornice pediment
      this.box(13, 2.2, 16, '#cbd5e1', 0, 15.6, -0.5);
      this.box(13.6, 0.5, 16.6, '#ff174f', 0, 16.9, -0.5, {emissive: '#ff174f', emissiveIntensity: 0.35});
      // Grand colonnade portico pillars
      for (const px of [-5, -1.7, 1.7, 5]) {
        this.box(0.9, 8.8, 0.9, '#e2e8f0', px, 5.8, 9.2);
      }
      this.box(13.2, 1.1, 4.6, '#e2e8f0', 0, 10.6, 8.5);
      this.addEntranceWalkway(8, 12, 11.5);
    } else if (arch === 'newton') {
      const tex = makeArchitecturalWindowTexture('#cfd9e6', '#2e4e6e', '#94a3b8', 5, 6);
      this.ownedTextures.push(tex);
      // Twin-wing academic tech complex
      this.box(13.5, 18, 16, '#ffffff', -9.2, 9.4, 0, {map: tex, roughness: 0.4});
      this.box(13.5, 16.5, 16, '#f1f5f9', 9.2, 8.65, 0, {map: tex, roughness: 0.4});
      // Recessed central glazed atrium core
      this.box(5.8, 15.5, 12.2, '#3b6d96', 0, 8.15, -1, {metalness: 0.65, roughness: 0.14});
      // Horizontal architectural sun louvers
      for (const ly of [5.5, 9.5, 13.5]) {
        this.box(14.2, 0.42, 1.2, '#64748b', -9.2, ly, 8.3);
        this.box(14.2, 0.42, 1.2, '#64748b', 9.2, ly, 8.3);
      }
      // Cantilevered steel entrance canopy + crimson highlight edge
      this.box(9.6, 0.65, 5.8, '#334155', 0, 4.6, 8.2);
      this.box(9.8, 0.25, 0.35, '#ff174f', 0, 4.6, 11.1, {emissive: '#ff174f', emissiveIntensity: 0.55});
      // Rooftop mechanical accents
      this.box(5, 1.8, 5, '#475569', -9.2, 19.3, -1);
      this.addEntranceWalkway(7, 13, 9);
    } else if (arch === 'niims_academic') {
      const tex = makeArchitecturalWindowTexture('#dce0e6', '#3d5870', '#b8c1cc', 4, 7);
      this.ownedTextures.push(tex);
      // Wide U-shaped medical college complex around shaded courtyard
      this.box(34, 13.5, 9.5, '#ffffff', 0, 7.15, -6.5, {map: tex});
      this.box(9.5, 13.5, 15, '#ffffff', -12.25, 7.15, 5.5, {map: tex});
      this.box(9.5, 13.5, 15, '#ffffff', 12.25, 7.15, 5.5, {map: tex});
      // Stepped colonnade porch across central wing
      for (const px of [-6, -2, 2, 6]) {
        this.box(0.8, 5.2, 0.8, '#e2e8f0', px, 3.0, 0.2);
      }
      this.box(15.2, 0.8, 3.8, '#475569', 0, 5.9, -0.4);
      // Courtyard calm paved forecourt
      this.box(15, 0.35, 13, '#475569', 0, 0.52, 6);
      // Cyan academic roofline accent
      this.box(34.6, 0.4, 9.9, '#32d9ff', 0, 14.1, -6.5, {emissive: '#32d9ff', emissiveIntensity: 0.25});
      this.addEntranceWalkway(6.5, 11, 12.5);
    } else if (arch === 'niims_hospital') {
      const tex = makeArchitecturalWindowTexture('#e8edf2', '#446885', '#cbd5e1', 5, 9);
      this.ownedTextures.push(tex);
      // Broad clinical inpatient tower + flanking wings
      this.box(34, 15, 12, '#ffffff', 0, 7.9, -2.5, {map: tex, roughness: 0.42});
      this.box(11, 11, 9, '#f1f5f9', -14.5, 5.9, 5, {map: tex, roughness: 0.42});
      this.box(11, 11, 9, '#f1f5f9', 14.5, 5.9, 5, {map: tex, roughness: 0.42});
      // Elevated ambulance / OPD drop-off canopy
      this.box(14.5, 0.75, 8.2, '#e2e8f0', 0, 4.9, 7.4);
      this.box(0.9, 4.6, 0.9, '#94a3b8', -6.2, 2.7, 10.6);
      this.box(0.9, 4.6, 0.9, '#94a3b8', 6.2, 2.7, 10.6);
      // Subtle crimson hospital medical cross emblem on parapet
      this.box(1.1, 3.6, 0.5, '#ff174f', 0, 16.5, 3.8, {emissive: '#ff174f', emissiveIntensity: 0.5});
      this.box(3.6, 1.1, 0.5, '#ff174f', 0, 16.5, 3.8, {emissive: '#ff174f', emissiveIntensity: 0.5});
      // Rooftop service deck pad
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(3.8, 3.8, 0.35, 32),
        new THREE.MeshStandardMaterial({color: '#334155', roughness: 0.78}),
      );
      pad.position.set(11, 15.6, -2.5);
      this.modelGroup.add(pad);
      this.addEntranceWalkway(9, 11, 10.5);
    } else if (arch === 'library') {
      // Charles Darwin Central Library — genuine TWO-STORY ~1,300 m² wide pavilion!
      const tex = makeArchitecturalWindowTexture('#dbe2ea', '#2f5d7a', '#94a3b8', 2, 10);
      this.ownedTextures.push(tex);
      // Low stepped reading terrace plaza
      this.box(30, 0.9, 24, '#64748b', 0, 0.85, 0);
      // Two-story rectangular core (~36m x 22m proportions)
      this.box(26, 7.6, 19, '#f1f5f9', 0, 5.1, 0, {map: tex, roughness: 0.38});
      // Sweeping glass reading gallery curve along front
      const gallery = new THREE.Mesh(
        new THREE.CylinderGeometry(8.5, 8.5, 7.4, 32, 1, false, -Math.PI / 2, Math.PI),
        new THREE.MeshStandardMaterial({
          color: '#38769e',
          metalness: 0.62,
          roughness: 0.16,
          transparent: true,
          opacity: 0.86,
        }),
      );
      gallery.position.set(0, 5.0, 6.2);
      gallery.castShadow = !this.isSoftwareGl;
      this.modelGroup.add(gallery);
      // Wide overhanging sun-shading roof slab
      this.box(29, 0.85, 22, '#334155', 0, 9.3, 0);
      // Daylight clerestory skylight dome
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(5.8, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({
          color: '#7dd3fc',
          emissive: '#0c4a6e',
          emissiveIntensity: 0.3,
          metalness: 0.5,
          roughness: 0.14,
          transparent: true,
          opacity: 0.85,
        }),
      );
      dome.position.set(0, 9.7, 0);
      this.modelGroup.add(dome);
      this.addEntranceWalkway(7.5, 11, 13.5);
    } else if (arch === 'sohs') {
      const tex = makeArchitecturalWindowTexture('#d9e2ec', '#355c72', '#a8b7c7', 3, 7);
      this.ownedTextures.push(tex);
      // Contemporary allied health sciences lab pavilion with offset terracotta-slate fins
      this.box(26, 11.2, 14, '#ffffff', -1.5, 6.0, -1, {map: tex});
      // Glazed double-height corner atrium wing
      this.box(10, 11.8, 9, '#2e637f', 10, 6.3, 4.5, {metalness: 0.6, roughness: 0.18});
      // Vertical architectural shading fins
      for (const fx of [-11, -7, -3, 1, 5]) {
        this.box(0.55, 11.4, 1.4, '#b45348', fx, 6.1, 6.6);
      }
      // Overhanging roof canopy
      this.box(29, 0.7, 16, '#475569', 0, 12.0, 0);
      this.addEntranceWalkway(6.5, 11, 9.5);
    } else if (arch === 'admission_cell') {
      // Sleek glazed reception pavilion
      this.box(22, 1.0, 16, '#64748b', 0, 0.9, 0);
      this.box(18, 6.2, 11, '#dbe6f2', 0, 4.5, -1, {metalness: 0.35, roughness: 0.25});
      // Curved glass welcome rotunda drum
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(5.6, 5.6, 6.6, 32),
        new THREE.MeshStandardMaterial({
          color: '#3282a8',
          metalness: 0.65,
          roughness: 0.14,
          transparent: true,
          opacity: 0.88,
        }),
      );
      drum.position.set(0, 4.7, 4.5);
      this.modelGroup.add(drum);
      // Sweeping reception awning with crimson edge
      this.box(22, 0.75, 16, '#334155', 0, 8.0, 1);
      this.box(22.4, 0.25, 0.35, '#ff174f', 0, 8.0, 9.1, {emissive: '#ff174f', emissiveIntensity: 0.55});
      this.addEntranceWalkway(7.5, 12, 9.5);
    } else {
      // Academic Block — classic four-story linear university wing with stair core towers
      const tex = makeArchitecturalWindowTexture('#cfd6df', '#3d5268', '#a8b4c4', 4, 8);
      this.ownedTextures.push(tex);
      this.box(32, 13.5, 13, '#ffffff', 0, 7.15, 0, {map: tex});
      this.box(5.4, 15.8, 14.4, '#475569', -14.2, 8.3, 0);
      this.box(5.4, 15.8, 14.4, '#475569', 14.2, 8.3, 0);
      this.box(10.5, 4.8, 4.2, '#64748b', 0, 2.8, 8.2);
      this.box(11.2, 0.55, 4.8, '#32d9ff', 0, 5.3, 8.2, {emissive: '#32d9ff', emissiveIntensity: 0.3});
      this.addEntranceWalkway(7, 11, 10.5);
    }

    this.setAngle('front');
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.destroyed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) this.rafId = window.setTimeout(poll, 5);
        else {
          if (sync) gl.deleteSync(sync);
          this.rafId = window.setTimeout(cb, 90);
        }
      };
      this.rafId = window.setTimeout(poll, 5);
    } else {
      this.rafId = window.setTimeout(cb, 90);
    }
  }

  private animate = () => {
    if (this.destroyed) return;
    const now = performance.now();
    const dt = Math.min((now - this.lastTs) / 1000, 0.08);
    this.lastTs = now;

    if (this.transitioning) {
      const a = 1 - Math.exp(-4.5 * dt);
      this.camera.position.lerp(this.desiredPos, a);
      this.controls.target.lerp(this.desiredTarget, a);
      if (this.camera.position.distanceTo(this.desiredPos) < 0.5) {
        this.transitioning = false;
      }
    }

    this.controls.autoRotate = this.autoRotate && !this.isSoftwareGl;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) this.afterDraw(this.animate);
    else this.rafId = requestAnimationFrame(this.animate);
  };

  dispose() {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.rafId);
    this.resizeObs?.disconnect();
    this.clearModel();
    this.envTex.dispose();
    this.controls.dispose();
    this.renderer.dispose();
  }
}
