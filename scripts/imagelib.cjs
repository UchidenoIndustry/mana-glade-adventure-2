// PNGの読み書き、色数の削減、GIFの書き出し（pixel8way-assets/lib/imagelib.cjs 準拠・外部ライブラリ不要）
const fs = require('node:fs');
const zlib = require('node:zlib');

function decodePng(file) {
  const buf = fs.readFileSync(file);
  let p = 8;
  let w, h, depth, type, interlace;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p);
    const kind = buf.toString('latin1', p + 4, p + 8);
    const data = buf.subarray(p + 8, p + 8 + len);
    if (kind === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      depth = data[8];
      type = data[9];
      interlace = data[12];
    } else if (kind === 'IDAT') idat.push(data);
    p += 12 + len;
  }
  if (depth !== 8 || type !== 6 || interlace !== 0) {
    throw new Error(`Unsupported PNG: depth=${depth} type=${type} interlace=${interlace}`);
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * 4;
  const px = new Uint8Array(w * h * 4);
  let o = 0;
  for (let j = 0; j < h; j++) {
    const filter = raw[o++];
    const row = j * stride;
    for (let i = 0; i < stride; i++) {
      const x = raw[o++];
      const a = i >= 4 ? px[row + i - 4] : 0;
      const b = j > 0 ? px[row - stride + i] : 0;
      const c = i >= 4 && j > 0 ? px[row - stride + i - 4] : 0;
      let v = x;
      if (filter === 1) v = x + a;
      else if (filter === 2) v = x + b;
      else if (filter === 3) v = x + ((a + b) >> 1);
      else if (filter === 4) {
        const pa = Math.abs(b - c);
        const pb = Math.abs(a - c);
        const pc = Math.abs(a + b - 2 * c);
        v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      }
      px[row + i] = v & 255;
    }
  }
  return { w, h, px };
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function encodePng({ w, h, px }) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let j = 0; j < h; j++) {
    Buffer.from(px.buffer, px.byteOffset + j * w * 4, w * 4).copy(raw, j * (w * 4 + 1) + 1);
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function makeCanvas(w, h) {
  return { w, h, px: new Uint8Array(w * h * 4) };
}

function setPx(img, x, y, rgb, a = 255) {
  if (x < 0 || x >= img.w || y < 0 || y >= img.h) return;
  const i = (y * img.w + x) * 4;
  img.px[i] = rgb[0];
  img.px[i + 1] = rgb[1];
  img.px[i + 2] = rgb[2];
  img.px[i + 3] = a;
}

function getPxAlpha(img, x, y) {
  if (x < 0 || x >= img.w || y < 0 || y >= img.h) return 0;
  return img.px[(y * img.w + x) * 4 + 3];
}

function fillRect(img, x0, y0, w, h, rgb, a = 255) {
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) setPx(img, x, y, rgb, a);
  }
}

function composite(dst, src, ox = 0, oy = 0) {
  for (let y = 0; y < src.h; y++) {
    const dy = y + oy;
    if (dy < 0 || dy >= dst.h) continue;
    for (let x = 0; x < src.w; x++) {
      const dx = x + ox;
      if (dx < 0 || dx >= dst.w) continue;
      const si = (y * src.w + x) * 4;
      if (src.px[si + 3] === 0) continue;
      const di = (dy * dst.w + dx) * 4;
      dst.px[di] = src.px[si];
      dst.px[di + 1] = src.px[si + 1];
      dst.px[di + 2] = src.px[si + 2];
      dst.px[di + 3] = src.px[si + 3];
    }
  }
}

function scaleNN(img, factor) {
  const out = makeCanvas(img.w * factor, img.h * factor);
  for (let y = 0; y < out.h; y++) {
    const sy = Math.floor(y / factor);
    for (let x = 0; x < out.w; x++) {
      const sx = Math.floor(x / factor);
      const si = (sy * img.w + sx) * 4;
      const di = (y * out.w + x) * 4;
      out.px[di] = img.px[si];
      out.px[di + 1] = img.px[si + 1];
      out.px[di + 2] = img.px[si + 2];
      out.px[di + 3] = img.px[si + 3];
    }
  }
  return out;
}

module.exports = {
  decodePng,
  encodePng,
  makeCanvas,
  setPx,
  getPxAlpha,
  fillRect,
  composite,
  scaleNN,
};
