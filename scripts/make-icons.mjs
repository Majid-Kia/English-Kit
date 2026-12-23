// Generates the PWA PNG icons without any image dependency.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
mkdirSync(out, { recursive: true });

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

const BG = [15, 95, 86];
const FG = [246, 244, 239];

function inRoundRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = x < x0 + r ? x0 + r : x > x1 - r ? x1 - r : x;
  const cy = y < y0 + r ? y0 + r : y > y1 - r ? y1 - r : y;
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

function render(size, maskable) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const pad = maskable ? 0.2 : 0.12; // keep the glyph inside the maskable safe zone
  const s = size;
  for (let y = 0; y < s; y++) {
    const row = y * (s * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < s; x++) {
      const u = x / s;
      const v = y / s;
      const inBg = maskable || inRoundRect(u, v, 0, 0, 1, 1, 0.2);
      const bx0 = pad + 0.06, bx1 = 1 - pad - 0.06, by0 = pad + 0.1, by1 = 1 - pad - 0.18;
      let fg = inRoundRect(u, v, bx0, by0, bx1, by1, 0.07);
      // speech-bubble tail
      const tx = bx0 + 0.1, ty = by1;
      if (v >= ty && v <= ty + 0.12 && u >= tx && u <= tx + (0.12 - (v - ty)) * 1.2) fg = true;
      // three dots
      const cy = (by0 + by1) / 2;
      const span = bx1 - bx0;
      let dot = false;
      for (const k of [0.27, 0.5, 0.73]) {
        if ((u - (bx0 + span * k)) ** 2 + (v - cy) ** 2 <= (span * 0.065) ** 2) dot = true;
      }
      const c = !inBg ? null : fg && !dot ? FG : BG;
      const i = row + 1 + x * 4;
      if (c) { raw[i] = c[0]; raw[i + 1] = c[1]; raw[i + 2] = c[2]; raw[i + 3] = 255; }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

writeFileSync(join(out, 'icon-192.png'), render(192, false));
writeFileSync(join(out, 'icon-512.png'), render(512, false));
writeFileSync(join(out, 'icon-maskable-512.png'), render(512, true));
console.log('icons written to', out);
