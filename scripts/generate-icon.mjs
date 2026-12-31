import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZE = 1024;
const OUT_DIR = path.resolve(process.cwd(), 'build');
const OUT_FILE = path.join(OUT_DIR, 'icon.png');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function sdRoundedRect(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - hw + r;
  const dy = Math.abs(py - cy) - hh + r;
  const out = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inside = Math.min(Math.max(dx, dy), 0);
  return out + inside - r;
}

function sdCircle(px, py, cx, cy, r) {
  return Math.hypot(px - cx, py - cy) - r;
}

function sdSegment(px, py, ax, ay, bx, by, r) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
  return Math.hypot(pax - bax * h, pay - bay * h) - r;
}

function blend(dst, idx, r, g, b, a) {
  if (a <= 0) return;
  const alpha = Math.min(1, Math.max(0, a));
  const inv = 1 - alpha;
  dst[idx] = Math.round(dst[idx] * inv + r * alpha);
  dst[idx + 1] = Math.round(dst[idx + 1] * inv + g * alpha);
  dst[idx + 2] = Math.round(dst[idx + 2] * inv + b * alpha);
  dst[idx + 3] = Math.min(255, Math.round(dst[idx + 3] * inv + 255 * alpha));
}

function generate() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const stride = SIZE * 4 + 1;
  const raw = Buffer.alloc(stride * SIZE);

  const cx = SIZE / 2;
  const cy = SIZE / 2;
  const boxHalf = 452;
  const radius = 196;

  // Emblem geometry (stylized NGA crest: shield ring + paw/wings accent)
  for (let y = 0; y < SIZE; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter type None
    for (let x = 0; x < SIZE; x++) {
      const idx = rowStart + 1 + x * 4;
      const dBox = sdRoundedRect(x + 0.5, y + 0.5, cx, cy, boxHalf, boxHalf, radius);
      if (dBox > 1.5) {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
        continue;
      }

      const boxAlpha = 1 - smoothstep(-1.2, 1.2, dBox);
      // Warm amber-gold gradient matching the NGA app icon aesthetic
      const t = (x * 0.35 + y * 0.65) / SIZE;
      const rBg = Math.round(244 - t * 34);
      const gBg = Math.round(201 - t * 55);
      const bBg = Math.round(124 - t * 52);

      raw[idx] = rBg;
      raw[idx + 1] = gBg;
      raw[idx + 2] = bBg;
      raw[idx + 3] = Math.round(255 * boxAlpha);

      // Subtle inner cream highlight border
      const dInner = Math.abs(dBox + 22) - 4;
      if (dInner < 2) {
        const aRing = (1 - smoothstep(-1.2, 1.2, dInner)) * 0.32 * boxAlpha;
        blend(raw, idx, 255, 248, 232, aRing);
      }

      // Soft warm cream medallion disc inside
      const dDisc = sdCircle(x + 0.5, y + 0.5, cx, cy + 12, 310);
      if (dDisc < 2) {
        const aDisc = (1 - smoothstep(-1.5, 1.5, dDisc)) * 0.22 * boxAlpha;
        blend(raw, idx, 255, 250, 236, aDisc);
      }

      // Crisp cream emblem (stylized paw/crest inspired by NGA)
      const dPad = sdRoundedRect(x + 0.5, y + 0.5, cx, cy + 88, 128, 102, 86);
      const dToe1 = sdCircle(x + 0.5, y + 0.5, cx - 154, cy - 84, 52);
      const dToe2 = sdCircle(x + 0.5, y + 0.5, cx - 54, cy - 166, 54);
      const dToe3 = sdCircle(x + 0.5, y + 0.5, cx + 54, cy - 166, 54);
      const dToe4 = sdCircle(x + 0.5, y + 0.5, cx + 154, cy - 84, 52);
      const dNBar1 = sdSegment(x + 0.5, y + 0.5, cx - 64, cy + 124, cx - 64, cy + 52, 18);
      const dNBar2 = sdSegment(x + 0.5, y + 0.5, cx - 64, cy + 52, cx + 64, cy + 124, 18);
      const dNBar3 = sdSegment(x + 0.5, y + 0.5, cx + 64, cy + 124, cx + 64, cy + 52, 18);

      const dEmblem = Math.min(dPad, dToe1, dToe2, dToe3, dToe4);
      const dCut = Math.min(dNBar1, dNBar2, dNBar3);

      // Draw subtle drop shadow under emblem
      const dShadow = Math.min(
        sdRoundedRect(x + 0.5, y - 10, cx, cy + 88, 128, 102, 86),
        sdCircle(x + 0.5, y - 10, cx - 154, cy - 84, 52),
        sdCircle(x + 0.5, y - 10, cx - 54, cy - 166, 54),
        sdCircle(x + 0.5, y - 10, cx + 54, cy - 166, 54),
        sdCircle(x + 0.5, y - 10, cx + 154, cy - 84, 52)
      );
      if (dShadow < 12 && dEmblem > 0) {
        const aSh = (1 - smoothstep(-2, 12, dShadow)) * 0.16 * boxAlpha;
        blend(raw, idx, 120, 74, 24, aSh);
      }

      if (dEmblem < 2) {
        const aEmb = (1 - smoothstep(-1.5, 1.5, dEmblem)) * boxAlpha;
        blend(raw, idx, 255, 251, 243, aEmb);
      }

      // Carve subtle amber N monogram inside the main pad
      if (dCut < 2) {
        const aCut = (1 - smoothstep(-1.2, 1.2, dCut)) * boxAlpha;
        blend(raw, idx, 214, 146, 62, aCut);
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(SIZE, 0);
  ihdr.writeUInt32BE(SIZE, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 6 });
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);

  fs.writeFileSync(OUT_FILE, png);
  console.log(`Generated ${OUT_FILE} (${png.length} bytes)`);
}

generate();
