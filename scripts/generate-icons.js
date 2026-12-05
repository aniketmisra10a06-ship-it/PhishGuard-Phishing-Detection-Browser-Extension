// Generates the extension icons (shield + check mark) as PNGs with zero dependencies.
// Usage: npm run icons

import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'icons');
mkdirSync(outDir, { recursive: true });

// ---- tiny PNG encoder ------------------------------------------------------------
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---- shape definitions (unit square, y down) ---------------------------------------
function inShield(x, y) {
  // x in [-1,1], y in [0,1]
  if (y < 0.06 || y > 0.96) return false;
  const top = 0.06;
  const shoulder = 0.5;
  let halfWidth;
  if (y <= shoulder) halfWidth = 0.78 - 0.1 * Math.max(0, (top + 0.1 - y) / 0.1); // slightly rounded top
  else halfWidth = 0.78 * Math.pow(1 - (y - shoulder) / (0.96 - shoulder), 0.8);
  return Math.abs(x) <= halfWidth;
}
function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
const onCheck = (x, y, w) =>
  distToSegment(x, y, -0.32, 0.48, -0.08, 0.7) < w || distToSegment(x, y, -0.08, 0.7, 0.36, 0.28) < w;

function render(size) {
  const SS = 4; // supersampling for anti-aliasing
  const buf = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const x = ((px + (sx + 0.5) / SS) / size) * 2 - 1;
          const y = (py + (sy + 0.5) / SS) / size;
          if (!inShield(x, y)) continue;
          a += 255;
          const edge = !inShield(x * 1.08, y * 1.0 + 0.0) || y > 0.9;
          const [cr, cg, cb] = onCheck(x, y, 0.065) ? [255, 255, 255] : edge ? [13, 71, 161] : [21, 101, 192];
          r += cr; g += cg; b += cb;
        }
      }
      const n = SS * SS;
      const covered = a / 255;
      const i = (py * size + px) * 4;
      if (covered > 0) {
        buf[i] = Math.round(r / covered);
        buf[i + 1] = Math.round(g / covered);
        buf[i + 2] = Math.round(b / covered);
        buf[i + 3] = Math.round(a / n);
      }
    }
  }
  return buf;
}

for (const size of [16, 32, 48, 128]) {
  writeFileSync(join(outDir, `icon${size}.png`), encodePng(size, render(size)));
  console.log(`wrote src/icons/icon${size}.png`);
}
