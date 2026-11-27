// Draws the Stark HUD terminal background (dark navy, faint grid, arc reactor rings, corner brackets) as a PNG.
// Usage: node make-wallpaper.mjs <output.png>
import fs from 'node:fs';
import zlib from 'node:zlib';

const out = process.argv[2];
const W = 2560;
const H = 1600;
const BG = [4, 8, 15];
const CY = [0, 229, 255];
const px = Buffer.alloc((W * 3 + 1) * H);

const cx = W - 330;
const cy = 330;
const rings = [ // radius, width, strength
  [34, 10, 0.55], [62, 2.2, 0.32], [96, 1.4, 0.22], [132, 5, 0.12], [178, 1.2, 0.20], [236, 1, 0.12], [300, 0.9, 0.07],
];
const corner = (x, y) => {
  const m = 46; const len = 130; const th = 2.2;
  const nearL = x >= m && x <= m + th, nearR = x <= W - m && x >= W - m - th;
  const nearT = y >= m && y <= m + th, nearB = y <= H - m && y >= H - m - th;
  const inX = x <= m + len || x >= W - m - len;
  const inY = y <= m + len || y >= H - m - len;
  return ((nearL || nearR) && inY && (y >= m && y <= H - m)) || ((nearT || nearB) && inX && (x >= m && x <= W - m));
};

for (let y = 0; y < H; y++) {
  const row = y * (W * 3 + 1);
  px[row] = 0;
  for (let x = 0; x < W; x++) {
    let glow = 0;
    // grid
    if (x % 64 === 0 || y % 64 === 0) glow += 0.035;
    if (x % 64 === 0 && y % 64 === 0) glow += 0.06;
    // arc reactor
    const dx = x - cx; const dy = y - cy;
    const r = Math.sqrt(dx * dx + dy * dy);
    const ang = Math.atan2(dy, dx);
    for (const [rr, w, s] of rings) glow += s * Math.max(0, 1 - Math.abs(r - rr) / w);
    glow += 0.30 * Math.exp(-((r / 46) ** 2));
    glow += 0.05 * Math.exp(-((r / 260) ** 2));
    // tick marks around the 178 ring, and 10 segments in the 132 band
    if (r > 196 && r < 210 && Math.abs(((ang * 180) / Math.PI + 360) % 6) < 0.7) glow += 0.18;
    if (r > 112 && r < 152 && ((ang * 180) / Math.PI + 360) % 36 < 26) glow += 0.05;
    // corner brackets
    if (corner(x, y)) glow += 0.30;
    // vignette
    const vx = (x - W / 2) / (W / 2); const vy = (y - H / 2) / (H / 2);
    const v = 1 - 0.35 * Math.min(1, (vx * vx + vy * vy) / 1.6);
    const o = row + 1 + x * 3;
    for (let c = 0; c < 3; c++) px[o + c] = Math.min(255, Math.round((BG[c] + CY[c] * glow) * v));
  }
}

const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td) >>> 0);
  return Buffer.concat([len, td, crc]);
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
fs.writeFileSync(out, Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(px, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
]));
console.log('wrote', out);
