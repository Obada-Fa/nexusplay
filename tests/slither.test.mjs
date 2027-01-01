import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const source = ts.transpileModule(readFileSync(new URL('../src/lib/slither/engine.ts', import.meta.url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ES2020 } }).outputText;
const { SlitherEngine, createSnake, RULES, RESULTS_PAUSE, SHOP, ITEMS, WHEELS, MINE, GUNS, ARSENAL, PELLETS, BEAM, ROCKET, THIN, GROW, girth } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
/** `crowd`: how many snakes the map wants. 0: the players alone, so nothing wild walks into a test. */
function setup(n = 2, crowd = 0) {
  let seed = 17;
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const snakes = new Map(Array.from({ length: n }, (_, i) => [String(i), createSnake({ id: String(i), name: `P${i}`, color: '#66f5c1', joinedAt: 0 })]));
  const game = new SlitherEngine(snakes, random); game.crowd = crowd; game.reset(); game.phase = 'playing';
  return { game, snakes: [...snakes.values()] };
}
function place(s, x, y, angle = 0, length = 26) {
  s.angle = s.targetAngle = angle; s.shield = 0; s.targetLength = length;
  s.segments = Array.from({ length }, (_, i) => ({ x: x - Math.cos(angle) * i * 5, y: y - Math.sin(angle) * i * 5 }));
}
/** A map with nothing lying on it. */
const bare = game => { game.food = []; game.crates = []; game.replenish = () => {}; };
test('one big map for everybody: wild snakes fill it, and the players start together in the middle', () => {
  for (const n of [2, 4, 8]) {
    const { game, snakes } = setup(n, RULES.crowd);
    assert.equal(game.width, 4800); assert.equal(game.height, 3000);
    assert.ok(game.food.length >= RULES.food); assert.equal(game.crates.length, RULES.crates);
    assert.equal(game.bots.length, Math.max(RULES.wild, RULES.crowd - n)); assert.ok(game.bots.every(b => b.bot && !game.snakes.has(b.player.id)));
    for (const s of [...snakes, ...game.bots]) { assert.equal(s.segments.length, 26); assert.ok(s.shield > 0); }
    for (const s of snakes) assert.ok(Math.abs(s.segments[0].x - 2400) <= 1300 && Math.abs(s.segments[0].y - 1500) <= 800, 'near the middle');
    assert.ok(game.crates.filter(c => Math.abs(c.x - 2400) <= 750 && Math.abs(c.y - 1500) <= 475).length >= 5, 'boxes where the round begins');
    assert.deepEqual(game.rankings().map(s => s.player.id).sort(), snakes.map(s => s.player.id).sort(), 'wild snakes are in nobody\'s ranking');
  }
});
test('movement is time based and self crossing is safe', () => {
  const { game, snakes: [s] } = setup(1); place(s, 300, 300); game.food = [];
  for (let i = 0; i < 60; i++) game.step(1 / 60);
  assert.ok(Math.abs(s.segments[0].x - 412) < 0.001); assert.equal(s.isDead, false);
});
test('food grows body and banks points; boost burns length but never points', () => {
  const { game, snakes: [s] } = setup(1); place(s, 300, 300);
  game.food = [{ x: 302, y: 300, value: 5, color: '#fff', phase: 0 }]; game.step(1 / 60);
  assert.equal(s.bank, 25); assert.equal(s.targetLength, 31);
  game.food = []; s.isBoosting = true; const before = s.segments[0].x; game.step(1 / 60);
  assert.ok(s.targetLength < 31); assert.equal(s.bank, 25); assert.ok(s.segments[0].x - before > 3);
});
test('head on collision kills both regardless of insertion order', () => {
  for (const reverse of [false, true]) {
    const { game, snakes: [a, b] } = setup(); place(a, 400, 300); place(b, 416, 300, Math.PI);
    if (reverse) game.snakes = new Map([...game.snakes].reverse());
    game.step(1 / 60); assert.ok(a.isDead && b.isDead); assert.equal(a.kills + b.kills, 0);
  }
});
test('body cutoff awards kill, drops food, and respawn preserves bank', () => {
  const { game, snakes: [a, b] } = setup(); place(a, 400, 300); place(b, 450, 300, -Math.PI / 2);
  // A is hitting the middle of B, whose head is safely far away.
  place(b, 402, 230, -Math.PI / 2); a.bank = 50;
  game.step(1 / 60); assert.ok(a.isDead); assert.equal(b.kills, 1); assert.ok(b.bank >= 100);
  game.respawn(a.player.id); assert.ok(a.isDead);
  game.time += 2; game.respawn(a.player.id); assert.equal(a.isDead, false); assert.equal(a.bank, 50); assert.ok(a.shield > 0);
  // Back near the other player, so one picture holds them both.
  assert.ok(Math.abs(a.segments[0].x - b.segments[0].x) <= 660 && Math.abs(a.segments[0].y - b.segments[0].y) <= 430);
});
test('walls kill, shield protects, and round ends without further movement', () => {
  const { game, snakes: [s] } = setup(1); place(s, game.width - 10, 300); game.step(1 / 60); assert.ok(s.isDead);
  game.time += 2; game.respawn(s.player.id); place(s, game.width - 10, 300); s.shield = 2;
  game.step(1 / 60); assert.equal(s.isDead, false);
  game.remaining = 0.001; game.step(1 / 60); assert.equal(game.phase, 'finished');
  const x = s.segments[0].x; game.step(1 / 60); assert.equal(s.segments[0].x, x);
  game.reset(); assert.equal(game.phase, 'countdown'); assert.equal(s.bank, 0); assert.equal(game.remaining, RULES.duration);
});
test('a box gives one of the five things, to whoever drives over it, and a new box comes', () => {
  const got = new Set();
  for (let seed = 0; seed < 40; seed++) {
    const { game, snakes: [s] } = setup(1); bare(game); place(s, 300, 300); let n = seed; game.random = () => (n = (n * 7 + 3) % 10) / 10;
    game.crates = [{ x: 310, y: 300, born: 0 }]; game.step(1 / 60);
    assert.equal(game.crates.length, 1, 'the old one is gone, a new one is somewhere else'); assert.ok(Math.hypot(game.crates[0].x - 310, game.crates[0].y - 300) > 1);
    const has = s.shots ? 'gun' : s.mines ? 'mines' : s.wheels ? 'wheels' : s.magnet ? 'magnet' : s.shield ? 'shield' : '';
    assert.ok(has, 'something'); got.add(has); assert.equal(s.got, has === 'gun' ? GUNS[s.gun].name : SHOP[has].name); assert.ok(s.gotUntil > game.time);
    assert.equal(has === 'gun' ? s.shots : has === 'mines' ? s.mines : s[has], has === 'gun' ? GUNS[s.gun].gives : SHOP[has].gives);
  }
  assert.deepEqual([...got].sort(), [...ITEMS].sort());
});
test('the shop is paid with the body: the snake shrinks, keeps its points, and cannot sell itself too short', () => {
  const { game, snakes: [s] } = setup(1); bare(game); place(s, 300, 300, 0, 60); s.bank = 70;
  assert.equal(game.spare(s), 60 - RULES.least);
  assert.equal(game.buy('0', 'gun'), true); assert.equal(s.targetLength, 60 - SHOP.gun.price); assert.equal(s.gun, 'blaster'); assert.equal(s.shots, SHOP.gun.gives); assert.equal(s.bank, 70);
  game.step(1 / 60); assert.equal(s.segments.length, 60 - SHOP.gun.price, 'the tail is gone');
  assert.equal(game.buy('0', 'wheels'), true); assert.equal(game.buy('0', 'magnet'), true); assert.equal(game.buy('0', 'mines'), true);
  assert.equal(s.targetLength, 60 - 12 - 10 - 8 - 10); assert.ok(s.wheels > 0 && s.magnet > 0 && s.mines === 3);
  assert.equal(game.buy('0', 'shield'), false, 'too short for 14 more'); assert.equal(s.targetLength, 20);
  assert.equal(game.buy('0', 'magnet'), true); assert.equal(s.targetLength, RULES.least); assert.equal(game.spare(s), 0);
  for (const item of ITEMS) assert.equal(game.buy('0', item), false);
  assert.equal(game.buy('0', 'bomb'), false); assert.equal(game.buy('nobody', 'gun'), false);
  s.isDead = true; s.targetLength = 100; assert.equal(game.buy('0', 'gun'), false, 'not while crashed');
  for (const item of ITEMS) assert.ok(SHOP[item].price <= RULES.initialLength - RULES.least, `${item}: a new snake can afford one thing`);
});
test('a shot makes a snake a little shorter at its end, wherever it hits; only one with nothing left dies of it', () => {
  // The middle of the body, and right through the head: the same small bite.
  for (const y of [400, 300]) {
    const { game, snakes: [a, b] } = setup(); bare(game); const put = () => { place(a, 300, 300); place(b, 500, y, Math.PI / 2, b.segments.length); };
    b.segments = Array.from({ length: 60 }, () => ({ x: 0, y: 0 })); put(); a.shots = 2; assert.equal(game.fire('0'), true); assert.equal(a.shots, 1); assert.equal(game.fire('0'), false, 'not twice in the same moment');
    for (let i = 0; i < 40 && game.bullets.length; i++) { put(); game.step(1 / 60); }
    assert.equal(game.bullets.length, 0); assert.equal(b.isDead, false); assert.equal(b.segments.length, 60 - GUNS.blaster.bite); assert.equal(Math.floor(b.targetLength), b.segments.length);
    assert.ok(game.food.length >= 1 && game.food.every(o => o.y < y - 50 * 5), 'what came off lies at the tail'); assert.ok(b.hurtAt > 0); assert.equal(a.kills, 0); assert.deepEqual(game.feed, [], 'a scratch is no news');
  }
  assert.ok(Object.values(GUNS).every(g => g.bite <= 8)); assert.ok(GUNS.shotgun.bite * PELLETS <= 8, 'a tiny bit, whatever the gun');
  // Shot down to the least, and then once more.
  const { game, snakes: [a, b] } = setup(); bare(game); let hits = 0; const put = () => { place(a, 300, 300); place(b, 500, 340, Math.PI / 2, b.segments.length); };
  for (; !b.isDead && hits < 30; hits++) { put(); a.gun = 'blaster'; a.shots = 1; a.fireAt = 0; game.fire('0'); for (let i = 0; i < 40 && game.bullets.length; i++) { put(); game.step(1 / 60); } assert.ok(b.isDead || b.segments.length >= RULES.least); }
  assert.equal(hits, (26 - RULES.least) / GUNS.blaster.bite + 1); assert.equal(a.kills, 1); assert.equal(a.bank, 100); assert.equal(game.feed[0].text, 'P0 shot P1');
  // A shot is gone after its way, hits nobody behind a shield, and never its owner.
  const far = setup(); bare(far.game); const [c, d] = far.snakes; place(c, 300, 300, 0, 80); place(d, 500, 400, Math.PI / 2, 60); c.shots = 3; d.shield = 9;
  far.game.fire('0'); for (let i = 0; i < 80; i++) { place(c, 300, 300, 0, 80); far.game.step(1 / 60); }
  assert.equal(far.game.bullets.length, 0); assert.equal(d.segments.length, 60); assert.equal(c.segments.length, 80); assert.ok(ARSENAL.every(g => GUNS[g].speed * GUNS[g].life < 600));
  assert.equal(c.shots, 2); c.shots = 0; assert.equal(far.game.fire('0'), false, 'empty');
});
test('on wheels a snake drives over the others unharmed, and who runs into it crashes', () => {
  // A's head is on B's body, then on B's head.
  for (const y of [230, 290]) {
    const { game, snakes: [a, b] } = setup(); bare(game); place(a, 400, 300); place(b, 402, y === 230 ? 400 : 302, Math.PI / 2, 60); a.wheels = 5;
    game.step(1 / 60); assert.ok(!a.isDead, 'the one on wheels lives'); assert.equal(b.isDead, y === 290, 'the other only if it is the head that is under it'); if (b.isDead) assert.equal(a.kills, 1);
  }
  // B's head runs into the body of A, who is on wheels.
  const { game, snakes: [a, b] } = setup(); bare(game); place(a, 500, 300, 0, 60); a.wheels = 5; place(b, 400, 318, -Math.PI / 2); for (let i = 0; i < 6; i++) game.step(1 / 60); assert.ok(b.isDead && !a.isDead); assert.equal(a.kills, 1);
  // Both on wheels: nobody.
  const two = setup(); bare(two.game); const [c, d] = two.snakes; place(c, 400, 300); place(d, 416, 300, Math.PI); c.wheels = d.wheels = 5; two.game.step(1 / 60); assert.ok(!c.isDead && !d.isDead);
  // They run out on top of somebody: safe until the head is down again, and then no longer.
  const end = setup(); bare(end.game); const [e, f] = end.snakes; place(e, 400, 300); place(f, 402, 400, Math.PI / 2, 60); e.wheels = 0.01;
  for (let i = 0; i < 5; i++) { place(e, 400, 300); place(f, 402, 400, Math.PI / 2, 60); end.game.step(1 / 60); } assert.equal(e.wheels, 0); assert.ok(!e.isDead && e.riding);
  place(e, 900, 900); end.game.step(1 / 60); assert.equal(e.riding, false); place(e, 400, 300); place(f, 402, 400, Math.PI / 2, 60); end.game.step(1 / 60); assert.ok(e.isDead);
  // The wall and mines are for everybody.
  const g = setup(1); bare(g.game); const [h] = g.snakes; place(h, g.game.width - 9, 300); h.wheels = 5; g.game.step(1 / 60); assert.ok(h.isDead); assert.equal(h.riding, false);
});
/** Lets the game run for so many steps with everybody held where they are. */
const held = (game, steps, put) => { for (let i = 0; i < steps; i++) { put(); game.step(1 / 60); } };
test('the button held shoots until the gun is empty, at the gun\'s own pace, and then lays no mine by itself', () => {
  for (const gun of ARSENAL) {
    const { game, snakes: [a] } = setup(1); bare(game); a.gun = gun; a.shots = 3; a.mines = 2; const heard = []; game.onSound = n => heard.push(n);
    place(a, 600, 600); game.hold('0', true); assert.equal(a.shots, 2, 'the first at once');
    held(game, Math.floor(GUNS[gun].every * 60) - 2, () => place(a, 600, 600)); assert.equal(a.shots, 2, `${gun}: not sooner`);
    held(game, 4, () => place(a, 600, 600)); assert.equal(a.shots, 1);
    held(game, 120, () => place(a, 600, 600)); assert.equal(a.shots, 0); assert.equal(a.mines, 2); assert.equal(heard.filter(n => n === (gun === 'blaster' ? 'shot' : gun)).length, 3);
    game.hold('0', false); game.hold('0', true); assert.equal(a.mines, 1, 'a new press lays one'); held(game, 60, () => place(a, 600, 600)); assert.equal(a.mines, 1);
    a.shots = 5; game.hold('0', false); held(game, 60, () => place(a, 600, 600)); assert.equal(a.shots, 5, 'let go: silence');
  }
  const { game, snakes: [a] } = setup(1); a.isDead = true; game.hold('0', true); assert.equal(a.trigger, false); game.hold('nobody', true);
});
test('a box may hold any of the four guns; the shop sells the blaster, and never in the place of a better one', () => {
  const { game, snakes: [s] } = setup(1, 0), got = new Set(); bare(game);
  for (let i = 0; i < 400; i++) { place(s, 300, 300, 0, 80); s.shots = 0; game.crates = [{ x: 310, y: 300, born: 0 }]; game.step(1 / 60); if (s.shots) got.add(s.gun); }
  assert.deepEqual([...got].sort(), [...ARSENAL].sort());
  place(s, 300, 300, 0, 80); s.gun = 'laser'; s.shots = 1; assert.ok(game.keeps(s, 'gun')); assert.ok(!game.keeps(s, 'mines'));
  assert.equal(game.buy('0', 'gun'), false); assert.equal(s.targetLength, 80, 'and nothing is paid'); assert.equal(s.gun, 'laser');
  s.shots = 0; assert.equal(game.buy('0', 'gun'), true); assert.equal(s.gun, 'blaster'); assert.equal(s.shots, GUNS.blaster.gives);
  game.buy('0', 'gun'); game.buy('0', 'gun'); assert.equal(s.shots, GUNS.blaster.most, 'the same again: more shots');
});
test('shotgun: a wide blast that is strong up close and nothing from afar', () => {
  for (const [away, hit] of [[90, true], [330, false]]) {
    const { game, snakes: [a, b] } = setup(); bare(game); const put = () => { place(a, 300, 600); place(b, 300 + away, 720, Math.PI / 2, b.segments.length); };
    b.segments.length = 1; b.segments = Array.from({ length: 60 }, () => ({ x: 0, y: 0 })); put(); a.gun = 'shotgun'; a.shots = 1; game.fire('0');
    assert.equal(game.bullets.length, PELLETS); held(game, 40, put); assert.equal(game.bullets.length, 0); assert.equal(b.segments.length < 60, hit, `${away} away`); assert.ok(game.feed.length <= 1, 'one piece of news');
  }
});
test('laser: one shot goes through everybody on its way, and is gone', () => {
  const { game, snakes: [a, b, c, d] } = setup(4); bare(game); a.gun = 'laser'; a.shots = 1;
  place(a, 300, 600); place(b, 500, 700, Math.PI / 2, 60); place(c, 700, 700, Math.PI / 2, 60); place(d, 300 + BEAM + 90, 700, Math.PI / 2, 60);
  game.fire('0'); assert.equal(game.bullets.length, 0); assert.equal(game.beams.length, 1); game.step(1 / 60);
  for (const s of [b, c]) { assert.ok(!s.isDead); assert.equal(s.segments.length, 60 - GUNS.laser.bite); } assert.equal(d.segments.length, 60, 'too far');
  held(game, 30, () => {}); assert.equal(game.beams.length, 0);
  // It ends at the wall, kills who has nothing left, and sets off a mine.
  const g = setup(2); bare(g.game); const [p, q] = g.snakes; p.gun = 'laser'; p.shots = 1; place(p, 4500, 600); place(q, 4650, 600, Math.PI / 2, RULES.least); g.game.mines.push({ x: 4740, y: 600, by: p, armed: 0, until: 99 });
  g.game.fire('0'); g.game.step(1 / 60); assert.ok(q.isDead); assert.equal(p.kills, 1); assert.ok(g.game.beams[0].x2 <= 4800 + 8); assert.equal(g.game.mines.length, 0); assert.equal(g.game.blasts.length, 1); assert.ok(g.game.flares.some(f => f.big));
});
test('rocket: it explodes where it meets something or where its way ends, and never harms whoever shot it', () => {
  const { game, snakes: [a, b] } = setup(); bare(game); a.gun = 'rocket'; a.shots = 2; const put = () => { place(a, 300, 600); place(b, 500, 800, Math.PI / 2, b.segments.length); };
  b.segments = Array.from({ length: 80 }, () => ({ x: 0, y: 0 })); put(); game.fire('0'); let bangs = 0;
  for (let i = 0; i < 90; i++) { put(); game.step(1 / 60); bangs = Math.max(bangs, game.blasts.length); }
  assert.equal(bangs, 1); assert.ok(!b.isDead && !a.isDead); assert.equal(b.segments.length, 80 - GUNS.rocket.bite); assert.ok(ROCKET > 60);
  const far = setup(1); bare(far.game); const [c] = far.snakes; c.gun = 'rocket'; c.shots = 1; place(c, 600, 600, 0, 80); far.game.fire('0'); let went = 0;
  for (let i = 0; i < 130; i++) { place(c, 600, 600, 0, 80); far.game.step(1 / 60); went += far.game.blasts.length ? 1 : 0; } assert.ok(went > 0, 'at the end of its way'); assert.equal(far.game.bullets.length, 0); assert.ok(!c.isDead); assert.equal(c.segments.length, 80);
});
test('a snake grows thicker with its length, and hits, eats and meets the wall as thick as it is', () => {
  assert.equal(girth({ targetLength: 12 }), 1); assert.equal(girth({ targetLength: 26 }), 1); assert.equal(girth({ targetLength: RULES.maxLength }), 1 + GROW);
  const long = 260, thick = THIN * (1 + GROW);
  for (const [apart, dead] of [[THIN + thick + 0.2, false], [THIN + thick - 0.5, true]]) { const { game, snakes: [a, b] } = setup(); bare(game); place(b, 2000, 600, 0, long); place(a, 1700, 600 + apart); game.step(1 / 1000); assert.equal(a.isDead, dead, `${apart} apart`); assert.equal(b.isDead, false); }
  for (const [gap, dead] of [[0.2, false], [-0.2, true]]) { const { game, snakes: [a] } = setup(1); bare(game); place(a, 2000, 1 + thick + gap, 0, long); game.step(1 / 1000); assert.equal(a.isDead, dead, `${gap} from the wall`); }
});
test('turning is smooth: no jump in how fast it turns, no swinging past the way it was told', () => {
  const { game, snakes: [s] } = setup(1); bare(game); place(s, 2000, 1500); s.targetAngle = 2; let was = 0, most = 0;
  for (let i = 0; i < 90; i++) { game.step(1 / 60); assert.ok(Math.abs(s.spin - was) <= 1.8, 'eases in and out'); was = s.spin; most = Math.max(most, s.angle); }
  assert.ok(Math.abs(s.angle - 2) < 0.01, `${s.angle}`); assert.ok(most < 2.03, `${most}`); assert.ok(Math.abs(s.spin) < 0.05);
});
test('wheels are faster and make boosting free; a magnet brings food; a shield from a box lets nothing touch', () => {
  const { game, snakes: [s] } = setup(1); bare(game); place(s, 300, 300, 0, 50); s.wheels = 5; s.isBoosting = true;
  game.step(1 / 60); assert.ok(Math.abs(s.segments[0].x - 300 - WHEELS.boost / 60) < 1e-9); assert.equal(s.targetLength, 50, 'no length burned');
  s.isBoosting = false; game.step(1 / 60); assert.ok(Math.abs(s.segments[0].x - 300 - (WHEELS.boost + WHEELS.speed) / 60) < 1e-9);
  // Without wheels a short snake cannot boost at all; with them it can.
  place(s, 300, 300, 0, 26); s.isBoosting = true; s.wheels = 0; game.step(1 / 60); assert.ok(Math.abs(s.segments[0].x - 300 - RULES.speed / 60) < 1e-9);
  s.wheels = 1; game.step(1 / 60); assert.ok(s.segments[0].x - 300 > (RULES.speed + WHEELS.boost) / 60 - 1e-9);
  for (let i = 0; i < 70; i++) game.step(1 / 60); assert.equal(s.wheels, 0, 'they wear out');
  const m = setup(1); bare(m.game); const [t] = m.snakes; place(t, 300, 300); t.isBoosting = false;
  m.game.food = [{ x: 300, y: 400, value: 1, color: '#fff', phase: 0 }, { x: 300, y: 600, value: 1, color: '#fff', phase: 0 }];
  for (let i = 0; i < 20; i++) { place(t, 300, 300); m.game.step(1 / 60); } assert.equal(m.game.food.length, 2, 'no magnet: it stays');
  t.magnet = 5; for (let i = 0; i < 40; i++) { place(t, 300, 300); m.game.step(1 / 60); }
  assert.equal(m.game.food.length, 1); assert.equal(m.game.food[0].y, 600, 'too far'); assert.equal(t.bank, 5);
  const g = setup(); bare(g.game); const [a, b] = g.snakes; place(a, 400, 300); place(b, 402, 230, -Math.PI / 2); a.shield = SHOP.shield.gives;
  g.game.step(1 / 60); assert.ok(!a.isDead && !b.isDead);
});
test('a mine waits behind the tail for somebody else, and one blast sets off the next', () => {
  const { game, snakes: [a, b] } = setup(); bare(game); place(a, 600, 300, 0, 40); place(b, 300, 600, Math.PI / 2, 40); a.mines = 2;
  assert.equal(game.fire('0'), true); assert.equal(a.mines, 1); assert.equal(game.mines.length, 1);
  const mine = game.mines[0]; assert.ok(Math.abs(mine.x - (600 - 39 * 5)) < 1e-9 && mine.y === 300, 'at the end of the tail');
  // Its owner may drive over it, and so may anybody before it is sharp.
  place(a, mine.x, mine.y, 0, 40); game.step(1 / 60); assert.equal(game.mines.length, 1); assert.ok(!a.isDead);
  place(a, 2000, 2000, 0, 40); place(b, mine.x, mine.y - 10, Math.PI / 2, 40); game.step(1 / 60); assert.equal(game.mines.length, 1, 'not sharp yet');
  place(b, 300, 600, Math.PI / 2, 40); game.time += MINE.arming;
  game.mines.push({ x: mine.x + 40, y: mine.y, by: a, armed: 0, until: game.time + 9 }, { x: mine.x + 500, y: mine.y, by: a, armed: 0, until: game.time + 9 });
  place(b, mine.x, mine.y - 10, Math.PI / 2, 40); game.step(1 / 60);
  assert.ok(b.isDead); assert.equal(a.kills, 1); assert.equal(game.feed[0].text, 'P0 blew up P1');
  assert.equal(game.mines.length, 1, 'the neighbour went off too, the far one did not'); assert.equal(game.blasts.length, 2);
  // A body in the blast loses its tail from there; a mine that nobody found goes by itself.
  const g = setup(); bare(g.game); const [c, d] = g.snakes; place(c, 2000, 2000); place(d, 800, 300, 0, 80);
  g.game.mines.push({ x: 800 - 50 * 5, y: 300 + 30, by: c, armed: 0, until: 0 }); g.game.step(1 / 60);
  assert.ok(!d.isDead); assert.ok(d.segments.length >= 36 && d.segments.length <= 42, `cut at ${d.segments.length}`);
  g.game.mines.push({ x: 100, y: 100, by: c, armed: 0, until: g.game.time + 0.01 }); g.game.step(1 / 60); g.game.step(1 / 60); assert.equal(g.game.mines.length, 0); assert.equal(g.game.blasts.length, 1);
});
test('wild snakes look after themselves: they stay on the map, and what happens among them is no news', () => {
  const { game, snakes } = setup(1, RULES.crowd); const [s] = snakes, heard = []; game.onSound = name => heard.push(name);
  let died = 0; game.onDeath = () => died++;
  for (let i = 0; i < 60 * 60; i++) { place(s, 100, 2900, Math.PI, 26); s.shield = 9; game.step(1 / 60); }
  const edge = game.bots.filter(b => { const h = b.segments[0]; return h.x < 12 || h.y < 12 || h.x > game.width - 12 || h.y > game.height - 12; });
  assert.equal(edge.length, 0); assert.equal(game.bots.length, RULES.crowd - 1); assert.ok(game.bots.filter(b => !b.isDead).length >= RULES.crowd - 3, 'they come back');
  assert.ok(game.bots.some(b => b.targetLength > 40), 'they eat'); assert.ok(game.bots.every(b => b.targetLength <= 140));
  assert.equal(died, 0); assert.deepEqual(game.feed, []); assert.deepEqual(heard.filter(n => n !== 'hurry'), [], 'nobody hears them');
  // A wild snake that a player cuts off is news, and points.
  const g = setup(1, RULES.crowd), [p] = g.snakes, wild = g.game.bots[0]; bare(g.game);
  place(p, 402, 230, -Math.PI / 2); place(wild, 400, 300); wild.think = Infinity; g.game.step(1 / 60);
  assert.ok(wild.isDead); assert.equal(p.kills, 1); assert.equal(p.bank, 100); assert.equal(g.game.feed[0].text, 'P0 cut off a wild snake');
});
test('eight players shoot, buy and boost through a full round with the wild ones: everything stays finite and bounded', () => {
  const { game, snakes } = setup(8, RULES.crowd); assert.equal(game.remaining, 600); game.remaining = 180; // The last three minutes; scripts/slither-soak.mjs plays whole rounds.
  for (let frame = 0; frame < 10810; frame++) {
    for (let i = 0; i < snakes.length; i++) {
      const s = snakes[i]; if (s.isDead) game.respawn(s.player.id); if ((frame + i * 11) % 90 === 0) game.hold(s.player.id, frame % 180 < 90);
      s.targetAngle = frame / 100 + i; s.isBoosting = frame % 180 < 30;
      if ((frame + i * 7) % 45 === 0) game.fire(s.player.id);
      if ((frame + i * 13) % 400 === 0) game.buy(s.player.id, ITEMS[(frame + i) % 5]);
    }
    game.step(1 / 60);
  }
  assert.equal(game.phase, 'finished'); assert.ok(game.food.length <= RULES.food + 1200); assert.ok(game.particles.length <= 400);
  assert.ok(game.mines.length <= MINE.most); assert.ok(game.bullets.length < 100); assert.ok(game.crates.length <= RULES.crates);
  for (const s of game.all()) {
    assert.ok(s.segments.length <= RULES.maxLength && s.segments.length >= 1); assert.ok(s.segments.every(p => Number.isFinite(p.x + p.y)));
    assert.ok(Number.isFinite(s.bank + s.targetLength + s.shots + s.mines + s.wheels + s.magnet + s.shield));
  }
});
test('the results stay for a moment, and only then a rematch starts', () => {
  const p = { id: 'a', name: 'A', color: '#fff' };
  const game = new SlitherEngine(new Map([['a', createSnake(p)]])); game.reset();
  assert.equal(game.rematch(), false);
  game.phase = 'playing'; game.remaining = 0.01; game.step(1 / 60); assert.equal(game.phase, 'finished');
  assert.equal(game.rematch(), false); assert.equal(game.phase, 'finished');
  for (let i = 0; i <= RESULTS_PAUSE * 60; i++) game.step(1 / 60);
  assert.equal(game.rematch(), true); assert.equal(game.phase, 'countdown');
});
