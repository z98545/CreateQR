import { GLYPH_ASCENT, GLYPH_H, GLYPH_W, glyphPixel } from "./glyphs";
import { encodePngDataUrl } from "./png";
import { encodeQrMatrix } from "./qr";

export type CodeFormat = "qr" | "code128" | "ean13" | "code39";
export type QrLevel = "L" | "M" | "Q" | "H";

export interface CodeRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CodeLabel {
  x: number;
  y: number;
  text: string;
  size: number;
}

/** Geometry in module units; renderers multiply by a scale. */
export interface CodeDrawing {
  width: number;
  height: number;
  rects: CodeRect[];
  labels: CodeLabel[];
  /** Human-readable value actually encoded (e.g. JAN with check digit). */
  encoded: string;
}

export type EncodeResult =
  | { ok: true; drawing: CodeDrawing }
  | { ok: false; error: string };

export interface EncodeOptions {
  qrLevel: QrLevel;
  showText: boolean;
  barHeight: number;
}

/* ---------- QR ---------- */

function encodeQr(text: string, level: QrLevel): EncodeResult {
  if (text.length === 0) return { ok: false, error: "内容を入力してください。" };
  let matrix: boolean[][];
  try {
    matrix = encodeQrMatrix(text, level);
  } catch {
    return { ok: false, error: "文字数が多すぎてQRコードに収まりません。内容を短くするか、誤り訂正レベルを下げてください。" };
  }
  const n = matrix.length;
  const margin = 4;
  const size = n + margin * 2;
  const rects: CodeRect[] = [];
  for (let y = 0; y < n; y++) {
    let x = 0;
    while (x < n) {
      if (!matrix[y][x]) {
        x++;
        continue;
      }
      const start = x;
      while (x < n && matrix[y][x]) x++;
      rects.push({ x: start + margin, y: y + margin, w: x - start, h: 1 });
    }
  }
  return { ok: true, drawing: { width: size, height: size, rects, labels: [], encoded: text } };
}

/* ---------- 1D helpers ---------- */

/** Turn alternating bar/space widths (starting with a bar) into rects. */
function barsFromWidths(widths: number[], startX: number, y: number, h: number, out: CodeRect[]): number {
  let x = startX;
  widths.forEach((w, i) => {
    if (i % 2 === 0) out.push({ x, y, w, h });
    x += w;
  });
  return x;
}

const QUIET = 10;
const TEXT_SIZE = 9;

function finishLinear(
  rects: CodeRect[],
  endX: number,
  opts: EncodeOptions,
  text: string,
  encoded: string,
): CodeDrawing {
  const width = endX + QUIET;
  const labels: CodeLabel[] = opts.showText
    ? [{ x: width / 2, y: opts.barHeight + 4 + TEXT_SIZE, text, size: TEXT_SIZE }]
    : [];
  const height = opts.barHeight + 8 + (opts.showText ? TEXT_SIZE + 4 : 0);
  return { width, height, rects: rects.map((r) => ({ ...r, y: r.y + 4 })), labels: labels.map((l) => ({ ...l, y: l.y + 4 })), encoded };
}

/* ---------- Code 128 ---------- */

const C128: string[] = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];

const isDigit = (c: string) => c >= "0" && c <= "9";

export function code128Values(text: string): number[] {
  const n = text.length;
  const values: number[] = [];
  let set: "B" | "C" | null = null;
  let i = 0;
  while (i < n) {
    let run = 0;
    while (i + run < n && isDigit(text[i + run])) run++;
    const useC = run >= 4 || (set === null && run === n && run >= 2 && run % 2 === 0);
    if (useC) {
      if (set !== "C") values.push(set === null ? 105 : 99);
      set = "C";
      const even = run - (run % 2);
      for (let k = 0; k < even; k += 2) values.push(Number(text.slice(i + k, i + k + 2)));
      i += even;
    } else {
      if (set !== "B") values.push(set === null ? 104 : 100);
      set = "B";
      values.push(text.charCodeAt(i) - 32);
      i++;
    }
  }
  let sum = values[0];
  for (let k = 1; k < values.length; k++) sum += values[k] * k;
  values.push(sum % 103, 106);
  return values;
}

function encode128(text: string, opts: EncodeOptions): EncodeResult {
  if (text.length === 0) return { ok: false, error: "内容を入力してください。" };
  for (const ch of text) {
    const c = ch.charCodeAt(0);
    if (ch.length !== 1 || c < 32 || c > 126) {
      return { ok: false, error: `Code128では半角英数字・記号のみ使えます（使えない文字: 「${ch}」）。日本語はQRコードを選んでください。` };
    }
  }
  if (text.length > 80) return { ok: false, error: "Code128は80文字以内で入力してください。" };
  const rects: CodeRect[] = [];
  let x = QUIET;
  for (const v of code128Values(text)) {
    x = barsFromWidths([...C128[v]].map(Number), x, 0, opts.barHeight, rects);
  }
  return { ok: true, drawing: finishLinear(rects, x, opts, text, text) };
}

/* ---------- JAN / EAN-13 ---------- */

const EAN_L = ["3211", "2221", "2122", "1411", "1132", "1231", "1114", "1312", "1213", "3112"];
const EAN_PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

export function eanCheckDigit(twelve: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(twelve[i]) * (i % 2 === 0 ? 1 : 3);
  return (10 - (sum % 10)) % 10;
}

function encodeEan13(raw: string, opts: EncodeOptions): EncodeResult {
  const text = raw.replace(/[\s-]/g, "");
  if (!/^\d+$/.test(text)) return { ok: false, error: "JAN（EAN-13）は数字のみで入力してください。" };
  if (text.length !== 12 && text.length !== 13) {
    return { ok: false, error: `JAN（EAN-13）は12桁（チェックデジットは自動計算）または13桁で入力してください。現在 ${text.length} 桁です。` };
  }
  const check = eanCheckDigit(text.slice(0, 12));
  if (text.length === 13 && Number(text[12]) !== check) {
    return { ok: false, error: `チェックデジットが一致しません。末尾は「${check}」が正しい値です。` };
  }
  const code = text.slice(0, 12) + String(check);

  const left = 11;
  const guardH = opts.barHeight + (opts.showText ? 5 : 0);
  const rects: CodeRect[] = [];
  let x = left;
  const guard = (w: number[]) => {
    x = barsFromWidths(w, x, 0, guardH, rects);
  };
  guard([1, 1, 1]);
  const parity = EAN_PARITY[Number(code[0])];
  for (let i = 1; i <= 6; i++) {
    const w = [...EAN_L[Number(code[i])]].map(Number);
    const widths = parity[i - 1] === "L" ? w : [...w].reverse();
    // left-hand digits start with a space
    x = barsFromWidths([0, ...widths], x, 0, opts.barHeight, rects);
  }
  x = barsFromWidths([0, 1, 1, 1, 1, 1], x, 0, guardH, rects);
  for (let i = 7; i <= 12; i++) {
    x = barsFromWidths([...EAN_L[Number(code[i])]].map(Number), x, 0, opts.barHeight, rects);
  }
  guard([1, 1, 1]);
  const cleaned = rects.filter((r) => r.w > 0);

  const width = x + 7;
  const textY = opts.barHeight + 4 + TEXT_SIZE;
  const labels: CodeLabel[] = opts.showText
    ? [
        { x: left - 5, y: textY, text: code[0], size: TEXT_SIZE },
        { x: left + 3 + 21, y: textY, text: code.slice(1, 7), size: TEXT_SIZE },
        { x: left + 3 + 42 + 5 + 21, y: textY, text: code.slice(7), size: TEXT_SIZE },
      ]
    : [];
  const height = opts.barHeight + 8 + (opts.showText ? TEXT_SIZE + 4 : 0);
  return {
    ok: true,
    drawing: {
      width,
      height,
      rects: cleaned.map((r) => ({ ...r, y: r.y + 4 })),
      labels: labels.map((l) => ({ ...l, y: l.y + 4 })),
      encoded: code,
    },
  };
}

/* ---------- Code 39 ---------- */

const C39_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%";
const C39_ENC = [
  52, 289, 97, 352, 49, 304, 112, 37, 292, 100, 265, 73, 328, 25, 280, 88, 13, 268, 76, 28, 259, 67, 322,
  19, 274, 82, 7, 262, 70, 22, 385, 193, 448, 145, 400, 208, 133, 388, 196, 168, 162, 138, 42,
];
const C39_STAR = 148;

function encode39(raw: string, opts: EncodeOptions): EncodeResult {
  const text = raw.toUpperCase();
  if (text.length === 0) return { ok: false, error: "内容を入力してください。" };
  for (const ch of text) {
    if (!C39_ALPHABET.includes(ch)) {
      return { ok: false, error: `Code39で使えるのは英大文字・数字・「- . $ / + %」・スペースのみです（使えない文字: 「${ch}」）。` };
    }
  }
  if (text.length > 40) return { ok: false, error: "Code39は40文字以内で入力してください。" };
  const rects: CodeRect[] = [];
  let x = QUIET;
  const chars = [C39_STAR, ...[...text].map((c) => C39_ENC[C39_ALPHABET.indexOf(c)]), C39_STAR];
  chars.forEach((enc, idx) => {
    const widths: number[] = [];
    for (let b = 8; b >= 0; b--) widths.push((enc >> b) & 1 ? 3 : 1);
    x = barsFromWidths(widths, x, 0, opts.barHeight, rects);
    if (idx < chars.length - 1) x += 1;
  });
  return { ok: true, drawing: finishLinear(rects, x, opts, `*${text}*`, text) };
}

/* ---------- entry ---------- */

export function encodeCode(format: CodeFormat, text: string, opts: EncodeOptions): EncodeResult {
  switch (format) {
    case "qr":
      return encodeQr(text, opts.qrLevel);
    case "code128":
      return encode128(text, opts);
    case "ean13":
      return encodeEan13(text, opts);
    case "code39":
      return encode39(text, opts);
  }
}

/** Rasterizes the code at `scale` px per module and returns a PNG data URL. */
export function drawingToPng(d: CodeDrawing, scale: number): string {
  const W = Math.round(d.width * scale);
  const H = Math.round(d.height * scale);
  const px = new Uint8Array(W * H);
  const fill = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = Math.max(0, y0); y < Math.min(H, y1); y++)
      for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) px[y * W + x] = 1;
  };
  for (const r of d.rects) {
    fill(Math.round(r.x * scale), Math.round(r.y * scale), Math.round((r.x + r.w) * scale), Math.round((r.y + r.h) * scale));
  }
  for (const l of d.labels) {
    // source glyphs were rasterized at a 22px font size
    const f = (l.size * scale) / 22;
    const gw = GLYPH_W * f;
    const left = l.x * scale - (gw * l.text.length) / 2;
    const top = l.y * scale - GLYPH_ASCENT * f;
    [...l.text].forEach((ch, i) => {
      const gx0 = Math.round(left + i * gw);
      const gx1 = Math.round(left + (i + 1) * gw);
      const gy0 = Math.round(top);
      const gy1 = Math.round(top + GLYPH_H * f);
      for (let y = gy0; y < gy1; y++)
        for (let x = gx0; x < gx1; x++) {
          const sx = Math.min(GLYPH_W - 1, Math.floor((x - gx0) / f));
          const sy = Math.min(GLYPH_H - 1, Math.floor((y - gy0) / f));
          if (x >= 0 && x < W && y >= 0 && y < H && glyphPixel(ch, sx, sy)) px[y * W + x] = 1;
        }
    });
  }
  return encodePngDataUrl(W, H, px);
}

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function drawingToSvg(d: CodeDrawing, scale: number): string {
  const rects = d.rects.map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>`).join("");
  const labels = d.labels
    .map(
      (l) =>
        `<text x="${l.x}" y="${l.y}" font-size="${l.size}" text-anchor="middle" font-family="ui-monospace, monospace">${escapeXml(l.text)}</text>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${d.width * scale}" height="${d.height * scale}" viewBox="0 0 ${d.width} ${d.height}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><g fill="#000">${rects}${labels}</g></svg>`;
}
