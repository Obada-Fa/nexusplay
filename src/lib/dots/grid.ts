/** The dots of the globe: rows from north to south, and in every row as many dots as keep the same distance everywhere. */
export const STEP = 1.4;
const count = Math.round(180 / STEP) - 1;
export const rows = Array.from({ length: count }, (_, i) => {
  const lat = 90 - (i + 1) * 180 / (count + 1), n = Math.max(6, Math.round(360 / STEP * Math.cos(lat * Math.PI / 180)));
  return { lat, n, shift: i % 2 ? 0.5 : 0 };
});
