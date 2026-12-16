import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WEAPON_SKINS } from '../data/skins';
import { WEAPONS } from '../data/weapons';
import { getSkinPatternSwatchUrl } from '../engine/skinPatterns';
import { createWeaponViewModel, WeaponViewModel } from '../engine/weapons3d';
import { WeaponId, WeaponSkinId } from '../types/game';

export type PreviewCameraAngle = 'threeQuarter' | 'profile' | 'top';

interface WeaponSkinPreview3DProps {
  weaponId: WeaponId;
  skinId: WeaponSkinId;
  autoRotate: boolean;
  cameraAngle: PreviewCameraAngle;
  resetSignal: number;
}

const ANGLE_TARGETS: Record<
  PreviewCameraAngle,
  { yaw: number; pitch: number; dist: number }
> = {
  threeQuarter: { yaw: 0.62, pitch: 0.14, dist: 1.55 },
  profile: { yaw: Math.PI / 2, pitch: 0.04, dist: 1.48 },
  top: { yaw: 0.78, pitch: 0.78, dist: 1.62 },
};

const _tmpBox = new THREE.Box3();
const _tmpSize = new THREE.Vector3();
const _tmpCenter = new THREE.Vector3();
const _tmpColor = new THREE.Color();

function createRadialShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(
    size / 2,
    size / 2,
    8,
    size / 2,
    size / 2,
    size / 2
  );
  g.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
  g.addColorStop(0.5, 'rgba(2, 6, 23, 0.34)');
  g.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const WeaponSkinPreview3D: React.FC<WeaponSkinPreview3DProps> = ({
  weaponId,
  skinId,
  autoRotate,
  cameraAngle,
  resetSignal,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const propsRef = useRef({
    weaponId,
    skinId,
    autoRotate,
    cameraAngle,
  });
  propsRef.current = { weaponId, skinId, autoRotate, cameraAngle };

  const sceneBridgeRef = useRef<{
    setWeapon: (wId: WeaponId, sId: WeaponSkinId) => void;
    setSkin: (sId: WeaponSkinId) => void;
    setAngle: (angle: PreviewCameraAngle) => void;
  } | null>(null);

  const fallbackPatternUrl = useMemo(() => {
    const skin = WEAPON_SKINS[skinId];
    return skin ? getSkinPatternSwatchUrl(skin) : null;
  }, [skinId]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isSoftwareGl = detectSoftwareWebGL();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setClearColor(0x000000, 0);

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(canvas);

    const scene = new THREE.Scene();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.08, 30);
    camera.position.set(0, 0.14, 1.55);

    // 3-point balanced studio lighting rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.2);
    keyLight.position.set(2.4, 3.1, 2.6);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.85);
    fillLight.position.set(-2.6, 1.2, 1.8);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.65);
    rimLight.position.set(-1.2, 2.0, -2.8);
    scene.add(rimLight);

    // Turntable plinth & soft contact shadow
    const plinthGeo = new THREE.CylinderGeometry(0.56, 0.62, 0.04, 48);
    const plinthMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.34,
      metalness: 0.72,
      clearcoat: 0.38,
      clearcoatRoughness: 0.22,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.set(0, -0.34, 0);
    scene.add(plinth);

    const rimRingGeo = new THREE.TorusGeometry(0.57, 0.0055, 10, 64);
    const rimRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
    });
    const rimRing = new THREE.Mesh(rimRingGeo, rimRingMat);
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.set(0, -0.318, 0);
    scene.add(rimRing);

    const shadowTex = createRadialShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1.18, 1.18);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.set(0, -0.315, 0);
    scene.add(shadowDisc);

    // Weapon turntable pivot
    const pivot = new THREE.Group();
    pivot.position.set(0, 0.02, 0);
    scene.add(pivot);

    let activeModel: WeaponViewModel | null = null;
    let activeWeaponId: WeaponId | null = null;

    const mountWeapon = (wId: WeaponId, sId: WeaponSkinId) => {
      if (activeModel) {
        pivot.remove(activeModel.group);
        activeModel.dispose();
        activeModel = null;
      }

      const vm = createWeaponViewModel(wId);
      const skin = WEAPON_SKINS[sId] ?? null;
      vm.applySkin(skin && skin.id !== 'default' ? skin : null);

      // Compute normalized bounding box so all 27 weapons frame uniformly
      vm.group.updateMatrixWorld(true);
      _tmpBox.setFromObject(vm.group);
      _tmpBox.getSize(_tmpSize);
      _tmpBox.getCenter(_tmpCenter);

      const maxDim = Math.max(_tmpSize.x, _tmpSize.y, _tmpSize.z, 0.25);
      const targetSpan = 0.96;
      const scale = targetSpan / maxDim;

      vm.group.scale.setScalar(scale);
      vm.group.position.set(
        -_tmpCenter.x * scale,
        -_tmpCenter.y * scale,
        -_tmpCenter.z * scale
      );

      pivot.add(vm.group);
      activeModel = vm;
      activeWeaponId = wId;
      updateRimAccent(sId);
    };

    const updateRimAccent = (sId: WeaponSkinId) => {
      const skin = WEAPON_SKINS[sId];
      const accentHex = skin ? skin.swatch[2] : '#f59e0b';
      _tmpColor.set(accentHex);
      rimLight.color.copy(_tmpColor);
      rimRingMat.color.copy(_tmpColor);
    };

    // Camera / turntable orbit state
    const initialPreset = ANGLE_TARGETS[propsRef.current.cameraAngle];
    let yaw = initialPreset.yaw;
    let targetYaw = initialPreset.yaw;
    let pitch = initialPreset.pitch;
    let targetPitch = initialPreset.pitch;
    let dist = initialPreset.dist;
    let targetDist = initialPreset.dist;
    let isDragging = false;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let manualIdleTime = 0;
    let elapsedBob = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      manualIdleTime = 2.6;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      canvas.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      targetYaw += dx * 0.009;
      targetPitch = THREE.MathUtils.clamp(targetPitch + dy * 0.0065, -0.42, 1.05);
      manualIdleTime = 2.6;
    };

    const onPointerUp = (e: PointerEvent) => {
      isDragging = false;
      canvas.releasePointerCapture?.(e.pointerId);
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetDist = THREE.MathUtils.clamp(targetDist + e.deltaY * 0.0012, 1.08, 2.25);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };

    const onContextRestored = () => {
      setWebglUnavailable(false);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    const resize = () => {
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    resize();

    mountWeapon(propsRef.current.weaponId, propsRef.current.skinId);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    sceneBridgeRef.current = {
      setWeapon: (wId, sId) => {
        if (wId !== activeWeaponId) {
          mountWeapon(wId, sId);
        } else if (activeModel) {
          const skin = WEAPON_SKINS[sId] ?? null;
          activeModel.applySkin(skin && skin.id !== 'default' ? skin : null);
          updateRimAccent(sId);
        }
      },
      setSkin: (sId) => {
        if (activeModel) {
          const skin = WEAPON_SKINS[sId] ?? null;
          activeModel.applySkin(skin && skin.id !== 'default' ? skin : null);
          updateRimAccent(sId);
        }
      },
      setAngle: (angle) => {
        const preset = ANGLE_TARGETS[angle];
        targetYaw = preset.yaw;
        targetPitch = preset.pitch;
        targetDist = preset.dist;
        manualIdleTime = 1.6;
      },
    };

    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.08);
      lastTime = now;

      if (manualIdleTime > 0 && !isDragging) {
        manualIdleTime = Math.max(0, manualIdleTime - dt);
      }

      if (
        propsRef.current.autoRotate &&
        !isDragging &&
        manualIdleTime <= 0 &&
        !prefersReducedMotion
      ) {
        targetYaw += dt * 0.52;
      }

      yaw = THREE.MathUtils.damp(yaw, targetYaw, 8.5, dt);
      pitch = THREE.MathUtils.damp(pitch, targetPitch, 8.5, dt);
      dist = THREE.MathUtils.damp(dist, targetDist, 7.5, dt);

      pivot.rotation.y = yaw;
      if (!prefersReducedMotion) {
        elapsedBob += dt;
        pivot.position.y = 0.03 + Math.sin(elapsedBob * 1.9) * 0.014;
      } else {
        pivot.position.y = 0.03;
      }

      const camY = Math.sin(pitch) * dist + 0.04;
      const camZ = Math.cos(pitch) * dist;
      camera.position.set(0, camY, camZ);
      camera.lookAt(0, 0.01, 0);

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      sceneBridgeRef.current = null;

      if (activeModel) {
        pivot.remove(activeModel.group);
        activeModel.dispose();
        activeModel = null;
      }
      plinthGeo.dispose();
      plinthMat.dispose();
      rimRingGeo.dispose();
      rimRingMat.dispose();
      shadowTex.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      envRT.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    sceneBridgeRef.current?.setWeapon(weaponId, skinId);
  }, [weaponId, skinId]);

  useEffect(() => {
    sceneBridgeRef.current?.setSkin(skinId);
  }, [skinId]);

  useEffect(() => {
    sceneBridgeRef.current?.setAngle(cameraAngle);
  }, [cameraAngle, resetSignal]);

  const skin = WEAPON_SKINS[skinId];
  const weapon = WEAPONS[weaponId];

  return (
    <div
      className="relative w-full h-full overflow-hidden rounded-xl border border-white/10"
      style={{
        background: `radial-gradient(circle at 50% 38%, ${skin.swatch[2]}26 0%, #0f172a 58%, #020617 100%)`,
      }}
    >
      {webglUnavailable ? (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
          <div
            className="w-56 h-24 rounded-lg border border-white/15 mb-3 overflow-hidden"
            style={
              fallbackPatternUrl
                ? {
                    backgroundImage: `url(${fallbackPatternUrl})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }
                : {
                    background: `linear-gradient(110deg, ${skin.swatch[0]} 0%, ${skin.swatch[1]} 60%, ${skin.swatch[2]} 100%)`,
                  }
            }
          />
          <p className="font-display font-bold text-base text-white">
            {weapon.name} · {skin.name}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Interactive 3D preview paused (2D finish swatch active)
          </p>
        </div>
      ) : (
        <div
          ref={mountRef}
          className="w-full h-full cursor-grab active:cursor-grabbing"
          aria-label={`Interactive 3D preview of ${weapon.name} with ${skin.name} skin`}
        />
      )}
    </div>
  );
};
