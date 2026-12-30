import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { change, gainOf, parseLevel, START, LOUDEST } from '../src/lib/sound/level.ts';
import { loudestMoment, songLoudness, songTrim, TARGET } from '../src/lib/sound/loudness.ts';
import { Crowd, EFFECTS } from '../src/lib/sound/effects.ts';
import { Deck, RATE } from '../src/lib/rhythm/deck.ts';

// The engines import nothing but types, so each one runs as a single module.
const engine = name => import(`data:text/javascript;base64,${Buffer.from(ts.transpileModule(readFileSync(new URL(`../src/lib/${name}/engine.ts`, import.meta.url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText).toString('base64')}`);
const person = n => ({ id: `p${n}`, name: `P${n}`, color: '#66f5c1', joinedAt: n });
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, expected ${b}`);

test('volume: ten steps of 3 dB, mute keeps the level, turning up always gives sound, nothing odd comes back from storage', () => {
  let l = START; for (let i = 0; i < 20; i++) l = change(l, 'up');
  assert.deepEqual(l, { volume: LOUDEST, muted: false }); assert.equal(gainOf(l), 1);
  near(20 * Math.log10(gainOf(change(l, 'down'))), -3, 1e-9, 'one step');
  const quiet = change(change(l, 'down'), 'mute'); assert.equal(gainOf(quiet), 0); assert.deepEqual(change(quiet, 'down'), quiet);
  assert.deepEqual(change(quiet, 'up'), { volume: 9, muted: false }); assert.deepEqual(change(quiet, 'mute'), { volume: 9, muted: false });
  for (let i = 0; i < 20; i++) l = change(l, 'down'); assert.deepEqual(l, { volume: 1, muted: true });
  assert.deepEqual(parseLevel(JSON.stringify(quiet)), quiet);
  for (const bad of [null, '', '{', 'null', '7', '{"volume":99}', '{"volume":0}', '{"volume":"8"}', '{"volume":2.5}']) assert.deepEqual(parseLevel(bad), START, String(bad));
});

const sine = (vol, seconds, f = 997) => Float32Array.from({ length: RATE * seconds }, (_, i) => vol * Math.sin(2 * Math.PI * f * i / RATE));
test('loudness follows the standard, and every song is brought to one level without clipping', () => {
  near(songLoudness([sine(1, 4)], RATE), -3.01, 0.05, 'full-scale sine, one side'); near(songLoudness([sine(1, 4), sine(1, 4)], RATE), 0, 0.05, 'both sides');
  near(loudestMoment([sine(0.1, 1)], RATE), -23.01, 0.05, 'short');
  const loud = sine(0.9, 6), trim = songTrim([loud], RATE); near(songLoudness([loud.map(x => x * trim)], RATE), TARGET, 0.1, 'a loud song comes down');
  const song = new Float32Array(RATE * 12); song.set(sine(0.5, 6)); near(songLoudness([song], RATE), -9.03, 0.6, 'silence does not count');
  const spiky = sine(0.01, 6); spiky[5000] = 1; assert.ok(songTrim([spiky], RATE) <= 0.95, 'a peak never clips');
  assert.equal(songTrim([new Float32Array(RATE)], RATE), 1); assert.ok(songTrim([sine(0.001, 3)], RATE) <= 2.01, 'near silence is not blown up');
});

test('crowd: a gap between the same sound, room for what matters, never more than fits', () => {
  const c = new Crowd(), small = { gap: 50, most: 2, rank: 0, len: 1 };
  assert.ok(c.allow('a', 0, small)); assert.ok(!c.allow('a', 0.01, small)); assert.ok(c.allow('a', 0.06, small)); assert.ok(!c.allow('a', 0.2, small), 'two at once'); assert.ok(c.allow('a', 1.1, small), 'room again');
  const full = new Crowd(); let small0 = 0, small1 = 0;
  for (let i = 0; i < 30; i++) small0 += full.allow(`x${i}`, 0, small); assert.equal(small0, Crowd.MOST - 3);
  for (let i = 0; i < 30; i++) small1 += full.allow(`y${i}`, 0, { ...small, rank: 1 }); assert.equal(full.size, Crowd.MOST); assert.equal(small1, 3);
  assert.ok(full.allow('win', 0, EFFECTS.win), 'the end of a game is always heard');
});

// Records what the deck asks of the browser.
function fakeAudio() {
  const log = [], gains = [], param = () => { const p = { value: 1, calls: [] }; for (const n of ['setValueAtTime', 'linearRampToValueAtTime', 'setTargetAtTime']) p[n] = (...a) => { p.calls.push([n, ...a]); }; return p; };
  const node = extra => ({ connect(to) { this.to = to; return to; }, disconnect() {}, ...extra });
  globalThis.AudioContext = class { currentTime = 5; state = 'running'; destination = node({ name: 'speakers' }); createGain() { const g = node({ gain: param() }); gains.push(g); return g; } createBufferSource() { return node({ start: (...a) => log.push(a), stop() {} }); } close() { return Promise.resolve(); } };
  return { log, gains };
}
test("ArrowJam: volume changes loudness and nothing else, not even while a song runs", () => {
  const buffer = { duration: 20, sampleRate: RATE, numberOfChannels: 1, getChannelData: () => song }, song = sine(0.5, 20), runs = [];
  for (const volume of [1, 0.25, 0]) {
    const { log, gains } = fakeAudio(), deck = new Deck();
    deck.setVolume(volume); deck.load(buffer, 1000, 15000); deck.run(0, 3000);
    assert.equal(gains[0].gain.value, volume); assert.equal(gains[0].to.name, 'speakers'); assert.equal(gains[1].to, gains[0]);
    const before = deck.at(1234); deck.setVolume(0.7); assert.equal(deck.at(1234), before); assert.equal(log.length, 1, 'the song is not started again');
    assert.equal(gains[0].gain.calls.at(-1)[1], 0.7); runs.push(JSON.stringify([log, before, gains[1].gain.calls])); deck.close();
  }
  delete globalThis.AudioContext;
  assert.equal(new Set(runs).size, 1); assert.ok(runs[0].startsWith('[[[8,1,15]]'), runs[0]);
});

const { SlitherEngine, createSnake } = await engine('slither'), { PongEngine } = await engine('pong'), { DashEngine } = await engine('dash'), { PolarEngine } = await engine('polar');
const listen = game => { const heard = []; game.onSound = (name, o = {}) => { assert.ok(EFFECTS[name], name); assert.ok(Math.abs(o.pan ?? 0) <= 1.3, `${name} ${o.pan}`); heard.push(name); }; return heard; };
const count = (xs, n) => xs.filter(x => x === n).length;
test('SlitherPlay: three ticks and a go, eating, a crash with its winner, the last ten seconds, the end', () => {
  const snakes = new Map([1, 2].map(n => [`p${n}`, createSnake(person(n))])), g = new SlitherEngine(snakes), heard = listen(g);
  g.reset(); for (let i = 0; i < 185; i++) g.step(1 / 60); assert.deepEqual(heard.slice(0, 4), ['tick', 'tick', 'tick', 'go']);
  const [a, b] = [...snakes.values()], lay = (s, x, y, angle) => { s.angle = s.targetAngle = angle; s.shield = 0; s.segments = s.segments.map((_, i) => ({ x: x - Math.cos(angle) * i * 5, y: y - Math.sin(angle) * i * 5 })); };
  g.food = [{ x: 303, y: 300, color: '#fff', value: 1, phase: 0 }, { x: 304, y: 300, color: '#fff', value: 5, phase: 0 }]; lay(a, 300, 300, 0); lay(b, 900, 600, 0); heard.length = 0; g.step(1 / 60); assert.ok(heard.includes('eat') && heard.includes('gold'));
  g.food = []; lay(a, 500, 300, 0); lay(b, 450, 317, -Math.PI / 2); heard.length = 0; for (let i = 0; i < 6 && !b.isDead; i++) g.step(1 / 60); assert.ok(b.isDead); assert.equal(count(heard, 'crash'), 1); assert.equal(count(heard, 'cut'), 1);
  g.remaining = 10.5; heard.length = 0; for (let i = 0; i < 640; i++) { lay(a, 500, 300, 0); g.step(1 / 60); } assert.equal(count(heard, 'hurry'), 10); assert.equal(count(heard, 'win'), 1); assert.equal(heard.at(-1), 'win');
});
test('PongArena: go, hits, walls, a point for every goal and one win', () => {
  const g = new PongEngine(() => 0.9), heard = listen(g); g.addPlayer(person(1)); g.addPlayer(person(2)); g.start(); for (let i = 0; i < 60 * 400 && g.phase !== 'over'; i++) { if (!count(heard, 'hit')) for (const side of [g.left, g.right]) side.paddles[0].y = g.ball.y - 45; g.step(); }
  assert.equal(g.phase, 'over'); assert.equal(count(heard, 'go'), 1); assert.equal(count(heard, 'win'), 1); assert.equal(count(heard, 'point') + 1, g.left.score + g.right.score); assert.equal(count(heard, 'serve'), count(heard, 'point')); assert.ok(count(heard, 'hit'));
});
test('DashZone: three ticks before every round, jumps, one smash per cube, a round and a match', () => {
  const g = new DashEngine(() => 0.5), heard = listen(g); for (const n of [1, 2]) g.addPlayer(person(n)); assert.equal(g.phase, 'countdown');
  while (g.phase === 'countdown') g.step(); assert.deepEqual(heard, ['tick', 'tick', 'tick', 'go']); g.tap('p1'); assert.equal(heard.at(-1), 'jump');
  for (let i = 0; i < 60 * 400 && g.phase !== 'matchover'; i++) { const near = g.obstacles.find(o => o.x > 60 && o.x < 200); if (near) g.tap('p1'); g.step(); }
  assert.equal(g.phase, 'matchover'); assert.equal(count(heard, 'win'), 1); assert.equal(count(heard, 'tick'), 3 * g.round); assert.equal(count(heard, 'round') + count(heard, 'draw'), g.round); assert.ok(count(heard, 'smash') >= g.round);
});
test('PolarBash: ready, countdown, ramming, falling, rounds and a champion', () => {
  let seed = 7; const g = new PolarEngine(() => (seed = seed * 16807 % 2147483647) / 2147483647), heard = listen(g); g.addPlayer(person(1)); g.toggleReady('p1'); assert.equal(heard[0], 'pick');
  let falls = 0; const down = new Set(); for (let i = 0; i < 60 * 900 && g.phase !== 'matchover'; i++) { g.step(1 / 60); if (g.phase !== 'playing' && g.phase !== 'roundover') { down.clear(); continue; } for (const b of g.bears) if (!b.alive && !down.has(b.slot)) { down.add(b.slot); falls++; } }
  assert.equal(g.phase, 'matchover'); assert.equal(count(heard, 'splash'), falls); assert.equal(count(heard, 'tick'), 3 * g.round); assert.equal(count(heard, 'go'), g.round); assert.equal(count(heard, 'round') + count(heard, 'draw'), g.round); assert.equal(count(heard, 'win'), 1); assert.ok(count(heard, 'dash') && count(heard, 'bump'));
});
