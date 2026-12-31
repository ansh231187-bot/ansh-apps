import * as THREE from 'three';

export interface CampusTextureSet {
  grass: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  walkway: THREE.CanvasTexture;
  glassWindow: THREE.CanvasTexture;
  windowEmissive: THREE.CanvasTexture;
  facadeConcrete: THREE.CanvasTexture;
  interiorTile: THREE.CanvasTexture;
  sportsField: THREE.CanvasTexture;
  basketballCourt: THREE.CanvasTexture;
  helipad: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  parkingLot: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  options?: {repeatX?: number; repeatY?: number; isColor?: boolean; wrap?: THREE.Wrapping},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = options?.isColor === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.wrapS = options?.wrap ?? THREE.RepeatWrapping;
  tex.wrapT = options?.wrap ?? THREE.RepeatWrapping;
  if (options?.repeatX || options?.repeatY) {
    tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createCampusTextures(maxAnisotropy: number): CampusTextureSet {
  const created: THREE.CanvasTexture[] = [];
  const reg = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };

  // 1. Grass / campus lawn texture
  const [gc, gctx] = makeCanvas(256, 256);
  gctx.fillStyle = '#2d4e34';
  gctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 16; i++) {
    gctx.fillStyle = i % 2 === 0 ? 'rgba(65,108,68,0.22)' : 'rgba(22,46,28,0.18)';
    gctx.fillRect(i * 16, 0, 16, 256);
  }
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = Math.random() > 0.5 ? 'rgba(84,132,76,0.28)' : 'rgba(18,36,22,0.28)';
    gctx.fillStyle = shade;
    gctx.fillRect(x, y, 2, 2);
  }
  const grass = reg(finalizeTexture(gc, maxAnisotropy, {repeatX: 16, repeatY: 16}));

  // 2. Asphalt road texture
  const [ac, actx] = makeCanvas(256, 256);
  actx.fillStyle = '#252931';
  actx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const v = 28 + Math.floor(Math.random() * 26);
    actx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    actx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  actx.fillStyle = 'rgba(255,255,255,0.65)';
  actx.fillRect(8, 0, 4, 256);
  actx.fillRect(244, 0, 4, 256);
  actx.fillStyle = 'rgba(250,204,21,0.75)';
  for (let y = 12; y < 256; y += 44) {
    actx.fillRect(126, y, 4, 22);
  }
  const asphalt = reg(finalizeTexture(ac, maxAnisotropy, {repeatX: 1, repeatY: 10}));

  // 3. Interlocking sandstone pedestrian walkway
  const [wc, wctx] = makeCanvas(256, 256);
  wctx.fillStyle = '#8b8378';
  wctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const offset = row % 2 === 0 ? 0 : 16;
    for (let col = -1; col < 9; col++) {
      const shade = 132 + Math.floor((Math.sin(row * 7 + col * 13) + 1) * 14);
      wctx.fillStyle = `rgb(${shade + 8},${shade + 2},${shade - 6})`;
      wctx.fillRect(col * 32 + offset + 1, row * 32 + 1, 30, 30);
    }
  }
  const walkway = reg(finalizeTexture(wc, maxAnisotropy, {repeatX: 2, repeatY: 8}));

  // 4. Glass curtain wall with architectural mullions
  const [glc, glctx] = makeCanvas(256, 256);
  const grad = glctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#365878');
  grad.addColorStop(0.5, '#1e334a');
  grad.addColorStop(1, '#101d2d');
  glctx.fillStyle = grad;
  glctx.fillRect(0, 0, 256, 256);
  // Subtle diagonal reflection streak
  glctx.fillStyle = 'rgba(180,224,255,0.16)';
  glctx.beginPath();
  glctx.moveTo(0, 40);
  glctx.lineTo(140, 0);
  glctx.lineTo(220, 0);
  glctx.lineTo(0, 120);
  glctx.closePath();
  glctx.fill();
  // Mullion grid
  glctx.strokeStyle = '#0d131d';
  glctx.lineWidth = 5;
  for (let x = 0; x <= 256; x += 64) {
    glctx.beginPath();
    glctx.moveTo(x, 0);
    glctx.lineTo(x, 256);
    glctx.stroke();
  }
  for (let y = 0; y <= 256; y += 64) {
    glctx.beginPath();
    glctx.moveTo(0, y);
    glctx.lineTo(256, y);
    glctx.stroke();
  }
  const glassWindow = reg(finalizeTexture(glc, maxAnisotropy, {repeatX: 2, repeatY: 1}));

  // 5. Window emissive map (warm interior lights for evening/night)
  const [emC, emCtx] = makeCanvas(256, 256);
  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const lit = Math.sin(r * 5.7 + c * 11.3) > -0.15;
      if (!lit) continue;
      emCtx.fillStyle = (r + c) % 3 === 0 ? '#7ad8ff' : '#ffd28a';
      emCtx.fillRect(c * 64 + 8, r * 64 + 10, 48, 44);
    }
  }
  const windowEmissive = reg(finalizeTexture(emC, maxAnisotropy, {repeatX: 2, repeatY: 1}));

  // 6. Architectural concrete / limestone facade
  const [fc, fctx] = makeCanvas(256, 256);
  fctx.fillStyle = '#cfd4db';
  fctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const v = 192 + Math.floor(Math.random() * 28);
    fctx.fillStyle = `rgb(${v},${v},${v - 3})`;
    fctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 2);
  }
  fctx.strokeStyle = 'rgba(40,48,60,0.22)';
  fctx.lineWidth = 2;
  for (let y = 0; y <= 256; y += 64) {
    fctx.beginPath();
    fctx.moveTo(0, y);
    fctx.lineTo(256, y);
    fctx.stroke();
  }
  for (let x = 0; x <= 256; x += 64) {
    fctx.beginPath();
    fctx.moveTo(x, 0);
    fctx.lineTo(x, 256);
    fctx.stroke();
  }
  const facadeConcrete = reg(finalizeTexture(fc, maxAnisotropy, {repeatX: 2, repeatY: 2}));

  // 7. Interior floor tile grid
  const [ic, ictx] = makeCanvas(256, 256);
  ictx.fillStyle = '#1b212e';
  ictx.fillRect(0, 0, 256, 256);
  ictx.strokeStyle = 'rgba(211,216,225,0.14)';
  ictx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 32) {
    ictx.beginPath();
    ictx.moveTo(i, 0);
    ictx.lineTo(i, 256);
    ictx.stroke();
    ictx.beginPath();
    ictx.moveTo(0, i);
    ictx.lineTo(256, i);
    ictx.stroke();
  }
  const interiorTile = reg(finalizeTexture(ic, maxAnisotropy, {repeatX: 4, repeatY: 4}));

  // 8. Multi-sport turf field
  const [sc, sctx] = makeCanvas(512, 384);
  sctx.fillStyle = '#1e5b37';
  sctx.fillRect(0, 0, 512, 384);
  for (let i = 0; i < 16; i++) {
    sctx.fillStyle = i % 2 === 0 ? 'rgba(56,138,82,0.22)' : 'rgba(18,52,32,0.16)';
    sctx.fillRect(i * 32, 0, 32, 384);
  }
  sctx.strokeStyle = 'rgba(255,255,255,0.82)';
  sctx.lineWidth = 4;
  sctx.strokeRect(24, 24, 464, 336);
  // Center line & circle
  sctx.beginPath();
  sctx.moveTo(256, 24);
  sctx.lineTo(256, 360);
  sctx.stroke();
  sctx.beginPath();
  sctx.arc(256, 192, 46, 0, Math.PI * 2);
  sctx.stroke();
  // Penalty boxes
  sctx.strokeRect(24, 108, 66, 168);
  sctx.strokeRect(422, 108, 66, 168);
  const sportsField = reg(finalizeTexture(sc, maxAnisotropy, {wrap: THREE.ClampToEdgeWrapping}));

  // 9. Basketball court
  const [bc, bctx] = makeCanvas(256, 160);
  bctx.fillStyle = '#1f3a5f';
  bctx.fillRect(0, 0, 256, 160);
  bctx.fillStyle = '#b4532a';
  bctx.fillRect(14, 14, 228, 132);
  bctx.strokeStyle = '#ffffff';
  bctx.lineWidth = 3;
  bctx.strokeRect(14, 14, 228, 132);
  bctx.beginPath();
  bctx.moveTo(128, 14);
  bctx.lineTo(128, 146);
  bctx.stroke();
  bctx.beginPath();
  bctx.arc(128, 80, 20, 0, Math.PI * 2);
  bctx.stroke();
  bctx.strokeRect(14, 52, 44, 56);
  bctx.strokeRect(198, 52, 44, 56);
  const basketballCourt = reg(finalizeTexture(bc, maxAnisotropy, {wrap: THREE.ClampToEdgeWrapping}));

  // 10. NIIMS Hospital rooftop helipad
  const [hc, hctx] = makeCanvas(256, 256);
  hctx.fillStyle = '#333b48';
  hctx.fillRect(0, 0, 256, 256);
  hctx.strokeStyle = '#facc15';
  hctx.lineWidth = 10;
  hctx.beginPath();
  hctx.arc(128, 128, 96, 0, Math.PI * 2);
  hctx.stroke();
  hctx.fillStyle = '#ffffff';
  hctx.fillRect(88, 68, 20, 120);
  hctx.fillRect(148, 68, 20, 120);
  hctx.fillRect(108, 118, 40, 20);
  const helipad = reg(finalizeTexture(hc, maxAnisotropy, {wrap: THREE.ClampToEdgeWrapping}));

  // 11. Soft radial contact shadow
  const [shc, shctx] = makeCanvas(128, 128);
  const shg = shctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  shg.addColorStop(0, 'rgba(0,0,0,0.58)');
  shg.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  shg.addColorStop(1, 'rgba(0,0,0,0)');
  shctx.fillStyle = shg;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadow = reg(finalizeTexture(shc, maxAnisotropy, {wrap: THREE.ClampToEdgeWrapping}));

  // 12. Parking lot bays
  const [pc, pctx] = makeCanvas(256, 256);
  pctx.fillStyle = '#242830';
  pctx.fillRect(0, 0, 256, 256);
  pctx.strokeStyle = 'rgba(211,216,225,0.6)';
  pctx.lineWidth = 3;
  for (let x = 16; x < 256; x += 32) {
    pctx.beginPath();
    pctx.moveTo(x, 12);
    pctx.lineTo(x, 96);
    pctx.stroke();
    pctx.beginPath();
    pctx.moveTo(x, 160);
    pctx.lineTo(x, 244);
    pctx.stroke();
  }
  const parkingLot = reg(finalizeTexture(pc, maxAnisotropy, {repeatX: 2, repeatY: 1}));

  return {
    grass,
    asphalt,
    walkway,
    glassWindow,
    windowEmissive,
    facadeConcrete,
    interiorTile,
    sportsField,
    basketballCourt,
    helipad,
    contactShadow,
    parkingLot,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}
