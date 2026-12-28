// Draws the app icon (red vs blue split emblem on a stadium-night ground) as PNGs.
// Usage: node scripts/make-icons.js  -> public/icon-192.png, icon-512.png, icon-maskable-512.png, resources/icon.png
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, pad) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const BG = hex('#120f1a'), RED = hex('#e8293e'), BLUE = hex('#1f7ae8'), W = [255, 255, 255], GOLD = hex('#f0b429');
  const cx = size / 2, cy = size / 2, R = size * (0.5 - pad);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      // 3x3 supersampling for smooth edges
      let acc = [0, 0, 0];
      for (let sy = 0; sy < 3; sy++) for (let sx = 0; sx < 3; sx++) {
        const px = x + (sx + 0.5) / 3, py = y + (sy + 0.5) / 3;
        const dx = px - cx, dy = py - cy, d = Math.hypot(dx, dy);
        let col = BG;
        // two crossed slashes (red and blue) with a gold diamond where they meet
        const u = (dx + dy) / (Math.SQRT2 * R), v = (dx - dy) / (Math.SQRT2 * R);
        const inBox = Math.max(Math.abs(dx), Math.abs(dy)) < R * 0.92;
        if (inBox && Math.abs(v) < 0.2 && Math.abs(u) < 1.05) col = RED;
        if (inBox && Math.abs(u) < 0.2 && Math.abs(v) < 1.05) col = BLUE;
        if (Math.abs(u) + Math.abs(v) < 0.34) col = GOLD;
        if (Math.abs(u) + Math.abs(v) < 0.14) col = W;
        void d;
        acc[0] += col[0]; acc[1] += col[1]; acc[2] += col[2];
      }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = acc[0] / 9; raw[o + 1] = acc[1] / 9; raw[o + 2] = acc[2] / 9; raw[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const root = path.join(__dirname, '..');
fs.mkdirSync(path.join(root, 'resources'), { recursive: true });
fs.writeFileSync(path.join(root, 'public/icon-192.png'), png(192, 0.04));
fs.writeFileSync(path.join(root, 'public/icon-512.png'), png(512, 0.04));
fs.writeFileSync(path.join(root, 'public/icon-maskable-512.png'), png(512, 0.16));
fs.writeFileSync(path.join(root, 'resources/icon.png'), png(1024, 0.04));
fs.writeFileSync(path.join(root, 'resources/icon-foreground.png'), png(1024, 0.2));
console.log('icons written');

// Android launcher icons (legacy PNGs; the adaptive-icon XML is removed so these are used)
const res = path.join(root, 'android/app/src/main/res');
if (fs.existsSync(res)) {
  const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  for (const [d, sz] of Object.entries(sizes)) {
    const dir = path.join(res, 'mipmap-' + d);
    fs.mkdirSync(dir, { recursive: true });
    for (const f of ['ic_launcher.png', 'ic_launcher_round.png']) fs.writeFileSync(path.join(dir, f), png(sz, 0.02));
    fs.rmSync(path.join(dir, 'ic_launcher_foreground.png'), { force: true });
  }
  fs.rmSync(path.join(res, 'mipmap-anydpi-v26'), { recursive: true, force: true });
  console.log('android icons written');
}
