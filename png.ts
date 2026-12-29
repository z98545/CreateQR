// Dependency-free 1-bit grayscale PNG encoder (stored deflate blocks).
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array, start: number, end: number): number {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

class ByteWriter {
  private buf: number[] = [];
  u8(v: number) {
    this.buf.push(v & 0xff);
  }
  u32(v: number) {
    this.u8(v >>> 24);
    this.u8(v >>> 16);
    this.u8(v >>> 8);
    this.u8(v);
  }
  bytes(b: ArrayLike<number>) {
    for (let i = 0; i < b.length; i++) this.buf.push(b[i]);
  }
  chunk(type: string, data: Uint8Array) {
    this.u32(data.length);
    const start = this.buf.length;
    for (const ch of type) this.u8(ch.charCodeAt(0));
    this.bytes(data);
    const arr = Uint8Array.from(this.buf.slice(start));
    this.u32(crc32(arr, 0, arr.length));
  }
  out() {
    return Uint8Array.from(this.buf);
  }
}

/** `dark[y * width + x]` = 1 for black. Returns a PNG data URL. */
export function encodePngDataUrl(width: number, height: number, dark: Uint8Array): string {
  const rowBytes = Math.ceil(width / 8);
  const raw = new Uint8Array((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) {
    const off = y * (rowBytes + 1);
    raw[off] = 0;
    for (let x = 0; x < width; x++) {
      if (!dark[y * width + x]) raw[off + 1 + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  // zlib stream with stored blocks
  const z = new ByteWriter();
  z.u8(0x78);
  z.u8(0x01);
  for (let pos = 0; pos < raw.length || pos === 0; ) {
    const len = Math.min(65535, raw.length - pos);
    const final = pos + len >= raw.length ? 1 : 0;
    z.u8(final);
    z.u8(len & 0xff);
    z.u8(len >>> 8);
    z.u8(~len & 0xff);
    z.u8((~len >>> 8) & 0xff);
    z.bytes(raw.subarray(pos, pos + len));
    pos += len;
    if (len === 0) break;
  }
  let a = 1;
  let b = 0;
  for (let i = 0; i < raw.length; i++) {
    a = (a + raw[i]) % 65521;
    b = (b + a) % 65521;
  }
  z.u32(((b << 16) | a) >>> 0);

  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width);
  dv.setUint32(4, height);
  ihdr[8] = 1; // bit depth
  ihdr[9] = 0; // grayscale
  const png = new ByteWriter();
  png.bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  png.chunk("IHDR", ihdr);
  png.chunk("IDAT", z.out());
  png.chunk("IEND", new Uint8Array(0));
  const bytes = png.out();
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:image/png;base64,${btoa(bin)}`;
}
