import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { WEAPONS } from '../data/weapons';
import type { MultiplayerPlayerState, WeaponId } from '../types/game';
import type { PlayerSnapshotDelta } from '../services/multiplayerClient';

interface RemotePlayerActor {
  id: string;
  callsign: string;
  accentColor: string;
  team: 'blue' | 'red' | 'none';
  weaponId: WeaponId;
  group: THREE.Group;
  bodyPivot: THREE.Group;
  headMesh: THREE.Mesh;
  torsoMesh: THREE.Mesh;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  gunPivot: THREE.Group;
  gunBarrelMat: THREE.MeshStandardMaterial;
  armorMat: THREE.MeshPhysicalMaterial;
  visorMat: THREE.MeshStandardMaterial;
  nameSprite: THREE.Sprite;
  spriteCanvas: HTMLCanvasElement;
  spriteCtx: CanvasRenderingContext2D | null;
  spriteTex: THREE.CanvasTexture;
  currentPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  currentYaw: number;
  targetYaw: number;
  targetPitch: number;
  isSliding: boolean;
  health: number;
  maxHealth: number;
  alive: boolean;
  kills: number;
  deaths: number;
  gunTier: number;
  walkPhase: number;
  hitFlashTimer: number;
  recoilTimer: number;
  lastRenderedHp: number;
  lastRenderedName: string;
}

export interface RemoteHitResult {
  playerId: string;
  headshot: boolean;
  dist: number;
  hitPoint: THREE.Vector3;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;
function getShadowTex(): THREE.CanvasTexture {
  if (sharedShadowTex) return sharedShadowTex;
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(48, 48, 4, 48, 48, 46);
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.56)');
  grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.25)');
  grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 96, 96);
  sharedShadowTex = new THREE.CanvasTexture(c);
  sharedShadowTex.colorSpace = THREE.SRGBColorSpace;
  return sharedShadowTex;
}

function drawRemoteNameplate(
  ctx: CanvasRenderingContext2D | null,
  tex: THREE.CanvasTexture,
  name: string,
  team: 'blue' | 'red' | 'none',
  accentColor: string,
  hp: number,
  maxHp: number,
): void {
  if (!ctx) return;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);

  const accent =
    team === 'blue' ? '#38bdf8' : team === 'red' ? '#fb7185' : accentColor || '#22d3ee';
  const padX = 16;
  const padY = 14;
  const pillW = w - padX * 2;
  const pillH = h - padY * 2;
  const pillR = pillH / 2;

  ctx.save();
  ctx.shadowColor = accent;
  ctx.shadowBlur = 12;
  const bg = ctx.createLinearGradient(0, padY, 0, padY + pillH);
  bg.addColorStop(0, 'rgba(15, 23, 42, 0.94)');
  bg.addColorStop(1, 'rgba(5, 10, 22, 0.96)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(padX, padY, pillW, pillH, pillR);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(padX, padY, pillW, pillH, pillR);
  ctx.stroke();

  // Online Player diamond marker
  const dotX = padX + 32;
  const dotY = padY + 26;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(dotX, dotY, 6.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.font = '800 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(name.slice(0, 16), w / 2 + 8, padY + 27);
  ctx.restore();

  // Pill HP track
  const barX = padX + 34;
  const barY = padY + 48;
  const barW = pillW - 68;
  const barH = 14;
  const barR = barH / 2;

  ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, barR);
  ctx.fill();

  const ratio = Math.max(0, Math.min(1, maxHp > 0 ? hp / maxHp : 0));
  if (ratio > 0) {
    const fillW = Math.max(barH, barW * ratio);
    ctx.fillStyle = team === 'blue' ? '#38bdf8' : ratio > 0.35 ? '#34d399' : '#fb7185';
    ctx.beginPath();
    ctx.roundRect(barX, barY, fillW, barH, barR);
    ctx.fill();
  }
  tex.needsUpdate = true;
}

function lerpAngle(from: number, to: number, t: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return from + diff * t;
}

function raySphereDist(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  center: THREE.Vector3,
  radius: number,
): number | null {
  const ocX = origin.x - center.x;
  const ocY = origin.y - center.y;
  const ocZ = origin.z - center.z;
  const b = ocX * dir.x + ocY * dir.y + ocZ * dir.z;
  const c = ocX * ocX + ocY * ocY + ocZ * ocZ - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const sqrtD = Math.sqrt(disc);
  const t1 = -b - sqrtD;
  if (t1 >= 0) return t1;
  const t2 = -b + sqrtD;
  return t2 >= 0 ? t2 : null;
}

export class RemotePlayerManager {
  private scene: THREE.Scene;
  private actors = new Map<string, RemotePlayerActor>();
  private tmpHead = new THREE.Vector3();
  private tmpTorso = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public getActors(): RemotePlayerActor[] {
    return Array.from(this.actors.values());
  }

  private createActor(p: MultiplayerPlayerState): RemotePlayerActor {
    const group = new THREE.Group();
    const bodyPivot = new THREE.Group();
    group.add(bodyPivot);

    const armorHex =
      p.team === 'blue'
        ? 0x0284c7
        : p.team === 'red'
          ? 0xe11d48
          : parseInt((p.accentColor || '#22d3ee').replace('#', ''), 16) || 0x22d3ee;

    const armorMat = new THREE.MeshPhysicalMaterial({
      color: armorHex,
      roughness: 0.32,
      metalness: 0.25,
      clearcoat: 0.65,
      clearcoatRoughness: 0.22,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.5,
      metalness: 0.35,
    });
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: armorHex,
      emissiveIntensity: 0.9,
      roughness: 0.15,
      metalness: 0.2,
    });
    const weaponAccent = WEAPONS[p.weaponId]?.accentHex ?? 0x38bdf8;
    const gunBarrelMat = new THREE.MeshStandardMaterial({
      color: weaponAccent,
      emissive: weaponAccent,
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.6,
    });

    // Contact shadow disc
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({
        map: getShadowTex(),
        transparent: true,
        depthWrite: false,
      }),
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.03;
    group.add(shadowPlane);

    // Sculpted rounded legs
    const legGeo = new THREE.CapsuleGeometry(0.145, 0.42, 6, 12);
    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.18, 0.42, 0);
    const lLegMesh = new THREE.Mesh(legGeo, darkMat);
    lLegMesh.castShadow = true;
    leftLeg.add(lLegMesh);
    bodyPivot.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.18, 0.42, 0);
    const rLegMesh = new THREE.Mesh(legGeo, darkMat);
    rLegMesh.castShadow = true;
    rightLeg.add(rLegMesh);
    bodyPivot.add(rightLeg);

    // Sculpted rounded torso
    const torsoMesh = new THREE.Mesh(
      new RoundedBoxGeometry(0.68, 0.74, 0.4, 3, 0.14),
      armorMat,
    );
    torsoMesh.position.set(0, 1.06, 0);
    torsoMesh.castShadow = true;
    bodyPivot.add(torsoMesh);

    // Shoulder pads
    const padGeo = new THREE.SphereGeometry(0.18, 12, 10);
    const lPad = new THREE.Mesh(padGeo, armorMat);
    lPad.position.set(-0.42, 1.3, 0);
    bodyPivot.add(lPad);
    const rPad = new THREE.Mesh(padGeo, armorMat);
    rPad.position.set(0.42, 1.3, 0);
    bodyPivot.add(rPad);

    // Sculpted rounded helmet head + curved visor
    const headMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.255, 16, 14),
      armorMat,
    );
    headMesh.position.set(0, 1.66, 0);
    headMesh.castShadow = true;
    bodyPivot.add(headMesh);

    const visor = new THREE.Mesh(
      new RoundedBoxGeometry(0.36, 0.13, 0.18, 2, 0.05),
      visorMat,
    );
    visor.position.set(0, 1.67, -0.18);
    bodyPivot.add(visor);

    // Weapon arm pivot
    const gunPivot = new THREE.Group();
    gunPivot.position.set(0.38, 1.18, -0.18);
    const gunBody = new THREE.Mesh(
      new RoundedBoxGeometry(0.11, 0.14, 0.62, 2, 0.03),
      darkMat,
    );
    gunBody.position.set(0, 0, -0.22);
    gunPivot.add(gunBody);
    const gunStripe = new THREE.Mesh(
      new RoundedBoxGeometry(0.125, 0.04, 0.42, 2, 0.015),
      gunBarrelMat,
    );
    gunStripe.position.set(0, 0.02, -0.26);
    gunPivot.add(gunStripe);
    bodyPivot.add(gunPivot);

    // Floating pill nameplate
    const spriteCanvas = document.createElement('canvas');
    spriteCanvas.width = 360;
    spriteCanvas.height = 104;
    const spriteCtx = spriteCanvas.getContext('2d');
    const spriteTex = new THREE.CanvasTexture(spriteCanvas);
    spriteTex.colorSpace = THREE.SRGBColorSpace;
    drawRemoteNameplate(
      spriteCtx,
      spriteTex,
      p.callsign,
      p.team,
      p.accentColor,
      p.health,
      p.maxHealth,
    );

    const nameSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: spriteTex,
        transparent: true,
        depthTest: false,
      }),
    );
    nameSprite.position.set(0, 2.34, 0);
    nameSprite.scale.set(1.95, 0.56, 1);
    group.add(nameSprite);

    // Server sends eye height y (~1.7); place feet on floor (y - 1.65)
    const footY = Math.max(0, p.y - 1.65);
    group.position.set(p.x, footY, p.z);
    group.rotation.y = p.yaw;
    this.scene.add(group);

    return {
      id: p.id,
      callsign: p.callsign,
      accentColor: p.accentColor,
      team: p.team,
      weaponId: p.weaponId,
      group,
      bodyPivot,
      headMesh,
      torsoMesh,
      leftLeg,
      rightLeg,
      gunPivot,
      gunBarrelMat,
      armorMat,
      visorMat,
      nameSprite,
      spriteCanvas,
      spriteCtx,
      spriteTex,
      currentPos: new THREE.Vector3(p.x, footY, p.z),
      targetPos: new THREE.Vector3(p.x, footY, p.z),
      currentYaw: p.yaw,
      targetYaw: p.yaw,
      targetPitch: p.pitch,
      isSliding: p.isSliding,
      health: p.health,
      maxHealth: p.maxHealth,
      alive: p.alive,
      kills: p.kills,
      deaths: p.deaths,
      gunTier: p.gunTier,
      walkPhase: 0,
      hitFlashTimer: 0,
      recoilTimer: 0,
      lastRenderedHp: p.health,
      lastRenderedName: p.callsign,
    };
  }

  private disposeActor(actor: RemotePlayerActor): void {
    this.scene.remove(actor.group);
    actor.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });
    actor.nameSprite.material.dispose();
    actor.spriteTex.dispose();
  }

  public syncFromRoom(players: MultiplayerPlayerState[], localId: string): void {
    const activeIds = new Set<string>();
    for (const p of players) {
      if (p.id === localId) continue;
      activeIds.add(p.id);
      const existing = this.actors.get(p.id);
      if (!existing) {
        this.actors.set(p.id, this.createActor(p));
      } else {
        existing.callsign = p.callsign;
        existing.team = p.team;
        existing.accentColor = p.accentColor;
        existing.targetPos.set(p.x, Math.max(0, p.y - 1.65), p.z);
        existing.targetYaw = p.yaw;
        existing.targetPitch = p.pitch;
        existing.isSliding = p.isSliding;
        existing.health = p.health;
        existing.maxHealth = p.maxHealth;
        existing.alive = p.alive;
        existing.kills = p.kills;
        existing.deaths = p.deaths;
        existing.gunTier = p.gunTier;
        if (existing.weaponId !== p.weaponId) {
          existing.weaponId = p.weaponId;
          const hex = WEAPONS[p.weaponId]?.accentHex ?? 0x38bdf8;
          existing.gunBarrelMat.color.setHex(hex);
          existing.gunBarrelMat.emissive.setHex(hex);
        }
        if (
          existing.lastRenderedHp !== p.health ||
          existing.lastRenderedName !== p.callsign
        ) {
          existing.lastRenderedHp = p.health;
          existing.lastRenderedName = p.callsign;
          drawRemoteNameplate(
            existing.spriteCtx,
            existing.spriteTex,
            p.callsign,
            p.team,
            p.accentColor,
            p.health,
            p.maxHealth,
          );
        }
      }
    }

    for (const [id, actor] of this.actors.entries()) {
      if (!activeIds.has(id)) {
        this.disposeActor(actor);
        this.actors.delete(id);
      }
    }
  }

  public applySnapshot(deltas: PlayerSnapshotDelta[], localId: string): void {
    for (const d of deltas) {
      if (d.id === localId) continue;
      const actor = this.actors.get(d.id);
      if (!actor) continue;
      actor.targetPos.set(d.x, Math.max(0, d.y - 1.65), d.z);
      actor.targetYaw = d.yaw;
      actor.targetPitch = d.pitch;
      actor.isSliding = d.isSliding;
      actor.health = d.health;
      actor.maxHealth = d.maxHealth;
      actor.alive = d.alive;
      actor.kills = d.kills;
      actor.deaths = d.deaths;
      actor.team = d.team;
      if (actor.weaponId !== d.weaponId) {
        actor.weaponId = d.weaponId;
        const hex = WEAPONS[d.weaponId]?.accentHex ?? 0x38bdf8;
        actor.gunBarrelMat.color.setHex(hex);
        actor.gunBarrelMat.emissive.setHex(hex);
      }
      if (actor.lastRenderedHp !== d.health) {
        actor.lastRenderedHp = d.health;
        drawRemoteNameplate(
          actor.spriteCtx,
          actor.spriteTex,
          actor.callsign,
          actor.team,
          actor.accentColor,
          d.health,
          d.maxHealth,
        );
      }
    }
  }

  public flashHit(playerId: string): void {
    const actor = this.actors.get(playerId);
    if (actor) {
      actor.hitFlashTimer = 0.14;
    }
  }

  public triggerRecoil(playerId: string): void {
    const actor = this.actors.get(playerId);
    if (actor) {
      actor.recoilTimer = 0.12;
    }
  }

  public update(dt: number): void {
    const lerpT = Math.min(1, dt * 16);
    for (const actor of this.actors.values()) {
      actor.group.visible = actor.alive;
      if (!actor.alive) continue;

      const prevX = actor.currentPos.x;
      const prevZ = actor.currentPos.z;
      actor.currentPos.lerp(actor.targetPos, lerpT);
      actor.currentYaw = lerpAngle(actor.currentYaw, actor.targetYaw, lerpT);

      actor.group.position.copy(actor.currentPos);
      actor.group.rotation.y = actor.currentYaw;

      const moveDist = Math.hypot(actor.currentPos.x - prevX, actor.currentPos.z - prevZ);
      const speed = dt > 0.0001 ? moveDist / dt : 0;
      if (speed > 0.6 && !actor.isSliding) {
        actor.walkPhase += dt * Math.min(16, speed * 1.45);
        const swing = Math.sin(actor.walkPhase) * 0.52;
        actor.leftLeg.rotation.x = swing;
        actor.rightLeg.rotation.x = -swing;
      } else {
        actor.leftLeg.rotation.x *= 0.82;
        actor.rightLeg.rotation.x *= 0.82;
      }

      // Sliding posture drop
      const targetBodyY = actor.isSliding ? -0.35 : 0;
      const targetTilt = actor.isSliding ? -0.32 : 0;
      actor.bodyPivot.position.y += (targetBodyY - actor.bodyPivot.position.y) * lerpT;
      actor.bodyPivot.rotation.x += (targetTilt - actor.bodyPivot.rotation.x) * lerpT;

      // Weapon pitch & recoil kick
      actor.gunPivot.rotation.x = Math.max(-0.85, Math.min(0.85, actor.targetPitch));
      if (actor.recoilTimer > 0) {
        actor.recoilTimer = Math.max(0, actor.recoilTimer - dt);
        actor.gunPivot.position.z = -0.18 + actor.recoilTimer * 0.9;
      } else {
        actor.gunPivot.position.z = -0.18;
      }

      // Hit flash emissive pulse
      if (actor.hitFlashTimer > 0) {
        actor.hitFlashTimer = Math.max(0, actor.hitFlashTimer - dt);
        actor.armorMat.emissive.setHex(0xffffff);
        actor.armorMat.emissiveIntensity = (actor.hitFlashTimer / 0.14) * 0.75;
      } else {
        actor.armorMat.emissiveIntensity = 0;
      }
    }
  }

  public raycastHit(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number,
    localTeam: 'blue' | 'red' | 'none',
    isTeam: boolean,
  ): RemoteHitResult | null {
    let best: RemoteHitResult | null = null;
    for (const actor of this.actors.values()) {
      if (!actor.alive) continue;
      if (isTeam && localTeam !== 'none' && actor.team === localTeam) continue;

      const yOffset = actor.isSliding ? -0.32 : 0;
      this.tmpHead.set(actor.currentPos.x, actor.currentPos.y + 1.66 + yOffset, actor.currentPos.z);
      const headDist = raySphereDist(origin, dir, this.tmpHead, 0.34);
      if (headDist !== null && headDist <= maxDist && (!best || headDist < best.dist)) {
        best = {
          playerId: actor.id,
          headshot: true,
          dist: headDist,
          hitPoint: origin.clone().addScaledVector(dir, headDist),
        };
      }

      this.tmpTorso.set(actor.currentPos.x, actor.currentPos.y + 1.05 + yOffset, actor.currentPos.z);
      const torsoDist = raySphereDist(origin, dir, this.tmpTorso, 0.56);
      if (torsoDist !== null && torsoDist <= maxDist && (!best || torsoDist < best.dist)) {
        best = {
          playerId: actor.id,
          headshot: false,
          dist: torsoDist,
          hitPoint: origin.clone().addScaledVector(dir, torsoDist),
        };
      }
    }
    return best;
  }

  public checkSphereHit(
    point: THREE.Vector3,
    radius: number,
    localTeam: 'blue' | 'red' | 'none',
    isTeam: boolean,
  ): { playerId: string; headshot: boolean } | null {
    for (const actor of this.actors.values()) {
      if (!actor.alive) continue;
      if (isTeam && localTeam !== 'none' && actor.team === localTeam) continue;

      const yOffset = actor.isSliding ? -0.32 : 0;
      this.tmpHead.set(actor.currentPos.x, actor.currentPos.y + 1.66 + yOffset, actor.currentPos.z);
      if (point.distanceTo(this.tmpHead) <= radius + 0.35) {
        return { playerId: actor.id, headshot: true };
      }

      this.tmpTorso.set(actor.currentPos.x, actor.currentPos.y + 1.05 + yOffset, actor.currentPos.z);
      if (point.distanceTo(this.tmpTorso) <= radius + 0.58) {
        return { playerId: actor.id, headshot: false };
      }
    }
    return null;
  }

  public clear(): void {
    for (const actor of this.actors.values()) {
      this.disposeActor(actor);
    }
    this.actors.clear();
  }

  public dispose(): void {
    this.clear();
  }
}
