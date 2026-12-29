import { drawingToPng, drawingToSvg, encodeCode, type CodeFormat, type QrLevel } from "./codes";

const FORMATS: Record<CodeFormat, { label: string; hint: string; sample: string; placeholder: string }> = {
  qr: { label: "QRコード", hint: "URL・日本語・長い文字列に対応", sample: "", placeholder: "URLや文字を入力" },
  ean13: { label: "JAN（EAN-13）", hint: "数字12桁（チェックデジット自動）または13桁", sample: "", placeholder: "例: 490123456789" },
  code128: { label: "Code128", hint: "半角英数字・記号", sample: "", placeholder: "例: ITEM-2026-0042" },
  code39: { label: "Code39", hint: "英大文字・数字・- . $ / + % スペース", sample: "", placeholder: "例: A-1024" },
};
const SIZES = { s: { qr: 4, bar: 2 }, m: { qr: 8, bar: 3 }, l: { qr: 12, bar: 5 } };

const state = {
  format: "qr" as CodeFormat,
  texts: Object.fromEntries(Object.entries(FORMATS).map(([k, v]) => [k, v.sample])) as Record<CodeFormat, string>,
  qrLevel: "M" as QrLevel,
  showText: true,
  size: "m" as keyof typeof SIZES,
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const input = $<HTMLTextAreaElement>("content");
const hint = $("hint");
const preview = $("preview");
const errorBox = $("error");
const dims = $("dims");
const title = $("preview-title");
const pngBtn = $<HTMLButtonElement>("save-png");
const svgBtn = $<HTMLButtonElement>("save-svg");
const qrOpts = $("qr-options");
const barOpts = $("bar-options");
const showText = $<HTMLInputElement>("show-text");
const checkNote = $("check-note");
const status = $("status");
let saved = 0;

function setPressed(group: string, value: string) {
  document.querySelectorAll<HTMLButtonElement>(`[data-group="${group}"]`).forEach((b) => {
    b.setAttribute("aria-pressed", String(b.dataset.value === value));
  });
}

function current() {
  return encodeCode(state.format, state.texts[state.format], { qrLevel: state.qrLevel, showText: state.showText, barHeight: 60 });
}
function scale() {
  return state.format === "qr" ? SIZES[state.size].qr : SIZES[state.size].bar;
}

function render() {
  const info = FORMATS[state.format];
  const text = state.texts[state.format];
  if (input.value !== text) input.value = text;
  input.rows = state.format === "qr" ? 4 : 2;
  input.placeholder = info.placeholder;
  hint.textContent = info.hint + (state.format === "qr" ? ` ・ ${text.length}文字` : "");
  title.textContent = info.label;
  qrOpts.hidden = state.format !== "qr";
  barOpts.hidden = state.format === "qr";
  setPressed("format", state.format);
  setPressed("level", state.qrLevel);
  setPressed("size", state.size);

  const r = current();
  const empty = text.length === 0;
  pngBtn.disabled = svgBtn.disabled = !r.ok;
  input.setAttribute("aria-invalid", String(!r.ok && !empty));
  if (r.ok) {
    const s = scale();
    preview.innerHTML = drawingToSvg(r.drawing, 1)
      .replace("<svg ", `<svg role="img" aria-label="${info.label}のプレビュー" `)
      .replace(/ width="[\d.]+" height="[\d.]+"/, "");
    preview.className = "canvas " + (state.format === "qr" ? "is-qr" : "is-bar");
    errorBox.hidden = true;
    errorBox.className = "";
    dims.textContent = `${Math.round(r.drawing.width * s)} × ${Math.round(r.drawing.height * s)} px`;
    const cleaned = text.replace(/[\s-]/g, "");
    checkNote.hidden = !(state.format === "ean13" && r.drawing.encoded !== cleaned);
    checkNote.textContent = `チェックデジット込み: ${r.drawing.encoded}`;
  } else {
    preview.innerHTML = "";
    preview.className = "canvas is-empty";
    errorBox.hidden = false;
    errorBox.className = empty ? "is-placeholder" : "";
    errorBox.textContent = empty ? "内容を入力すると、ここにコードが表示されます。" : r.error;
    dims.textContent = "";
    checkNote.hidden = true;
  }
}

function download(href: string, name: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  saved++;
  status.textContent = `画像を保存しました（${saved}回目）。`;
}
function fileBase(encoded: string) {
  return `${state.format}-${encoded.replace(/[^\w-]+/g, "_").slice(0, 40) || "code"}`;
}

document.querySelectorAll<HTMLButtonElement>("[data-group]").forEach((b) => {
  b.addEventListener("click", () => {
    const v = b.dataset.value!;
    if (b.dataset.group === "format") state.format = v as CodeFormat;
    if (b.dataset.group === "level") state.qrLevel = v as QrLevel;
    if (b.dataset.group === "size") state.size = v as keyof typeof SIZES;
    render();
  });
});
input.addEventListener("input", () => {
  state.texts[state.format] = input.value;
  render();
});
showText.addEventListener("change", () => {
  state.showText = showText.checked;
  render();
});
pngBtn.addEventListener("click", () => {
  const r = current();
  if (r.ok) download(drawingToPng(r.drawing, scale()), fileBase(r.drawing.encoded) + ".png");
});
svgBtn.addEventListener("click", () => {
  const r = current();
  if (r.ok)
    download(
      `data:image/svg+xml;charset=utf-8,${encodeURIComponent(drawingToSvg(r.drawing, scale()))}`,
      fileBase(r.drawing.encoded) + ".svg",
    );
});
render();
