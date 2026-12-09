// Vẽ icon app (nền xanh, 4 dấu + − × =) ra PNG, không cần thư viện ngoài.
// Chạy: npm run icons
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const BG = [37, 99, 235];
const FG = [255, 255, 255];

// Các nét vẽ trong hệ toạ độ 0..1 (nằm trong vùng an toàn 80% cho icon maskable)
const S = 0.085; // nửa độ dài nét
const strokes = [];
const cell = (cx, cy, segs) => segs.forEach(([x1, y1, x2, y2]) => strokes.push([cx + x1, cy + y1, cx + x2, cy + y2]));
const a = 0.33, b = 0.67;
cell(a, a, [[-S, 0, S, 0], [0, -S, 0, S]]);           // +
cell(b, a, [[-S, 0, S, 0]]);                         // −
const d = S * 0.75;
cell(a, b, [[-d, -d, d, d], [-d, d, d, -d]]);         // ×
cell(b, b, [[-S, -0.04, S, -0.04], [-S, 0.04, S, 0.04]]); // =
const W = 0.036; // nửa độ dày nét

function distSeg(px, py, [x1, y1, x2, y2]) {
  const dx = x2 - x1, dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function draw(size) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const px = (x + 0.5) / size, py = (y + 0.5) / size;
      let dmin = Infinity;
      for (const s of strokes) dmin = Math.min(dmin, distSeg(px, py, s));
      // khử răng cưa ~1px, đầu nét tròn
      const cov = Math.max(0, Math.min(1, (W - dmin) * size + 0.5));
      const o = y * (size * 3 + 1) + 1 + x * 3;
      for (let c = 0; c < 3; c++) raw[o + c] = Math.round(BG[c] + (FG[c] - BG[c]) * cov);
    }
  }
  return png(size, size, raw);
}

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buf) {
  let c = -1;
  for (const byte of buf) c = CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, raw) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = new URL('../icons/', import.meta.url);
mkdirSync(out, { recursive: true });
for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
  writeFileSync(new URL(name, out), draw(size));
  console.log('đã tạo icons/' + name);
}
