// Plays whole rounds of SlitherPlay without a screen, as fast as the computer can, and checks after every second of the
// game that nothing has gone wrong. `node scripts/slither-soak.mjs 100` plays 100 rounds; a second number is the first seed.
// One to eight "people" who steer, boost, shoot, shop, crash, come back, arrive late and leave, among the wild snakes.
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import ts from 'typescript';
const source = ts.transpileModule(readFileSync(new URL('../src/lib/slither/engine.ts', import.meta.url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const { SlitherEngine, createSnake, RULES, ITEMS, MINE, GUNS } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

const rounds = Number(process.argv[2] ?? 100), first = Number(process.argv[3] ?? 1);
const total = { rounds: 0, steps: 0, ms: 0, worst: 0, slow: 0, crashes: 0, cuts: 0, shots: 0, shotgun: 0, laser: 0, rocket: 0, tails: 0, mines: 0, blasts: 0, boxes: 0, bought: 0, refused: 0, wild: 0, joined: 0, left: 0, longest: 0, best: 0 };
const fail = (seed, frame, why) => { throw new Error(`round with seed ${seed}, step ${frame}: ${why}`); };

for (let seed = first; seed < first + rounds; seed++) {
  let r = seed * 2654435761 >>> 0;
  const random = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
  const people = 1 + seed % 8, snakes = new Map(), game = new SlitherEngine(snakes, random), minds = new Map();
  const person = n => { const s = createSnake({ id: `p${n}`, name: `P${n}`, color: '#66f5c1', joinedAt: 0 }); snakes.set(s.player.id, s); minds.set(s, { at: 0 }); return s; };
  for (let n = 0; n < people; n++) person(n);
  let next = people;
  game.onSound = name => { if (name === 'shot') total.shots++; else if (GUNS[name]) total[name]++; else if (name === 'snip') total.tails++; else if (name === 'boom') total.blasts++; else if (name === 'box') total.boxes++; else if (name === 'buy') total.bought++; else if (name === 'drop') total.mines++; else if (name === 'cut') total.cuts++; };
  game.onDeath = () => total.crashes++;
  game.reset();
  let frame = 0, wildDeaths = 0; const dead = new Set();
  while (game.phase !== 'finished') {
    if (frame > (RULES.duration + 10) * 60) fail(seed, frame, 'the round never ends');
    // Somebody arrives late or leaves, as phones do.
    if (game.phase === 'playing' && random() < 0.0004) {
      if (snakes.size < 8 && random() < 0.6) { game.spawn(person(next++)); total.joined++; }
      else if (snakes.size > 1) { const id = [...snakes.keys()][Math.floor(random() * snakes.size)]; minds.delete(snakes.get(id)); snakes.delete(id); total.left++; }
    }
    for (const s of snakes.values()) {
      const mind = minds.get(s), h = s.segments[0];
      if (s.isDead) { if (random() < 0.05) game.respawn(s.player.id); continue; }
      if (game.time >= mind.at) {
        mind.at = game.time + 0.2 + random() * 0.4;
        let want = s.targetAngle + (random() - 0.5) * 2, best = 350 ** 2;
        for (const c of game.crates) { const d = (c.x - h.x) ** 2 + (c.y - h.y) ** 2; if (d < best) { best = d; want = Math.atan2(c.y - h.y, c.x - h.x); } }
        // Some people are careful near the edge, some aren't.
        if (random() < 0.85 && (h.x < 150 || h.y < 150 || h.x > game.width - 150 || h.y > game.height - 150)) want = Math.atan2(game.height / 2 - h.y, game.width / 2 - h.x);
        s.targetAngle = want; s.isBoosting = random() < 0.25;
        if (random() < 0.5) game.fire(s.player.id); else if (random() < 0.5) game.hold(s.player.id, random() < 0.5);
        if (random() < 0.06) { if (!game.buy(s.player.id, ITEMS[Math.floor(random() * ITEMS.length)])) total.refused++; }
      }
    }
    const before = performance.now(); game.step(1 / 60); const took = performance.now() - before;
    total.ms += took; total.steps++; if (took > total.worst) total.worst = took; if (took > 8) total.slow++;
    for (const b of game.bots) { if (b.isDead && !dead.has(b)) { dead.add(b); wildDeaths++; } else if (!b.isDead) dead.delete(b); }
    if (frame++ % 60) continue;
    // Once a second of the game: is everything still what it may be?
    if (game.food.length > RULES.food + 1200 || game.particles.length > 400 || game.mines.length > MINE.most || game.bullets.length > 200 || game.beams.length > 60 || game.flares.length > 60 || game.crates.length > RULES.crates) fail(seed, frame, 'too many things on the map');
    if (game.bots.length > RULES.crowd || (game.phase === 'playing' && game.bots.length < RULES.wild)) fail(seed, frame, `${game.bots.length} wild snakes`);
    for (const s of game.all()) {
      if (!s.segments.length || s.segments.length > RULES.maxLength) fail(seed, frame, `a snake of ${s.segments.length} pieces`);
      for (const p of s.segments) if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) fail(seed, frame, 'a piece is nowhere');
      for (const v of [s.bank, s.kills, s.targetLength, s.shots, s.mines, s.wheels, s.magnet, s.shield, s.angle, s.spin]) if (!Number.isFinite(v)) fail(seed, frame, 'a number is not a number');
      if (s.shots < 0 || s.mines < 0 || s.shots > GUNS[s.gun].most || s.mines > 6 || s.wheels > 16 || s.magnet > 20) fail(seed, frame, 'carries more than it can');
      if (s.isDead && s.riding) fail(seed, frame, 'rides while crashed');
      const h = s.segments[0];
      if (!s.isDead && game.phase === 'playing' && (h.x < 0 || h.y < 0 || h.x > game.width || h.y > game.height)) fail(seed, frame, 'alive outside the map');
      if (!s.isDead && s.targetLength < 1) fail(seed, frame, 'alive without a body');
      if (s.segments.length > total.longest) total.longest = s.segments.length;
    }
    for (const b of game.bullets) if (!Number.isFinite(b.x + b.y)) fail(seed, frame, 'a shot is nowhere');
  }
  if (Math.abs(game.time - RULES.duration - 3) > 0.1) fail(seed, frame, `the round took ${game.time} seconds`);
  const ranking = game.rankings();
  if (ranking.length !== snakes.size || ranking.some(s => s.bot)) fail(seed, frame, 'the ranking is not the players');
  for (let i = 1; i < ranking.length; i++) if (ranking[i].bank > ranking[i - 1].bank) fail(seed, frame, 'the ranking is not in order');
  total.best = Math.max(total.best, ranking[0].bank); total.wild += wildDeaths; total.rounds++;
  // The results must hold, and the next round must start clean.
  for (let i = 0; i < 400; i++) game.step(1 / 60);
  if (!game.rematch() || game.phase !== 'countdown' || game.bullets.length || game.beams.length || game.mines.length || ranking.some(s => s.bank || s.kills)) fail(seed, frame, 'the rematch did not start clean');
}
const per = total.ms / total.steps;
console.log(JSON.stringify({ ...total, ms: Math.round(total.ms), msPerStep: +per.toFixed(3), worst: +total.worst.toFixed(1) }));
