import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { isTeamMode } from '../data/gamemodes';
import { BOT_NAMES, GUN_GAME_LADDER, WEAPONS } from '../data/weapons';
import { GameMode, WeaponId } from '../types/game';
import {
  AABB,
  RampSpec,
  raycastColliders,
  resolveHorizontalCollisions,
  sampleFloorHeight,
} from './arena';

export interface BotActor {
  id: string;
  name: string;
  team: 'blue' | 'red' | 'none';
  group: THREE.Group;
  headMesh: THREE.Mesh;
  torsoMesh: THREE.Mesh;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Mesh;
  gunPivot: THREE.Group;
  weaponMeshGroup: THREE.Group;
  renderedWeaponId: WeaponId;
  armorMat: THREE.MeshStandardMaterial;
  darkMat: THREE.MeshStandardMaterial;
  steelMat: THREE.MeshStandardMaterial;
  visorMat: THREE.MeshStandardMaterial;
  nameSprite: THREE.Sprite;
  spriteCanvas: HTMLCanvasElement;
  spriteCtx: CanvasRenderingContext2D | null;
  spriteTex: THREE.CanvasTexture;
  lastRenderedHp: number;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  yaw: number;
  health: number;
  maxHealth: number;
  alive: boolean;
  respawnTimer: number;
  deathAnimTimer: number;
  spawnAnimTimer: number;
  gunRecoil: number;
  kills: number;
  deaths: number;
  gunTier: number;
  weaponId: WeaponId;
  nextShotAt: number;
  strafeDir: number;
  strafeSwitchAt: number;
  patrolTarget: THREE.Vector3;
  hitFlashTimer: number;
  stunTimer: number;
  walkPhase: number;
  meleeSwing: number;
  wasAirborne: boolean;
  landingSquash: number;
  // Tactical AI state
  currentTargetId: string | null;
  targetAcquiredAt: number;
  burstShotsLeft: number;
  lastKnownTargetPos: THREE.Vector3;
  memoryTimer: number;
  alertPos: THREE.Vector3;
  alertTimer: number;
  jumpCooldownAt: number;
}

const _dir = new THREE.Vector3();
const _eyeOrigin = new THREE.Vector3();
const _targetEye = new THREE.Vector3();

let sharedShadowTex: THREE.CanvasTexture | null = null;
function getBotContactShadowTexture(): THREE.CanvasTexture {
  if (sharedShadowTex) return sharedShadowTex;
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(48, 48, 4, 48, 48, 46);
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.55)');
  grad.addColorStop(0.5, 'rgba(2, 6, 23, 0.28)');
  grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 96, 96);
  sharedShadowTex = new THREE.CanvasTexture(c);
  sharedShadowTex.colorSpace = THREE.SRGBColorSpace;
  return sharedShadowTex;
}

function rBox(
  w: number,
  h: number,
  d: number,
  radius?: number,
  segments = 2
): RoundedBoxGeometry {
  const maxR = Math.min(w, h, d) * 0.45;
  const r = Math.min(radius ?? Math.min(w, h, d) * 0.28, maxR);
  return new RoundedBoxGeometry(w, h, d, segments, r);
}

function drawBotNameplate(
  ctx: CanvasRenderingContext2D | null,
  tex: THREE.CanvasTexture,
  name: string,
  team: 'blue' | 'red' | 'none',
  hp: number,
  maxHp: number
) {
  if (!ctx) return;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);

  const accent =
    team === 'blue' ? '#38bdf8' : team === 'red' ? '#fb7185' : '#fbbf24';
  const accentGlow =
    team === 'blue'
      ? 'rgba(56, 189, 248, 0.45)'
      : team === 'red'
      ? 'rgba(251, 113, 133, 0.45)'
      : 'rgba(251, 191, 36, 0.45)';

  const padX = 16;
  const padY = 14;
  const pillW = w - padX * 2;
  const pillH = h - padY * 2;
  const pillR = pillH / 2;

  // Soft outer glow + frosted deep glass pill body
  ctx.save();
  ctx.shadowColor = accentGlow;
  ctx.shadowBlur = 14;
  const bgGrad = ctx.createLinearGradient(0, padY, 0, padY + pillH);
  bgGrad.addColorStop(0, 'rgba(20, 31, 56, 0.92)');
  bgGrad.addColorStop(0.55, 'rgba(11, 18, 34, 0.94)');
  bgGrad.addColorStop(1, 'rgba(5, 9, 20, 0.96)');
  ctx.fillStyle = bgGrad;
  ctx.beginPath();
  ctx.roundRect(padX, padY, pillW, pillH, pillR);
  ctx.fill();
  ctx.restore();

  // Subtle curved top gloss sheen clipped inside the pill
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(padX + 2, padY + 2, pillW - 4, pillH - 4, pillR - 2);
  ctx.clip();
  const glossGrad = ctx.createLinearGradient(0, padY, 0, padY + pillH * 0.48);
  glossGrad.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  glossGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glossGrad;
  ctx.fillRect(padX, padY, pillW, pillH * 0.48);
  ctx.restore();

  // Crisp luminous rounded border
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(padX, padY, pillW, pillH, pillR);
  ctx.stroke();

  // Glowing rounded team orb emblem
  const orbX = padX + 34;
  const orbY = padY + 27;
  const orbGlow = ctx.createRadialGradient(orbX, orbY, 1, orbX, orbY, 15);
  orbGlow.addColorStop(0, accent);
  orbGlow.addColorStop(0.45, accentGlow);
  orbGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = orbGlow;
  ctx.beginPath();
  ctx.arc(orbX, orbY, 15, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(orbX, orbY, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Callsign text with subtle contrast shadow
  ctx.save();
  ctx.font = '800 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(2, 6, 23, 0.85)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(name, w / 2 + 8, padY + 28);
  ctx.restore();

  // Pill-rounded health bar track
  const barX = padX + 34;
  const barY = padY + 49;
  const barW = pillW - 68;
  const barH = 15;
  const barR = barH / 2;

  ctx.fillStyle = 'rgba(30, 41, 59, 0.92)';
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, barR);
  ctx.fill();

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const ratio = Math.max(0, Math.min(1, maxHp > 0 ? hp / maxHp : 0));
  if (ratio > 0) {
    const fillW = Math.max(barH, barW * ratio);
    const barGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    if (team === 'blue') {
      barGrad.addColorStop(0, '#0284c7');
      barGrad.addColorStop(0.6, '#38bdf8');
      barGrad.addColorStop(1, '#bae6fd');
    } else if (ratio > 0.35) {
      barGrad.addColorStop(0, '#059669');
      barGrad.addColorStop(0.6, '#34d399');
      barGrad.addColorStop(1, '#a7f3d0');
    } else {
      barGrad.addColorStop(0, '#e11d48');
      barGrad.addColorStop(0.6, '#fb7185');
      barGrad.addColorStop(1, '#fecdd3');
    }
    ctx.fillStyle = barGrad;
    ctx.beginPath();
    ctx.roundRect(barX, barY, fillW, barH, barR);
    ctx.fill();

    // Top specular highlight along filled bar
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.beginPath();
    ctx.roundRect(barX + 2, barY + 1.5, Math.max(4, fillW - 4), barH * 0.36, barR);
    ctx.fill();
  }
  tex.needsUpdate = true;
}

function disposeGroupGeometries(group: THREE.Group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry.dispose();
      }
    });
  }
}

export function rebuildBotWeaponMesh(bot: BotActor) {
  disposeGroupGeometries(bot.weaponMeshGroup);
  bot.renderedWeaponId = bot.weaponId;

  const wGroup = bot.weaponMeshGroup;
  const { darkMat, steelMat, visorMat, armorMat } = bot;
  const id = bot.weaponId;

  const add = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    wGroup.add(m);
    return m;
  };

  if (id === 'sniper') {
    add(rBox(0.082, 0.11, 0.56, 0.028), darkMat, 0, 0.04, 0.44);
    add(new THREE.CylinderGeometry(0.02, 0.022, 0.68, 16), steelMat, 0, 0.06, 0.88, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.036, 0.034, 0.28, 16), steelMat, 0, 0.145, 0.45, Math.PI / 2);
    add(rBox(0.042, 0.14, 0.082, 0.016), darkMat, 0, -0.05, 0.46);
  } else if (id === 'minigun') {
    add(new THREE.CapsuleGeometry(0.105, 0.22, 8, 16), darkMat, 0, 0.01, 0.36, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.095, 0.095, 0.22, 16), steelMat, 0, -0.1, 0.36, 0, 0, Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      add(
        new THREE.CylinderGeometry(0.016, 0.016, 0.55, 10),
        steelMat,
        Math.cos(a) * 0.065,
        0.01 + Math.sin(a) * 0.065,
        0.74,
        Math.PI / 2
      );
    }
    add(new THREE.TorusGeometry(0.085, 0.016, 10, 20), visorMat, 0, 0.01, 0.92);
  } else if (id === 'rpg') {
    add(new THREE.CylinderGeometry(0.075, 0.075, 0.82, 16), darkMat, 0, 0.09, 0.42, Math.PI / 2);
    add(new THREE.CapsuleGeometry(0.068, 0.14, 8, 14), visorMat, 0, 0.09, 0.9, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.085, 0.07, 0.12, 16), steelMat, 0, 0.09, 0.04, Math.PI / 2);
  } else if (id === 'shawty') {
    add(rBox(0.088, 0.1, 0.42, 0.03), armorMat, 0, 0.03, 0.34);
    add(new THREE.CylinderGeometry(0.022, 0.022, 0.46, 14), steelMat, -0.022, 0.06, 0.65, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.022, 0.022, 0.46, 14), steelMat, 0.022, 0.06, 0.65, Math.PI / 2);
  } else if (id === 'bow') {
    add(rBox(0.052, 0.28, 0.08, 0.02), darkMat, 0, 0.06, 0.36);
    add(rBox(0.04, 0.36, 0.045, 0.015), steelMat, 0, 0.34, 0.3, -0.35);
    add(rBox(0.04, 0.36, 0.045, 0.015), steelMat, 0, -0.22, 0.3, 0.35);
    add(new THREE.CylinderGeometry(0.012, 0.012, 0.56, 10), visorMat, 0, 0.06, 0.48, Math.PI / 2);
  } else if (id === 'katana') {
    add(new THREE.CapsuleGeometry(0.024, 0.2, 6, 12), darkMat, 0, 0.06, 0.3, 0.35);
    add(new THREE.CylinderGeometry(0.056, 0.056, 0.02, 16), visorMat, 0, 0.17, 0.34, 0.35);
    add(rBox(0.02, 0.78, 0.048, 0.008), steelMat, 0, 0.54, 0.48, 0.35);
  } else if (id === 'scythe' || id === 'doublescythe') {
    add(new THREE.CapsuleGeometry(0.025, 0.88, 6, 12), darkMat, 0, 0.2, 0.38, 0.45);
    add(new THREE.TorusGeometry(0.28, 0.036, 10, 20, Math.PI * 1.15), visorMat, 0, 0.58, 0.62, 0.45, Math.PI / 2, -0.6);
  } else if (id === 'waraxe') {
    add(new THREE.CapsuleGeometry(0.028, 0.74, 6, 12), darkMat, 0, 0.2, 0.36, 0.35);
    add(rBox(0.042, 0.3, 0.34, 0.018), steelMat, 0, 0.52, 0.52, 0.35);
    add(rBox(0.048, 0.32, 0.06, 0.02), visorMat, 0, 0.52, 0.68, 0.35);
  } else if (id === 'karambit') {
    add(new THREE.TorusGeometry(0.04, 0.012, 10, 16), visorMat, 0, 0.02, 0.28, 0, Math.PI / 2);
    add(new THREE.TorusGeometry(0.14, 0.022, 10, 18, Math.PI * 0.85), steelMat, 0, 0.1, 0.38, 0.4, Math.PI / 2);
  } else if (id === 'shield') {
    add(rBox(0.56, 0.82, 0.072, 0.032), darkMat, -0.1, 0.06, 0.46);
    add(rBox(0.46, 0.16, 0.086, 0.03), visorMat, -0.1, 0.24, 0.46);
  } else if (id === 'pistol' || id === 'revolver' || id === 'deagle' || id === 'duals' || id === 'uzi') {
    add(rBox(0.066, 0.09, 0.28, 0.022), steelMat, 0, 0.05, 0.36);
    add(rBox(0.05, 0.12, 0.07, 0.018), darkMat, 0, -0.04, 0.28, -0.2);
    add(rBox(0.032, 0.026, 0.16, 0.01), visorMat, 0, 0.1, 0.36);
  } else {
    // Rifles / SMGs / LMG / GL / Paintball
    add(rBox(0.092, 0.12, 0.46, 0.03), darkMat, 0, 0.04, 0.38);
    add(new THREE.CylinderGeometry(0.024, 0.026, 0.4, 14), steelMat, 0, 0.055, 0.69, Math.PI / 2);
    add(rBox(0.045, 0.03, 0.24, 0.012), visorMat, 0, 0.11, 0.38);
    add(rBox(0.055, 0.16, 0.08, 0.02), steelMat, 0, -0.07, 0.42, 0.18);
  }
}

export function createBotActor(
  index: number,
  mode: GameMode,
  spawnPos: THREE.Vector3,
  team: 'blue' | 'red' | 'none',
  healthFactor = 1.0
): BotActor {
  const group = new THREE.Group();
  group.position.copy(spawnPos);

  const primaryHex =
    team === 'blue' ? 0x0ea5e9 : team === 'red' ? 0xef4444 : 0xf43f5e;
  const visorHex =
    team === 'blue' ? 0x38bdf8 : team === 'red' ? 0xfca5a5 : 0xfbbf24;

  const armorMat = new THREE.MeshPhysicalMaterial({
    color: primaryHex,
    roughness: 0.26,
    metalness: 0.42,
    clearcoat: 0.72,
    clearcoatRoughness: 0.18,
  });
  const darkMat = new THREE.MeshPhysicalMaterial({
    color: 0x162033,
    roughness: 0.66,
    metalness: 0.2,
    clearcoat: 0.14,
    clearcoatRoughness: 0.55,
  });
  const steelMat = new THREE.MeshPhysicalMaterial({
    color: 0xa3b3c6,
    roughness: 0.2,
    metalness: 0.88,
    clearcoat: 0.35,
    clearcoatRoughness: 0.2,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: visorHex,
    emissive: visorHex,
    emissiveIntensity: 1.75,
    roughness: 0.08,
    metalness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  // Soft grounded contact shadow disc so bots sit naturally on the floor
  const contactShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 20),
    new THREE.MeshBasicMaterial({
      map: getBotContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.025;
  group.add(contactShadow);

  // Smooth sculpted articulated legs
  const buildLeg = (sideX: number): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(sideX, 0.74, 0);

    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.114, 0.21, 8, 16),
      darkMat
    );
    thigh.position.set(0, -0.18, 0);
    thigh.castShadow = true;
    legPivot.add(thigh);

    // Rounded spherical knee guard + glowing trim bead
    const knee = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 16, 12),
      steelMat
    );
    knee.scale.set(0.95, 1.04, 1.05);
    knee.position.set(0, -0.35, 0.035);
    legPivot.add(knee);

    const shin = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.098, 0.23, 8, 16),
      armorMat
    );
    shin.position.set(0, -0.52, 0);
    shin.castShadow = true;
    legPivot.add(shin);

    const greave = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.068, 0.14, 6, 12),
      steelMat
    );
    greave.position.set(0, -0.51, 0.055);
    legPivot.add(greave);

    // Rounded futuristic armored boot + cushioned sole
    const bootUpper = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.088, 0.14, 8, 14),
      darkMat
    );
    bootUpper.rotation.x = Math.PI / 2;
    bootUpper.scale.set(1.02, 1.0, 0.88);
    bootUpper.position.set(0, -0.665, 0.055);
    legPivot.add(bootUpper);

    const bootSole = new THREE.Mesh(
      rBox(0.18, 0.05, 0.3, 0.024, 2),
      steelMat
    );
    bootSole.position.set(0, -0.715, 0.055);
    legPivot.add(bootSole);

    return legPivot;
  };

  const leftLeg = buildLeg(-0.16);
  group.add(leftLeg);
  const rightLeg = buildLeg(0.16);
  group.add(rightLeg);

  // Smooth rounded pelvis + contoured waist belt
  const pelvis = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 18, 14),
    darkMat
  );
  pelvis.scale.set(1.06, 0.68, 0.8);
  pelvis.position.set(0, 0.78, 0);
  group.add(pelvis);

  const belt = new THREE.Mesh(
    new THREE.TorusGeometry(0.225, 0.034, 10, 24),
    steelMat
  );
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.05, 0.76, 1);
  belt.position.set(0, 0.87, 0);
  group.add(belt);

  // Smooth sculpted aerodynamic torso
  const torsoMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.29, 0.3, 10, 20),
    armorMat
  );
  torsoMesh.scale.set(1.08, 1.0, 0.72);
  torsoMesh.position.set(0, 1.19, 0);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  group.add(torsoMesh);

  // Contoured rounded chest carapace + luminous core emblem
  const chestPlate = new THREE.Mesh(
    new THREE.SphereGeometry(0.245, 18, 14),
    darkMat
  );
  chestPlate.scale.set(1.05, 0.92, 0.56);
  chestPlate.position.set(0, 1.25, 0.11);
  group.add(chestPlate);

  const coreRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.078, 0.015, 10, 22),
    steelMat
  );
  coreRing.position.set(0, 1.28, 0.242);
  group.add(coreRing);

  const chestCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.068, 16, 12),
    visorMat
  );
  chestCore.scale.set(1, 1, 0.45);
  chestCore.position.set(0, 1.28, 0.24);
  group.add(chestCore);

  // Rounded twin-thruster jetpack
  const backpack = new THREE.Mesh(
    rBox(0.32, 0.38, 0.16, 0.068, 3),
    darkMat
  );
  backpack.position.set(0, 1.24, -0.21);
  group.add(backpack);

  const packAccent = new THREE.Mesh(
    rBox(0.18, 0.05, 0.04, 0.018, 2),
    visorMat
  );
  packAccent.position.set(0, 1.32, -0.285);
  group.add(packAccent);

  for (const side of [-0.092, 0.092]) {
    const pod = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.052, 0.16, 6, 14),
      steelMat
    );
    pod.position.set(side, 1.18, -0.24);
    group.add(pod);

    const nozzleRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.048, 0.011, 8, 16),
      visorMat
    );
    nozzleRing.rotation.x = Math.PI / 2;
    nozzleRing.position.set(side, 1.03, -0.24);
    group.add(nozzleRing);

    const thrusterGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.038, 12, 10),
      visorMat
    );
    thrusterGlow.position.set(side, 1.01, -0.24);
    group.add(thrusterGlow);
  }

  // Smooth domed shoulder pauldrons with luminous orbital trim
  for (const side of [-1, 1]) {
    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.165, 18, 14),
      steelMat
    );
    pauldron.scale.set(0.96, 1.04, 1.12);
    pauldron.position.set(side * 0.365, 1.44, 0);
    pauldron.castShadow = true;
    group.add(pauldron);

    const trim = new THREE.Mesh(
      new THREE.TorusGeometry(0.136, 0.021, 10, 22),
      visorMat
    );
    trim.rotation.y = Math.PI / 2;
    trim.position.set(side * 0.405, 1.44, 0);
    group.add(trim);
  }

  const leftArm = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.076, 0.32, 8, 14),
    darkMat
  );
  leftArm.position.set(-0.34, 1.24, 0.14);
  leftArm.rotation.set(-0.85, -0.45, 0.25);
  group.add(leftArm);

  // Smooth neck + collar ring
  const neck = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.102, 0.08, 8, 16),
    darkMat
  );
  neck.position.set(0, 1.54, 0);
  group.add(neck);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.15, 0.026, 10, 22),
    steelMat
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.54, 0);
  group.add(collar);

  // High-smoothness aerodynamic dome helmet
  const headMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 22, 18),
    armorMat
  );
  headMesh.scale.set(0.96, 1.06, 1.08);
  headMesh.position.set(0, 1.77, 0);
  headMesh.castShadow = true;
  group.add(headMesh);

  // Sleek curved mohawk/aero ridge arched along the helmet crown
  const helmetCrest = new THREE.Mesh(
    new THREE.TorusGeometry(0.232, 0.036, 10, 20, Math.PI * 0.72),
    steelMat
  );
  helmetCrest.rotation.y = Math.PI / 2;
  helmetCrest.rotation.z = Math.PI * 0.14;
  helmetCrest.position.set(0, 1.78, -0.01);
  group.add(helmetCrest);

  // Curved panoramic spherical wrap-around visor
  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(
      0.246,
      22,
      14,
      -0.96,
      1.92,
      Math.PI * 0.33,
      Math.PI * 0.3
    ),
    visorMat
  );
  visor.scale.set(0.96, 1.04, 1.08);
  visor.rotation.y = Math.PI / 2;
  visor.position.set(0, 1.775, 0.018);
  group.add(visor);

  // Sculpted rounded side ear pods + glowing accent rings
  for (const side of [-0.228, 0.228]) {
    const earPod = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 14, 12),
      steelMat
    );
    earPod.scale.set(0.55, 1.05, 1.15);
    earPod.position.set(side, 1.78, -0.01);
    group.add(earPod);

    const earRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.054, 0.011, 8, 18),
      visorMat
    );
    earRing.rotation.y = Math.PI / 2;
    earRing.position.set(side + Math.sign(side) * 0.024, 1.78, -0.01);
    group.add(earRing);
  }

  // Right arm & dynamic third-person weapon assembly
  const gunPivot = new THREE.Group();
  gunPivot.position.set(0.35, 1.28, 0.1);
  const armMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.076, 0.32, 8, 14),
    darkMat
  );
  armMesh.rotation.x = Math.PI / 2;
  armMesh.position.set(0, 0, 0.16);
  gunPivot.add(armMesh);

  const bracer = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.084, 0.1, 6, 14),
    armorMat
  );
  bracer.rotation.x = Math.PI / 2;
  bracer.position.set(0, 0, 0.24);
  gunPivot.add(bracer);

  const weaponMeshGroup = new THREE.Group();
  gunPivot.add(weaponMeshGroup);
  group.add(gunPivot);

  const botName = BOT_NAMES[index % BOT_NAMES.length];
  const scaledHp = Math.round(100 * healthFactor);

  const spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = 384;
  spriteCanvas.height = 104;
  const spriteCtx = spriteCanvas.getContext('2d');
  const spriteTex = new THREE.CanvasTexture(spriteCanvas);
  spriteTex.colorSpace = THREE.SRGBColorSpace;
  drawBotNameplate(spriteCtx, spriteTex, botName, team, scaledHp, scaledHp);

  const spriteMat = new THREE.SpriteMaterial({
    map: spriteTex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const nameSprite = new THREE.Sprite(spriteMat);
  nameSprite.position.set(0, 2.44, 0);
  nameSprite.scale.set(1.68, 0.46, 1);
  group.add(nameSprite);

  const startWeapon: WeaponId =
    mode === 'sniperonly'
      ? 'sniper'
      : mode === 'gungame'
      ? GUN_GAME_LADDER[0]
      : (['ak47', 'scar', 'smg', 'burst', 'lmg', 'minigun', 'shawty', 'sniper', 'paintball'][
          index % 9
        ] as WeaponId);

  const bot: BotActor = {
    id: `bot-${index}`,
    name: botName,
    team,
    group,
    headMesh,
    torsoMesh,
    leftLeg,
    rightLeg,
    leftArm,
    gunPivot,
    weaponMeshGroup,
    renderedWeaponId: startWeapon,
    armorMat,
    darkMat,
    steelMat,
    visorMat,
    nameSprite,
    spriteCanvas,
    spriteCtx,
    spriteTex,
    lastRenderedHp: scaledHp,
    position: spawnPos.clone(),
    velocity: new THREE.Vector3(),
    yaw: Math.hypot(spawnPos.x, spawnPos.z) > 0.5 ? Math.atan2(-spawnPos.x, -spawnPos.z) : 0,
    health: scaledHp,
    maxHealth: scaledHp,
    alive: true,
    respawnTimer: 0,
    deathAnimTimer: 0,
    spawnAnimTimer: 0.28,
    gunRecoil: 0,
    kills: 0,
    deaths: 0,
    gunTier: 0,
    weaponId: startWeapon,
    nextShotAt: performance.now() + 700 + Math.random() * 800,
    strafeDir: Math.random() > 0.5 ? 1 : -1,
    strafeSwitchAt: performance.now() + 900,
    patrolTarget: new THREE.Vector3(
      (Math.random() - 0.5) * 44,
      0,
      (Math.random() - 0.5) * 44
    ),
    hitFlashTimer: 0,
    stunTimer: 0,
    walkPhase: Math.random() * Math.PI * 2,
    meleeSwing: 0,
    wasAirborne: false,
    landingSquash: 0,
    currentTargetId: null,
    targetAcquiredAt: 0,
    burstShotsLeft: 0,
    lastKnownTargetPos: new THREE.Vector3(),
    memoryTimer: 0,
    alertPos: new THREE.Vector3(),
    alertTimer: 0,
    jumpCooldownAt: 0,
  };

  rebuildBotWeaponMesh(bot);
  return bot;
}

export function disposeBotActor(bot: BotActor) {
  bot.group.traverse((obj) => {
    if ((obj as THREE.Sprite).isSprite) {
      const sp = obj as THREE.Sprite;
      sp.material.map?.dispose();
      sp.material.dispose();
    } else if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.geometry.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}

export interface BotTargetCandidate {
  id: string;
  team: 'blue' | 'red' | 'none';
  position: THREE.Vector3;
  velocity?: THREE.Vector3;
  eyeHeight: number;
  alive: boolean;
  isPlayer: boolean;
}

export interface BotFireEvent {
  bot: BotActor;
  origin: THREE.Vector3;
  targetPos: THREE.Vector3;
  weaponId: WeaponId;
  hitTargetId: string | null;
  hitIsHead: boolean;
  damage: number;
}

export function updateBots(
  bots: BotActor[],
  playerTarget: BotTargetCandidate,
  dt: number,
  nowMs: number,
  difficulty: 'casual' | 'competitive' | 'cracked',
  healthFactor: number,
  colliders: AABB[],
  ramps: RampSpec[],
  arenaHalfSize: number,
  isCircular: boolean,
  spawnPoints: THREE.Vector3[],
  blueSpawns: THREE.Vector3[],
  redSpawns: THREE.Vector3[],
  mode: GameMode,
  smokeZones: Array<{ pos: THREE.Vector3; radius: number }> = [],
  healthPickups: Array<{ x: number; y: number; z: number; active: boolean }> = []
): BotFireEvent[] {
  const fireEvents: BotFireEvent[] = [];

  // Tuned skill profiles: reasonably skilled, responsive, and fair across all tiers
  const diffAccuracy =
    difficulty === 'cracked' ? 0.02 : difficulty === 'competitive' ? 0.036 : 0.068;
  const diffFireMult =
    difficulty === 'cracked' ? 1.05 : difficulty === 'competitive' ? 1.28 : 1.75;
  const reactionDelayMs =
    difficulty === 'cracked' ? 120 : difficulty === 'competitive' ? 210 : 340;
  const aimTurnRate =
    difficulty === 'cracked' ? 17 : difficulty === 'competitive' ? 13 : 9;
  const leadFactor =
    difficulty === 'cracked' ? 0.68 : difficulty === 'competitive' ? 0.44 : 0.18;
  const headshotChance =
    difficulty === 'cracked' ? 0.36 : difficulty === 'competitive' ? 0.24 : 0.12;
  const moveSpeed =
    difficulty === 'cracked' ? 9.8 : difficulty === 'competitive' ? 8.8 : 7.4;

  const candidates: BotTargetCandidate[] = [
    playerTarget,
    ...bots.map((b) => ({
      id: b.id,
      team: b.team,
      position: b.position,
      velocity: b.velocity,
      eyeHeight: 1.72,
      alive: b.alive,
      isPlayer: false,
    })),
  ];

  for (let i = 0; i < bots.length; i++) {
    const bot = bots[i];

    if (bot.weaponId !== bot.renderedWeaponId) {
      rebuildBotWeaponMesh(bot);
    }

    if (bot.hitFlashTimer > 0) {
      bot.hitFlashTimer = Math.max(0, bot.hitFlashTimer - dt);
      bot.armorMat.emissive.setHex(bot.hitFlashTimer > 0 ? 0xffffff : 0x000000);
      bot.armorMat.emissiveIntensity = bot.hitFlashTimer > 0 ? 0.8 : 0;
    }

    if (bot.gunRecoil > 0) {
      bot.gunRecoil = Math.max(0, bot.gunRecoil - dt * 5.8);
    }
    if (bot.meleeSwing > 0) {
      bot.meleeSwing = Math.max(0, bot.meleeSwing - dt * 4.5);
    }
    if (bot.landingSquash > 0) {
      bot.landingSquash = Math.max(0, bot.landingSquash - dt * 6.5);
    }

    if (!bot.alive) {
      bot.nameSprite.visible = false;
      bot.stunTimer = 0;
      if (bot.deathAnimTimer > 0) {
        bot.deathAnimTimer = Math.max(0, bot.deathAnimTimer - dt);
        const t = 1 - bot.deathAnimTimer / 0.35;
        bot.group.rotation.x = -t * (Math.PI / 2);
        bot.group.rotation.z = t * 0.24 * (i % 2 === 0 ? 1 : -1);
        bot.group.position.y = Math.max(0, bot.position.y - t * 0.14);
        bot.group.scale.setScalar(Math.max(0.01, 1 - t * 0.18));
        if (bot.deathAnimTimer === 0) {
          bot.group.visible = false;
        }
      }

      bot.respawnTimer -= dt;
      if (bot.respawnTimer <= 0) {
        const pool =
          isTeamMode(mode)
            ? bot.team === 'blue'
              ? blueSpawns
              : redSpawns
            : spawnPoints;
        const sp = pool[Math.floor(Math.random() * pool.length)];
        bot.position.copy(sp);
        bot.position.x += (Math.random() - 0.5) * 2.5;
        bot.position.z += (Math.random() - 0.5) * 2.5;
        bot.velocity.set(0, 0, 0);
        bot.yaw =
          Math.hypot(bot.position.x, bot.position.z) > 0.5
            ? Math.atan2(-bot.position.x, -bot.position.z)
            : 0;
        bot.maxHealth = Math.round(100 * healthFactor);
        bot.health = bot.maxHealth;
        bot.alive = true;
        bot.stunTimer = 0;
        bot.wasAirborne = false;
        bot.landingSquash = 0;
        bot.spawnAnimTimer = 0.28;
        bot.currentTargetId = null;
        bot.targetAcquiredAt = 0;
        bot.burstShotsLeft = 0;
        bot.memoryTimer = 0;
        bot.alertTimer = 0;
        bot.group.rotation.x = 0;
        bot.group.rotation.z = 0;
        bot.group.scale.setScalar(0.1);
        bot.group.visible = true;
        bot.nameSprite.visible = true;
        bot.nextShotAt = nowMs + 550;
      }
      continue;
    }

    if (bot.stunTimer > 0) {
      bot.stunTimer = Math.max(0, bot.stunTimer - dt);
      bot.group.rotation.y = bot.yaw + Math.sin(nowMs * 0.025) * 0.35;
      continue;
    }

    if (bot.memoryTimer > 0) bot.memoryTimer = Math.max(0, bot.memoryTimer - dt);
    if (bot.alertTimer > 0) bot.alertTimer = Math.max(0, bot.alertTimer - dt);

    if (bot.health !== bot.lastRenderedHp) {
      bot.lastRenderedHp = bot.health;
      drawBotNameplate(
        bot.spriteCtx,
        bot.spriteTex,
        bot.name,
        bot.team,
        bot.health,
        bot.maxHealth
      );
    }

    _eyeOrigin.set(bot.position.x, bot.position.y + 1.7, bot.position.z);
    let bestTarget: BotTargetCandidate | null = null;
    let bestScore = Infinity;
    let bestDist = 96;

    const botFwdX = Math.sin(bot.yaw);
    const botFwdZ = Math.cos(bot.yaw);

    for (let j = 0; j < candidates.length; j++) {
      const c = candidates[j];
      if (!c.alive || c.id === bot.id) continue;
      if (isTeamMode(mode) && c.team === bot.team) continue;

      _targetEye.set(c.position.x, c.position.y + c.eyeHeight * 0.85, c.position.z);
      const dist = _eyeOrigin.distanceTo(_targetEye);
      if (dist > 96) continue;

      _dir.subVectors(_targetEye, _eyeOrigin).normalize();
      const wallHit = raycastColliders(_eyeOrigin, _dir, dist, colliders, ramps);
      if (wallHit >= dist - 0.4) {
        let smokeBlocked = false;
        for (let s = 0; s < smokeZones.length; s++) {
          const sm = smokeZones[s];
          const toSmX = sm.pos.x - _eyeOrigin.x;
          const toSmY = sm.pos.y - _eyeOrigin.y;
          const toSmZ = sm.pos.z - _eyeOrigin.z;
          const proj = Math.max(
            0,
            Math.min(dist, toSmX * _dir.x + toSmY * _dir.y + toSmZ * _dir.z)
          );
          const cx = toSmX - _dir.x * proj;
          const cy = toSmY - _dir.y * proj;
          const cz = toSmZ - _dir.z * proj;
          if (cx * cx + cy * cy + cz * cz < sm.radius * sm.radius) {
            smokeBlocked = true;
            break;
          }
        }
        if (!smokeBlocked) {
          // Prefer enemies closer and already in front / currently tracked
          const facingDot = _dir.x * botFwdX + _dir.z * botFwdZ;
          const stickBonus = c.id === bot.currentTargetId ? -5.5 : 0;
          const fovBonus = facingDot > 0.35 ? -3.5 : 0;
          const score = dist + stickBonus + fovBonus;
          if (score < bestScore) {
            bestScore = score;
            bestDist = dist;
            bestTarget = c;
          }
        }
      }
    }

    // Track target acquisition time for fair, human-like reaction window
    if (bestTarget) {
      if (bot.currentTargetId !== bestTarget.id) {
        bot.currentTargetId = bestTarget.id;
        bot.targetAcquiredAt = nowMs;
        bot.burstShotsLeft = 0;
      }
      bot.lastKnownTargetPos.copy(bestTarget.position);
      bot.memoryTimer = 3.6;
    } else if (bot.memoryTimer <= 0) {
      bot.currentTargetId = null;
    }

    let moveX = 0;
    let moveZ = 0;
    const lowHp = bot.health < bot.maxHealth * 0.42;

    if (nowMs > bot.strafeSwitchAt) {
      bot.strafeDir = Math.random() > 0.5 ? 1 : -1;
      bot.strafeSwitchAt =
        nowMs + (difficulty === 'cracked' ? 480 : 720) + Math.random() * 820;
    }

    // Check if an active medkit is nearby when injured
    let medkitGoal: { x: number; z: number } | null = null;
    if (lowHp && healthPickups.length > 0) {
      let bestMedDistSq = 22 * 22;
      for (const hp of healthPickups) {
        if (!hp.active) continue;
        const dSq =
          (hp.x - bot.position.x) * (hp.x - bot.position.x) +
          (hp.z - bot.position.z) * (hp.z - bot.position.z);
        if (dSq < bestMedDistSq) {
          bestMedDistSq = dSq;
          medkitGoal = hp;
        }
      }
    }

    const botSpec = WEAPONS[bot.weaponId];
    const isMeleeBot = botSpec.category === 'melee';
    let effMoveSpeed = moveSpeed * (isMeleeBot ? 1.14 : 1.0);

    if (bestTarget) {
      // Smoothly aim toward target (with slight predictive lead on moving targets)
      const leadTime = Math.min(0.28, bestDist / 85) * leadFactor;
      const aimX =
        bestTarget.position.x + (bestTarget.velocity ? bestTarget.velocity.x * leadTime : 0);
      const aimZ =
        bestTarget.position.z + (bestTarget.velocity ? bestTarget.velocity.z * leadTime : 0);
      const dx = aimX - bot.position.x;
      const dz = aimZ - bot.position.z;
      const targetYaw = Math.atan2(dx, dz);
      let diff = targetYaw - bot.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      bot.yaw += diff * Math.min(1, dt * aimTurnRate);

      const fwdX = Math.sin(bot.yaw);
      const fwdZ = Math.cos(bot.yaw);
      const rightX = Math.cos(bot.yaw);
      const rightZ = -Math.sin(bot.yaw);

      if (medkitGoal && !isMeleeBot && bestDist > 8) {
        // Evasively rotate toward medkit while still returning fire!
        const mdx = medkitGoal.x - bot.position.x;
        const mdz = medkitGoal.z - bot.position.z;
        const mLen = Math.hypot(mdx, mdz) || 1;
        moveX = (mdx / mLen) * 0.85 + rightX * bot.strafeDir * 0.4;
        moveZ = (mdz / mLen) * 0.85 + rightZ * bot.strafeDir * 0.4;
      } else {
        const idealDist = isMeleeBot
          ? 2.8
          : bot.weaponId === 'shawty'
          ? 7.5
          : bot.weaponId === 'sniper'
          ? 28
          : bot.weaponId === 'smg' || bot.weaponId === 'paintball'
          ? 12.5
          : 18;
        let approach = 0;
        if (lowHp && !isMeleeBot && bestDist < idealDist * 1.15) {
          approach = -0.65;
        } else if (bestDist > idealDist * 1.12) {
          approach = isMeleeBot ? 1.0 : 0.85;
        } else if (bestDist < idealDist * 0.55) {
          approach = -0.65;
        }
        const strafeWeight = isMeleeBot ? 0.35 : lowHp ? 1.0 : 0.9;
        moveX = fwdX * approach + rightX * bot.strafeDir * strafeWeight;
        moveZ = fwdZ * approach + rightZ * bot.strafeDir * strafeWeight;
      }
    } else if (medkitGoal) {
      const mdx = medkitGoal.x - bot.position.x;
      const mdz = medkitGoal.z - bot.position.z;
      const mLen = Math.hypot(mdx, mdz) || 1;
      moveX = mdx / mLen;
      moveZ = mdz / mLen;
      const targetYaw = Math.atan2(moveX, moveZ);
      let diff = targetYaw - bot.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      bot.yaw += diff * Math.min(1, dt * 10);
    } else if (bot.alertTimer > 0) {
      // Immediately whip around & contest an attacker who damaged us from behind/flank!
      const adx = bot.alertPos.x - bot.position.x;
      const adz = bot.alertPos.z - bot.position.z;
      const aLen = Math.hypot(adx, adz) || 1;
      const targetYaw = Math.atan2(adx, adz);
      let diff = targetYaw - bot.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      bot.yaw += diff * Math.min(1, dt * aimTurnRate * 1.15);
      const rightX = Math.cos(bot.yaw);
      const rightZ = -Math.sin(bot.yaw);
      moveX = (adx / aLen) * 0.72 + rightX * bot.strafeDir * 0.6;
      moveZ = (adz / aLen) * 0.72 + rightZ * bot.strafeDir * 0.6;
    } else if (bot.memoryTimer > 0) {
      // Pursue last seen corner instead of forgetting immediately when player ducks behind cover
      const ldx = bot.lastKnownTargetPos.x - bot.position.x;
      const ldz = bot.lastKnownTargetPos.z - bot.position.z;
      const lDistSq = ldx * ldx + ldz * ldz;
      if (lDistSq < 5.5) {
        bot.memoryTimer = 0;
      } else {
        const len = Math.sqrt(lDistSq);
        moveX = ldx / len;
        moveZ = ldz / len;
        const targetYaw = Math.atan2(moveX, moveZ);
        let diff = targetYaw - bot.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        bot.yaw += diff * Math.min(1, dt * 9);
      }
    } else {
      const dx = bot.patrolTarget.x - bot.position.x;
      const dz = bot.patrolTarget.z - bot.position.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < 9 || Math.random() < 0.004) {
        const limit = arenaHalfSize - 7;
        bot.patrolTarget.set(
          (Math.random() * 2 - 1) * limit,
          0,
          (Math.random() * 2 - 1) * limit
        );
      } else {
        const len = Math.sqrt(distSq);
        moveX = dx / len;
        moveZ = dz / len;
        const targetYaw = Math.atan2(moveX, moveZ);
        let diff = targetYaw - bot.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        bot.yaw += diff * Math.min(1, dt * 7);
      }
    }

    const moveLen = Math.hypot(moveX, moveZ);
    if (moveLen > 0.01) {
      const desiredVx = (moveX / moveLen) * effMoveSpeed;
      const desiredVz = (moveZ / moveLen) * effMoveSpeed;
      bot.velocity.x = THREE.MathUtils.damp(bot.velocity.x, desiredVx, 14, dt);
      bot.velocity.z = THREE.MathUtils.damp(bot.velocity.z, desiredVz, 14, dt);
    } else {
      bot.velocity.x *= 0.85;
      bot.velocity.z *= 0.85;
    }

    bot.velocity.y -= 28 * dt;
    const prevX = bot.position.x;
    const prevZ = bot.position.z;
    bot.position.x += bot.velocity.x * dt;
    bot.position.y += bot.velocity.y * dt;
    bot.position.z += bot.velocity.z * dt;

    resolveHorizontalCollisions(
      bot.position,
      0.52,
      1.9,
      colliders,
      arenaHalfSize,
      isCircular,
      ramps
    );

    const movedHoriz = Math.hypot(bot.position.x - prevX, bot.position.z - prevZ);
    if (movedHoriz < effMoveSpeed * dt * 0.25) {
      // Blocked by cover/wall: flip strafe direction or vault over low obstacle
      if (bestTarget) {
        bot.strafeDir *= -1;
        bot.strafeSwitchAt = nowMs + 650;
      } else {
        if (Math.abs(bot.velocity.y) < 0.2) {
          bot.velocity.y = 9.2;
        }
        const limit = arenaHalfSize - 7;
        bot.patrolTarget.set(
          (Math.random() * 2 - 1) * limit,
          0,
          (Math.random() * 2 - 1) * limit
        );
      }
    }

    const floorY = sampleFloorHeight(
      bot.position.x,
      bot.position.z,
      bot.position.y,
      colliders,
      ramps
    );
    const airborne = bot.position.y > floorY + 0.08;
    if (bot.position.y <= floorY) {
      if (bot.wasAirborne && bot.velocity.y < -3.5) {
        bot.landingSquash = Math.min(1, Math.abs(bot.velocity.y) / 14);
      }
      bot.position.y = floorY;
      bot.velocity.y = 0;
      // Occasional tactical jump-strafe during duels (with cooldown so they don't pogo spam)
      if (
        bestTarget &&
        bestDist < 22 &&
        nowMs >= bot.jumpCooldownAt &&
        Math.random() < dt * (difficulty === 'cracked' ? 0.65 : 0.42)
      ) {
        bot.velocity.y = 9.2;
        bot.jumpCooldownAt = nowMs + 2200 + Math.random() * 1400;
      }
    }
    bot.wasAirborne = airborne;

    // Spawn scale-up + Landing squash animation
    if (bot.spawnAnimTimer > 0) {
      bot.spawnAnimTimer = Math.max(0, bot.spawnAnimTimer - dt);
      const t = 1 - bot.spawnAnimTimer / 0.28;
      bot.group.scale.setScalar(0.1 + t * 0.9);
    } else if (bot.landingSquash > 0) {
      const sq = Math.sin(bot.landingSquash * Math.PI) * 0.14;
      bot.group.scale.set(1 + sq * 0.55, 1 - sq, 1 + sq * 0.55);
    } else {
      bot.group.scale.setScalar(1);
    }

    bot.group.position.copy(bot.position);
    bot.group.rotation.y = bot.yaw;
    const horizSpd = Math.hypot(bot.velocity.x, bot.velocity.z);
    const breathe = Math.sin(nowMs * 0.0038 + i * 1.3);

    if (airborne) {
      bot.leftLeg.rotation.x = THREE.MathUtils.damp(bot.leftLeg.rotation.x, 0.48, 12, dt);
      bot.rightLeg.rotation.x = THREE.MathUtils.damp(bot.rightLeg.rotation.x, -0.36, 12, dt);
      bot.leftArm.rotation.x = THREE.MathUtils.damp(bot.leftArm.rotation.x, -1.15, 10, dt);
    } else if (horizSpd > 0.6) {
      bot.walkPhase += dt * horizSpd * 1.45;
      const swing = Math.sin(bot.walkPhase);
      bot.leftLeg.rotation.x = swing * 0.58;
      bot.rightLeg.rotation.x = -swing * 0.58;
      bot.leftArm.rotation.x = bestTarget ? -0.92 + swing * 0.12 : -0.82 - swing * 0.34;
    } else {
      bot.leftLeg.rotation.x = THREE.MathUtils.damp(bot.leftLeg.rotation.x, 0, 12, dt);
      bot.rightLeg.rotation.x = THREE.MathUtils.damp(bot.rightLeg.rotation.x, 0, 12, dt);
      bot.leftArm.rotation.x = THREE.MathUtils.damp(bot.leftArm.rotation.x, -0.85 + breathe * 0.04, 8, dt);
    }

    // Subtle forward sprint lean, lateral strafe banking, hit flinch & breathing
    const rightX = Math.cos(bot.yaw);
    const rightZ = -Math.sin(bot.yaw);
    const lateralSpeed = bot.velocity.x * rightX + bot.velocity.z * rightZ;
    const targetBank = Math.max(-0.14, Math.min(0.14, -lateralSpeed * 0.015));

    const sprintLean = airborne ? 0.1 : Math.min(0.14, horizSpd * 0.015);
    const flinch = bot.hitFlashTimer > 0 ? -(bot.hitFlashTimer / 0.1) * 0.24 : 0;
    bot.torsoMesh.rotation.x = sprintLean + flinch;
    bot.torsoMesh.rotation.z = THREE.MathUtils.damp(bot.torsoMesh.rotation.z, targetBank, 10, dt);
    bot.headMesh.position.y = 1.76 + (horizSpd <= 0.6 ? breathe * 0.012 : 0);
    bot.headMesh.rotation.x = flinch * 1.25;

    let aimPitch = 0;
    if (bestTarget && bestDist > 0.5) {
      const dy = (bestTarget.position.y + bestTarget.eyeHeight * 0.72) - (bot.position.y + 1.32);
      aimPitch = Math.max(-0.55, Math.min(0.55, Math.atan2(-dy, bestDist)));
    }
    if (bot.meleeSwing > 0) {
      const m = Math.sin(bot.meleeSwing * Math.PI);
      bot.gunPivot.rotation.x = aimPitch - m * 1.15;
      bot.gunPivot.rotation.y = m * 0.95;
      bot.gunPivot.position.z = 0.1 + m * 0.18;
    } else {
      bot.gunPivot.rotation.x = aimPitch - bot.gunRecoil * 0.48;
      bot.gunPivot.rotation.y = THREE.MathUtils.damp(bot.gunPivot.rotation.y, 0, 16, dt);
      bot.gunPivot.position.z = 0.1 - bot.gunRecoil * 0.085;
    }

    if (
      bestTarget &&
      nowMs >= bot.nextShotAt &&
      nowMs - bot.targetAcquiredAt >= reactionDelayMs
    ) {
      const spec = WEAPONS[bot.weaponId];
      if (spec.category === 'melee' && bestDist > 4.6) {
        continue;
      }

      // Controlled burst fire on automatics (3-5 crisp shots, then short tactical pause)
      if (spec.automatic) {
        if (bot.burstShotsLeft <= 0) {
          bot.burstShotsLeft =
            difficulty === 'cracked'
              ? 4 + Math.floor(Math.random() * 3)
              : 3 + Math.floor(Math.random() * 2);
        }
        bot.burstShotsLeft -= 1;
        const shotGap = Math.max(125, spec.fireRateMs * diffFireMult);
        const burstPause =
          bot.burstShotsLeft <= 0
            ? (difficulty === 'cracked' ? 230 : difficulty === 'competitive' ? 320 : 460) +
              Math.random() * 140
            : 0;
        bot.nextShotAt = nowMs + shotGap + burstPause;
      } else {
        const cooldown =
          Math.max(240, spec.fireRateMs * diffFireMult) + Math.random() * 120;
        bot.nextShotAt = nowMs + cooldown;
      }

      if (spec.category === 'melee') {
        bot.meleeSwing = 1.0;
      } else {
        bot.gunRecoil = 1.0;
      }

      const muzzlePos = new THREE.Vector3(
        bot.position.x + Math.sin(bot.yaw) * 0.6,
        bot.position.y + 1.38,
        bot.position.z + Math.cos(bot.yaw) * 0.6
      );

      // Lead moving targets subtly based on difficulty
      const leadT = Math.min(0.24, bestDist / 90) * leadFactor;
      const leadX = bestTarget.velocity ? bestTarget.velocity.x * leadT : 0;
      const leadZ = bestTarget.velocity ? bestTarget.velocity.z * leadT : 0;

      _targetEye.set(
        bestTarget.position.x + leadX,
        bestTarget.position.y + bestTarget.eyeHeight * 0.75,
        bestTarget.position.z + leadZ
      );
      const aimDir = _targetEye.clone().sub(muzzlePos).normalize();
      // Tighter aim on sniper/mid-range, slightly wider if target is moving very fast (sliding/dashing)
      const targetSpeed = bestTarget.velocity
        ? Math.hypot(bestTarget.velocity.x, bestTarget.velocity.z)
        : 0;
      const evasionSpread = targetSpeed > 13 ? 0.024 : targetSpeed > 8 ? 0.01 : 0;
      const weaponSpreadMult =
        bot.weaponId === 'sniper' ? 0.6 : bot.weaponId === 'shawty' ? 1.2 : 1.0;
      const spread =
        diffAccuracy * weaponSpreadMult +
        evasionSpread +
        (bestDist > 34 ? 0.016 : 0);
      aimDir.x += (Math.random() - 0.5) * spread * 2;
      aimDir.y += (Math.random() - 0.5) * spread * 1.35;
      aimDir.z += (Math.random() - 0.5) * spread * 2;
      aimDir.normalize();

      const endPoint = muzzlePos.clone().addScaledVector(aimDir, Math.min(bestDist + 6, 85));

      // Hit check against actual target position so sliding/dodging genuinely avoids shots
      const actualTargetPos = new THREE.Vector3(
        bestTarget.position.x,
        bestTarget.position.y + bestTarget.eyeHeight * 0.72,
        bestTarget.position.z
      );
      const toTarget = actualTargetPos.clone().sub(muzzlePos);
      const proj = toTarget.dot(aimDir);
      let hitTargetId: string | null = null;
      let hitIsHead = false;
      let dmg = 0;

      if (proj > 0 && proj <= bestDist + 1.1) {
        const closestPt = muzzlePos.clone().addScaledVector(aimDir, proj);
        const lateralDist = closestPt.distanceTo(actualTargetPos);
        const hitRadius = bot.weaponId === 'shawty' && bestDist < 12 ? 0.74 : 0.56;
        if (lateralDist < hitRadius) {
          hitTargetId = bestTarget.id;
          hitIsHead = lateralDist < 0.22 && Math.random() < headshotChance;
          const baseDmg =
            bot.weaponId === 'sniper'
              ? 46
              : bot.weaponId === 'shawty'
              ? Math.round(36 * Math.max(0.45, 1 - bestDist / 24))
              : spec.category === 'melee'
              ? 34
              : Math.min(24, Math.max(11, spec.damage * 0.72));
          dmg = Math.round(baseDmg * (hitIsHead ? 1.35 : 1));
          endPoint.copy(closestPt);
        }
      }

      fireEvents.push({
        bot,
        origin: muzzlePos,
        targetPos: endPoint,
        weaponId: bot.weaponId,
        hitTargetId,
        hitIsHead,
        damage: dmg,
      });
    }
  }

  return fireEvents;
}
