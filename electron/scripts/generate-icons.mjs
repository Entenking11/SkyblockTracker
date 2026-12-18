import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.resolve(__dirname, '../assets');

function makeCrcTable() {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
}
const CRC_TABLE = makeCrcTable();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function mixColor(a, b, t) {
  const k = clamp01(t);
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

function alphaBlend(dst, src, alpha) {
  const a = clamp01(alpha);
  return [
    dst[0] * (1 - a) + src[0] * a,
    dst[1] * (1 - a) + src[1] * a,
    dst[2] * (1 - a) + src[2] * a,
  ];
}

function distToSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const apx = px - ax;
  const apy = py - ay;
  const abLenSq = abx * abx + aby * aby;
  const t = abLenSq > 0 ? clamp01((apx * abx + apy * aby) / abLenSq) : 0;
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  return { dist: Math.hypot(px - cx, py - cy), t };
}

function pointInPolygon(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distToPolygon(px, py, poly) {
  let minD = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const { dist } = distToSegment(px, py, poly[j][0], poly[j][1], poly[i][0], poly[i][1]);
    if (dist < minD) minD = dist;
  }
  return pointInPolygon(px, py, poly) ? -minD : minD;
}

// Curved faceted Mithril Pickaxe blade (balanced upper-left to leave crisp gap to crystal)
const PICKAXE_BLADE_POLY = [
  [0.18, 0.25], // top-left sharp tip
  [0.29, 0.18],
  [0.43, 0.18],
  [0.54, 0.24], // crown outer
  [0.61, 0.34],
  [0.65, 0.46],
  [0.62, 0.56], // bottom-right sharp tip (clear of crystal)
  [0.56, 0.49],
  [0.51, 0.39],
  [0.44, 0.33], // inner socket notch
  [0.34, 0.29],
  [0.24, 0.27],
];

// Faceted Glowing Mithril Crystal in the bottom-right corner
const CRYSTAL_MAIN_POLY = [
  [0.77, 0.60], // top apex
  [0.86, 0.69], // upper right shoulder
  [0.84, 0.85], // bottom right
  [0.76, 0.89], // bottom point
  [0.69, 0.81], // bottom left
  [0.69, 0.68], // upper left shoulder
];

const CRYSTAL_TOP_LEFT_FACET = [
  [0.77, 0.60],
  [0.77, 0.73],
  [0.69, 0.68],
];

const CRYSTAL_TOP_RIGHT_FACET = [
  [0.77, 0.60],
  [0.86, 0.69],
  [0.77, 0.73],
];

const CRYSTAL_BOTTOM_RIGHT_FACET = [
  [0.77, 0.73],
  [0.86, 0.69],
  [0.84, 0.85],
  [0.76, 0.89],
];

/**
 * Samples a single normalized point (u, v) in [0, 1]^2 for supersampled anti-aliasing.
 */
function sampleIconPixel(u, v, size) {
  const pad = 0.04;
  const radius = 0.22;
  const cx = Math.max(pad + radius, Math.min(1 - pad - radius, u));
  const cy = Math.max(pad + radius, Math.min(1 - pad - radius, v));
  const bgDist = Math.hypot(u - cx, v - cy) - radius;

  if (bgDist > 0.008) {
    return [0, 0, 0, 0];
  }

  // Smooth outer AA on squircle
  const aaWidth = Math.max(0.005, 1.0 / (size * 1.6));
  const outerAlpha = clamp01(0.5 - bgDist / aaWidth);

  // Dark gradient background with subtle glowing teal/cyan core behind pickaxe & crystal
  const diag = (u + v) * 0.5;
  let rgb = mixColor([12, 16, 28], [22, 31, 50], diag);

  const pickGlow = Math.exp(-Math.pow(Math.hypot(u - 0.45, v - 0.33) / 0.33, 2));
  const crystalGlow = Math.exp(-Math.pow(Math.hypot(u - 0.77, v - 0.75) / 0.22, 2));
  rgb = alphaBlend(rgb, [34, 211, 238], pickGlow * 0.16 + crystalGlow * 0.24);

  // Crisp glowing squircle border
  const borderThickness = Math.max(0.036, 1.35 / size);
  if (bgDist > -borderThickness) {
    const borderRgb = mixColor([94, 234, 212], [13, 148, 136], diag);
    const innerEdge = clamp01((bgDist + borderThickness) / aaWidth);
    rgb = alphaBlend(rgb, borderRgb, innerEdge * 0.92);
  }

  // Subtle corner sparkles (tiny cyan star glints)
  const glint1 = Math.max(0, 1 - Math.hypot(u - 0.83, v - 0.22) / 0.035);
  const glint2 = Math.max(0, 1 - Math.hypot(u - 0.20, v - 0.49) / 0.025);
  if (glint1 > 0 || glint2 > 0) {
    rgb = alphaBlend(rgb, [165, 243, 252], clamp01(glint1 * 0.75 + glint2 * 0.55));
  }

  // 1. Pickaxe Handle (from bottom-left pommel to socket)
  const { dist: handleDist, t: handleT } = distToSegment(u, v, 0.20, 0.80, 0.52, 0.36);
  const handleRadius = size <= 32 ? 0.044 : 0.039;
  const outlineExtra = size <= 32 ? 0.018 : 0.015;
  if (handleDist < handleRadius + outlineExtra) {
    // Drop shadow / dark outline
    const outlineMask = clamp01((handleRadius + outlineExtra - handleDist) / aaWidth);
    rgb = alphaBlend(rgb, [7, 10, 16], outlineMask * 0.85);
    if (handleDist < handleRadius) {
      const perpHighlight = clamp01((0.52 - u - (v - 0.36) * 0.1 + 0.04) * 2.5);
      let woodRgb = mixColor([168, 96, 36], [245, 179, 86], clamp01(handleT * 0.35 + perpHighlight * 0.65));
      if (handleT < 0.12) {
        woodRgb = mixColor([251, 191, 36], [180, 110, 42], handleT / 0.12);
      }
      const handleMask = clamp01((handleRadius - handleDist) / aaWidth);
      rgb = alphaBlend(rgb, woodRgb, handleMask);
    }
  }

  // 2. Pickaxe Head / Socket Collar
  const { dist: collarDist } = distToSegment(u, v, 0.45, 0.30, 0.54, 0.40);
  if (collarDist < 0.052) {
    const collarMask = clamp01((0.052 - collarDist) / aaWidth);
    rgb = alphaBlend(rgb, [203, 213, 225], collarMask * 0.9);
  }

  // 3. Curved Faceted Mithril Pickaxe Blade (smooth gradient without harsh band)
  const bladeDist = distToPolygon(u, v, PICKAXE_BLADE_POLY);
  if (bladeDist < outlineExtra) {
    const shadowAlpha = clamp01((outlineExtra - bladeDist) / aaWidth);
    rgb = alphaBlend(rgb, [6, 12, 18], shadowAlpha * 0.9);
    if (bladeDist < 0) {
      const lightProgress = clamp01(0.55 - (u - 0.35) * 1.15 - (v - 0.32) * 1.25);
      let bladeRgb = mixColor([15, 118, 110], [45, 212, 191], clamp01(lightProgress * 1.4));
      if (lightProgress > 0.45) {
        bladeRgb = mixColor(bladeRgb, [165, 243, 252], clamp01((lightProgress - 0.45) / 0.55));
      }
      // Crisp bright bevel along top outer blade edge
      if (bladeDist > -0.020 && lightProgress > 0.25) {
        bladeRgb = mixColor(bladeRgb, [224, 252, 255], 0.55);
      }
      const bladeMask = clamp01((-bladeDist) / aaWidth);
      rgb = alphaBlend(rgb, bladeRgb, bladeMask);
    }
  }

  // 4. Faceted Glowing Crystal (bottom-right)
  const crystalDist = distToPolygon(u, v, CRYSTAL_MAIN_POLY);
  if (crystalDist < outlineExtra) {
    const cOutline = clamp01((outlineExtra - crystalDist) / aaWidth);
    rgb = alphaBlend(rgb, [6, 12, 20], cOutline * 0.92);
    if (crystalDist < 0) {
      let cRgb = [13, 148, 136];
      if (pointInPolygon(u, v, CRYSTAL_TOP_LEFT_FACET)) {
        cRgb = [207, 250, 254]; // brightest specular facet
      } else if (pointInPolygon(u, v, CRYSTAL_TOP_RIGHT_FACET)) {
        cRgb = [94, 234, 212];
      } else if (pointInPolygon(u, v, CRYSTAL_BOTTOM_RIGHT_FACET)) {
        cRgb = [14, 116, 144]; // deep teal-blue shadow facet
      } else {
        cRgb = [34, 211, 238];
      }
      const cMask = clamp01((-crystalDist) / aaWidth);
      rgb = alphaBlend(rgb, cRgb, cMask);
    }
  }

  return [
    Math.round(clamp01(rgb[0] / 255) * 255),
    Math.round(clamp01(rgb[1] / 255) * 255),
    Math.round(clamp01(rgb[2] / 255) * 255),
    Math.round(outerAlpha * 255),
  ];
}

function renderIconRgba(size) {
  const buf = Buffer.alloc(size * size * 4);
  const ss = size >= 128 ? 3 : 4;
  const invSamples = 1 / (ss * ss);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aSum = 0;

      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = (x + (sx + 0.5) / ss) / size;
          const v = (y + (sy + 0.5) / ss) / size;
          const [r, g, b, a] = sampleIconPixel(u, v, size);
          const w = a / 255;
          rSum += r * w;
          gSum += g * w;
          bSum += b * w;
          aSum += a;
        }
      }

      const avgA = aSum * invSamples;
      const idx = (y * size + x) * 4;
      if (avgA > 0.5) {
        const wTotal = avgA / 255;
        buf[idx] = Math.min(255, Math.round((rSum * invSamples) / wTotal));
        buf[idx + 1] = Math.min(255, Math.round((gSum * invSamples) / wTotal));
        buf[idx + 2] = Math.min(255, Math.round((bSum * invSamples) / wTotal));
        buf[idx + 3] = Math.min(255, Math.round(avgA));
      } else {
        buf[idx] = 0;
        buf[idx + 1] = 0;
        buf[idx + 2] = 0;
        buf[idx + 3] = 0;
      }
    }
  }

  return buf;
}

function buildIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // 1 = ICO
  header.writeUInt16LE(entries.length, 4);

  const dirBuffers = [];
  let offset = 6 + entries.length * 16;
  for (const { size, png } of entries) {
    const dir = Buffer.alloc(16);
    dir[0] = size >= 256 ? 0 : size;
    dir[1] = size >= 256 ? 0 : size;
    dir[2] = 0;
    dir[3] = 0;
    dir.writeUInt16LE(1, 4);
    dir.writeUInt16LE(32, 6);
    dir.writeUInt32LE(png.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirBuffers.push(dir);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirBuffers, ...entries.map((e) => e.png)]);
}

export function generateIcons() {
  fs.mkdirSync(ASSETS_DIR, { recursive: true });
  const sizes = [256, 64, 48, 32, 24, 16];
  const entries = sizes.map((size) => ({
    size,
    png: encodePng(size, size, renderIconRgba(size)),
  }));

  const png256 = entries.find((e) => e.size === 256).png;
  const png32 = entries.find((e) => e.size === 32).png;
  const ico = buildIco(entries);

  fs.writeFileSync(path.join(ASSETS_DIR, 'icon.png'), png256);
  fs.writeFileSync(path.join(ASSETS_DIR, 'tray.png'), png32);
  fs.writeFileSync(path.join(ASSETS_DIR, 'icon.ico'), ico);
  console.log('[generate-icons] Created multi-res icon.ico (16..256), icon.png (256), and tray.png (32)');
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  generateIcons();
}
