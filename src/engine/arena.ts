import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MapId } from '../types/game';
import { createArenaTextures } from './textures';

export interface AABB {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface RampSpec {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  baseY: number;
  topY: number;
  axis: 'x+' | 'x-' | 'z+' | 'z-';
}

export interface HealthPickup {
  x: number;
  y: number;
  z: number;
  active: boolean;
  respawnTimer: number;
  mesh: THREE.Group;
  ringMesh: THREE.Mesh;
}

export interface AnimatedArenaProp {
  mesh: THREE.Object3D;
  kind: 'spinY' | 'spinZ' | 'bob' | 'pulseScale';
  speed: number;
  baseY: number;
  amp: number;
  phase: number;
}

export interface JumpPad {
  x: number;
  y: number;
  z: number;
  radius: number;
  boostY: number;
  boostFwd: number;
  ringMesh: THREE.Mesh;
  chevronMesh: THREE.Mesh;
}

export interface ArenaData {
  mapId: MapId;
  root: THREE.Group;
  colliders: AABB[];
  ramps: RampSpec[];
  healthPickups: HealthPickup[];
  jumpPads: JumpPad[];
  animatedProps: AnimatedArenaProp[];
  spawnPoints: THREE.Vector3[];
  blueSpawns: THREE.Vector3[];
  redSpawns: THREE.Vector3[];
  arenaHalfSize: number;
  isCircular: boolean;
  fogColor: number;
  skyColor: number;
  dispose: () => void;
}

export function buildArena(
  mapId: MapId,
  maxAnisotropy: number
): ArenaData {
  const root = new THREE.Group();
  const colliders: AABB[] = [];
  const ramps: RampSpec[] = [];
  const healthPickups: HealthPickup[] = [];
  const jumpPads: JumpPad[] = [];
  const animatedProps: AnimatedArenaProp[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const textures = createArenaTextures(mapId, maxAnisotropy);

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const isBackrooms = mapId === 'backrooms';
  const isCircle = mapId === 'circle';
  const isBigCity = mapId === 'bigcity';
  const isGraveyard = mapId === 'graveyard';
  const isFactory = mapId === 'factory';
  const isBridge = mapId === 'bridge';
  const isPoolrooms = mapId === 'poolrooms';
  const isBlockArena = mapId === 'blockarena';
  const isLava = mapId === 'lava';
  const isConstruction = mapId === 'construction';
  const isDocks = mapId === 'docks';
  const isStation = mapId === 'station';
  const isCrossroads = mapId === 'crossroads';

  // Expanded map dimensions for roomier slides, flanking & jump-pad aerials
  const half = isBackrooms
    ? 42
    : isCircle || isBlockArena
    ? 45
    : isBridge
    ? 50
    : 48;

  const fogColor = isBackrooms
    ? 0x262115
    : isBigCity
    ? 0x162238
    : isGraveyard
    ? 0x171424
    : isFactory
    ? 0x191d24
    : isBridge
    ? 0x0f1b2e
    : isPoolrooms
    ? 0x154659
    : isBlockArena
    ? 0x13203b
    : isLava
    ? 0x24100b
    : isConstruction
    ? 0x1b2436
    : isDocks
    ? 0x122338
    : isStation
    ? 0x171d29
    : isCrossroads
    ? 0x162420
    : 0x0b1120;
  const skyColor = fogColor;

  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.floor,
      roughness: isBackrooms || isGraveyard || isCrossroads ? 0.85 : isPoolrooms ? 0.25 : 0.55,
      metalness: isBackrooms || isGraveyard || isPoolrooms || isCrossroads ? 0.05 : 0.25,
    })
  );

  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.wall,
      roughness: isPoolrooms ? 0.28 : 0.65,
      metalness: isBackrooms || isPoolrooms || isCrossroads ? 0.08 : 0.3,
    })
  );

  const crateMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.crate,
      roughness: 0.45,
      metalness: isGraveyard || isPoolrooms || isCrossroads ? 0.15 : 0.4,
    })
  );

  const deckMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isBackrooms
        ? 0x6b5d3b
        : isBigCity
        ? 0x334155
        : isGraveyard
        ? 0x374151
        : isFactory
        ? 0x3f4754
        : isBridge
        ? 0x273549
        : isPoolrooms
        ? 0xbae6fd
        : isBlockArena
        ? 0x2563eb
        : isLava
        ? 0x292023
        : isConstruction
        ? 0x475569
        : isDocks
        ? 0x1e3a5f
        : isStation
        ? 0x334155
        : isCrossroads
        ? 0x57534e
        : 0x1e293b,
      roughness: isPoolrooms ? 0.28 : 0.52,
      metalness: isGraveyard || isPoolrooms || isCrossroads ? 0.12 : 0.45,
    })
  );

  const hazardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.hazard,
      roughness: 0.5,
      metalness: 0.25,
    })
  );

  const steelTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.35,
      metalness: 0.72,
    })
  );

  const darkTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2430,
      roughness: 0.72,
      metalness: 0.25,
    })
  );

  const accentHex = isBackrooms
    ? 0xfbbf24
    : isBigCity || isBridge || isDocks || isStation
    ? 0x38bdf8
    : isGraveyard
    ? 0xa855f7
    : isFactory || isLava
    ? 0xf97316
    : isPoolrooms
    ? 0x22d3ee
    : isBlockArena || isConstruction
    ? 0xfacc15
    : isCrossroads
    ? 0x34d399
    : 0xf59e0b;
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 1.25,
      roughness: 0.28,
      metalness: 0.2,
    })
  );

  // Playable Floor
  if (isCircle) {
    const floorMesh = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(half + 1, 48)),
      floorMat
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    root.add(floorMesh);
  } else {
    const floorMesh = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(half * 2, half * 2)),
      floorMat
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    root.add(floorMesh);
  }

  // Surrounding environment & Horizon Grounding (Outdoor vs Indoor)
  if (!isBackrooms && !isFactory && !isPoolrooms && !isStation) {
    const outerGroundMat = trackMat(
      isLava
        ? new THREE.MeshStandardMaterial({
            color: 0xef4444,
            emissive: 0xea580c,
            emissiveIntensity: 1.35,
            roughness: 0.4,
          })
        : new THREE.MeshStandardMaterial({
            color: isBigCity
              ? 0x182132
              : isGraveyard
              ? 0x111816
              : isBridge
              ? 0x09111f
              : isBlockArena
              ? 0x0e172a
              : 0x090e1a,
            roughness: 0.92,
            metalness: 0.06,
          })
    );

    const outerGround = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(280, 280)),
      outerGroundMat
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = isLava || isBridge ? -5.5 : -2.5;
    root.add(outerGround);

    const monoMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isBigCity
          ? 0x26344b
          : isGraveyard
          ? 0x1f2433
          : isLava
          ? 0x261a1c
          : 0x131c31,
        roughness: 0.78,
        metalness: 0.2,
      })
    );

    const monoGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const monolithCount = 36;
    const inst = new THREE.InstancedMesh(monoGeo, monoMat, monolithCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < monolithCount; i++) {
      const angle = (i / monolithCount) * Math.PI * 2;
      const dist = half + 18 + (i % 4) * 14;
      const h = isBigCity ? 22 + ((i * 19) % 34) : 12 + ((i * 13) % 20);
      const w = isBigCity ? 10 + ((i * 5) % 8) : 7 + ((i * 7) % 10);
      dummy.position.set(Math.cos(angle) * dist, h / 2 - 4.5, Math.sin(angle) * dist);
      dummy.rotation.y = angle;
      dummy.scale.set(w, h, w);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.computeBoundingSphere();
    root.add(inst);
  } else if (isBackrooms) {
    const ceilMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x8a794c, roughness: 0.9, metalness: 0.02 })
    );
    const ceil = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(half * 2, half * 2)),
      ceilMat
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = 7.2;
    root.add(ceil);

    const lightPanelMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xfde68a,
        emissiveIntensity: 1.4,
        roughness: 0.3,
      })
    );
    const panelGeo = trackGeo(new THREE.BoxGeometry(3.2, 0.12, 1.4));
    for (let x = -24; x <= 24; x += 12) {
      for (let z = -24; z <= 24; z += 12) {
        const panel = new THREE.Mesh(panelGeo, lightPanelMat);
        panel.position.set(x, 7.1, z);
        root.add(panel);
      }
    }
  } else if (isPoolrooms) {
    const ceilMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xcffafe, roughness: 0.4, metalness: 0.05 })
    );
    const ceil = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(half * 2, half * 2)),
      ceilMat
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = 10.5;
    root.add(ceil);

    const skylightMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x67e8f9,
        emissiveIntensity: 1.35,
        roughness: 0.2,
      })
    );
    const skyGeo = trackGeo(new THREE.BoxGeometry(6, 0.2, 6));
    for (let x = -22; x <= 22; x += 22) {
      for (let z = -22; z <= 22; z += 22) {
        const sky = new THREE.Mesh(skyGeo, skylightMat);
        sky.position.set(x, 10.38, z);
        root.add(sky);
      }
    }
  } else {
    const ceilMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.85, metalness: 0.35 })
    );
    const ceil = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(half * 2, half * 2)),
      ceilMat
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = 11.5;
    root.add(ceil);

    const beamMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfed7aa,
        emissive: 0xfb923c,
        emissiveIntensity: 1.1,
        roughness: 0.3,
      })
    );
    const stripGeo = trackGeo(new THREE.BoxGeometry(10, 0.18, 0.9));
    for (let x = -22; x <= 22; x += 22) {
      for (let z = -24; z <= 24; z += 16) {
        const strip = new THREE.Mesh(stripGeo, beamMat);
        strip.position.set(x, 11.35, z);
        root.add(strip);
      }
    }
  }

  const addBox = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    collide = true,
    withAccentTrim = false
  ) => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = collide && w >= 2.0 && h >= 1.8;
    mesh.receiveShadow = true;
    root.add(mesh);

    if (withAccentTrim) {
      const trim = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(w + 0.08, 0.14, d + 0.08)),
        accentMat
      );
      trim.position.set(x, y + h / 2 - 0.1, z);
      root.add(trim);
    }

    if (collide) {
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y - h / 2,
        maxY: y + h / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
      });
    }
    return mesh;
  };

  const addRamp = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    baseY: number,
    topY: number,
    axis: 'x+' | 'x-' | 'z+' | 'z-'
  ) => {
    const height = topY - baseY;
    const isX = axis === 'x+' || axis === 'x-';
    const run = isX ? w : d;
    const span = isX ? d : w;

    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(run, 0);
    shape.lineTo(run, height);
    shape.closePath();

    const geo = trackGeo(
      new THREE.ExtrudeGeometry(shape, { depth: span, bevelEnabled: false })
    );
    const mesh = new THREE.Mesh(geo, hazardMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    if (axis === 'x+') {
      mesh.position.set(cx - run / 2, baseY, cz - span / 2);
    } else if (axis === 'x-') {
      mesh.rotation.y = Math.PI;
      mesh.position.set(cx + run / 2, baseY, cz + span / 2);
    } else if (axis === 'z+') {
      mesh.rotation.y = -Math.PI / 2;
      mesh.position.set(cx + span / 2, baseY, cz - run / 2);
    } else {
      mesh.rotation.y = Math.PI / 2;
      mesh.position.set(cx - span / 2, baseY, cz + run / 2);
    }
    root.add(mesh);

    ramps.push({
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      baseY,
      topY,
      axis,
    });
  };

  const healMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.5,
      roughness: 0.25,
      metalness: 0.2,
    })
  );
  const healBoxMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.35,
      metalness: 0.15,
    })
  );

  const addHealthPickup = (x: number, y: number, z: number) => {
    const pad = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.88, 1.05, 0.14, 24)),
      deckMat
    );
    pad.position.set(x, y + 0.07, z);
    root.add(pad);

    const ringMesh = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.75, 0.055, 10, 30)),
      healMat
    );
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.set(x, y + 0.17, z);
    root.add(ringMesh);

    const packGroup = new THREE.Group();
    packGroup.position.set(x, y + 0.88, z);

    const canister = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.27, 0.22, 10, 20)),
      healBoxMat
    );
    packGroup.add(canister);

    const beltBand = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.275, 0.042, 10, 24)),
      healMat
    );
    beltBand.rotation.x = Math.PI / 2;
    packGroup.add(beltBand);

    const crossV = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(0.125, 0.35, 0.57, 3, 0.048)),
      healMat
    );
    packGroup.add(crossV);
    const crossH = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(0.35, 0.125, 0.57, 3, 0.048)),
      healMat
    );
    packGroup.add(crossH);
    root.add(packGroup);

    healthPickups.push({
      x,
      y,
      z,
      active: true,
      respawnTimer: 0,
      mesh: packGroup,
      ringMesh,
    });
  };

  // Shared Jump Pad Materials & Geometries
  const jumpPadGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.9,
      roughness: 0.2,
      metalness: 0.3,
    })
  );
  const jumpPadCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa5f3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 2.2,
      roughness: 0.15,
      metalness: 0.1,
    })
  );
  const jumpBaseGeo = trackGeo(new THREE.CylinderGeometry(1.55, 1.85, 0.22, 8));
  const jumpCoreGeo = trackGeo(new THREE.CylinderGeometry(1.05, 1.05, 0.25, 8));
  const jumpRingGeo = trackGeo(new THREE.TorusGeometry(1.32, 0.07, 8, 24));
  const jumpChevronGeo = trackGeo(new THREE.TorusGeometry(0.82, 0.055, 6, 16));

  const addJumpPad = (
    x: number,
    y: number,
    z: number,
    boostY = 17.5,
    boostFwd = 6.0
  ) => {
    const base = new THREE.Mesh(jumpBaseGeo, darkTrimMat);
    base.position.set(x, y + 0.11, z);
    root.add(base);

    const core = new THREE.Mesh(jumpCoreGeo, jumpPadCoreMat);
    core.position.set(x, y + 0.13, z);
    root.add(core);

    const ringMesh = new THREE.Mesh(jumpRingGeo, jumpPadGlowMat);
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.set(x, y + 0.28, z);
    root.add(ringMesh);

    const chevronMesh = new THREE.Mesh(jumpChevronGeo, jumpPadGlowMat);
    chevronMesh.rotation.x = Math.PI / 2;
    chevronMesh.position.set(x, y + 0.95, z);
    root.add(chevronMesh);

    jumpPads.push({
      x,
      y,
      z,
      radius: 1.9,
      boostY,
      boostFwd,
      ringMesh,
      chevronMesh,
    });
  };

  // Perimeter Boundary
  const wallH = isBackrooms
    ? 7.2
    : isFactory || isStation
    ? 11.5
    : isPoolrooms
    ? 10.5
    : 5.8;
  if (isCircle) {
    const wallRingMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.wall,
        roughness: 0.65,
        metalness: 0.35,
        side: THREE.BackSide,
      })
    );

    const ringWall = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(half, half, wallH, 48, 1, true)),
      wallRingMat
    );
    ringWall.position.y = wallH / 2;
    root.add(ringWall);

    const outerWall = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(half + 1.8, half + 1.8, wallH, 48, 1, true)),
      wallMat
    );
    outerWall.position.y = wallH / 2;
    root.add(outerWall);

    const topCap = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(half, half + 1.8, 48)),
      deckMat
    );
    topCap.rotation.x = -Math.PI / 2;
    topCap.position.y = wallH;
    root.add(topCap);

    const rim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(half, 0.25, 8, 48)),
      accentMat
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = wallH;
    root.add(rim);
  } else {
    addBox(0, wallH / 2, -half - 1, half * 2 + 4, wallH, 2, wallMat, true);
    addBox(0, wallH / 2, half + 1, half * 2 + 4, wallH, 2, wallMat, true);
    addBox(-half - 1, wallH / 2, 0, 2, wallH, half * 2, wallMat, true);
    addBox(half + 1, wallH / 2, 0, 2, wallH, half * 2, wallMat, true);
  }

  // === MAP GEOMETRIES + MED-POLY LANDMARKS & ANIMATED PROPS (9 Maps) ===
  if (mapId === 'circle') {
    addBox(0, 1.3, 0, 12, 2.6, 12, deckMat, true, true);
    addRamp(0, -10, 5.2, 8, 0, 2.6, 'z+');
    addRamp(0, 10, 5.2, 8, 0, 2.6, 'z-');
    addRamp(-10, 0, 8, 5.2, 0, 2.6, 'x+');
    addRamp(10, 0, 8, 5.2, 0, 2.6, 'x-');
    addBox(0, 3.4, 0, 2.6, 1.6, 2.6, crateMat, true);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const r = 20;
      addBox(Math.cos(a) * r, 2.6, Math.sin(a) * r, 2.8, 5.2, 2.8, wallMat, true, true);
    }

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      addBox(Math.cos(a) * 14, 0.9, Math.sin(a) * 14, 2.4, 1.8, 2.4, crateMat, true);
      addBox(Math.cos(a) * 27, 1.1, Math.sin(a) * 27, 3.2, 2.2, 3.2, crateMat, true);
    }

    // Overhead neon arch ribs + spinning holographic rings above center spire
    const holoMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.6,
        roughness: 0.2,
        wireframe: true,
      })
    );
    const outerHolo = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(5.6, 0.14, 8, 36)), accentMat);
    outerHolo.position.set(0, 9.2, 0);
    outerHolo.rotation.x = 0.45;
    root.add(outerHolo);
    animatedProps.push({ mesh: outerHolo, kind: 'spinY', speed: 0.95, baseY: 9.2, amp: 0, phase: 0 });

    const innerHolo = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(3.8, 0.12, 8, 28)), holoMat);
    innerHolo.position.set(0, 9.2, 0);
    innerHolo.rotation.x = -0.65;
    root.add(innerHolo);
    animatedProps.push({ mesh: innerHolo, kind: 'spinZ', speed: -1.3, baseY: 9.2, amp: 0, phase: 1.2 });

    // 4 High overhead energy arches + 4 outer crystal jump beacons + perimeter rim posts
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const arch = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(20, 0.22, 8, 28, Math.PI)),
        steelTrimMat
      );
      arch.position.set(0, 5.0, 0);
      arch.rotation.y = a;
      root.add(arch);

      const bx = Math.cos(a + Math.PI / 4) * 32;
      const bz = Math.sin(a + Math.PI / 4) * 32;
      const pylon = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.45, 0.65, 2.8, 8)), steelTrimMat);
      pylon.position.set(bx, 1.4, bz);
      root.add(pylon);

      const crystal = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.55, 0)), accentMat);
      crystal.position.set(bx, 3.6, bz);
      root.add(crystal);
      animatedProps.push({ mesh: crystal, kind: 'bob', speed: 2.6, baseY: 3.6, amp: 0.35, phase: i * 1.4 });
      animatedProps.push({ mesh: crystal, kind: 'spinY', speed: 2.0, baseY: 3.6, amp: 0, phase: i });
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 1.2, 0.45)), steelTrimMat);
      post.position.set(Math.cos(a) * (half - 0.6), wallH + 0.6, Math.sin(a) * (half - 0.6));
      post.rotation.y = -a;
      root.add(post);
    }

    addHealthPickup(-18, 0, 0);
    addHealthPickup(18, 0, 0);
    addHealthPickup(0, 0, -18);
    addHealthPickup(0, 0, 18);
  } else if (mapId === 'bigcity') {
    addBox(0, 2.1, 0, 16, 4.2, 7, deckMat, true, true);
    addRamp(-13, 0, 10, 5.5, 0, 4.2, 'x+');
    addRamp(13, 0, 10, 5.5, 0, 4.2, 'x-');

    const buildings: [number, number, number, number, number][] = [
      [-23, -23, 12, 6.4, 12],
      [23, -23, 12, 6.4, 12],
      [-23, 23, 12, 6.4, 12],
      [23, 23, 12, 6.4, 12],
    ];
    for (let idx = 0; idx < buildings.length; idx++) {
      const [bx, bz, bw, bh, bd] = buildings[idx];
      addBox(bx, bh / 2, bz, bw, bh, bd, wallMat, true, true);

      // Rooftop HVAC units & blinking aviation beacons
      const hvac = addBox(bx - 2.4, bh + 0.6, bz + 2.0, 2.8, 1.2, 2.2, steelTrimMat, false);
      hvac.castShadow = false;
      const fanRotor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.7, 0.14, 0.35)), accentMat);
      fanRotor.position.set(bx - 2.4, bh + 1.28, bz + 2.0);
      root.add(fanRotor);
      animatedProps.push({ mesh: fanRotor, kind: 'spinY', speed: 6.5, baseY: bh + 1.28, amp: 0, phase: idx });

      const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.16, 2.6, 8)), steelTrimMat);
      mast.position.set(bx + 3.2, bh + 1.3, bz - 3.2);
      root.add(mast);
      const beacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 10, 8)), accentMat);
      beacon.position.set(bx + 3.2, bh + 2.65, bz - 3.2);
      root.add(beacon);
      animatedProps.push({ mesh: beacon, kind: 'pulseScale', speed: 4.5, baseY: bh + 2.65, amp: 0.25, phase: idx * 1.5 });

      // Glowing corner holo billboard frame
      const signFace = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(5.6, 2.2, 0.16)),
        accentMat
      );
      signFace.position.set(bx * 0.72, bh - 1.3, bz * 0.72);
      signFace.lookAt(0, bh - 1.3, 0);
      root.add(signFace);
    }
    addRamp(-23, -12, 5, 10, 0, 6.4, 'z-');
    addRamp(23, 12, 5, 10, 0, 6.4, 'z+');

    // Guardrails on central overpass edges + crosswalk stripes + streetlamps
    for (const sideZ of [-3.4, 3.4]) {
      addBox(0, 4.7, sideZ, 15.6, 0.14, 0.16, steelTrimMat, false);
      for (let rx = -7; rx <= 7; rx += 3.5) {
        addBox(rx, 4.45, sideZ, 0.14, 0.5, 0.14, steelTrimMat, false);
      }
    }
    const stripeMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.75 })
    );
    for (let s = -10; s <= 10; s += 4) {
      const st = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.4, 4.2)), stripeMat);
      st.rotation.x = -Math.PI / 2;
      st.position.set(s, 0.02, -9.5);
      root.add(st);
      const st2 = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.4, 4.2)), stripeMat);
      st2.rotation.x = -Math.PI / 2;
      st2.position.set(s, 0.02, 9.5);
      root.add(st2);
    }
    const lamps: [number, number][] = [
      [-15, -15],
      [15, -15],
      [-15, 15],
      [15, 15],
    ];
    for (const [lx, lz] of lamps) {
      const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.2, 5.4, 8)), darkTrimMat);
      pole.position.set(lx, 2.7, lz);
      root.add(pole);
      const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 0.14, 0.18)), darkTrimMat);
      arm.position.set(lx + (lx < 0 ? 0.6 : -0.6), 5.3, lz);
      root.add(arm);
      const bulb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.6, 0.18, 0.34)), accentMat);
      bulb.position.set(lx + (lx < 0 ? 1.1 : -1.1), 5.18, lz);
      root.add(bulb);
    }

    addBox(-11, 1.2, 13, 6.5, 2.4, 2.8, crateMat, true);
    addBox(11, 1.2, -13, 6.5, 2.4, 2.8, crateMat, true);
    addBox(0, 1.1, -18, 4.2, 2.2, 7.5, crateMat, true);
    addBox(0, 1.1, 18, 4.2, 2.2, 7.5, crateMat, true);
    addBox(-25, 1.1, 0, 3.6, 2.2, 7, crateMat, true);
    addBox(25, 1.1, 0, 3.6, 2.2, 7, crateMat, true);

    addHealthPickup(0, 4.2, 0);
    addHealthPickup(-14, 0, -10);
    addHealthPickup(14, 0, 10);
  } else if (mapId === 'graveyard') {
    addBox(0, 1.2, 0, 10, 2.4, 10, deckMat, true, true);
    addRamp(0, -9, 4.8, 8, 0, 2.4, 'z+');
    addRamp(0, 9, 4.8, 8, 0, 2.4, 'z-');
    addBox(0, 3.6, 0, 3.4, 2.4, 3.4, wallMat, true);

    const crypts = [
      [-21, -21],
      [21, -21],
      [-21, 21],
      [21, 21],
    ];
    for (const [cx, cz] of crypts) {
      addBox(cx, 2.2, cz, 7, 4.4, 7, wallMat, true, true);
      // Gothic spire & cross silhouette atop each crypt
      const roof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(4.4, 2.6, 4)), darkTrimMat);
      roof.position.set(cx, 5.7, cz);
      roof.rotation.y = Math.PI / 4;
      root.add(roof);
      addBox(cx, 7.4, cz, 0.35, 1.4, 0.35, steelTrimMat, false);
      addBox(cx, 7.6, cz, 0.9, 0.25, 0.28, steelTrimMat, false);
    }

    // Twisted low-poly dead trees + cemetery iron lanterns + hovering spectral wisps
    const treeCoords: [number, number, number][] = [
      [-31, -12, 0.4],
      [31, -12, -0.7],
      [-31, 12, 1.1],
      [31, 12, -1.6],
      [-12, -31, 2.1],
      [12, 31, -2.4],
    ];
    for (const [tx, tz, rot] of treeCoords) {
      const trunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.55, 5.2, 7)), darkTrimMat);
      trunk.position.set(tx, 2.6, tz);
      trunk.rotation.z = 0.08 * Math.sin(rot);
      root.add(trunk);
      for (const b of [-1, 1]) {
        const limb = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.18, 2.4, 6)), darkTrimMat);
        limb.position.set(tx + b * 0.85, 4.3, tz);
        limb.rotation.z = -b * 0.78;
        limb.rotation.y = rot;
        root.add(limb);
      }
    }
    const wispMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc084fc,
        emissive: 0xa855f7,
        emissiveIntensity: 2.0,
        roughness: 0.2,
      })
    );
    const wisps: [number, number, number][] = [
      [-11, 2.5, -11],
      [11, 2.8, -11],
      [-11, 2.6, 11],
      [11, 2.9, 11],
      [0, 5.8, 0],
      [0, 2.7, -28],
    ];
    for (let i = 0; i < wisps.length; i++) {
      const [wx, wy, wz] = wisps[i];
      const wisp = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.26, 10, 8)), wispMat);
      wisp.position.set(wx, wy, wz);
      root.add(wisp);
      animatedProps.push({ mesh: wisp, kind: 'bob', speed: 2.2, baseY: wy, amp: 0.42, phase: i * 1.1 });
      animatedProps.push({ mesh: wisp, kind: 'pulseScale', speed: 3.1, baseY: wy, amp: 0.18, phase: i });
    }
    // Wrought-iron perimeter pillars & rails
    for (let p = -30; p <= 30; p += 15) {
      for (const edge of [-36.5, 36.5]) {
        addBox(p, 1.5, edge, 0.45, 3.0, 0.45, darkTrimMat, false);
        addBox(edge, 1.5, p, 0.45, 3.0, 0.45, darkTrimMat, false);
      }
    }

    const stones: [number, number, number, number, number][] = [
      [-14, -6, 1.8, 2.2, 0.9],
      [-14, 6, 1.8, 2.2, 0.9],
      [14, -6, 1.8, 2.2, 0.9],
      [14, 6, 1.8, 2.2, 0.9],
      [-24, 0, 1.4, 2.8, 1.4],
      [24, 0, 1.4, 2.8, 1.4],
      [0, -24, 2.4, 2.2, 1.2],
      [0, 24, 2.4, 2.2, 1.2],
      [-9, -18, 1.5, 1.9, 0.8],
      [9, -18, 1.5, 1.9, 0.8],
      [-9, 18, 1.5, 1.9, 0.8],
      [9, 18, 1.5, 1.9, 0.8],
    ];
    for (const [sx, sz, sw, sh, sd] of stones) {
      addBox(sx, sh / 2, sz, sw, sh, sd, crateMat, true);
    }

    addHealthPickup(-9, 0, 0);
    addHealthPickup(9, 0, 0);
    addHealthPickup(0, 0, -18);
    addHealthPickup(0, 0, 18);
  } else if (mapId === 'factory') {
    addBox(-20, 3.2, 0, 8, 0.6, 36, deckMat, true, true);
    addBox(20, 3.2, 0, 8, 0.6, 36, deckMat, true, true);
    addRamp(-20, -23, 5.5, 10, 0, 3.5, 'z+');
    addRamp(20, 23, 5.5, 10, 0, 3.5, 'z-');
    addBox(0, 3.2, 0, 32, 0.6, 5.5, deckMat, true, true);

    addBox(-8, 1.6, -13, 6.5, 3.2, 4.2, crateMat, true, true);
    addBox(8, 1.6, 13, 6.5, 3.2, 4.2, crateMat, true, true);
    addBox(8, 1.6, -13, 4.2, 3.2, 6.5, crateMat, true);
    addBox(-8, 1.6, 13, 4.2, 3.2, 6.5, crateMat, true);
    addBox(0, 1.3, -24, 9, 2.6, 3.4, wallMat, true);
    addBox(0, 1.3, 24, 9, 2.6, 3.4, wallMat, true);

    // 2 Massive spinning industrial wall exhaust fans
    for (const fz of [-half + 0.4, half - 0.4]) {
      const housing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(3.4, 0.35, 8, 24)), steelTrimMat);
      housing.position.set(0, 6.2, fz);
      root.add(housing);
      const fanGroup = new THREE.Group();
      fanGroup.position.set(0, 6.2, fz);
      for (let b = 0; b < 4; b++) {
        const blade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.8, 0.65, 0.12)), darkTrimMat);
        blade.rotation.z = (b / 4) * Math.PI;
        fanGroup.add(blade);
      }
      const hub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.65, 0.65, 0.4, 12)), accentMat);
      hub.rotation.x = Math.PI / 2;
      fanGroup.add(hub);
      root.add(fanGroup);
      animatedProps.push({ mesh: fanGroup, kind: 'spinZ', speed: 2.2, baseY: 6.2, amp: 0, phase: fz });
    }

    // Overhead gantry crane beam + suspended swaying hook block
    addBox(0, 10.6, 0, half * 1.9, 0.65, 1.1, steelTrimMat, false);
    const craneHook = new THREE.Group();
    craneHook.position.set(11, 7.8, 0);
    const cable = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 5.2, 8)), steelTrimMat);
    cable.position.y = 2.6;
    craneHook.add(cable);
    const cargo = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, 1.4, 2.0)), crateMat);
    craneHook.add(cargo);
    root.add(craneHook);
    animatedProps.push({ mesh: craneHook, kind: 'bob', speed: 1.8, baseY: 7.4, amp: 0.45, phase: 0.4 });

    // Corner glowing molten vats & industrial vertical pipe runs + catwalk railings
    for (const [vx, vz] of [
      [-31, -31],
      [31, -31],
      [-31, 31],
      [31, 31],
    ]) {
      const vat = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.2, 2.4, 2.4, 14)), darkTrimMat);
      vat.position.set(vx, 1.2, vz);
      root.add(vat);
      const lavaPool = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.9, 1.9, 0.16, 14)), accentMat);
      lavaPool.position.set(vx, 2.42, vz);
      root.add(lavaPool);
      const pipe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 11.4, 10)), steelTrimMat);
      pipe.position.set(vx + (vx < 0 ? 2.6 : -2.6), 5.7, vz);
      root.add(pipe);
    }
    for (const cx of [-16.2, -23.8, 16.2, 23.8]) {
      addBox(cx, 4.1, 0, 0.12, 0.12, 36, steelTrimMat, false);
    }

    addHealthPickup(0, 3.5, 0);
    addHealthPickup(-10, 0, 0);
    addHealthPickup(10, 0, 0);
  } else if (mapId === 'bridge') {
    addBox(0, 1.9, 0, 14, 3.8, 56, deckMat, true, true);
    addRamp(-11, -14, 8, 5.5, 0, 3.8, 'x+');
    addRamp(11, 14, 8, 5.5, 0, 3.8, 'x-');
    addRamp(0, -32, 6, 8, 0, 3.8, 'z+');
    addRamp(0, 32, 6, 8, 0, 3.8, 'z-');

    addBox(-4.5, 5.1, -8, 2.8, 2.6, 7, crateMat, true);
    addBox(4.5, 5.1, 8, 2.8, 2.6, 7, crateMat, true);
    addBox(0, 5.0, 0, 3.2, 2.4, 3.2, crateMat, true);

    // Twin towering suspension bridge pylons + stay cables + flashing beacons + deck guardrails
    for (const pz of [-15, 15]) {
      addBox(-7.4, 8.8, pz, 1.6, 17.6, 1.8, steelTrimMat, false);
      addBox(7.4, 8.8, pz, 1.6, 17.6, 1.8, steelTrimMat, false);
      addBox(0, 15.8, pz, 16.4, 1.4, 1.6, steelTrimMat, false, true);

      for (const sx of [-7.4, 7.4]) {
        const beacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.35, 10, 8)), accentMat);
        beacon.position.set(sx, 18.0, pz);
        root.add(beacon);
        animatedProps.push({ mesh: beacon, kind: 'pulseScale', speed: 4.0, baseY: 18.0, amp: 0.25, phase: pz });

        // Diagonal stay cables
        for (const dz of [-10, -5, 5, 10]) {
          const start = new THREE.Vector3(sx, 16.6, pz);
          const end = new THREE.Vector3(sx > 0 ? 6.8 : -6.8, 3.9, pz + dz);
          const dist = start.distanceTo(end);
          const cable = new THREE.Mesh(
            trackGeo(new THREE.CylinderGeometry(0.055, 0.055, dist, 6)),
            steelTrimMat
          );
          cable.position.copy(start).lerp(end, 0.5);
          cable.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            end.clone().sub(start).normalize()
          );
          root.add(cable);
        }
      }
    }
    for (const gx of [-6.9, 6.9]) {
      addBox(gx, 4.4, 0, 0.14, 0.18, 54, steelTrimMat, false);
      for (let rz = -26; rz <= 26; rz += 6.5) {
        addBox(gx, 4.1, rz, 0.14, 0.65, 0.14, steelTrimMat, false);
      }
    }

    addBox(-26, 2.8, 0, 7, 5.6, 16, wallMat, true, true);
    addBox(26, 2.8, 0, 7, 5.6, 16, wallMat, true, true);
    addRamp(-26, -13, 5, 10, 0, 5.6, 'z+');
    addRamp(26, 13, 5, 10, 0, 5.6, 'z-');

    addHealthPickup(0, 3.8, 0);
    addHealthPickup(-20, 0, 18);
    addHealthPickup(20, 0, -18);
  } else if (mapId === 'poolrooms') {
    const waterMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        roughness: 0.12,
        metalness: 0.1,
        transparent: true,
        opacity: 0.65,
      })
    );
    const pool = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(54, 54)), waterMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.04;
    root.add(pool);

    addBox(0, 1.3, 0, 10, 2.6, 10, deckMat, true, true);
    addRamp(0, -9, 4.5, 8, 0, 2.6, 'z+');
    addRamp(0, 9, 4.5, 8, 0, 2.6, 'z-');
    addRamp(-9, 0, 8, 4.5, 0, 2.6, 'x+');
    addRamp(9, 0, 8, 4.5, 0, 2.6, 'x-');

    const cols = [
      [-18, -18],
      [18, -18],
      [-18, 18],
      [18, 18],
      [-18, 0],
      [18, 0],
      [0, -18],
      [0, 18],
    ];
    for (const [cx, cz] of cols) {
      addBox(cx, 5.2, cz, 3.2, 10.4, 3.2, wallMat, true, false);
    }

    // Overhead vaulted poolroom arches connecting pillars + floating neon swim rings + water caustics
    for (const zLine of [-18, 0, 18]) {
      const lintel = addBox(0, 9.6, zLine, 36, 1.4, 2.4, wallMat, false);
      lintel.castShadow = false;
    }
    for (const xLine of [-18, 18]) {
      const lintelX = addBox(xLine, 9.6, 0, 2.4, 1.4, 36, wallMat, false);
      lintelX.castShadow = false;
    }
    const swimColors = [0xfb7185, 0xfacc15, 0x38bdf8, 0xa855f7, 0x34d399, 0xf97316];
    const ringSpots: [number, number][] = [
      [-11, -11],
      [11, -11],
      [-11, 11],
      [11, 11],
      [-24, 2],
      [24, -2],
    ];
    for (let i = 0; i < ringSpots.length; i++) {
      const [rx, rz] = ringSpots[i];
      const swimMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: swimColors[i],
          emissive: swimColors[i],
          emissiveIntensity: 0.45,
          roughness: 0.22,
        })
      );
      const swim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.95, 0.28, 10, 22)), swimMat);
      swim.rotation.x = Math.PI / 2;
      swim.position.set(rx, 0.22, rz);
      root.add(swim);
      animatedProps.push({ mesh: swim, kind: 'bob', speed: 2.0, baseY: 0.22, amp: 0.09, phase: i * 1.1 });

      if (i < 4) {
        const caustic = new THREE.Mesh(
          trackGeo(new THREE.RingGeometry(1.6, 1.85, 24)),
          accentMat
        );
        caustic.rotation.x = -Math.PI / 2;
        caustic.position.set(rx, 0.06, rz);
        root.add(caustic);
        animatedProps.push({ mesh: caustic, kind: 'pulseScale', speed: 1.9, baseY: 0.06, amp: 0.28, phase: i * 0.9 });
      }
    }
    // Stainless pool ladders on central deck corners
    for (const [lx, lz] of [
      [-5.1, -3.6],
      [5.1, 3.6],
    ]) {
      for (const dz of [-0.45, 0.45]) {
        const rail = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 2.9, 8)), steelTrimMat);
        rail.position.set(lx, 1.45, lz + dz);
        root.add(rail);
      }
    }

    addBox(-26, 1.1, -10, 4.5, 2.2, 2.6, crateMat, true);
    addBox(26, 1.1, 10, 4.5, 2.2, 2.6, crateMat, true);

    addHealthPickup(-12, 0, -12);
    addHealthPickup(12, 0, 12);
    addHealthPickup(0, 2.6, 0);
  } else if (mapId === 'blockarena') {
    addBox(0, 1.6, 0, 11, 3.2, 11, deckMat, true, true);
    addRamp(-9.5, 0, 8, 5, 0, 3.2, 'x+');
    addRamp(9.5, 0, 8, 5, 0, 3.2, 'x-');

    addBox(0, 1.4, -18, 14, 2.8, 3.5, crateMat, true, true);
    addBox(0, 1.4, 18, 14, 2.8, 3.5, crateMat, true, true);
    addBox(-20, 2.2, -16, 6, 4.4, 6, wallMat, true, true);
    addBox(20, 2.2, 16, 6, 4.4, 6, wallMat, true, true);
    addBox(-20, 2.2, 16, 6, 4.4, 6, wallMat, true, true);
    addBox(20, 2.2, -16, 6, 4.4, 6, wallMat, true, true);

    // Orbiting spinning holo-octahedrons atop corner towers + glowing floor duel court border
    for (const [cx, cz] of [
      [-20, -16],
      [20, 16],
      [-20, 16],
      [20, -16],
    ]) {
      const holo = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(1.15, 0)), accentMat);
      holo.position.set(cx, 6.6, cz);
      root.add(holo);
      animatedProps.push({ mesh: holo, kind: 'spinY', speed: 1.8, baseY: 6.6, amp: 0, phase: cx });
      animatedProps.push({ mesh: holo, kind: 'bob', speed: 2.3, baseY: 6.6, amp: 0.4, phase: cz });
    }
    const courtRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(15.5, 16.0, 48)), accentMat);
    courtRing.rotation.x = -Math.PI / 2;
    courtRing.position.y = 0.03;
    root.add(courtRing);

    addHealthPickup(0, 3.2, 0);
    addHealthPickup(-16, 0, 0);
    addHealthPickup(16, 0, 0);
  } else if (mapId === 'lava') {
    addBox(0, 1.8, 0, 13, 3.6, 13, deckMat, true, true);
    addRamp(0, -10.5, 5, 8, 0, 3.6, 'z+');
    addRamp(0, 10.5, 5, 8, 0, 3.6, 'z-');
    addRamp(-10.5, 0, 8, 5, 0, 3.6, 'x+');
    addRamp(10.5, 0, 8, 5, 0, 3.6, 'x-');
    addBox(0, 4.7, 0, 3.6, 2.2, 3.6, crateMat, true, true);

    const magmaMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xef4444,
        emissiveIntensity: 1.9,
        roughness: 0.25,
      })
    );

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const px = Math.cos(a) * 24;
      const pz = Math.sin(a) * 24;
      addBox(px, 3.0, pz, 5.5, 6.0, 5.5, wallMat, true, true);
      addBox(Math.cos(a) * 15, 1.2, Math.sin(a) * 15, 3.4, 2.4, 3.4, crateMat, true);

      // Forged iron chain connecting corner bastion peak to center crucible spire
      const cStart = new THREE.Vector3(px * 0.88, 5.8, pz * 0.88);
      const cEnd = new THREE.Vector3(Math.cos(a) * 1.8, 5.8, Math.sin(a) * 1.8);
      const cDist = cStart.distanceTo(cEnd);
      const chain = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.11, 0.11, cDist, 6)),
        darkTrimMat
      );
      chain.position.copy(cStart).lerp(cEnd, 0.5);
      chain.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        cEnd.clone().sub(cStart).normalize()
      );
      root.add(chain);
    }

    // 8 Jagged basalt volcanic spires outside rim + rising glowing magma ember motes
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const sx = Math.cos(a) * 44;
      const sz = Math.sin(a) * 44;
      const spire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.6, 13 + (i % 3) * 3, 6)), darkTrimMat);
      spire.position.set(sx, 2.5, sz);
      spire.rotation.z = Math.cos(a) * 0.18;
      root.add(spire);

      const ember = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.32, 8, 6)), magmaMat);
      const ex = Math.cos(a + 0.35) * 33;
      const ez = Math.sin(a + 0.35) * 33;
      ember.position.set(ex, 2.6, ez);
      root.add(ember);
      animatedProps.push({ mesh: ember, kind: 'bob', speed: 2.8, baseY: 2.6, amp: 0.9, phase: i * 0.9 });
      animatedProps.push({ mesh: ember, kind: 'pulseScale', speed: 3.4, baseY: 2.6, amp: 0.25, phase: i });
    }
    // Glowing magma floor fissure seams
    const seam1 = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(58, 0.45)), magmaMat);
    seam1.rotation.x = -Math.PI / 2;
    seam1.rotation.z = Math.PI / 4;
    seam1.position.y = 0.025;
    root.add(seam1);
    const seam2 = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(58, 0.45)), magmaMat);
    seam2.rotation.x = -Math.PI / 2;
    seam2.rotation.z = -Math.PI / 4;
    seam2.position.y = 0.025;
    root.add(seam2);

    addHealthPickup(-20, 0, 0);
    addHealthPickup(20, 0, 0);
    addHealthPickup(0, 0, -20);
    addHealthPickup(0, 0, 20);
  } else if (mapId === 'construction') {
    // Construction — Iconic multi-story steel high-rise frame & crane tower
    const yellowBeamMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xeab308,
        roughness: 0.42,
        metalness: 0.55,
      })
    );
    // Central 2-tier concrete scaffolding deck
    addBox(0, 2.2, 0, 16, 4.4, 16, deckMat, true, true);
    addRamp(0, -12, 6, 8, 0, 4.4, 'z+');
    addRamp(0, 12, 6, 8, 0, 4.4, 'z-');
    // Upper second-story sniper deck
    addBox(0, 8.2, 0, 10, 0.8, 10, deckMat, true, true);
    for (const [gx, gz] of [
      [-4.6, -4.6],
      [4.6, -4.6],
      [-4.6, 4.6],
      [4.6, 4.6],
    ]) {
      addBox(gx, 6.2, gz, 0.7, 4.2, 0.7, yellowBeamMat, true);
    }
    // Flanking steel scaffolding bays & concrete barriers
    addBox(-24, 2.4, -14, 10, 4.8, 10, deckMat, true, true);
    addRamp(-24, -5, 5, 8, 0, 4.8, 'z-');
    addBox(24, 2.4, 14, 10, 4.8, 10, deckMat, true, true);
    addRamp(24, 5, 5, 8, 0, 4.8, 'z+');
    addBox(-24, 1.5, 16, 8, 3.0, 4.5, crateMat, true);
    addBox(24, 1.5, -16, 8, 3.0, 4.5, crateMat, true);
    addBox(-14, 1.2, 0, 3.5, 2.4, 9, crateMat, true);
    addBox(14, 1.2, 0, 3.5, 2.4, 9, crateMat, true);

    // Towering Yellow Construction Crane with rotating boom
    addBox(-32, 9.5, -32, 3.4, 19, 3.4, yellowBeamMat, true);
    const boomGroup = new THREE.Group();
    boomGroup.position.set(-32, 19.2, -32);
    const boomArm = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(34, 1.3, 1.5)),
      yellowBeamMat
    );
    boomArm.position.set(10, 0, 0);
    boomGroup.add(boomArm);
    const counterWeight = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(4.5, 2.2, 2.4)),
      darkTrimMat
    );
    counterWeight.position.set(-7, 0.2, 0);
    boomGroup.add(counterWeight);
    root.add(boomGroup);
    animatedProps.push({ mesh: boomGroup, kind: 'spinY', speed: 0.18, baseY: 19.2, amp: 0, phase: 0 });

    addHealthPickup(0, 8.6, 0);
    addHealthPickup(-24, 4.8, -14);
    addHealthPickup(24, 4.8, 14);
  } else if (mapId === 'docks') {
    // Docks — Harbor shipping yard with stacked colored cargo containers & pier gantry cranes
    const redContainerMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55, metalness: 0.35 })
    );
    const blueContainerMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.55, metalness: 0.35 })
    );
    const goldContainerMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.55, metalness: 0.35 })
    );

    // Central twin stacked container fortress
    addBox(-6.5, 1.8, 0, 4.2, 3.6, 13, redContainerMat, true, true);
    addBox(6.5, 1.8, 0, 4.2, 3.6, 13, blueContainerMat, true, true);
    addBox(0, 4.0, 0, 17, 0.8, 6.5, deckMat, true, true);
    addRamp(-6.5, -10.5, 4.2, 8, 0, 3.6, 'z+');
    addRamp(6.5, 10.5, 4.2, 8, 0, 3.6, 'z-');

    // Outer container lanes & double-stacked sniper perches
    addBox(-24, 1.8, -16, 12, 3.6, 4.2, blueContainerMat, true);
    addBox(-24, 5.4, -16, 10, 3.6, 4.2, goldContainerMat, true);
    addBox(24, 1.8, 16, 12, 3.6, 4.2, redContainerMat, true);
    addBox(24, 5.4, 16, 10, 3.6, 4.2, goldContainerMat, true);

    addBox(-24, 1.8, 18, 4.2, 3.6, 12, goldContainerMat, true);
    addBox(24, 1.8, -18, 4.2, 3.6, 12, blueContainerMat, true);
    addBox(0, 1.5, -24, 11, 3.0, 4.2, redContainerMat, true);
    addBox(0, 1.5, 24, 11, 3.0, 4.2, redContainerMat, true);

    // Overhead harbor gantry crane arches
    for (const gx of [-18, 18]) {
      addBox(gx, 6.5, -32, 1.6, 13, 1.6, steelTrimMat, true);
      addBox(gx, 6.5, 32, 1.6, 13, 1.6, steelTrimMat, true);
      const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.8, 1.4, 65)), accentMat);
      beam.position.set(gx, 13.0, 0);
      root.add(beam);
    }

    addHealthPickup(0, 4.4, 0);
    addHealthPickup(-24, 0, 0);
    addHealthPickup(24, 0, 0);
  } else if (mapId === 'station') {
    // Station — Underground metro subway terminal with central platform & parked commuter trains
    const trainMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.55 })
    );
    const trainStripeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        emissive: 0x0284c7,
        emissiveIntensity: 0.65,
        roughness: 0.3,
      })
    );

    // Raised Central Boarding Platform
    addBox(0, 0.7, 0, 18, 1.4, 54, deckMat, true, true);
    addRamp(-11.5, -16, 5, 6, 0, 1.4, 'x+');
    addRamp(-11.5, 16, 5, 6, 0, 1.4, 'x+');
    addRamp(11.5, -16, 5, 6, 0, 1.4, 'x-');
    addRamp(11.5, 16, 5, 6, 0, 1.4, 'x-');

    // Platform columns & ticket kiosks
    for (const pz of [-18, 0, 18]) {
      addBox(-5.5, 5.8, pz, 1.6, 10.8, 1.6, wallMat, true);
      addBox(5.5, 5.8, pz, 1.6, 10.8, 1.6, wallMat, true);
    }
    addBox(0, 2.6, -10, 4.5, 2.4, 3.2, crateMat, true);
    addBox(0, 2.6, 10, 4.5, 2.4, 3.2, crateMat, true);

    // Parked Metro Train Cars on West & East Track Lanes (walkable roof decks!)
    for (const [tx, tz] of [
      [-23, -15],
      [-23, 15],
      [23, -15],
      [23, 15],
    ]) {
      addBox(tx, 2.1, tz, 5.4, 4.2, 22, trainMat, true);
      const stripe = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(5.55, 0.55, 22.1)),
        trainStripeMat
      );
      stripe.position.set(tx, 2.1, tz);
      root.add(stripe);
    }
    // Overhead concourse bridge spanning across both tracks
    addBox(0, 5.2, 0, 62, 0.8, 6.5, deckMat, true, true);

    addHealthPickup(0, 5.6, 0);
    addHealthPickup(-23, 4.2, -15);
    addHealthPickup(23, 4.2, 15);
  } else if (mapId === 'crossroads') {
    // Crossroads — Classic 4-quadrant fortress courtyard with corner watchtowers & central monument bridge
    const towerMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x52525b, roughness: 0.78, metalness: 0.15 })
    );

    // Central Elevated Crossroads Bridge & Obelisk Pedestal
    addBox(0, 2.0, 0, 14, 4.0, 14, deckMat, true, true);
    addRamp(0, -11, 5.5, 8, 0, 4.0, 'z+');
    addRamp(0, 11, 5.5, 8, 0, 4.0, 'z-');
    addRamp(-11, 0, 8, 5.5, 0, 4.0, 'x+');
    addRamp(11, 0, 8, 5.5, 0, 4.0, 'x-');
    addBox(0, 5.2, 0, 3.2, 2.4, 3.2, crateMat, true);

    // 4 Corner Stone Watchtowers with jumpable battlements & glowing emerald beacons
    for (const [tx, tz] of [
      [-26, -26],
      [26, -26],
      [-26, 26],
      [26, 26],
    ]) {
      addBox(tx, 3.4, tz, 11, 6.8, 11, towerMat, true, true);
      const beacon = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(1.1, 0)), accentMat);
      beacon.position.set(tx, 8.6, tz);
      root.add(beacon);
      animatedProps.push({ mesh: beacon, kind: 'spinY', speed: 1.6, baseY: 8.6, amp: 0, phase: tx });
      animatedProps.push({ mesh: beacon, kind: 'bob', speed: 2.2, baseY: 8.6, amp: 0.35, phase: tz });
    }

    // Mid-lane stone cover arches
    addBox(-24, 1.5, 0, 4.5, 3.0, 10, crateMat, true);
    addBox(24, 1.5, 0, 4.5, 3.0, 10, crateMat, true);
    addBox(0, 1.5, -24, 10, 3.0, 4.5, crateMat, true);
    addBox(0, 1.5, 24, 10, 3.0, 4.5, crateMat, true);

    addHealthPickup(0, 4.0, 0);
    addHealthPickup(-26, 6.8, -26);
    addHealthPickup(26, 6.8, 26);
  } else {
    // The Backrooms
    const walls: [number, number, number, number][] = [
      [-14, -14, 10, 2.2],
      [14, -14, 10, 2.2],
      [-14, 14, 10, 2.2],
      [14, 14, 10, 2.2],
      [-22, 0, 2.2, 16],
      [22, 0, 2.2, 16],
      [0, -22, 16, 2.2],
      [0, 22, 16, 2.2],
      [-10, 0, 2.2, 10],
      [10, 0, 2.2, 10],
    ];
    for (const [wx, wz, ww, wd] of walls) {
      addBox(wx, 3.6, wz, ww, 7.2, wd, wallMat, true);
    }
    const crates = [
      [0, 0, 2.4],
      [-18, -22, 2.2],
      [18, 22, 2.2],
      [18, -22, 2.2],
      [-18, 22, 2.2],
    ];
    for (const [cx, cz, s] of crates) {
      addBox(cx, s / 2, cz, s, s, s, crateMat, true);
    }

    // Overhead exposed industrial ceiling pipe runs + glowing green EXIT signs
    for (const pz of [-18, 0, 18]) {
      const pipe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 78, 8)), steelTrimMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(0, 6.75, pz);
      root.add(pipe);
    }
    const exitMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x10b981,
        emissiveIntensity: 1.8,
        roughness: 0.25,
      })
    );
    for (const [ex, ez] of [
      [-14, -12.8],
      [14, 12.8],
      [0, -20.8],
      [0, 20.8],
    ]) {
      const exitBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.55, 0.14)), exitMat);
      exitBox.position.set(ex, 6.2, ez);
      root.add(exitBox);
    }

    addHealthPickup(-16, 0, 0);
    addHealthPickup(16, 0, 0);
    addHealthPickup(0, 0, -14);
    addHealthPickup(0, 0, 14);
  }

  // Strategic Jump Pads on Every Arena (tailored to each map's verticality)
  if (isBackrooms) {
    addJumpPad(-28, 0, -28, 12.2, 11.5);
    addJumpPad(28, 0, 28, 12.2, 11.5);
    addJumpPad(-28, 0, 28, 12.2, 11.5);
    addJumpPad(28, 0, -28, 12.2, 11.5);
  } else if (isStation) {
    addJumpPad(-14, 0, -26, 17.5, 7.0);
    addJumpPad(14, 0, 26, 17.5, 7.0);
    addJumpPad(-14, 0, 6, 16.5, 6.0);
    addJumpPad(14, 0, -6, 16.5, 6.0);
  } else if (isConstruction) {
    addJumpPad(-12, 0, -12, 20.5, 6.5);
    addJumpPad(12, 0, 12, 20.5, 6.5);
    addJumpPad(-24, 0, 4, 18.0, 6.0);
    addJumpPad(24, 0, -4, 18.0, 6.0);
  } else if (isCrossroads) {
    addJumpPad(-18, 0, -18, 19.5, 7.0);
    addJumpPad(18, 0, 18, 19.5, 7.0);
    addJumpPad(-18, 0, 18, 19.5, 7.0);
    addJumpPad(18, 0, -18, 19.5, 7.0);
  } else if (isDocks) {
    addJumpPad(-15, 0, -15, 18.5, 6.5);
    addJumpPad(15, 0, 15, 18.5, 6.5);
    addJumpPad(-15, 0, 15, 17.5, 6.5);
    addJumpPad(15, 0, -15, 17.5, 6.5);
  } else {
    const jpOff = isCircle ? 27 : 31;
    addJumpPad(-jpOff, 0, -jpOff, 18.2, 7.5);
    addJumpPad(jpOff, 0, jpOff, 18.2, 7.5);
    addJumpPad(-jpOff, 0, jpOff, 18.2, 7.5);
    addJumpPad(jpOff, 0, -jpOff, 18.2, 7.5);
  }

  // Performance Optimization: Freeze world matrices on all static arena objects
  const dynamicSet = new Set<THREE.Object3D>();
  for (const ap of animatedProps) dynamicSet.add(ap.mesh);
  for (const hp of healthPickups) {
    dynamicSet.add(hp.mesh);
    dynamicSet.add(hp.ringMesh);
  }
  for (const jp of jumpPads) {
    dynamicSet.add(jp.ringMesh);
    dynamicSet.add(jp.chevronMesh);
  }
  for (const child of root.children) {
    if (!dynamicSet.has(child)) {
      child.updateMatrix();
      child.matrixAutoUpdate = false;
    }
  }

  const spEdge = half - 8;
  const spDiag = Math.round(spEdge * 0.78);
  const spawnPoints = isCircle
    ? [
        new THREE.Vector3(0, 0.2, -spEdge),
        new THREE.Vector3(0, 0.2, spEdge),
        new THREE.Vector3(-spEdge, 0.2, 0),
        new THREE.Vector3(spEdge, 0.2, 0),
        new THREE.Vector3(-spDiag, 0.2, -spDiag),
        new THREE.Vector3(spDiag, 0.2, spDiag),
        new THREE.Vector3(-spDiag, 0.2, spDiag),
        new THREE.Vector3(spDiag, 0.2, -spDiag),
      ]
    : [
        new THREE.Vector3(-spEdge, 0.2, -spEdge),
        new THREE.Vector3(spEdge, 0.2, spEdge),
        new THREE.Vector3(-spEdge, 0.2, spEdge),
        new THREE.Vector3(spEdge, 0.2, -spEdge),
        new THREE.Vector3(0, 0.2, -spEdge),
        new THREE.Vector3(0, 0.2, spEdge),
        new THREE.Vector3(-spEdge, 0.2, 0),
        new THREE.Vector3(spEdge, 0.2, 0),
      ];

  const blueSpawns = isCircle
    ? [
        new THREE.Vector3(-spDiag, 0.2, -spDiag),
        new THREE.Vector3(-spEdge, 0.2, -10),
        new THREE.Vector3(-10, 0.2, -spEdge),
        new THREE.Vector3(-spEdge + 3, 0.2, 14),
      ]
    : [
        new THREE.Vector3(-spEdge, 0.2, -spEdge),
        new THREE.Vector3(-18, 0.2, -spEdge),
        new THREE.Vector3(-spEdge, 0.2, -18),
        new THREE.Vector3(-spEdge, 0.2, 0),
      ];

  const redSpawns = isCircle
    ? [
        new THREE.Vector3(spDiag, 0.2, spDiag),
        new THREE.Vector3(spEdge, 0.2, 10),
        new THREE.Vector3(10, 0.2, spEdge),
        new THREE.Vector3(spEdge - 3, 0.2, -14),
      ]
    : [
        new THREE.Vector3(spEdge, 0.2, spEdge),
        new THREE.Vector3(18, 0.2, spEdge),
        new THREE.Vector3(spEdge, 0.2, 18),
        new THREE.Vector3(spEdge, 0.2, 0),
      ];

  return {
    mapId,
    root,
    colliders,
    ramps,
    healthPickups,
    jumpPads,
    animatedProps,
    spawnPoints,
    blueSpawns,
    redSpawns,
    arenaHalfSize: half,
    isCircular: isCircle,
    fogColor,
    skyColor,
    dispose: () => {
      textures.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export function sampleRampHeightAt(x: number, z: number, r: RampSpec): number {
  let t = 0;
  if (r.axis === 'x+') t = (x - r.minX) / (r.maxX - r.minX);
  else if (r.axis === 'x-') t = (r.maxX - x) / (r.maxX - r.minX);
  else if (r.axis === 'z+') t = (z - r.minZ) / (r.maxZ - r.minZ);
  else t = (r.maxZ - z) / (r.maxZ - r.minZ);
  t = Math.max(0, Math.min(1, t));
  return r.baseY + t * (r.topY - r.baseY);
}

export function sampleFloorHeight(
  x: number,
  z: number,
  feetY: number,
  colliders: AABB[],
  ramps: RampSpec[]
): number {
  let maxFloor = 0;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (x >= c.minX - 0.35 && x <= c.maxX + 0.35 && z >= c.minZ - 0.35 && z <= c.maxZ + 0.35) {
      if (c.maxY <= feetY + 0.45 && c.maxY > maxFloor) {
        maxFloor = c.maxY;
      }
    }
  }

  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    if (x >= r.minX - 0.2 && x <= r.maxX + 0.2 && z >= r.minZ - 0.2 && z <= r.maxZ + 0.2) {
      const ry = sampleRampHeightAt(x, z, r);
      if (ry <= feetY + 0.65 && ry > maxFloor) {
        maxFloor = ry;
      }
    }
  }

  return maxFloor;
}

export function resolveHorizontalCollisions(
  pos: THREE.Vector3,
  radius: number,
  actorHeight: number,
  colliders: AABB[],
  arenaHalfSize: number,
  isCircular = false,
  ramps: RampSpec[] = []
) {
  for (let iter = 0; iter < 3; iter++) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (pos.y >= c.maxY - 0.28 || pos.y + actorHeight <= c.minY + 0.05) {
        continue;
      }
      const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          const penLeft = Math.abs(pos.x - c.minX);
          const penRight = Math.abs(c.maxX - pos.x);
          const penFront = Math.abs(pos.z - c.minZ);
          const penBack = Math.abs(c.maxZ - pos.z);
          const minPen = Math.min(penLeft, penRight, penFront, penBack);
          if (minPen === penLeft) pos.x = c.minX - radius;
          else if (minPen === penRight) pos.x = c.maxX + radius;
          else if (minPen === penFront) pos.z = c.minZ - radius;
          else pos.z = c.maxZ + radius;
        }
      }
    }

    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      if (pos.y + actorHeight <= r.baseY + 0.05 || pos.y >= r.topY - 0.25) {
        continue;
      }
      const closestX = Math.max(r.minX, Math.min(pos.x, r.maxX));
      const closestZ = Math.max(r.minZ, Math.min(pos.z, r.maxZ));
      const ryAtClosest = sampleRampHeightAt(closestX, closestZ, r);
      if (pos.y >= ryAtClosest - 0.65) {
        continue;
      }
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          const penLeft = Math.abs(pos.x - r.minX);
          const penRight = Math.abs(r.maxX - pos.x);
          const penFront = Math.abs(pos.z - r.minZ);
          const penBack = Math.abs(r.maxZ - pos.z);
          const minPen = Math.min(penLeft, penRight, penFront, penBack);
          if (minPen === penLeft) pos.x = r.minX - radius;
          else if (minPen === penRight) pos.x = r.maxX + radius;
          else if (minPen === penFront) pos.z = r.minZ - radius;
          else pos.z = r.maxZ + radius;
        }
      }
    }

    if (isCircular) {
      const maxR = arenaHalfSize - radius;
      const dist = Math.hypot(pos.x, pos.z);
      if (dist > maxR && dist > 0.0001) {
        pos.x = (pos.x / dist) * maxR;
        pos.z = (pos.z / dist) * maxR;
      }
    } else {
      const limit = arenaHalfSize - radius;
      pos.x = Math.max(-limit, Math.min(limit, pos.x));
      pos.z = Math.max(-limit, Math.min(limit, pos.z));
    }
  }
}

export function intersectRayAABB(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  box: AABB,
  maxDist: number
): number | null {
  let tmin = 0;
  let tmax = maxDist;

  const axes: Array<[number, number, number, number]> = [
    [origin.x, dir.x, box.minX, box.maxX],
    [origin.y, dir.y, box.minY, box.maxY],
    [origin.z, dir.z, box.minZ, box.maxZ],
  ];

  for (let i = 0; i < 3; i++) {
    const [o, d, bmin, bmax] = axes[i];
    if (Math.abs(d) < 1e-8) {
      if (o < bmin || o > bmax) return null;
    } else {
      const invD = 1 / d;
      let t1 = (bmin - o) * invD;
      let t2 = (bmax - o) * invD;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
  }

  return tmin >= 0 ? tmin : null;
}

export function intersectRayRamp(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  r: RampSpec,
  maxDist: number
): number | null {
  let tmin = 0;
  let tmax = maxDist;

  const clipPlane = (nx: number, ny: number, nz: number, d: number): boolean => {
    const num = d - (nx * origin.x + ny * origin.y + nz * origin.z);
    const den = nx * dir.x + ny * dir.y + nz * dir.z;
    if (Math.abs(den) < 1e-8) {
      return num >= 0;
    }
    const tHit = num / den;
    if (den > 0) {
      if (tHit < tmax) tmax = tHit;
    } else {
      if (tHit > tmin) tmin = tHit;
    }
    return tmin <= tmax;
  };

  if (!clipPlane(-1, 0, 0, -r.minX)) return null;
  if (!clipPlane(1, 0, 0, r.maxX)) return null;
  if (!clipPlane(0, 0, -1, -r.minZ)) return null;
  if (!clipPlane(0, 0, 1, r.maxZ)) return null;
  if (!clipPlane(0, -1, 0, -r.baseY)) return null;

  const h = r.topY - r.baseY;
  if (r.axis === 'x+') {
    const k = h / Math.max(0.001, r.maxX - r.minX);
    if (!clipPlane(-k, 1, 0, r.baseY - k * r.minX)) return null;
  } else if (r.axis === 'x-') {
    const k = h / Math.max(0.001, r.maxX - r.minX);
    if (!clipPlane(k, 1, 0, r.baseY + k * r.maxX)) return null;
  } else if (r.axis === 'z+') {
    const k = h / Math.max(0.001, r.maxZ - r.minZ);
    if (!clipPlane(0, 1, -k, r.baseY - k * r.minZ)) return null;
  } else {
    const k = h / Math.max(0.001, r.maxZ - r.minZ);
    if (!clipPlane(0, 1, k, r.baseY + k * r.maxZ)) return null;
  }

  return tmin >= 0 && tmin <= tmax ? tmin : null;
}

export function raycastColliders(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  maxDist: number,
  colliders: AABB[],
  ramps: RampSpec[] = []
): number {
  let closest = maxDist;
  for (let i = 0; i < colliders.length; i++) {
    const hit = intersectRayAABB(origin, dir, colliders[i], closest);
    if (hit !== null && hit < closest) {
      closest = hit;
    }
  }
  for (let i = 0; i < ramps.length; i++) {
    const hit = intersectRayRamp(origin, dir, ramps[i], closest);
    if (hit !== null && hit < closest) {
      closest = hit;
    }
  }
  return closest;
}
