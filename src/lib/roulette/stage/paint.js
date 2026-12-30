// All pictures are drawn here at the start; nothing is downloaded.
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace } from "three";
import { ORDER, colorOf } from "./spin.js";

const FONT = `"Arial Black", "Helvetica Neue", "Liberation Sans", Arial, sans-serif`;
export function random(seed) { return () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function canvas(w, h, draw, { color = true, repeat = false, sharp = 8 } = {}) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"); draw(g, w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = color ? SRGBColorSpace : NoColorSpace; t.anisotropy = sharp;
  t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}
const CLOTH = { red: ["#c3142a", "#8d0b1c"], black: ["#1a1a22", "#0a0a0f"], green: ["#0c9a55", "#05633a"] };

/** Numbers around the wheel. Upper part: the number ring; lower part: the plain colours of the pockets. */
export const ringPicture = () => canvas(4096, 256, (g, w) => {
  const cell = w / 37;
  g.textAlign = "center"; g.textBaseline = "middle";
  for (let k = -1; k <= 37; k++) {
    const n = ORDER[(k + 37) % 37], x = k * cell - cell / 2, [a, b] = CLOTH[colorOf(n)];
    const f = g.createLinearGradient(0, 0, 0, 168); f.addColorStop(0, a); f.addColorStop(1, b);
    g.fillStyle = f; g.fillRect(x, 0, cell + 1, 168);
    const p = g.createLinearGradient(0, 168, 0, 256); p.addColorStop(0, a); p.addColorStop(1, b);
    g.fillStyle = p; g.fillRect(x, 168, cell + 1, 88);
    g.fillStyle = "#e9c46a"; g.fillRect(x - 2, 0, 4, 168);
    g.fillStyle = "#fff"; g.font = `900 92px ${FONT}`;
    g.save(); g.translate(x + cell / 2, 84); g.scale(n > 9 ? .74 : .92, 1.12); g.fillText(n, 0, 4); g.restore();
  }
});

/** Polished wood; the grain runs along u. */
export const woodPicture = (dark, light, seed, { panels = 0 } = {}) => canvas(1024, 512, (g, w, h) => {
  const r = random(seed);
  g.fillStyle = dark; g.fillRect(0, 0, w, h);
  g.globalAlpha = .10; g.strokeStyle = light;
  for (let i = 0; i < 420; i++) {
    const y = r() * h, a = 4 + r() * 10, k = 1 + Math.floor(r() * 3), s = r() * 7; g.lineWidth = .6 + r() * 3; g.beginPath();
    for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x / w * Math.PI * 2 * k + s) * a);
    g.stroke();
  }
  g.globalAlpha = .16; g.strokeStyle = "#000";
  for (let i = 0; i < 200; i++) { const y = r() * h; g.lineWidth = .5 + r() * 1.6; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.globalAlpha = 1;
  if (panels) for (let i = 0; i < panels; i++) {
    const x = i * w / panels, f = g.createLinearGradient(x, 0, x + w / panels, 0);
    f.addColorStop(0, i % 2 ? "#0006" : "#ffffff14"); f.addColorStop(1, i % 2 ? "#0009" : "#fff0"); g.fillStyle = f; g.fillRect(x, 0, w / panels, h);
    g.fillStyle = "#f3cf7a"; g.fillRect(x - 1.5, 0, 3, h);
  }
}, { repeat: true });

/** Fine cloth fibres, repeated. */
export const clothPicture = () => canvas(256, 256, (g, w, h) => {
  const r = random(5), d = g.createImageData(w, h);
  for (let i = 0; i < w * h; i++) { const v = 205 + r() * 50; d.data.set([v, v, v, 255], i * 4); }
  g.putImageData(d, 0, 0);
}, { repeat: true });

/** The betting table: 0, 36 numbers, dozens and the simple bets. Transparent between the lines. Sizes in cells: 14 by 5. */
export const layoutPicture = () => canvas(2240, 800, g => {
  const c = 160, gold = "#f0cd7c";
  g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 5; g.strokeStyle = gold;
  const cell = (x, y, w, h, text, fill, size) => {
    if (fill) { g.fillStyle = fill; g.fillRect(x * c, y * c, w * c, h * c); }
    g.strokeRect(x * c + 2.5, y * c + 2.5, w * c - 5, h * c - 5);
    g.fillStyle = "#fff"; g.font = `900 ${size}px ${FONT}`; g.fillText(text, (x + w / 2) * c, (y + h / 2) * c + 4);
  };
  cell(0, 0, 1, 3, "0", "#0a8a4b", 96);
  for (let n = 1; n <= 36; n++) cell(1 + Math.floor((n - 1) / 3), 2 - (n - 1) % 3, 1, 1, n, CLOTH[colorOf(n)][0], 72);
  ["1 – 12", "13 – 24", "25 – 36"].forEach((t, i) => cell(1 + i * 4, 3, 4, 1, t, "#ffffff10", 66));
  cell(1, 4, 3, 1, "LOW 1–18", "#ffffff10", 50); cell(4, 4, 3, 1, "RED", CLOTH.red[0], 66); cell(7, 4, 3, 1, "BLACK", CLOTH.black[0], 66); cell(10, 4, 3, 1, "HIGH 19–36", "#ffffff10", 50);
}, { color: true });

/** Chip: red = how much of the player's colour, green = brightness. Left half the top, right half the edge. */
export const chipPicture = () => canvas(512, 256, g => {
  const ink = (tint, light) => `rgb(${Math.round(tint * 255)},${Math.round(light * 255)},0)`;
  g.fillStyle = ink(1, .9); g.fillRect(0, 0, 512, 256);
  g.save(); g.translate(128, 128);
  for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.fillStyle = ink(0, .97); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 128, -.27, .27); g.fill(); }
  g.fillStyle = ink(1, .62); g.beginPath(); g.arc(0, 0, 92, 0, 7); g.fill();
  g.fillStyle = ink(0, .95); g.beginPath(); g.arc(0, 0, 84, 0, 7); g.fill();
  g.fillStyle = ink(1, .85); g.beginPath(); g.arc(0, 0, 76, 0, 7); g.fill();
  g.fillStyle = ink(0, 1); g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? 22 : 50; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
  g.fill(); g.restore();
  for (let i = 0; i < 6; i++) { g.fillStyle = ink(0, .97); const x = 256 + (i + .5) * 256 / 6; g.fillRect(x - 11, 0, 22, 256); }
  g.fillStyle = ink(1, .55); g.fillRect(256, 0, 256, 26); g.fillRect(256, 230, 256, 26);
}, { color: false, sharp: 4 });
