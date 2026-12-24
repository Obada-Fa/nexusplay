type Biquad = [b0: number, b1: number, b2: number, a1: number, a2: number];
/** The two filters of ITU-R BS.1770 ("K-weighting"), for any sample rate. */
function kWeighting(rate: number): Biquad[] {
  let K = Math.tan(Math.PI * 1681.974450955533 / rate), Q = 0.7071752369554196, a0 = 1 + K / Q + K * K;
  const Vh = 10 ** (3.999843853973347 / 20), Vb = Vh ** 0.4996667741545416;
  const shelf: Biquad = [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0];
  K = Math.tan(Math.PI * 38.13547087602444 / rate); Q = 0.5003270373238773; a0 = 1 + K / Q + K * K;
  return [shelf, [1, -2, 1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]];
}
const lufs = (power: number) => power > 0 ? -0.691 + 10 * Math.log10(power) : -Infinity;
const WARM = 0.1;

/** Loudness in LUFS of 0.4 s blocks, one every `every` seconds. Reads only those blocks, so a whole song takes milliseconds. */
function blocks(channels: Float32Array[], rate: number, every: number): number[] {
  const size = Math.round(rate * 0.4), warm = Math.round(rate * WARM), filters = kWeighting(rate), out: number[] = [], n = channels[0]?.length ?? 0;
  for (let from = 0; from === 0 || from + size <= n; from += Math.max(1, Math.round(rate * every))) {
    let power = 0;
    for (const data of channels) {
      let sum = 0;
      const z = [0, 0, 0, 0];
      for (let i = Math.max(0, from - warm), end = Math.min(n, from + size); i < end; i++) {
        let x = data[i];
        for (let f = 0; f < 2; f++) { const [b0, b1, b2, a1, a2] = filters[f], y = b0 * x + z[f * 2]; z[f * 2] = b1 * x - a1 * y + z[f * 2 + 1]; z[f * 2 + 1] = b2 * x - a2 * y; x = y; }
        if (i >= from) sum += x * x;
      }
      power += sum / size;
    }
    out.push(power);
  }
  return out;
}
/** The loudest 0.4 s: how loud a short effect feels. */
export const loudestMoment = (channels: Float32Array[], rate: number) => lufs(Math.max(...blocks(channels, rate, 0.02)));
/** Loudness of a whole song, silence and quiet parts left out as the standard does. */
export function songLoudness(channels: Float32Array[], rate: number, every = 1.6) {
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  const loud = blocks(channels, rate, every).filter(p => lufs(p) > -70), gate = lufs(mean(loud)) - 10;
  return lufs(mean(loud.filter(p => lufs(p) > gate)));
}

/** Where songs and big moments sit at full volume: the level of ArrowJam's own songs, which touch full scale and can't go up. */
export const TARGET = -19;
/** Factor that brings a song to TARGET, without clipping and without blowing up near-silence. */
export function songTrim(channels: Float32Array[], rate: number) {
  const loud = songLoudness(channels, rate);
  if (!Number.isFinite(loud)) return 1;
  let peak = 0;
  for (const data of channels) for (let i = 0; i < data.length; i++) { const x = Math.abs(data[i]); if (x > peak) peak = x; }
  return Math.min(10 ** (Math.max(-15, Math.min(6, TARGET - loud)) / 20), 0.95 / Math.max(peak, 0.01));
}
