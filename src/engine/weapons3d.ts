import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { WEAPONS } from '../data/weapons';
import { WeaponId, WeaponSkinSpec } from '../types/game';
import { getSkinPatternTexture } from './skinPatterns';

export interface WeaponViewModel {
  group: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Sprite;
  hipPos: [number, number, number];
  adsPos: [number, number, number];
  spinPart?: THREE.Object3D; // Rotating barrel assembly for Minigun
  drawPart?: THREE.Object3D; // Nocked arrow assembly for Bow draw animation
  limbTop?: THREE.Object3D; // Flexing upper bow limb
  limbBot?: THREE.Object3D; // Flexing lower bow limb
  boltPart?: THREE.Object3D; // Reciprocating slide / charging handle / bolt / pump
  boltRestZ?: number;
  magPart?: THREE.Object3D; // Removable magazine / drum / cylinder for reload animation
  magRestPos?: [number, number, number];
  chargePart?: THREE.Object3D; // Glowing coil / core that pulses when Super is ready
  leftPart?: THREE.Object3D; // Left hand mesh for Dual Pistols / Double Scythe
  rightPart?: THREE.Object3D; // Right hand mesh for Dual Pistols / Double Scythe
  applySkin: (skin: WeaponSkinSpec | null) => void;
  dispose: () => void;
}

function rBox(
  w: number,
  h: number,
  d: number,
  radius?: number,
  segments = 3
): RoundedBoxGeometry {
  const maxR = Math.min(w, h, d) * 0.44;
  const r = Math.min(radius ?? Math.min(w, h, d) * 0.28, maxR);
  return new RoundedBoxGeometry(w, h, d, segments, r);
}

function createStarburstTexture(tintHex: string): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Lush soft radial bloom halo
  const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, 122);
  halo.addColorStop(0, 'rgba(255, 255, 255, 1)');
  halo.addColorStop(0.18, 'rgba(255, 255, 255, 0.92)');
  halo.addColorStop(0.38, `${tintHex}cc`);
  halo.addColorStop(0.68, `${tintHex}33`);
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Soft rounded elliptical plasma petals (no sharp triangular spikes)
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    const petalGrad = ctx.createRadialGradient(34, 0, 2, 42, 0, 62);
    petalGrad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    petalGrad.addColorStop(0.45, `${tintHex}88`);
    petalGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = petalGrad;
    ctx.beginPath();
    ctx.ellipse(42, 0, 56, 17, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Soft glowing inner shock ring + hot incandescent center orb
  ctx.save();
  ctx.strokeStyle = `${tintHex}66`;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 44, 0, Math.PI * 2);
  ctx.stroke();

  const core = ctx.createRadialGradient(cx, cy, 1, cx, cy, 34);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(0.5, 'rgba(255, 255, 255, 0.92)');
  core.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWeaponViewModel(weaponId: WeaponId): WeaponViewModel {
  const spec = WEAPONS[weaponId];
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const darkPolymer = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x18202c,
      roughness: 0.56,
      metalness: 0.22,
      clearcoat: 0.24,
      clearcoatRoughness: 0.42,
    })
  );
  const woodStock = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x8b4513,
      roughness: 0.58,
      metalness: 0.06,
      clearcoat: 0.42,
      clearcoatRoughness: 0.32,
    })
  );
  const tanPolymer = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xc29b61,
      roughness: 0.46,
      metalness: 0.16,
      clearcoat: 0.3,
      clearcoatRoughness: 0.38,
    })
  );
  const brushedSteel = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xb2c2d6,
      roughness: 0.2,
      metalness: 0.9,
      clearcoat: 0.32,
      clearcoatRoughness: 0.18,
    })
  );
  const gunmetal = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x334155,
      roughness: 0.34,
      metalness: 0.78,
      clearcoat: 0.28,
      clearcoatRoughness: 0.28,
    })
  );
  const brassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdfb254,
      roughness: 0.24,
      metalness: 0.9,
      clearcoat: 0.38,
      clearcoatRoughness: 0.16,
    })
  );
  const visorGlass = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      roughness: 0.08,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.42,
    })
  );
  const accentEmissive = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: spec.accentHex,
      emissive: spec.accentHex,
      emissiveIntensity: 1.65,
      roughness: 0.2,
      metalness: 0.22,
      clearcoat: 0.75,
      clearcoatRoughness: 0.12,
    })
  );

  const addPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    parent: THREE.Object3D = group
  ) => {
    const mesh = new THREE.Mesh(trackGeo(geo), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    parent.add(mesh);
    return mesh;
  };

  const muzzlePoint = new THREE.Object3D();
  let spinPart: THREE.Object3D | undefined;
  let drawPart: THREE.Object3D | undefined;
  let limbTop: THREE.Object3D | undefined;
  let limbBot: THREE.Object3D | undefined;
  let boltPart: THREE.Object3D | undefined;
  let boltRestZ: number | undefined;
  let magPart: THREE.Object3D | undefined;
  let magRestPos: [number, number, number] | undefined;
  let chargePart: THREE.Object3D | undefined;
  let leftPart: THREE.Object3D | undefined;
  let rightPart: THREE.Object3D | undefined;
  let hipPos: [number, number, number] = [0.23, -0.21, -0.44];
  let adsPos: [number, number, number] = [0, -0.06, -0.42];

  if (weaponId === 'ak47') {
    // Rounded stamped steel receiver + smooth contoured dust cover
    addPart(rBox(0.082, 0.092, 0.4, 0.022), gunmetal, 0, 0, 0);
    addPart(new THREE.CylinderGeometry(0.036, 0.038, 0.32, 16, 1, false, -Math.PI * 0.4, Math.PI * 0.8), brushedSteel, 0, 0.036, 0.01, Math.PI / 2, 0, 0);
    // Rounded wood handguard + gas tube + slant muzzle brake
    addPart(rBox(0.074, 0.078, 0.23, 0.024), woodStock, 0, 0.004, -0.31);
    addPart(new THREE.CylinderGeometry(0.015, 0.015, 0.35, 16), brushedSteel, 0, 0.012, -0.54, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.022, 0.018, 0.06, 16), gunmetal, 0, 0.012, -0.71, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 14), gunmetal, 0, 0.036, -0.42, Math.PI / 2);
    // Reciprocating bolt carrier + rounded charging handle
    boltPart = addPart(rBox(0.03, 0.026, 0.12, 0.009), brushedSteel, 0.044, 0.022, -0.03);
    boltRestZ = -0.03;
    // Open front sight ears + glowing bead post
    addPart(rBox(0.006, 0.028, 0.016, 0.0025, 2), brushedSteel, -0.016, 0.056, -0.66);
    addPart(rBox(0.006, 0.028, 0.016, 0.0025, 2), brushedSteel, 0.016, 0.056, -0.66);
    chargePart = addPart(new THREE.CapsuleGeometry(0.0038, 0.014, 6, 10), accentEmissive, 0, 0.056, -0.66);
    addPart(rBox(0.01, 0.016, 0.02, 0.003, 2), gunmetal, -0.014, 0.056, -0.14);
    addPart(rBox(0.01, 0.016, 0.02, 0.003, 2), gunmetal, 0.014, 0.056, -0.14);
    // Curved rounded steel banana magazine
    const magGrp = new THREE.Group();
    magGrp.position.set(0, -0.1, -0.05);
    addPart(rBox(0.044, 0.16, 0.072, 0.014), brushedSteel, 0, 0, 0, 0.2, 0, 0, magGrp);
    addPart(rBox(0.042, 0.12, 0.068, 0.014), brushedSteel, 0, -0.11, -0.04, 0.42, 0, 0, magGrp);
    addPart(rBox(0.046, 0.018, 0.074, 0.007), accentEmissive, 0, -0.16, -0.065, 0.42, 0, 0, magGrp);
    group.add(magGrp);
    magPart = magGrp;
    magRestPos = [0, -0.1, -0.05];
    // Rounded trigger guard ring, ergonomic grip & contoured wood stock
    addPart(new THREE.TorusGeometry(0.024, 0.0045, 8, 16, Math.PI), gunmetal, 0, -0.046, 0.06, 0, Math.PI / 2, Math.PI);
    addPart(rBox(0.05, 0.115, 0.062, 0.018), woodStock, 0, -0.095, 0.12, -0.28);
    addPart(rBox(0.064, 0.1, 0.23, 0.022), woodStock, 0, -0.02, 0.3);
    addPart(rBox(0.068, 0.106, 0.024, 0.009), darkPolymer, 0, -0.02, 0.415);
    muzzlePoint.position.set(0, 0.012, -0.74);
    hipPos = [0.23, -0.21, -0.46];
    adsPos = [0, -0.064, -0.56];
  } else if (weaponId === 'scar') {
    addPart(rBox(0.088, 0.104, 0.46, 0.026), tanPolymer, 0, 0.005, -0.04);
    addPart(rBox(0.076, 0.085, 0.24, 0.022), tanPolymer, 0, 0.01, -0.35);
    // Rounded side rail trim + suppressor/muzzle brake
    addPart(rBox(0.096, 0.016, 0.24, 0.006), darkPolymer, 0, 0.015, -0.34);
    addPart(new THREE.CylinderGeometry(0.016, 0.016, 0.3, 16), gunmetal, 0, 0.014, -0.56, Math.PI / 2);
    addPart(new THREE.CapsuleGeometry(0.024, 0.055, 8, 16), darkPolymer, 0, 0.014, -0.7, Math.PI / 2);
    // Charging handle bolt
    boltPart = addPart(new THREE.CapsuleGeometry(0.009, 0.026, 6, 12), brushedSteel, -0.05, 0.032, -0.2, 0, 0, Math.PI / 2);
    boltRestZ = -0.2;
    // Magazine
    const magGrp = new THREE.Group();
    magGrp.position.set(0, -0.11, -0.04);
    addPart(rBox(0.05, 0.16, 0.075, 0.015), darkPolymer, 0, 0, 0, 0.12, 0, 0, magGrp);
    addPart(rBox(0.054, 0.022, 0.08, 0.008), accentEmissive, 0, -0.08, -0.01, 0.12, 0, 0, magGrp);
    group.add(magGrp);
    magPart = magGrp;
    magRestPos = [0, -0.11, -0.04];

    addPart(rBox(0.052, 0.11, 0.062, 0.018), darkPolymer, 0, -0.095, 0.13, -0.26);
    addPart(rBox(0.07, 0.11, 0.24, 0.022), tanPolymer, 0, -0.015, 0.31);
    addPart(rBox(0.074, 0.06, 0.12, 0.02), darkPolymer, 0, 0.035, 0.32);
    // Sleek rounded holo sight frame + clear tint glass
    addPart(rBox(0.046, 0.014, 0.11, 0.005, 2), gunmetal, 0, 0.062, -0.06);
    addPart(rBox(0.008, 0.042, 0.09, 0.003, 2), gunmetal, -0.02, 0.085, -0.06);
    addPart(rBox(0.008, 0.042, 0.09, 0.003, 2), gunmetal, 0.02, 0.085, -0.06);
    addPart(rBox(0.048, 0.008, 0.09, 0.003, 2), gunmetal, 0, 0.107, -0.06);
    addPart(rBox(0.034, 0.036, 0.004, 0.0015, 2), visorGlass, 0, 0.085, -0.08);
    chargePart = addPart(new THREE.SphereGeometry(0.0042, 12, 10), accentEmissive, 0, 0.084, -0.06);
    muzzlePoint.position.set(0, 0.014, -0.76);
    hipPos = [0.23, -0.21, -0.46];
    adsPos = [0, -0.084, -0.56];
  } else if (weaponId === 'smg') {
    addPart(rBox(0.078, 0.095, 0.34, 0.026), darkPolymer, 0, 0, 0.02);
    addPart(rBox(0.068, 0.072, 0.16, 0.022), gunmetal, 0, 0.005, -0.22);
    // Smooth suppressed barrel + rounded muzzle cap
    addPart(new THREE.CapsuleGeometry(0.026, 0.15, 8, 18), brushedSteel, 0, 0.008, -0.37, Math.PI / 2);
    boltPart = addPart(rBox(0.028, 0.02, 0.055, 0.007, 2), brushedSteel, -0.042, 0.024, -0.14);
    boltRestZ = -0.14;
    // Extended SMG stick mag
    const magGrp = new THREE.Group();
    magGrp.position.set(0, -0.13, -0.14);
    addPart(rBox(0.04, 0.22, 0.052, 0.013), gunmetal, 0, 0, 0, 0.14, 0, 0, magGrp);
    addPart(rBox(0.044, 0.024, 0.056, 0.009), accentEmissive, 0, -0.11, -0.015, 0.14, 0, 0, magGrp);
    group.add(magGrp);
    magPart = magGrp;
    magRestPos = [0, -0.13, -0.14];

    addPart(rBox(0.05, 0.1, 0.058, 0.018), darkPolymer, 0, -0.09, 0.08, -0.22);
    addPart(rBox(0.036, 0.012, 0.06, 0.004, 2), gunmetal, 0, 0.052, -0.04);
    addPart(new THREE.TorusGeometry(0.02, 0.0042, 10, 24), gunmetal, 0, 0.074, -0.04);
    addPart(new THREE.SphereGeometry(0.0036, 12, 10), accentEmissive, 0, 0.074, -0.04);
    chargePart = addPart(rBox(0.082, 0.015, 0.28, 0.006, 2), accentEmissive, 0, 0.018, -0.02);
    // Folding rounded stock
    addPart(new THREE.CylinderGeometry(0.0085, 0.0085, 0.16, 12), brushedSteel, 0, 0.01, 0.26, Math.PI / 2);
    addPart(rBox(0.024, 0.092, 0.028, 0.009), darkPolymer, 0, -0.02, 0.34);
    muzzlePoint.position.set(0, 0.008, -0.47);
    hipPos = [0.22, -0.2, -0.4];
    adsPos = [0, -0.074, -0.36];
  } else if (weaponId === 'burst') {
    addPart(rBox(0.084, 0.1, 0.42, 0.026), darkPolymer, 0, 0, 0);
    addPart(rBox(0.072, 0.076, 0.26, 0.022), gunmetal, 0, 0.006, -0.33);
    addPart(new THREE.CylinderGeometry(0.016, 0.016, 0.26, 16), brushedSteel, 0, 0.01, -0.54, Math.PI / 2);
    addPart(rBox(0.038, 0.04, 0.072, 0.012), gunmetal, 0, 0.01, -0.66);
    boltPart = addPart(rBox(0.026, 0.02, 0.08, 0.007, 2), brushedSteel, 0.044, 0.026, -0.06);
    boltRestZ = -0.06;

    const magGrp = new THREE.Group();
    magGrp.position.set(0, -0.12, -0.04);
    addPart(rBox(0.05, 0.17, 0.07, 0.015), gunmetal, 0, 0, 0, 0.15, 0, 0, magGrp);
    addPart(rBox(0.052, 0.025, 0.072, 0.009), accentEmissive, 0, -0.08, -0.012, 0.15, 0, 0, magGrp);
    group.add(magGrp);
    magPart = magGrp;
    magRestPos = [0, -0.12, -0.04];

    addPart(rBox(0.054, 0.11, 0.065, 0.018), darkPolymer, 0, -0.095, 0.12, -0.25);
    addPart(rBox(0.066, 0.1, 0.2, 0.022), darkPolymer, 0, -0.01, 0.28);
    addPart(rBox(0.04, 0.012, 0.1, 0.005, 2), gunmetal, 0, 0.055, -0.04);
    addPart(new THREE.TorusGeometry(0.022, 0.0045, 10, 24), gunmetal, 0, 0.08, -0.04);
    addPart(new THREE.SphereGeometry(0.0038, 12, 10), accentEmissive, 0, 0.08, -0.04);
    chargePart = addPart(rBox(0.088, 0.014, 0.34, 0.006, 2), accentEmissive, 0, 0.025, -0.12);
    muzzlePoint.position.set(0, 0.01, -0.71);
    hipPos = [0.23, -0.21, -0.44];
    adsPos = [0, -0.08, -0.52];
  } else if (weaponId === 'lmg') {
    addPart(rBox(0.105, 0.115, 0.46, 0.03), gunmetal, 0, 0, 0.02);
    addPart(rBox(0.086, 0.085, 0.3, 0.024), darkPolymer, 0, 0.008, -0.34);
    addPart(new THREE.CylinderGeometry(0.02, 0.02, 0.38, 16), brushedSteel, 0, 0.014, -0.62, Math.PI / 2);
    // Smooth barrel cooling shroud + collar rings
    addPart(new THREE.CapsuleGeometry(0.036, 0.18, 8, 18), gunmetal, 0, 0.014, -0.52, Math.PI / 2);
    boltPart = addPart(rBox(0.034, 0.026, 0.07, 0.009), brushedSteel, 0.056, 0.028, -0.06);
    boltRestZ = -0.06;
    // Rounded ammo box drum + brass bullet belt strip
    const magGrp = new THREE.Group();
    magGrp.position.set(0, -0.11, -0.06);
    addPart(rBox(0.142, 0.132, 0.142, 0.03), gunmetal, 0, 0, 0, 0, 0, 0, magGrp);
    addPart(rBox(0.146, 0.024, 0.146, 0.009), accentEmissive, 0, 0, 0, 0, 0, 0, magGrp);
    for (let b = 0; b < 4; b++) {
      addPart(new THREE.CapsuleGeometry(0.0075, 0.028, 6, 10), brassMat, 0.065, 0.08, -0.04 + b * 0.025, 0, 0, Math.PI / 2, magGrp);
    }
    group.add(magGrp);
    magPart = magGrp;
    magRestPos = [0, -0.11, -0.06];

    addPart(rBox(0.056, 0.11, 0.066, 0.018), darkPolymer, 0, -0.1, 0.14, -0.25);
    addPart(rBox(0.078, 0.11, 0.22, 0.024), darkPolymer, 0, -0.015, 0.32);
    addPart(rBox(0.008, 0.028, 0.04, 0.003, 2), brushedSteel, -0.018, 0.072, -0.05);
    addPart(rBox(0.008, 0.028, 0.04, 0.003, 2), brushedSteel, 0.018, 0.072, -0.05);
    chargePart = addPart(new THREE.SphereGeometry(0.0042, 12, 10), accentEmissive, 0, 0.075, -0.46);
    muzzlePoint.position.set(0, 0.014, -0.82);
    hipPos = [0.25, -0.23, -0.48];
    adsPos = [0, -0.082, -0.56];
  } else if (weaponId === 'minigun') {
    addPart(rBox(0.152, 0.144, 0.36, 0.044), darkPolymer, 0, -0.02, 0.05);
    const drum = addPart(new THREE.CapsuleGeometry(0.088, 0.12, 10, 20), gunmetal, 0, -0.1, -0.04, Math.PI / 2);
    magPart = drum;
    magRestPos = [0, -0.1, -0.04];
    chargePart = addPart(rBox(0.052, 0.12, 0.062, 0.018), accentEmissive, 0, 0.08, 0.05);
    addPart(new THREE.TorusGeometry(0.07, 0.015, 12, 24), gunmetal, 0, 0.09, -0.14);

    const cluster = new THREE.Group();
    cluster.position.set(0, -0.01, -0.18);
    addPart(new THREE.CylinderGeometry(0.068, 0.068, 0.04, 20), brushedSteel, 0, 0, -0.16, Math.PI / 2, 0, 0, cluster);
    addPart(new THREE.TorusGeometry(0.066, 0.014, 10, 24), accentEmissive, 0, 0, -0.48, 0, 0, 0, cluster);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      addPart(
        new THREE.CylinderGeometry(0.013, 0.013, 0.64, 12),
        brushedSteel,
        Math.cos(ang) * 0.042,
        Math.sin(ang) * 0.042,
        -0.32,
        Math.PI / 2,
        0,
        0,
        cluster
      );
    }
    group.add(cluster);
    spinPart = cluster;
    muzzlePoint.position.set(0, -0.01, -0.84);
    hipPos = [0.26, -0.25, -0.46];
    adsPos = [0.09, -0.16, -0.4];
  } else if (weaponId === 'shawty') {
    addPart(rBox(0.092, 0.088, 0.22, 0.026), gunmetal, 0, 0, 0.05);
    addPart(new THREE.CylinderGeometry(0.022, 0.022, 0.42, 18), brushedSteel, -0.022, 0.02, -0.26, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.022, 0.022, 0.42, 18), brushedSteel, 0.022, 0.02, -0.26, Math.PI / 2);
    addPart(new THREE.SphereGeometry(0.0055, 12, 10), accentEmissive, 0, 0.046, -0.45);
    // Smooth rounded sliding pump forend
    boltPart = addPart(rBox(0.088, 0.058, 0.18, 0.022), woodStock, 0, -0.018, -0.16);
    boltRestZ = -0.16;
    // Side shell saddle with rounded brass shells
    const shells = new THREE.Group();
    shells.position.set(-0.052, 0.01, 0.04);
    for (let s = 0; s < 3; s++) {
      addPart(new THREE.CapsuleGeometry(0.009, 0.032, 6, 12), brassMat, 0, 0, -0.03 + s * 0.03, 0, 0, 0, shells);
    }
    group.add(shells);
    magPart = shells;
    magRestPos = [-0.052, 0.01, 0.04];

    addPart(rBox(0.062, 0.11, 0.08, 0.022), woodStock, 0, -0.06, 0.18, -0.55);
    chargePart = addPart(rBox(0.096, 0.014, 0.16, 0.006, 2), accentEmissive, 0, 0.015, 0.04);
    muzzlePoint.position.set(0, 0.02, -0.48);
    hipPos = [0.22, -0.2, -0.42];
    adsPos = [0, -0.052, -0.38];
  } else if (weaponId === 'sniper') {
    addPart(rBox(0.086, 0.105, 0.5, 0.028), gunmetal, 0, 0, 0.02);
    addPart(new THREE.CylinderGeometry(0.017, 0.02, 0.68, 18), brushedSteel, 0, 0.015, -0.56, Math.PI / 2);
    // Chamfered tank muzzle brake
    addPart(rBox(0.048, 0.052, 0.095, 0.014), brushedSteel, 0, 0.015, -0.9, 0);
    // Smooth high-res scope tube + flared bell + rings + glowing lens
    addPart(new THREE.CylinderGeometry(0.028, 0.028, 0.34, 22), darkPolymer, 0, 0.088, -0.04, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.038, 0.03, 0.075, 22), brushedSteel, 0, 0.088, -0.22, Math.PI / 2);
    addPart(new THREE.TorusGeometry(0.031, 0.007, 10, 20), gunmetal, 0, 0.088, -0.12);
    addPart(new THREE.TorusGeometry(0.031, 0.007, 10, 20), gunmetal, 0, 0.088, 0.06);
    addPart(rBox(0.024, 0.032, 0.024, 0.007, 2), gunmetal, 0, 0.058, -0.12);
    addPart(rBox(0.024, 0.032, 0.024, 0.007, 2), gunmetal, 0, 0.058, 0.06);
    addPart(new THREE.SphereGeometry(0.026, 16, 12), accentEmissive, 0, 0.088, -0.254);
    // Bolt handle with spherical knob + Sniper mag
    const boltGrp = new THREE.Group();
    boltGrp.position.set(0.055, 0.032, 0.04);
    addPart(new THREE.CylinderGeometry(0.009, 0.011, 0.065, 12), brushedSteel, 0, 0, 0, 0, 0, Math.PI / 2.2, boltGrp);
    addPart(new THREE.SphereGeometry(0.016, 14, 12), brushedSteel, 0.034, -0.005, 0, 0, 0, 0, boltGrp);
    group.add(boltGrp);
    boltPart = boltGrp;
    boltRestZ = 0.04;

    const magGrp = new THREE.Group();
    magGrp.position.set(0, -0.1, -0.04);
    addPart(rBox(0.052, 0.13, 0.09, 0.016), gunmetal, 0, 0, 0, 0, 0, 0, magGrp);
    addPart(rBox(0.056, 0.02, 0.094, 0.008), accentEmissive, 0, -0.06, 0, 0, 0, 0, magGrp);
    group.add(magGrp);
    magPart = magGrp;
    magRestPos = [0, -0.1, -0.04];

    // Folding bipod legs under barrel
    addPart(new THREE.CapsuleGeometry(0.0085, 0.15, 6, 10), brushedSteel, -0.035, -0.025, -0.44, Math.PI / 2);
    addPart(new THREE.CapsuleGeometry(0.0085, 0.15, 6, 10), brushedSteel, 0.035, -0.025, -0.44, Math.PI / 2);
    chargePart = addPart(rBox(0.092, 0.016, 0.44, 0.006, 2), accentEmissive, 0, 0.015, -0.02);
    addPart(rBox(0.068, 0.11, 0.24, 0.024), darkPolymer, 0, -0.015, 0.36);
    muzzlePoint.position.set(0, 0.015, -0.95);
    hipPos = [0.24, -0.22, -0.48];
    adsPos = [0, -0.088, -0.58];
  } else if (weaponId === 'rpg') {
    addPart(new THREE.CylinderGeometry(0.066, 0.066, 0.86, 22), gunmetal, 0, 0.02, -0.1, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.078, 0.068, 0.12, 22), brushedSteel, 0, 0.02, -0.54, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.08, 0.065, 0.14, 22), darkPolymer, 0, 0.02, 0.34, Math.PI / 2);
    // Smooth heat-shield wooden grip sleeve
    addPart(new THREE.CapsuleGeometry(0.072, 0.16, 8, 20), woodStock, 0, 0.02, 0.02, Math.PI / 2);
    const warhead = addPart(new THREE.CapsuleGeometry(0.056, 0.12, 10, 18), accentEmissive, 0, 0.02, -0.68, Math.PI / 2);
    magPart = warhead;
    magRestPos = [0, 0.02, -0.68];
    chargePart = warhead;
    addPart(new THREE.TorusGeometry(0.017, 0.004, 10, 22), accentEmissive, -0.075, 0.065, -0.28);
    addPart(rBox(0.05, 0.12, 0.06, 0.018), darkPolymer, 0, -0.09, -0.1, -0.15);
    addPart(rBox(0.05, 0.11, 0.06, 0.018), darkPolymer, 0, -0.085, 0.12, -0.1);
    muzzlePoint.position.set(0, 0.02, -0.78);
    hipPos = [0.26, -0.21, -0.48];
    adsPos = [0.075, -0.065, -0.6];
  } else if (weaponId === 'gl') {
    addPart(rBox(0.084, 0.096, 0.3, 0.026), darkPolymer, 0, 0, 0.04);
    const drum = addPart(new THREE.CylinderGeometry(0.068, 0.068, 0.16, 22), gunmetal, 0, 0.005, -0.16, Math.PI / 2);
    magPart = drum;
    magRestPos = [0, 0.005, -0.16];
    addPart(new THREE.CylinderGeometry(0.032, 0.032, 0.3, 20), brushedSteel, 0, 0.015, -0.39, Math.PI / 2);
    chargePart = addPart(new THREE.TorusGeometry(0.034, 0.008, 10, 22), accentEmissive, 0, 0.015, -0.54);
    addPart(rBox(0.007, 0.03, 0.012, 0.003, 2), gunmetal, -0.016, 0.068, -0.14);
    addPart(rBox(0.007, 0.03, 0.012, 0.003, 2), gunmetal, 0.016, 0.068, -0.14);
    addPart(new THREE.SphereGeometry(0.004, 12, 10), accentEmissive, 0, 0.068, -0.45);
    addPart(rBox(0.05, 0.11, 0.062, 0.018), darkPolymer, 0, -0.09, 0.12, -0.25);
    addPart(rBox(0.058, 0.09, 0.2, 0.02), darkPolymer, 0, -0.01, 0.26);
    muzzlePoint.position.set(0, 0.015, -0.56);
    hipPos = [0.24, -0.21, -0.44];
    adsPos = [0, -0.068, -0.52];
  } else if (weaponId === 'bow') {
    // Sculpted Compound Bow with rounded riser, flexing limbs, smooth cams & glowing sight ring
    addPart(rBox(0.038, 0.34, 0.052, 0.014), darkPolymer, 0.055, 0, -0.18);
    addPart(new THREE.CapsuleGeometry(0.013, 0.2, 6, 14), gunmetal, 0.055, -0.06, -0.3, Math.PI / 2);

    const topGrp = new THREE.Group();
    topGrp.position.set(0.055, 0.16, -0.16);
    addPart(rBox(0.026, 0.26, 0.04, 0.01), gunmetal, 0, 0.12, 0.04, -0.45, 0, 0, topGrp);
    addPart(new THREE.CylinderGeometry(0.036, 0.036, 0.02, 20), accentEmissive, 0, 0.23, 0.12, 0, 0, Math.PI / 2, topGrp);
    group.add(topGrp);
    limbTop = topGrp;

    const botGrp = new THREE.Group();
    botGrp.position.set(0.055, -0.16, -0.16);
    addPart(rBox(0.026, 0.26, 0.04, 0.01), gunmetal, 0, -0.12, 0.04, 0.45, 0, 0, botGrp);
    addPart(new THREE.CylinderGeometry(0.036, 0.036, 0.02, 20), accentEmissive, 0, -0.23, 0.12, 0, 0, Math.PI / 2, botGrp);
    group.add(botGrp);
    limbBot = botGrp;

    addPart(rBox(0.045, 0.012, 0.016, 0.004, 2), gunmetal, 0.035, 0.055, -0.22);
    chargePart = addPart(new THREE.TorusGeometry(0.026, 0.0048, 10, 24), accentEmissive, 0, 0.055, -0.22);

    const arrowGroup = new THREE.Group();
    arrowGroup.position.set(0.025, 0.02, -0.04);
    addPart(new THREE.CylinderGeometry(0.007, 0.007, 0.56, 12), brushedSteel, 0, 0, -0.22, Math.PI / 2, 0, 0, arrowGroup);
    addPart(new THREE.ConeGeometry(0.018, 0.075, 12), accentEmissive, 0, 0, -0.52, -Math.PI / 2, 0, 0, arrowGroup);
    // Smooth rounded arrow fletching vanes
    addPart(rBox(0.028, 0.004, 0.08, 0.0018, 2), accentEmissive, 0, 0, 0.03, 0, 0, 0, arrowGroup);
    addPart(rBox(0.004, 0.028, 0.08, 0.0018, 2), accentEmissive, 0, 0, 0.03, 0, 0, 0, arrowGroup);
    group.add(arrowGroup);
    drawPart = arrowGroup;
    muzzlePoint.position.set(0.02, 0.02, -0.56);
    hipPos = [0.22, -0.18, -0.42];
    adsPos = [0, -0.055, -0.42];
  } else if (weaponId === 'paintball') {
    addPart(rBox(0.066, 0.076, 0.34, 0.024), darkPolymer, 0, 0.01, -0.04);
    addPart(new THREE.CylinderGeometry(0.018, 0.018, 0.28, 18), brushedSteel, 0, 0.022, -0.34, Math.PI / 2);
    boltPart = addPart(new THREE.CapsuleGeometry(0.014, 0.06, 6, 14), brushedSteel, 0, 0.048, 0.04, Math.PI / 2);
    boltRestZ = 0.04;
    addPart(new THREE.CapsuleGeometry(0.016, 0.025, 6, 12), gunmetal, 0.04, 0.055, -0.06, 0, 0, -0.45);
    const hopper = addPart(new THREE.SphereGeometry(0.074, 20, 16), accentEmissive, 0.088, 0.095, -0.06);
    chargePart = hopper;
    addPart(new THREE.SphereGeometry(0.0045, 12, 10), accentEmissive, 0, 0.058, -0.18);
    const airTank = addPart(new THREE.CapsuleGeometry(0.035, 0.14, 8, 18), gunmetal, 0, -0.06, 0.18, Math.PI / 2);
    magPart = airTank;
    magRestPos = [0, -0.06, 0.18];
    addPart(rBox(0.048, 0.11, 0.056, 0.018), darkPolymer, 0, -0.08, 0.04, -0.2);
    muzzlePoint.position.set(0, 0.022, -0.49);
    hipPos = [0.22, -0.2, -0.42];
    adsPos = [0, -0.06, -0.4];
  } else if (weaponId === 'pistol') {
    // Sleek beveled reciprocating slide + glowing dot sights
    const slideGrp = new THREE.Group();
    slideGrp.position.set(0, 0.025, -0.04);
    addPart(rBox(0.058, 0.064, 0.26, 0.016), brushedSteel, 0, 0, 0, 0, 0, 0, slideGrp);
    addPart(rBox(0.01, 0.014, 0.014, 0.004, 2), gunmetal, -0.014, 0.039, 0.11, 0, 0, 0, slideGrp);
    addPart(rBox(0.01, 0.014, 0.014, 0.004, 2), gunmetal, 0.014, 0.039, 0.11, 0, 0, 0, slideGrp);
    chargePart = addPart(new THREE.SphereGeometry(0.005, 12, 10), accentEmissive, 0, 0.04, -0.11, 0, 0, 0, slideGrp);
    group.add(slideGrp);
    boltPart = slideGrp;
    boltRestZ = -0.04;

    addPart(rBox(0.052, 0.042, 0.22, 0.014), darkPolymer, 0, -0.015, -0.02);
    addPart(new THREE.CylinderGeometry(0.012, 0.012, 0.04, 16), gunmetal, 0, 0.022, -0.18, Math.PI / 2);
    addPart(rBox(0.048, 0.12, 0.062, 0.018), darkPolymer, 0, -0.08, 0.06, -0.24);
    const magGrp = new THREE.Group();
    magGrp.position.set(0, -0.085, 0.06);
    addPart(rBox(0.04, 0.11, 0.05, 0.012), brushedSteel, 0, 0, 0, -0.24, 0, 0, magGrp);
    group.add(magGrp);
    magPart = magGrp;
    magRestPos = [0, -0.085, 0.06];

    muzzlePoint.position.set(0, 0.022, -0.2);
    hipPos = [0.22, -0.19, -0.38];
    adsPos = [0, -0.066, -0.34];
  } else if (weaponId === 'deagle') {
    const slideGrp = new THREE.Group();
    slideGrp.position.set(0, 0.028, -0.06);
    addPart(rBox(0.07, 0.082, 0.33, 0.02), brushedSteel, 0, 0, 0, 0, 0, 0, slideGrp);
    addPart(rBox(0.01, 0.016, 0.016, 0.004, 2), gunmetal, -0.016, 0.048, 0.14, 0, 0, 0, slideGrp);
    addPart(rBox(0.01, 0.016, 0.016, 0.004, 2), gunmetal, 0.016, 0.048, 0.14, 0, 0, 0, slideGrp);
    chargePart = addPart(new THREE.SphereGeometry(0.006, 12, 10), accentEmissive, 0, 0.05, -0.14, 0, 0, 0, slideGrp);
    group.add(slideGrp);
    boltPart = slideGrp;
    boltRestZ = -0.06;

    addPart(rBox(0.06, 0.046, 0.28, 0.015), gunmetal, 0, -0.02, -0.03);
    addPart(rBox(0.054, 0.135, 0.068, 0.02), darkPolymer, 0, -0.088, 0.07, -0.26);
    const magGrp = new THREE.Group();
    magGrp.position.set(0, -0.095, 0.07);
    addPart(rBox(0.046, 0.125, 0.056, 0.014), brushedSteel, 0, 0, 0, -0.26, 0, 0, magGrp);
    group.add(magGrp);
    magPart = magGrp;
    magRestPos = [0, -0.095, 0.07];

    muzzlePoint.position.set(0, 0.025, -0.24);
    hipPos = [0.22, -0.19, -0.4];
    adsPos = [0, -0.078, -0.36];
  } else if (weaponId === 'revolver') {
    addPart(rBox(0.052, 0.064, 0.18, 0.018), brushedSteel, 0, 0.015, 0.01);
    const cyl = addPart(new THREE.CylinderGeometry(0.039, 0.039, 0.086, 20), gunmetal, 0, 0.02, -0.02, Math.PI / 2);
    magPart = cyl;
    magRestPos = [0, 0.02, -0.02];
    boltPart = addPart(rBox(0.016, 0.028, 0.025, 0.006, 2), brushedSteel, 0, 0.05, 0.08, -0.45);
    boltRestZ = 0.08;
    addPart(new THREE.CylinderGeometry(0.016, 0.016, 0.24, 18), brushedSteel, 0, 0.03, -0.18, Math.PI / 2);
    addPart(rBox(0.044, 0.12, 0.062, 0.018), woodStock, 0, -0.07, 0.09, -0.35);
    addPart(rBox(0.008, 0.012, 0.014, 0.003, 2), gunmetal, -0.012, 0.052, 0.07);
    addPart(rBox(0.008, 0.012, 0.014, 0.003, 2), gunmetal, 0.012, 0.052, 0.07);
    chargePart = addPart(new THREE.SphereGeometry(0.0055, 12, 10), accentEmissive, 0, 0.054, -0.28);
    muzzlePoint.position.set(0, 0.03, -0.31);
    hipPos = [0.22, -0.19, -0.38];
    adsPos = [0, -0.056, -0.36];
  } else if (weaponId === 'shuriken') {
    const star = new THREE.Group();
    star.position.set(0, 0.02, -0.12);
    addPart(new THREE.TorusGeometry(0.042, 0.012, 10, 24), gunmetal, 0, 0, 0, 0.5, 0.2, 0, star);
    addPart(new THREE.CylinderGeometry(0.052, 0.052, 0.012, 20), gunmetal, 0, 0, 0, 0.5, 0.2, 0, star);
    addPart(new THREE.ConeGeometry(0.024, 0.09, 10), brushedSteel, 0, 0.07, 0, 0, 0, 0, star);
    addPart(new THREE.ConeGeometry(0.024, 0.09, 10), brushedSteel, 0, -0.07, 0, Math.PI, 0, 0, star);
    addPart(new THREE.ConeGeometry(0.024, 0.09, 10), accentEmissive, 0.07, 0, 0, 0, 0, -Math.PI / 2, star);
    chargePart = addPart(new THREE.ConeGeometry(0.024, 0.09, 10), accentEmissive, -0.07, 0, 0, 0, 0, Math.PI / 2, star);
    group.add(star);
    spinPart = star;
    muzzlePoint.position.set(0, 0.02, -0.2);
    hipPos = [0.23, -0.2, -0.38];
    adsPos = [0.23, -0.2, -0.38];
  } else if (weaponId === 'uzi') {
    addPart(rBox(0.068, 0.088, 0.22, 0.022), gunmetal, 0, 0.02, -0.02);
    boltPart = addPart(rBox(0.024, 0.02, 0.045, 0.007, 2), brushedSteel, 0, 0.068, -0.02);
    boltRestZ = -0.02;
    addPart(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 16), brushedSteel, 0, 0.022, -0.19, Math.PI / 2);
    addPart(rBox(0.048, 0.17, 0.058, 0.018), darkPolymer, 0, -0.095, 0.02, -0.08);
    const magGrp = new THREE.Group();
    magGrp.position.set(0, -0.18, 0.01);
    chargePart = addPart(rBox(0.034, 0.12, 0.042, 0.012), accentEmissive, 0, 0, 0, -0.08, 0, 0, magGrp);
    group.add(magGrp);
    magPart = magGrp;
    magRestPos = [0, -0.18, 0.01];
    addPart(rBox(0.008, 0.014, 0.014, 0.003, 2), gunmetal, -0.013, 0.072, 0.06);
    addPart(rBox(0.008, 0.014, 0.014, 0.003, 2), gunmetal, 0.013, 0.072, 0.06);
    addPart(new THREE.SphereGeometry(0.005, 12, 10), accentEmissive, 0, 0.072, -0.1);
    muzzlePoint.position.set(0, 0.022, -0.27);
    hipPos = [0.22, -0.19, -0.36];
    adsPos = [0, -0.074, -0.34];
  } else if (weaponId === 'karambit') {
    // Smooth finger ring, ergonomic curved grip & swept crescent claw blade
    addPart(new THREE.TorusGeometry(0.032, 0.01, 12, 24), brushedSteel, 0, -0.11, 0.06);
    addPart(new THREE.CapsuleGeometry(0.018, 0.11, 8, 16), darkPolymer, 0, -0.02, 0.03, 0.25);
    addPart(new THREE.TorusGeometry(0.115, 0.014, 10, 22, Math.PI * 0.72), brushedSteel, 0, 0.11, -0.08, 0.25, Math.PI / 2, 0.1);
    chargePart = addPart(new THREE.TorusGeometry(0.125, 0.007, 10, 22, Math.PI * 0.68), accentEmissive, 0, 0.11, -0.08, 0.25, Math.PI / 2, 0.12);
    muzzlePoint.position.set(0, 0.18, -0.08);
    hipPos = [0.26, -0.24, -0.4];
    adsPos = [0.26, -0.24, -0.4];
  } else if (weaponId === 'scythe') {
    // Sleek rounded staff, ornamental rings & sweeping crescent scythe blade
    addPart(new THREE.CapsuleGeometry(0.019, 0.72, 8, 16), darkPolymer, 0, 0.16, -0.04, -0.18);
    addPart(new THREE.TorusGeometry(0.032, 0.009, 10, 20), brushedSteel, 0, 0.48, -0.1, Math.PI / 2);
    addPart(new THREE.TorusGeometry(0.024, 0.007, 10, 20), accentEmissive, 0, -0.18, 0.02, Math.PI / 2);
    addPart(rBox(0.014, 0.078, 0.34, 0.006, 2), brushedSteel, 0, 0.48, -0.24, 0.18);
    chargePart = addPart(new THREE.TorusGeometry(0.24, 0.012, 10, 24, Math.PI * 0.62), accentEmissive, 0, 0.28, -0.26, 0, Math.PI / 2, 0.55);
    addPart(new THREE.TorusGeometry(0.22, 0.022, 10, 24, Math.PI * 0.65), brushedSteel, 0, 0.29, -0.25, 0, Math.PI / 2, 0.55);
    muzzlePoint.position.set(0, 0.45, -0.36);
    hipPos = [0.3, -0.28, -0.44];
    adsPos = [0.3, -0.28, -0.44];
  } else if (weaponId === 'doublescythe') {
    const buildScytheHand = (side: -1 | 1): THREE.Group => {
      const hand = new THREE.Group();
      hand.position.set(side * 0.27, -0.02, 0);
      hand.rotation.set(0, side * -0.1, side * -0.18);
      addPart(new THREE.CapsuleGeometry(0.018, 0.66, 8, 16), darkPolymer, 0, 0.14, -0.04, -0.18, 0, 0, hand);
      addPart(new THREE.TorusGeometry(0.028, 0.008, 10, 20), brushedSteel, 0, 0.45, -0.1, Math.PI / 2, 0, 0, hand);
      addPart(new THREE.TorusGeometry(0.21, 0.02, 10, 22, Math.PI * 0.64), brushedSteel, 0, 0.27, -0.23, 0, Math.PI / 2, 0.55, hand);
      const glow = addPart(new THREE.TorusGeometry(0.228, 0.01, 10, 22, Math.PI * 0.6), accentEmissive, 0, 0.26, -0.24, 0, Math.PI / 2, 0.55, hand);
      if (side === 1) chargePart = glow;
      group.add(hand);
      return hand;
    };
    leftPart = buildScytheHand(-1);
    rightPart = buildScytheHand(1);
    muzzlePoint.position.set(0, 0.32, -0.36);
    hipPos = [0, -0.26, -0.46];
    adsPos = [0, -0.26, -0.46];
  } else if (weaponId === 'duals') {
    const buildSidearm = (side: -1 | 1): THREE.Group => {
      const hand = new THREE.Group();
      hand.position.set(side * 0.21, 0, 0);
      addPart(rBox(0.054, 0.058, 0.24, 0.016), brushedSteel, 0, 0.02, -0.04, 0, 0, 0, hand);
      addPart(rBox(0.046, 0.038, 0.2, 0.013), darkPolymer, 0, -0.015, -0.02, 0, 0, 0, hand);
      addPart(rBox(0.044, 0.11, 0.056, 0.016), darkPolymer, 0, -0.075, 0.055, -0.24, 0, 0, hand);
      const trim = addPart(rBox(0.056, 0.014, 0.16, 0.005, 2), accentEmissive, 0, 0.018, -0.05, 0, 0, 0, hand);
      if (side === 1) chargePart = trim;
      addPart(new THREE.SphereGeometry(0.0048, 12, 10), accentEmissive, 0, 0.056, -0.14, 0, 0, 0, hand);
      group.add(hand);
      return hand;
    };
    leftPart = buildSidearm(-1);
    rightPart = buildSidearm(1);
    muzzlePoint.position.set(0, 0.02, -0.2);
    hipPos = [0, -0.19, -0.4];
    adsPos = [0, -0.15, -0.44];
  } else if (weaponId === 'frag') {
    // Smooth spherical frag shell with glowing band & rounded spoon lever
    addPart(new THREE.SphereGeometry(0.072, 22, 18), darkPolymer, 0, 0, -0.08);
    chargePart = addPart(new THREE.TorusGeometry(0.072, 0.013, 10, 24), accentEmissive, 0, 0, -0.08, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.024, 0.028, 0.04, 16), gunmetal, 0, 0.08, -0.08);
    addPart(rBox(0.018, 0.075, 0.022, 0.007, 2), brushedSteel, 0.03, 0.045, -0.08, 0, 0, -0.35);
    addPart(new THREE.TorusGeometry(0.02, 0.0045, 10, 22), brassMat, -0.025, 0.095, -0.08);
    muzzlePoint.position.set(0, 0, -0.2);
    hipPos = [0.22, -0.2, -0.38];
    adsPos = [0.14, -0.14, -0.38];
  } else if (weaponId === 'flashbang') {
    addPart(new THREE.CapsuleGeometry(0.047, 0.095, 10, 20), gunmetal, 0, 0, -0.08);
    chargePart = addPart(new THREE.TorusGeometry(0.048, 0.011, 10, 22), accentEmissive, 0, 0.02, -0.08, Math.PI / 2);
    addPart(new THREE.TorusGeometry(0.048, 0.009, 10, 22), brushedSteel, 0, -0.042, -0.08, Math.PI / 2);
    addPart(rBox(0.016, 0.08, 0.02, 0.006, 2), brushedSteel, 0.035, 0.04, -0.08, 0, 0, -0.2);
    addPart(new THREE.TorusGeometry(0.018, 0.0045, 10, 22), brushedSteel, -0.025, 0.095, -0.08);
    muzzlePoint.position.set(0, 0, -0.2);
    hipPos = [0.22, -0.2, -0.38];
    adsPos = [0.14, -0.14, -0.38];
  } else if (weaponId === 'smoke') {
    addPart(new THREE.CapsuleGeometry(0.048, 0.1, 10, 20), darkPolymer, 0, 0, -0.08);
    chargePart = addPart(new THREE.TorusGeometry(0.05, 0.01, 10, 22), accentEmissive, 0, 0.03, -0.08, Math.PI / 2);
    addPart(new THREE.TorusGeometry(0.05, 0.01, 10, 22), accentEmissive, 0, -0.03, -0.08, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.024, 0.028, 0.03, 16), brushedSteel, 0, 0.1, -0.08);
    addPart(new THREE.TorusGeometry(0.018, 0.0045, 10, 22), brushedSteel, -0.025, 0.1, -0.08);
    muzzlePoint.position.set(0, 0, -0.2);
    hipPos = [0.22, -0.2, -0.38];
    adsPos = [0.14, -0.14, -0.38];
  } else if (weaponId === 'waraxe') {
    addPart(new THREE.CapsuleGeometry(0.021, 0.72, 8, 16), woodStock, 0, 0.14, -0.02, -0.16);
    addPart(new THREE.SphereGeometry(0.028, 14, 12), brushedSteel, 0, -0.22, 0.04);
    addPart(rBox(0.036, 0.16, 0.28, 0.016), gunmetal, 0, 0.42, -0.14, -0.16);
    addPart(rBox(0.016, 0.24, 0.13, 0.007), brushedSteel, 0, 0.43, -0.27, -0.16);
    chargePart = addPart(rBox(0.018, 0.22, 0.032, 0.008), accentEmissive, 0, 0.43, -0.335, -0.16);
    muzzlePoint.position.set(0, 0.42, -0.3);
    hipPos = [0.3, -0.28, -0.44];
    adsPos = [0.3, -0.28, -0.44];
  } else if (weaponId === 'shield') {
    // Sleek rounded ballistic riot shield with curved gloss visor & glowing bumper rails
    addPart(rBox(0.48, 0.62, 0.048, 0.022), darkPolymer, -0.12, -0.04, -0.12);
    addPart(rBox(0.32, 0.16, 0.032, 0.014), visorGlass, -0.12, 0.12, -0.11);
    addPart(rBox(0.36, 0.02, 0.054, 0.009, 2), brushedSteel, -0.12, 0.2, -0.12);
    addPart(rBox(0.36, 0.02, 0.054, 0.009, 2), brushedSteel, -0.12, 0.04, -0.12);
    chargePart = addPart(rBox(0.49, 0.042, 0.056, 0.018), accentEmissive, -0.12, 0.26, -0.12);
    addPart(rBox(0.49, 0.042, 0.056, 0.018), accentEmissive, -0.12, -0.34, -0.12);
    addPart(new THREE.CapsuleGeometry(0.024, 0.14, 8, 14), brushedSteel, -0.12, -0.14, -0.07);
    muzzlePoint.position.set(-0.12, 0, -0.2);
    hipPos = [0.24, -0.22, -0.4];
    adsPos = [0.12, -0.1, -0.34];
  } else {
    // Katana: smooth wrapped tsuka, ornate gold tsuba ring & sleek beveled edge spine
    addPart(new THREE.CapsuleGeometry(0.022, 0.21, 8, 16), darkPolymer, 0, -0.06, 0.06, 0.25);
    addPart(new THREE.CylinderGeometry(0.056, 0.056, 0.016, 22), brassMat, 0, 0.055, 0.03, 0.25);
    addPart(new THREE.TorusGeometry(0.054, 0.006, 10, 22), accentEmissive, 0, 0.055, 0.03, Math.PI / 2 + 0.25);
    addPart(rBox(0.012, 0.62, 0.044, 0.005, 2), brushedSteel, 0, 0.36, -0.08, -0.22);
    chargePart = addPart(rBox(0.014, 0.6, 0.013, 0.005, 2), accentEmissive, 0, 0.36, -0.105, -0.22);
    addPart(new THREE.ConeGeometry(0.022, 0.08, 8), brushedSteel, 0, 0.69, -0.15, -0.22, Math.PI / 4);
    muzzlePoint.position.set(0, 0.36, -0.15);
    hipPos = [0.28, -0.26, -0.44];
    adsPos = [0.28, -0.26, -0.44];
  }

  group.add(muzzlePoint);

  const flashTex = createStarburstTexture(
    weaponId === 'sniper' ? '#7dd3fc' : '#fde047'
  );
  const flashMat = trackMat(
    new THREE.SpriteMaterial({
      map: flashTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const muzzleFlash = new THREE.Sprite(flashMat);
  muzzleFlash.position.copy(muzzlePoint.position);
  muzzleFlash.scale.set(0.36, 0.36, 1);
  muzzleFlash.visible = false;
  group.add(muzzleFlash);

  const setMaterialPattern = (
    mat: THREE.MeshPhysicalMaterial,
    tex: THREE.CanvasTexture | null
  ) => {
    if (mat.map !== tex) {
      mat.map = tex;
      mat.needsUpdate = true;
    }
  };

  const applySkin = (skin: WeaponSkinSpec | null) => {
    if (!skin || skin.id === 'default') {
      setMaterialPattern(darkPolymer, null);
      setMaterialPattern(woodStock, null);
      setMaterialPattern(tanPolymer, null);
      setMaterialPattern(gunmetal, null);
      setMaterialPattern(brushedSteel, null);

      darkPolymer.color.setHex(0x18202c);
      darkPolymer.roughness = 0.56;
      darkPolymer.metalness = 0.22;

      woodStock.color.setHex(0x8b4513);
      woodStock.roughness = 0.58;
      woodStock.metalness = 0.06;

      tanPolymer.color.setHex(0xc29b61);
      tanPolymer.roughness = 0.46;
      tanPolymer.metalness = 0.16;

      brushedSteel.color.setHex(0xb2c2d6);
      brushedSteel.roughness = 0.2;
      brushedSteel.metalness = 0.9;

      gunmetal.color.setHex(0x334155);
      gunmetal.roughness = 0.34;
      gunmetal.metalness = 0.78;

      brassMat.color.setHex(0xdfb254);
      brassMat.roughness = 0.24;
      brassMat.metalness = 0.9;

      visorGlass.color.setHex(0x7dd3fc);

      accentEmissive.color.setHex(spec.accentHex);
      accentEmissive.emissive.setHex(spec.accentHex);
      accentEmissive.emissiveIntensity = 1.65;
      return;
    }

    const p = skin.palette;
    const mBoost = p.metalnessBoost ?? 0;
    const rScale = p.roughnessScale ?? 1;
    const patternTex = getSkinPatternTexture(skin);

    setMaterialPattern(darkPolymer, null);
    setMaterialPattern(woodStock, patternTex);
    setMaterialPattern(tanPolymer, patternTex);
    setMaterialPattern(gunmetal, patternTex);
    setMaterialPattern(brushedSteel, null);

    darkPolymer.color.setHex(p.darkPolymer);
    darkPolymer.roughness = THREE.MathUtils.clamp(0.54 * rScale, 0.14, 0.82);
    darkPolymer.metalness = THREE.MathUtils.clamp(0.24 + mBoost * 0.6, 0.05, 0.96);

    // When a seasonal pattern map is bound, keep base multiplier bright so the pattern hues stay crisp
    woodStock.color.setHex(patternTex ? 0xffffff : p.woodStock);
    woodStock.roughness = THREE.MathUtils.clamp(0.46 * rScale, 0.14, 0.76);
    woodStock.metalness = THREE.MathUtils.clamp(0.24 + mBoost, 0.05, 0.92);

    tanPolymer.color.setHex(patternTex ? 0xffffff : p.tanPolymer);
    tanPolymer.roughness = THREE.MathUtils.clamp(0.38 * rScale, 0.12, 0.72);
    tanPolymer.metalness = THREE.MathUtils.clamp(0.28 + mBoost, 0.05, 0.92);

    brushedSteel.color.setHex(p.brushedSteel);
    brushedSteel.roughness = THREE.MathUtils.clamp(0.2 * rScale, 0.08, 0.42);
    brushedSteel.metalness = THREE.MathUtils.clamp(0.9 + mBoost * 0.3, 0.5, 0.98);

    gunmetal.color.setHex(patternTex ? 0xf8fafc : p.gunmetal);
    gunmetal.roughness = THREE.MathUtils.clamp(0.3 * rScale, 0.1, 0.54);
    gunmetal.metalness = THREE.MathUtils.clamp(
      (patternTex ? 0.55 : 0.78) + mBoost * 0.8,
      0.35,
      0.95
    );

    brassMat.color.setHex(p.brassMat);
    brassMat.roughness = THREE.MathUtils.clamp(0.22 * rScale, 0.08, 0.44);
    brassMat.metalness = THREE.MathUtils.clamp(0.9 + mBoost * 0.4, 0.45, 0.98);

    visorGlass.color.setHex(p.visorGlass);

    accentEmissive.color.setHex(p.accentEmissive);
    accentEmissive.emissive.setHex(p.accentEmissive);
    accentEmissive.emissiveIntensity = p.emissiveIntensity ?? 1.8;
  };

  return {
    group,
    muzzlePoint,
    muzzleFlash,
    hipPos,
    adsPos,
    spinPart,
    drawPart,
    limbTop,
    limbBot,
    boltPart,
    boltRestZ,
    magPart,
    magRestPos,
    chargePart,
    leftPart,
    rightPart,
    applySkin,
    dispose: () => {
      flashTex.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
