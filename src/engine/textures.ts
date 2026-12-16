import * as THREE from 'three';
import { MapId } from '../types/game';

export interface ArenaTextures {
  floor: THREE.CanvasTexture;
  wall: THREE.CanvasTexture;
  crate: THREE.CanvasTexture;
  hazard: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createArenaTextures(
  theme: MapId,
  maxAnisotropy: number
): ArenaTextures {
  // 1. Floor texture
  const [fCanvas, fCtx] = makeCanvas(512);
  if (theme === 'circle') {
    fCtx.fillStyle = '#151c2c';
    fCtx.fillRect(0, 0, 512, 512);
    fCtx.fillStyle = '#1a2236';
    fCtx.fillRect(0, 0, 256, 256);
    fCtx.fillRect(256, 256, 256, 256);
    fCtx.strokeStyle = 'rgba(245, 158, 11, 0.22)';
    fCtx.lineWidth = 4;
    fCtx.strokeRect(2, 2, 508, 508);
    fCtx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    fCtx.lineWidth = 2;
    for (let i = 128; i < 512; i += 128) {
      fCtx.beginPath();
      fCtx.moveTo(i, 0);
      fCtx.lineTo(i, 512);
      fCtx.stroke();
      fCtx.beginPath();
      fCtx.moveTo(0, i);
      fCtx.lineTo(512, i);
      fCtx.stroke();
    }
  } else if (theme === 'bigcity') {
    fCtx.fillStyle = '#252b37';
    fCtx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 600; i++) {
      fCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
      fCtx.fillRect(Math.random() * 512, Math.random() * 512, 5, 5);
    }
    fCtx.strokeStyle = 'rgba(226, 232, 240, 0.14)';
    fCtx.lineWidth = 4;
    fCtx.strokeRect(0, 0, 512, 512);
    fCtx.fillStyle = 'rgba(245, 158, 11, 0.45)';
    fCtx.fillRect(248, 32, 16, 180);
    fCtx.fillRect(248, 296, 16, 180);
  } else if (theme === 'graveyard') {
    fCtx.fillStyle = '#1b2620';
    fCtx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 650; i++) {
      fCtx.fillStyle = i % 3 === 0 ? 'rgba(52, 211, 153, 0.04)' : 'rgba(15, 23, 20, 0.14)';
      fCtx.fillRect(Math.random() * 512, Math.random() * 512, 7, 5);
    }
    fCtx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    fCtx.lineWidth = 2;
    fCtx.strokeRect(0, 0, 512, 512);
  } else if (theme === 'factory') {
    fCtx.fillStyle = '#262b33';
    fCtx.fillRect(0, 0, 512, 512);
    fCtx.fillStyle = '#2d333d';
    fCtx.fillRect(12, 12, 232, 232);
    fCtx.fillRect(268, 268, 232, 232);
    fCtx.strokeStyle = 'rgba(251, 146, 60, 0.28)';
    fCtx.lineWidth = 5;
    fCtx.strokeRect(4, 4, 504, 504);
  } else if (theme === 'bridge') {
    fCtx.fillStyle = '#1f2937';
    fCtx.fillRect(0, 0, 512, 512);
    fCtx.fillStyle = '#273244';
    fCtx.fillRect(8, 8, 496, 240);
    fCtx.fillRect(8, 264, 496, 240);
    fCtx.fillStyle = 'rgba(56, 189, 248, 0.45)';
    fCtx.fillRect(246, 16, 20, 196);
    fCtx.fillRect(246, 292, 20, 196);
    fCtx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    fCtx.lineWidth = 4;
    fCtx.strokeRect(2, 2, 508, 508);
  } else if (theme === 'poolrooms') {
    fCtx.fillStyle = '#e0f2fe';
    fCtx.fillRect(0, 0, 512, 512);
    fCtx.strokeStyle = '#7dd3fc';
    fCtx.lineWidth = 4;
    for (let x = 0; x <= 512; x += 64) {
      fCtx.beginPath();
      fCtx.moveTo(x, 0);
      fCtx.lineTo(x, 512);
      fCtx.stroke();
    }
    for (let y = 0; y <= 512; y += 64) {
      fCtx.beginPath();
      fCtx.moveTo(0, y);
      fCtx.lineTo(512, y);
      fCtx.stroke();
    }
    fCtx.fillStyle = 'rgba(6, 182, 212, 0.16)';
    fCtx.fillRect(64, 64, 64, 64);
    fCtx.fillRect(320, 320, 64, 64);
  } else if (theme === 'blockarena') {
    fCtx.fillStyle = '#1e293b';
    fCtx.fillRect(0, 0, 512, 512);
    fCtx.fillStyle = '#253349';
    fCtx.fillRect(0, 0, 256, 256);
    fCtx.fillRect(256, 256, 256, 256);
    fCtx.strokeStyle = 'rgba(59, 130, 246, 0.35)';
    fCtx.lineWidth = 4;
    fCtx.strokeRect(4, 4, 504, 504);
  } else if (theme === 'lava') {
    fCtx.fillStyle = '#181417';
    fCtx.fillRect(0, 0, 512, 512);
    fCtx.fillStyle = '#231b1f';
    fCtx.fillRect(10, 10, 236, 236);
    fCtx.fillRect(266, 266, 236, 236);
    fCtx.strokeStyle = 'rgba(249, 115, 22, 0.5)';
    fCtx.lineWidth = 4;
    fCtx.strokeRect(2, 2, 508, 508);
    fCtx.strokeStyle = 'rgba(239, 68, 68, 0.25)';
    fCtx.beginPath();
    fCtx.moveTo(0, 256);
    fCtx.lineTo(512, 256);
    fCtx.stroke();
  } else if (theme === 'construction') {
    fCtx.fillStyle = '#3b4048';
    fCtx.fillRect(0, 0, 512, 512);
    fCtx.fillStyle = '#434952';
    fCtx.fillRect(10, 10, 238, 238);
    fCtx.fillRect(264, 264, 238, 238);
    fCtx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
    fCtx.lineWidth = 6;
    fCtx.strokeRect(4, 4, 504, 504);
  } else if (theme === 'docks') {
    fCtx.fillStyle = '#243040';
    fCtx.fillRect(0, 0, 512, 512);
    fCtx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    fCtx.lineWidth = 4;
    for (let y = 0; y < 512; y += 64) {
      fCtx.beginPath();
      fCtx.moveTo(0, y);
      fCtx.lineTo(512, y);
      fCtx.stroke();
    }
    fCtx.fillStyle = 'rgba(56, 189, 248, 0.22)';
    fCtx.fillRect(0, 246, 512, 20);
  } else if (theme === 'station') {
    fCtx.fillStyle = '#272c36';
    fCtx.fillRect(0, 0, 512, 512);
    fCtx.fillStyle = '#323845';
    for (let x = 0; x < 512; x += 128) {
      for (let y = 0; y < 512; y += 128) {
        if ((x + y) % 256 === 0) fCtx.fillRect(x + 4, y + 4, 120, 120);
      }
    }
    fCtx.fillStyle = '#facc15';
    fCtx.fillRect(0, 480, 512, 24);
  } else if (theme === 'crossroads') {
    fCtx.fillStyle = '#2c3d2d';
    fCtx.fillRect(0, 0, 512, 512);
    fCtx.fillStyle = '#3b4a3d';
    fCtx.fillRect(16, 16, 224, 224);
    fCtx.fillRect(272, 272, 224, 224);
    fCtx.strokeStyle = 'rgba(203, 213, 225, 0.2)';
    fCtx.lineWidth = 5;
    fCtx.strokeRect(4, 4, 504, 504);
  } else {
    fCtx.fillStyle = '#9e8c5b';
    fCtx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 650; i++) {
      fCtx.fillStyle = i % 2 === 0 ? 'rgba(60, 50, 25, 0.09)' : 'rgba(255, 245, 200, 0.06)';
      fCtx.fillRect(Math.random() * 512, Math.random() * 512, 8, 4);
    }
    fCtx.strokeStyle = 'rgba(70, 60, 35, 0.2)';
    fCtx.lineWidth = 3;
    fCtx.strokeRect(0, 0, 512, 512);
  }

  // 2. Wall texture
  const [wCanvas, wCtx] = makeCanvas(512);
  if (theme === 'circle') {
    wCtx.fillStyle = '#1e293b';
    wCtx.fillRect(0, 0, 512, 512);
    wCtx.fillStyle = '#273549';
    wCtx.fillRect(16, 16, 480, 220);
    wCtx.fillRect(16, 264, 480, 232);
    wCtx.fillStyle = '#f59e0b';
    wCtx.fillRect(16, 244, 480, 8);
  } else if (theme === 'bigcity') {
    wCtx.fillStyle = '#334155';
    wCtx.fillRect(0, 0, 512, 512);
    for (let y = 32; y < 450; y += 96) {
      for (let x = 28; x < 460; x += 84) {
        wCtx.fillStyle = (x + y) % 3 === 0 ? '#7dd3fc' : '#1e293b';
        wCtx.fillRect(x, y, 56, 62);
      }
    }
  } else if (theme === 'graveyard') {
    wCtx.fillStyle = '#374151';
    wCtx.fillRect(0, 0, 512, 512);
    wCtx.strokeStyle = '#1f2937';
    wCtx.lineWidth = 6;
    for (let y = 0; y < 512; y += 64) {
      const offset = (y / 64) % 2 === 0 ? 0 : 64;
      for (let x = -64; x < 512; x += 128) {
        wCtx.strokeRect(x + offset, y, 128, 64);
      }
    }
  } else if (theme === 'factory') {
    wCtx.fillStyle = '#3f4856';
    wCtx.fillRect(0, 0, 512, 512);
    wCtx.fillStyle = '#4b5563';
    for (let x = 0; x < 512; x += 32) {
      wCtx.fillRect(x, 0, 14, 512);
    }
    wCtx.fillStyle = '#ea580c';
    wCtx.fillRect(0, 448, 512, 24);
  } else if (theme === 'bridge') {
    wCtx.fillStyle = '#334155';
    wCtx.fillRect(0, 0, 512, 512);
    wCtx.strokeStyle = '#0ea5e9';
    wCtx.lineWidth = 10;
    wCtx.strokeRect(16, 16, 480, 480);
    wCtx.fillStyle = '#1e293b';
    wCtx.fillRect(48, 48, 416, 416);
  } else if (theme === 'poolrooms') {
    wCtx.fillStyle = '#cffafe';
    wCtx.fillRect(0, 0, 512, 512);
    wCtx.strokeStyle = '#38bdf8';
    wCtx.lineWidth = 3;
    for (let x = 0; x <= 512; x += 64) {
      wCtx.beginPath();
      wCtx.moveTo(x, 0);
      wCtx.lineTo(x, 512);
      wCtx.stroke();
    }
    for (let y = 0; y <= 512; y += 64) {
      wCtx.beginPath();
      wCtx.moveTo(0, y);
      wCtx.lineTo(512, y);
      wCtx.stroke();
    }
  } else if (theme === 'blockarena') {
    wCtx.fillStyle = '#2563eb';
    wCtx.fillRect(0, 0, 512, 512);
    wCtx.fillStyle = '#1d4ed8';
    wCtx.fillRect(24, 24, 464, 464);
    wCtx.strokeStyle = '#93c5fd';
    wCtx.lineWidth = 8;
    wCtx.strokeRect(24, 24, 464, 464);
  } else if (theme === 'lava') {
    wCtx.fillStyle = '#292023';
    wCtx.fillRect(0, 0, 512, 512);
    wCtx.fillStyle = '#3b2829';
    wCtx.fillRect(20, 20, 472, 210);
    wCtx.fillRect(20, 270, 472, 222);
    wCtx.fillStyle = '#f97316';
    wCtx.fillRect(0, 242, 512, 16);
  } else if (theme === 'construction') {
    wCtx.fillStyle = '#475569';
    wCtx.fillRect(0, 0, 512, 512);
    wCtx.fillStyle = '#eab308';
    wCtx.fillRect(0, 20, 512, 30);
    wCtx.fillRect(0, 462, 512, 30);
    wCtx.strokeStyle = '#334155';
    wCtx.lineWidth = 8;
    for (let x = 0; x < 512; x += 128) {
      wCtx.strokeRect(x, 60, 128, 392);
    }
  } else if (theme === 'docks') {
    wCtx.fillStyle = '#1e3a5f';
    wCtx.fillRect(0, 0, 512, 512);
    wCtx.fillStyle = '#172e4c';
    for (let x = 0; x < 512; x += 32) {
      wCtx.fillRect(x, 0, 14, 512);
    }
    wCtx.fillStyle = '#38bdf8';
    wCtx.fillRect(0, 240, 512, 20);
  } else if (theme === 'station') {
    wCtx.fillStyle = '#cbd5e1';
    wCtx.fillRect(0, 0, 512, 512);
    wCtx.strokeStyle = '#94a3b8';
    wCtx.lineWidth = 4;
    for (let y = 0; y < 512; y += 64) {
      wCtx.beginPath();
      wCtx.moveTo(0, y);
      wCtx.lineTo(512, y);
      wCtx.stroke();
    }
    wCtx.fillStyle = '#0284c7';
    wCtx.fillRect(0, 192, 512, 64);
  } else if (theme === 'crossroads') {
    wCtx.fillStyle = '#52525b';
    wCtx.fillRect(0, 0, 512, 512);
    wCtx.strokeStyle = '#27272a';
    wCtx.lineWidth = 8;
    for (let y = 0; y < 512; y += 64) {
      const off = (y / 64) % 2 === 0 ? 0 : 64;
      for (let x = -64; x < 512; x += 128) {
        wCtx.strokeRect(x + off, y, 128, 64);
      }
    }
  } else {
    wCtx.fillStyle = '#d4c37e';
    wCtx.fillRect(0, 0, 512, 512);
    wCtx.fillStyle = '#c5b36d';
    for (let x = 0; x < 512; x += 64) {
      wCtx.fillRect(x, 0, 28, 512);
    }
    wCtx.fillStyle = '#574c31';
    wCtx.fillRect(0, 468, 512, 44);
  }

  // 3. Crate texture
  const [cCanvas, cCtx] = makeCanvas(256);
  cCtx.fillStyle =
    theme === 'backrooms'
      ? '#7c6a42'
      : theme === 'graveyard'
      ? '#4b5563'
      : theme === 'factory'
      ? '#7c2d12'
      : theme === 'poolrooms'
      ? '#06b6d4'
      : theme === 'blockarena'
      ? '#f59e0b'
      : theme === 'lava'
      ? '#431407'
      : theme === 'bridge'
      ? '#0369a1'
      : theme === 'bigcity'
      ? '#475569'
      : theme === 'construction'
      ? '#ca8a04'
      : theme === 'docks'
      ? '#b91c1c'
      : theme === 'station'
      ? '#1e40af'
      : theme === 'crossroads'
      ? '#57534e'
      : '#2b364a';
  cCtx.fillRect(0, 0, 256, 256);
  cCtx.strokeStyle =
    theme === 'poolrooms'
      ? '#ecfeff'
      : theme === 'blockarena' || theme === 'construction'
      ? '#fef08a'
      : theme === 'lava'
      ? '#f97316'
      : theme === 'bridge' || theme === 'station'
      ? '#38bdf8'
      : theme === 'docks'
      ? '#fca5a5'
      : theme === 'crossroads'
      ? '#a8a29e'
      : theme === 'circle'
      ? '#f59e0b'
      : theme === 'bigcity'
      ? '#38bdf8'
      : theme === 'graveyard'
      ? '#a855f7'
      : theme === 'factory'
      ? '#fb923c'
      : '#b5a265';
  cCtx.lineWidth = 10;
  cCtx.strokeRect(12, 12, 232, 232);
  cCtx.strokeStyle = 'rgba(255,255,255,0.16)';
  cCtx.lineWidth = 4;
  cCtx.strokeRect(36, 36, 184, 184);

  // 4. Ramp stripe texture
  const [hCanvas, hCtx] = makeCanvas(256);
  hCtx.fillStyle =
    theme === 'poolrooms'
      ? '#0e7490'
      : theme === 'graveyard'
      ? '#2e293b'
      : theme === 'crossroads'
      ? '#292524'
      : '#111827';
  hCtx.fillRect(0, 0, 256, 256);
  hCtx.fillStyle =
    theme === 'bigcity' || theme === 'bridge' || theme === 'docks' || theme === 'station'
      ? '#38bdf8'
      : theme === 'poolrooms'
      ? '#a5f3fc'
      : theme === 'graveyard'
      ? '#a855f7'
      : theme === 'factory' || theme === 'lava'
      ? '#fb923c'
      : theme === 'blockarena' || theme === 'construction'
      ? '#facc15'
      : theme === 'crossroads'
      ? '#34d399'
      : '#f59e0b';
  for (let i = -256; i < 512; i += 64) {
    hCtx.beginPath();
    hCtx.moveTo(i, 0);
    hCtx.lineTo(i + 32, 0);
    hCtx.lineTo(i - 96, 256);
    hCtx.lineTo(i - 128, 256);
    hCtx.closePath();
    hCtx.fill();
  }

  const floor = finalizeTexture(fCanvas, 20, 20, maxAnisotropy);
  const wall = finalizeTexture(wCanvas, 2, 1, maxAnisotropy);
  const crate = finalizeTexture(cCanvas, 1, 1, maxAnisotropy);
  const hazard = finalizeTexture(hCanvas, 4, 1, maxAnisotropy);

  return {
    floor,
    wall,
    crate,
    hazard,
    dispose: () => {
      floor.dispose();
      wall.dispose();
      crate.dispose();
      hazard.dispose();
    },
  };
}
