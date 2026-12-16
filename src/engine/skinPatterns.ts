import * as THREE from 'three';
import { WeaponSkinPatternSpec, WeaponSkinSpec } from '../types/game';

const textureCache = new Map<string, THREE.CanvasTexture>();
const swatchUrlCache = new Map<string, string>();

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function drawPatternToContext(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  pattern: WeaponSkinPatternSpec
): void {
  const rand = mulberry32(hashString(`${pattern.type}-${pattern.baseHex}-${pattern.accentHex}`));

  // Fill neutral base
  ctx.fillStyle = pattern.baseHex;
  ctx.fillRect(0, 0, w, h);

  switch (pattern.type) {
    case 'ice-shards': {
      // Crystalline Voronoi-inspired frost facets with crisp refraction edges
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, pattern.baseHex);
      grad.addColorStop(0.5, '#e0f2fe');
      grad.addColorStop(1, pattern.secondaryHex);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      const cols = 6;
      const rows = 6;
      const cw = w / cols;
      const ch = h / rows;
      const pts: Array<[number, number]> = [];
      for (let gy = 0; gy <= rows; gy++) {
        for (let gx = 0; gx <= cols; gx++) {
          const jx = gx === 0 || gx === cols ? 0 : (rand() - 0.5) * cw * 0.65;
          const jy = gy === 0 || gy === rows ? 0 : (rand() - 0.5) * ch * 0.65;
          pts.push([gx * cw + jx, gy * ch + jy]);
        }
      }

      const idx = (gx: number, gy: number) => gy * (cols + 1) + gx;
      const tints = [
        'rgba(255,255,255,0.68)',
        'rgba(186,230,253,0.62)',
        'rgba(96,165,250,0.48)',
        'rgba(2,132,199,0.42)',
        'rgba(224,242,254,0.75)',
      ];

      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++) {
          const p00 = pts[idx(gx, gy)];
          const p10 = pts[idx(gx + 1, gy)];
          const p01 = pts[idx(gx, gy + 1)];
          const p11 = pts[idx(gx + 1, gy + 1)];

          const tris =
            (gx + gy) % 2 === 0
              ? [
                  [p00, p10, p11],
                  [p00, p11, p01],
                ]
              : [
                  [p00, p10, p01],
                  [p10, p11, p01],
                ];

          for (const [a, b, c] of tris) {
            ctx.beginPath();
            ctx.moveTo(a[0], a[1]);
            ctx.lineTo(b[0], b[1]);
            ctx.lineTo(c[0], c[1]);
            ctx.closePath();
            ctx.fillStyle = tints[Math.floor(rand() * tints.length)];
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.55)';
            ctx.lineWidth = Math.max(1, w / 256);
            ctx.stroke();
          }
        }
      }

      // Accent glacial fracture veins
      ctx.strokeStyle = pattern.accentHex;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = Math.max(1.5, w / 180);
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        let x = rand() * w;
        let y = 0;
        ctx.moveTo(x, y);
        while (y < h) {
          x += (rand() - 0.5) * (w * 0.16);
          y += h * (0.14 + rand() * 0.14);
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      break;
    }

    case 'aurora-wave': {
      // Polar midnight gradient with layered luminous aurora ribbons
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#070d1c');
      bg.addColorStop(0.5, pattern.baseHex);
      bg.addColorStop(1, '#082032');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const bands = [
        { color: pattern.secondaryHex, alpha: 0.65, yBase: 0.25, amp: 0.14, freq: 2, width: 0.16 },
        { color: pattern.accentHex, alpha: 0.55, yBase: 0.52, amp: 0.16, freq: 2, width: 0.15 },
        { color: '#6ee7b7', alpha: 0.42, yBase: 0.78, amp: 0.12, freq: 3, width: 0.12 },
      ];

      for (const band of bands) {
        ctx.save();
        ctx.beginPath();
        for (let x = 0; x <= w; x += 6) {
          const t = (x / w) * Math.PI * 2 * band.freq;
          const y = h * band.yBase + Math.sin(t) * h * band.amp + Math.cos(t * 0.5) * h * 0.04;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        for (let x = w; x >= 0; x -= 6) {
          const t = (x / w) * Math.PI * 2 * band.freq;
          const y =
            h * (band.yBase + band.width) +
            Math.sin(t + 0.5) * h * band.amp +
            Math.cos(t * 0.5) * h * 0.04;
          ctx.lineTo(x, y);
        }
        ctx.closePath();
        const ribbonGrad = ctx.createLinearGradient(0, 0, w, h);
        ribbonGrad.addColorStop(0, band.color);
        ribbonGrad.addColorStop(0.5, '#ffffff');
        ribbonGrad.addColorStop(1, band.color);
        ctx.globalAlpha = band.alpha;
        ctx.fillStyle = ribbonGrad;
        ctx.fill();
        ctx.restore();
      }

      // Fine vertical aurora curtains & star glints
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.18)';
      ctx.lineWidth = Math.max(1, w / 300);
      for (let i = 0; i < 42; i++) {
        const x = (i / 42) * w;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(240, 253, 250, 0.78)';
      for (let i = 0; i < 36; i++) {
        const sx = rand() * w;
        const sy = rand() * h;
        const r = (0.7 + rand() * 1.4) * (w / 512);
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'sakura-petals': {
      // Deep ink lacquer with sweeping diagonal brush mist and floating sakura petals
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#1e1420');
      bg.addColorStop(0.5, pattern.baseHex);
      bg.addColorStop(1, '#3b1d33');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle diagonal wind ribbons
      ctx.strokeStyle = 'rgba(251, 207, 232, 0.16)';
      ctx.lineWidth = w * 0.03;
      for (let i = -2; i < 7; i++) {
        ctx.beginPath();
        ctx.moveTo(-w * 0.1, i * (h * 0.22));
        ctx.bezierCurveTo(
          w * 0.35,
          i * (h * 0.22) - h * 0.12,
          w * 0.65,
          i * (h * 0.22) + h * 0.12,
          w * 1.1,
          i * (h * 0.22) - h * 0.05
        );
        ctx.stroke();
      }

      // Stylized 5-petal blossoms & drifting single petals (wrapped across tile edges)
      const drawPetal = (cx: number, cy: number, rx: number, ry: number, angle: number, color: string) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };

      const drawBlossom = (cx: number, cy: number, radius: number, rot: number) => {
        for (let p = 0; p < 5; p++) {
          const a = rot + (p * Math.PI * 2) / 5;
          drawPetal(
            cx + Math.cos(a) * radius * 0.56,
            cy + Math.sin(a) * radius * 0.56,
            radius * 0.52,
            radius * 0.3,
            a,
            p % 2 === 0 ? pattern.secondaryHex : pattern.accentHex
          );
        }
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 0.18, 0, Math.PI * 2);
        ctx.fill();
      };

      for (let i = 0; i < 11; i++) {
        const bx = rand() * w;
        const by = rand() * h;
        const br = w * (0.048 + rand() * 0.032);
        const rot = rand() * Math.PI * 2;
        for (const ox of [-w, 0, w]) {
          for (const oy of [-h, 0, h]) {
            if (bx + ox >= -br * 2 && bx + ox <= w + br * 2 && by + oy >= -br * 2 && by + oy <= h + br * 2) {
              drawBlossom(bx + ox, by + oy, br, rot);
            }
          }
        }
      }

      for (let i = 0; i < 34; i++) {
        const px = rand() * w;
        const py = rand() * h;
        const rx = w * (0.018 + rand() * 0.014);
        const ry = rx * 0.52;
        const ang = rand() * Math.PI * 2;
        drawPetal(px, py, rx, ry, ang, i % 3 === 0 ? pattern.accentHex : pattern.secondaryHex);
      }
      break;
    }

    case 'botanical-hex': {
      // Tactical jade honeycomb cells with sunlit gold filigree veins
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#0a221c');
      bg.addColorStop(0.5, pattern.baseHex);
      bg.addColorStop(1, '#0d3b2e');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const radius = w / 10;
      const dx = radius * 1.5;
      const dy = radius * Math.sqrt(3);

      for (let col = -1; col <= Math.ceil(w / dx) + 1; col++) {
        for (let row = -1; row <= Math.ceil(h / dy) + 1; row++) {
          const cx = col * dx;
          const cy = row * dy + (col % 2 !== 0 ? dy / 2 : 0);

          ctx.beginPath();
          for (let s = 0; s < 6; s++) {
            const a = (Math.PI / 3) * s;
            const vx = cx + Math.cos(a) * (radius * 0.92);
            const vy = cy + Math.sin(a) * (radius * 0.92);
            if (s === 0) ctx.moveTo(vx, vy);
            else ctx.lineTo(vx, vy);
          }
          ctx.closePath();

          const pick = rand();
          if (pick > 0.72) {
            ctx.fillStyle = 'rgba(52, 211, 153, 0.36)';
            ctx.fill();
          } else if (pick > 0.45) {
            ctx.fillStyle = 'rgba(16, 185, 129, 0.18)';
            ctx.fill();
          }

          ctx.strokeStyle = pick > 0.8 ? pattern.accentHex : pattern.secondaryHex;
          ctx.globalAlpha = pick > 0.8 ? 0.78 : 0.42;
          ctx.lineWidth = Math.max(1.2, w / 220);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
      break;
    }

    case 'sunburst-stripe': {
      // Crisp summer solstice geometric chevron bands in coral, amber, and titanium
      ctx.fillStyle = pattern.baseHex;
      ctx.fillRect(0, 0, w, h);

      const stripeCount = 8;
      const step = h / stripeCount;
      const palette = [
        pattern.baseHex,
        '#7c2d12',
        pattern.secondaryHex,
        pattern.accentHex,
        '#f43f5e',
        '#1e1b18',
        '#ea580c',
        '#fde68a',
      ];

      for (let i = -2; i < stripeCount + 3; i++) {
        const y0 = i * step;
        ctx.fillStyle = palette[((i % palette.length) + palette.length) % palette.length];
        ctx.beginPath();
        ctx.moveTo(0, y0);
        ctx.lineTo(w * 0.5, y0 - step * 1.1);
        ctx.lineTo(w, y0);
        ctx.lineTo(w, y0 + step * 0.82);
        ctx.lineTo(w * 0.5, y0 - step * 0.28);
        ctx.lineTo(0, y0 + step * 0.82);
        ctx.closePath();
        ctx.fill();
      }

      // Subtle diagonal machined micro-lines
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = Math.max(1, w / 360);
      for (let i = 0; i < 24; i++) {
        const y = (i / 24) * h;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      break;
    }

    case 'tide-ripple': {
      // Sunlit turquoise ocean caustic wave cells
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#083344');
      bg.addColorStop(0.5, pattern.baseHex);
      bg.addColorStop(1, '#0e7490');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Layered sinusoidal caustic waves
      for (let layer = 0; layer < 14; layer++) {
        const yBase = (layer / 14) * h;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 6) {
          const t = (x / w) * Math.PI * 2;
          const y =
            yBase +
            Math.sin(t * 2 + layer * 0.9) * (h * 0.045) +
            Math.cos(t * 3 - layer * 0.6) * (h * 0.025);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = layer % 3 === 0 ? pattern.accentHex : pattern.secondaryHex;
        ctx.globalAlpha = layer % 3 === 0 ? 0.55 : 0.42;
        ctx.lineWidth = w * (layer % 3 === 0 ? 0.008 : 0.018);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Caustic bright foam intersections
      for (let i = 0; i < 22; i++) {
        const cx = rand() * w;
        const cy = rand() * h;
        const r = w * (0.04 + rand() * 0.05);
        ctx.strokeStyle = 'rgba(207, 250, 254, 0.38)';
        ctx.lineWidth = Math.max(1.5, w / 220);
        ctx.beginPath();
        ctx.ellipse(cx, cy, r, r * 0.58, rand() * Math.PI, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }

    case 'autumn-foliage': {
      // Burnished espresso wood/steel base with geometric scarlet & gold autumn leaves
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#1f100d');
      bg.addColorStop(0.5, pattern.baseHex);
      bg.addColorStop(1, '#3f1912');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const leafColors = [pattern.secondaryHex, pattern.accentHex, '#ea580c', '#fbbf24', '#991b1b'];
      const drawLeaf = (cx: number, cy: number, size: number, angle: number, color: string) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.quadraticCurveTo(size * 0.72, -size * 0.25, 0, size);
        ctx.quadraticCurveTo(-size * 0.72, -size * 0.25, 0, -size);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(254, 243, 199, 0.45)';
        ctx.lineWidth = Math.max(1, size * 0.07);
        ctx.beginPath();
        ctx.moveTo(0, -size * 0.8);
        ctx.lineTo(0, size * 0.85);
        ctx.stroke();
        ctx.restore();
      };

      for (let i = 0; i < 36; i++) {
        const lx = rand() * w;
        const ly = rand() * h;
        const size = w * (0.042 + rand() * 0.036);
        const angle = rand() * Math.PI * 2;
        const color = leafColors[i % leafColors.length];
        for (const ox of [-w, 0, w]) {
          for (const oy of [-h, 0, h]) {
            if (lx + ox >= -size * 2 && lx + ox <= w + size * 2 && ly + oy >= -size * 2 && ly + oy <= h + size * 2) {
              drawLeaf(lx + ox, ly + oy, size, angle, color);
            }
          }
        }
      }
      break;
    }

    case 'damascus-wave': {
      // Forged obsidian & bronze hammered Damascus topographic steel ripples
      ctx.fillStyle = pattern.baseHex;
      ctx.fillRect(0, 0, w, h);

      const step = 4;
      const img = ctx.createImageData(w, h);
      const data = img.data;

      const parseHex = (hex: string): [number, number, number] => {
        const clean = hex.replace('#', '');
        const num = parseInt(clean, 16);
        return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
      };
      const c0 = parseHex(pattern.baseHex);
      const c1 = parseHex(pattern.secondaryHex);
      const c2 = parseHex(pattern.accentHex);

      const tau = Math.PI * 2;
      for (let y = 0; y < h; y += step) {
        const ny = (y / h) * tau;
        for (let x = 0; x < w; x += step) {
          const nx = (x / w) * tau;
          const warp =
            Math.sin(nx * 2 + Math.cos(ny * 2)) * 1.45 +
            Math.cos(ny * 3 - Math.sin(nx * 2)) * 1.15 +
            Math.sin((nx + ny) * 2) * 0.7;
          const rings = Math.sin(warp * 3.8 + ny * 2.0);
          const v = (rings + 1) * 0.5;

          let r: number;
          let g: number;
          let b: number;
          if (v < 0.65) {
            const t = v / 0.65;
            r = c0[0] + (c1[0] - c0[0]) * t;
            g = c0[1] + (c1[1] - c0[1]) * t;
            b = c0[2] + (c1[2] - c0[2]) * t;
          } else {
            const t = (v - 0.65) / 0.35;
            r = c1[0] + (c2[0] - c1[0]) * t;
            g = c1[1] + (c2[1] - c1[1]) * t;
            b = c1[2] + (c2[2] - c1[2]) * t;
          }

          for (let dy = 0; dy < step && y + dy < h; dy++) {
            for (let dx = 0; dx < step && x + dx < w; dx++) {
              const offset = ((y + dy) * w + (x + dx)) * 4;
              data[offset] = r;
              data[offset + 1] = g;
              data[offset + 2] = b;
              data[offset + 3] = 255;
            }
          }
        }
      }
      ctx.putImageData(img, 0, 0);
      break;
    }
  }
}

export function getSkinPatternTexture(
  skin: WeaponSkinSpec | null,
  anisotropy = 4
): THREE.CanvasTexture | null {
  if (!skin?.pattern || typeof document === 'undefined') return null;

  const key = `${skin.id}:${skin.pattern.type}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  drawPatternToContext(ctx, size, size, skin.pattern);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  const rep = skin.pattern.repeat ?? 2.0;
  tex.repeat.set(rep, rep);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;

  textureCache.set(key, tex);
  return tex;
}

export function getSkinPatternSwatchUrl(skin: WeaponSkinSpec): string | null {
  if (!skin.pattern || typeof document === 'undefined') return null;
  const cached = swatchUrlCache.get(skin.id);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  drawPatternToContext(ctx, canvas.width, canvas.height, skin.pattern);
  const url = canvas.toDataURL('image/png');
  swatchUrlCache.set(skin.id, url);
  return url;
}
