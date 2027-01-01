// The games in the console's look: which ones they are, their colours, and texts and shapes that have to fit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
import { GAMES } from '../src/lib/games.ts';
import { GROUNDS, groundOf, HOT, INK, OFF, PAPER, TAB } from '../src/look/grounds.ts';
import { fitted } from '../src/look/canvas.ts';
import { DASH, DashEngine, touches } from '../src/lib/dash/engine.ts';
import { courseWidth, headline, lanes, SCALE } from '../src/lib/dash/render.ts';
import { PONG, PongEngine } from '../src/lib/pong/engine.ts';
import { boxCourt, countdown, courtWidth, paddleBox, scoreRoom, verdict, wideCourt } from '../src/lib/pong/render.ts';
import { phoneStatus } from '../src/lib/pong/phone.ts';
import { isLook, LOOKS, nextLook, savedLook, saveLook, STANDARD } from '../src/lib/pong/look.ts';
import { heads, WORDS } from '../src/lib/rhythm/render.ts';
import { Show } from '../src/lib/rhythm/show.ts';
import { aboutSong, keeping, mostPerName, tabTitle } from '../src/lib/rhythm/words.ts';

import { calm, edgeOf, free, near, opensTurn, plain, stack, STRIP } from '../src/lib/worms/look.ts';
import { PICTURES } from '../src/lib/worms/pictures.ts';
import { distances } from '../src/lib/worms/land.ts';
import { THEMES } from '../src/lib/worms/terrain.ts';
import { WEAPONS } from '../src/lib/worms/weapons.ts';
import { CHAMPION, COUNT as COUNT_ICE, floe, HALF_ICE, ICE, news, PITCH, roomFor, seat, SEATS, SIDE, swimmers, THICK, THIN } from '../src/lib/polar/look.ts';
import { aim, BODY, below, chips, far, field, follow, INSET, LINE, named, NEAR, ROOM } from '../src/lib/slither/look.ts';
import { GROUND, mix, skin, TAME, TAMED } from '../src/lib/slither/textures.ts';
// The engine has a constructor that node can't read as it is.
const { SlitherEngine, createSnake, THIN: HITS, girth } = await import(`data:text/javascript;base64,${Buffer.from(ts.transpileModule(readFileSync(new URL('../src/lib/slither/engine.ts', import.meta.url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText).toString('base64')}`);

const polar = await import(`data:text/javascript;base64,${Buffer.from(ts.transpileModule(readFileSync(new URL('../src/lib/polar/engine.ts', import.meta.url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText).toString('base64')}`);

const light = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** A font in which every letter is half as wide as it is high. */
const width = (text, size) => [...text].length * size / 2;

test('six games have a ground of their own; Ghost House, Dot World and the rest keep the bar and their look', () => {
  assert.deepEqual(Object.keys(GROUNDS).sort(), ['dash', 'polarbash', 'pong', 'rhythm', 'snake', 'worms']);
  for (const id of Object.keys(GROUNDS)) assert.ok(GAMES.some(g => g.id === id), id);
  for (const id of ['ghost', 'dots', 'tower', 'blocks', null, undefined]) assert.equal(groundOf(id), undefined, String(id));
  assert.equal(GROUNDS.pong, GROUNDS.dash, 'PongArena and DashZone share the yellow'); assert.notEqual(GROUNDS.rhythm, GROUNDS.dash);
});
test('dark text is readable on every ground and every player colour, and the canvas has the colours of look.css', () => {
  const css = readFileSync(new URL('../src/look/look.css', import.meta.url), 'utf8'), server = readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  for (const [name, color] of Object.entries({ tab: TAB, hot: HOT, off: OFF, paper: PAPER, ink: INK })) assert.match(css, new RegExp(`--np-${name}: ${color};`));
  const players = [...server.match(/PLAYER_COLORS = \[([^\]]+)\]/)[1].matchAll(/#[0-9A-F]{6}/gi)].map(m => m[0]); assert.equal(players.length, 8);
  for (const color of [...Object.values(GROUNDS), ICE, SIDE, THIN, COUNT_ICE, ...THEMES.flatMap(t => [t.sky, '#' + t.soilA.map(n => n.toString(16).padStart(2, '0')).join('')]), ...players, PAPER, OFF]) assert.ok(contrast(INK, color) >= 4.5, `${color} ${contrast(INK, color).toFixed(1)}`);
});
test('a name gets smaller down to 48, then it is cut off; whole letters only', () => {
  assert.deepEqual(fitted('Mia', 200, 64, width), { text: 'Mia', size: 64 });
  assert.deepEqual(fitted('Charlotte', 252, 64, width), { text: 'Charlotte', size: 56 });
  const cut = fitted('Maximilian-Alex', 240, 64, width); assert.equal(cut.size, 48); assert.match(cut.text, /^Maximilia…$/); assert.ok(width(cut.text, cut.size) <= 240);
  assert.equal(fitted('👩‍👩‍👧👩‍👩‍👧👩‍👩‍👧', 30, 48, () => 99).text, '👩‍👩‍👧…');
});

test('ArrowJam: names beside the scores if every one fits, or else all of them above, so that no score ever covers a name', () => {
  const four = heads(['Mia', 'Tobi', 'Juno', 'Pip'], 480, width); assert.equal(four.nameY, four.scoreY);
  const long = heads(['Mia', 'Charlotte Sophie'], 480, width); assert.ok(long.scoreY - long.nameY >= 64); assert.ok(long.top > four.top); assert.equal(long.name, 412);
  assert.ok(four.name + width('100,000', 64) <= 412, 'room for the highest score there is');
  assert.equal(Object.keys(WORDS).length, 5);
});

test('ArrowJam, song list: a title fits the tab at 48 or more, whatever people call their songs', () => {
  const one = text => width(text, 1), of = title => tabTitle(title, 680, 220, 110, one);
  assert.deepEqual(of('Neon Steps'), ['Neon Steps']); assert.equal(of('A Title in Two Lines, Not Three').length, 2);
  for (const title of ['The Quite Extraordinary Long Title of a Song Somebody Added From Their Own Phone', 'x'.repeat(80), '\u{1F469}\u200d\u{1F467}'.repeat(80), 'a b '.repeat(40)]) {
    const lines = of(title); assert.equal(lines.length, 3); for (const line of lines) assert.ok(line && one(line) * 48 <= 680, line); assert.equal(lines[2].endsWith('…'), lines.join('').replaceAll(' ', '') !== title.replaceAll(' ', ''), title); assert.doesNotMatch(lines.join(''), /\u200d…/);
  }
  assert.deepEqual(of('The Quite Extraordinary Long Title of a Song Somebody Added From Their Own Phone').slice(0, 2), ['The Quite Extraordinary Long', 'Title of a Song Somebody']);
});
test('ArrowJam, song list: the line about a song is taken apart, whatever state it is in', () => {
  assert.deepEqual(aboutSong('Night drive · 120 beats a minute · 1:20'), { time: '1:20', lines: ['Night drive', '120 beats a minute'] });
  assert.deepEqual(aboutSong('96 beats a minute · 14:05 · weak beat, arrows may be off'), { time: '14:05', lines: ['96 beats a minute', 'Weak beat, arrows may be off'] });
  assert.deepEqual(aboutSong('Making the arrows… 40%'), { time: '', lines: ['Making the arrows… 40%'] }); assert.deepEqual(aboutSong(''), { time: '', lines: [] });
});
test('ArrowJam: names on one line share the room, and a short one is never cut', () => {
  assert.equal(mostPerName([100, 100], 300), Infinity); assert.equal(mostPerName([], 300), Infinity);
  const most = mostPerName([400, 40, 380, 390], 1000); assert.ok(most >= 40); assert.equal(most, 320); assert.ok([400, 40, 380, 390].reduce((n, w) => n + Math.min(w, most), 0) <= 1000);
});
test('ArrowJam, song list: one mouse click plays any song, also while the side list is open; a key only moves, and a song that is off stays silent', () => {
  const show = new Show(), played = []; show.wake = async () => {}; show.play = song => { played.push(song.title); }; const titles = show.items().map(i => i.label); assert.ok(titles.length > 2);
  show.click(0, 2); assert.deepEqual(played, [titles[2]]); assert.equal(show.row, 2);
  show.key('up', false); assert.equal(show.row, 1); assert.equal(played.length, 1);
  show.key('right', false); assert.equal(show.col, 1); show.click(0, 0); assert.deepEqual(played, [titles[2], titles[0]]); assert.equal(show.col, 0);
  show.library.songs[1].state = 'bad'; show.click(0, 1); assert.equal(show.row, 1); assert.equal(played.length, 2); show.library.songs[1].state = 'ready';
});
test("ArrowJam says what happens to people's own songs, and warns before some are lost", () => {
  const mine = { count: 3, space: '25 MB', loose: 0, why: 'The disk is full. Remove some songs', promised: true };
  assert.equal(keeping({ ...mine, count: 0 }), ''); assert.equal(keeping(mine), 'Your music: 3 songs, 25 MB in this browser.'); assert.equal(keeping(mine, true), '');
  assert.match(keeping({ ...mine, promised: false }), /Keep your own copies/);
  assert.equal(keeping({ ...mine, loose: 2 }), 'Your music: 3 songs. 2 of them will be gone when this page closes. The disk is full. Remove some songs.'); assert.equal(keeping({ ...mine, loose: 2 }, true), '2 songs will be gone when this page closes');
  assert.match(keeping({ ...mine, loose: 3 }), /All of them will/); assert.match(keeping({ ...mine, count: 1, loose: 1, why: 'Is it a private window?' }), /1 song\. It will be gone .* window\?$/);
});

test('DashZone: for two to eight players the lanes fit, no cube covers another, and everybody sees at least as far ahead as before', () => {
  assert.equal(Math.round(courseWidth(1920, 1080)), 1185); assert.equal(Math.round(courseWidth(1280, 720)), 1185); assert.ok(courseWidth(1024, 768) >= 1185);
  for (let n = 2; n <= 8; n++) {
    const L = lanes(n); assert.ok(L.top >= 240 && L.bottom <= 1080, `${n} lanes`); assert.ok(L.tall >= 90, 'a name of 48 and the won rounds'); assert.ok(L.name >= 300);
    for (let i = 1; i < n; i++) assert.ok(L.cube(i) - L.cube(i - 1) >= DASH.cube, `${n} players: cubes ${i} and ${i - 1}`);
    // Before: the lanes began at 128 + 80 and every one was `dx` further right, on a course of 1170 units at 1920 x 1080.
    const dx = Math.max(34, Math.min(56, 200 / (n - 1))), before = 1170 - (208 + (n - 0.5) * dx);
    assert.ok(courseWidth(1920, 1080) - L.cube(n - 1) >= before, `${n} players: ${Math.round(courseWidth(1920, 1080) - L.cube(n - 1))} ahead, before ${Math.round(before)}`);
  }
});
test('DashZone: an obstacle comes in from beyond the right edge of every lane', () => {
  for (let n = 2; n <= 8; n++) assert.ok(lanes(n).cube(0) >= DASH.cubeX);
  assert.ok(touches({ x: DASH.cubeX, width: 20, height: 30, type: 'block' }, 0)); assert.equal(Math.round(SCALE * 600), 972);
});
test('DashZone says who won, who tied and whom it waits for', () => {
  const g = new DashEngine(() => 0.5); for (const id of ['a', 'b', 'c']) g.addPlayer({ id, name: id.toUpperCase(), color: '#fff' });
  assert.equal(headline(g), 'Round 1'); g.setAway('b', true); g.setAway('c', true); assert.equal(headline(g), 'Waiting for B, C'); g.setAway('b', false); g.setAway('c', false); g.step();
  g.endRound([g.cubes[0]]); assert.equal(headline(g), 'A wins the round!'); g.endRound([g.cubes[0], g.cubes[1]]); assert.equal(headline(g), 'A & B tie!'); g.endRound([...g.cubes]); assert.equal(headline(g), 'All down together!');
});

const pong = n => { const g = new PongEngine(() => 0.6); for (let i = 0; i < n; i++) g.addPlayer({ id: 'p' + i, name: 'P' + i, color: '#fff' }); g.start(); return g; };
const SCREENS = [[1920, 1080], [1280, 720], [3840, 2160], [1024, 768], [2560, 1080]];
test('PongArena: the court is as wide for the engine as it was under the bar, and fits on every screen', () => {
  // Before: the canvas lay 16 px inside what a bar of 79 px left of a screen of 1920 x 1080.
  assert.equal(Math.round(courtWidth(1920, 1080)), Math.round((1920 - 32) / (1080 - 79 - 32) * 600));
  assert.equal(courtWidth(1280, 720), courtWidth(1920, 1080)); assert.equal(courtWidth(3840, 2160), courtWidth(1920, 1080));
  for (const [W, H] of SCREENS) {
    const k = Math.min(W / 1920, H / 1080), w = W / k, h = H / k, width = courtWidth(W, H), c = boxCourt(w, h, width);
    assert.ok(Math.abs(c.w / c.h - width / PONG.height) < 1e-9, 'the same scale both ways'); assert.ok(c.x >= 14 && c.x + c.w <= w - 14 && c.y >= 170 && c.y + c.h <= h - 14, `${W} x ${H}`);
  }
});
test('PongArena: a paddle is drawn from exactly where it hits, and is only thicker towards the edge', () => {
  for (const n of [1, 2, 3, 4]) {
    const g = pong(n); g.resize(1169);
    for (const side of ['left', 'right']) g[side].paddles.forEach((p, i) => {
      const b = paddleBox(g, side, i, 1.4, 48), len = g.zone(side, i)[2] * 1.4, front = side === 'left' ? b.x + b.w : b.x;
      assert.equal(b.y, p.y * 1.4); assert.equal(b.h, len); assert.ok(b.x > 0 && b.x + b.w < 1169 * 1.4, 'inside the court');
      // The engine puts a returned ball right in front of the paddle: the drawn ball touches the drawn paddle there.
      g.phase = 'playing'; Object.assign(g.ball, { x: side === 'left' ? 60 : 1169 - 60, y: p.y + 5, vx: side === 'left' ? -9 : 9, vy: 0 }); g.step();
      assert.ok(Math.abs(Math.abs(g.ball.x * 1.4 - front) - PONG.ball * 1.4) < 1e-6, `${n} players, ${side}`);
    });
  }
});
test('PongArena: the count before the first serve only, and the words after a game', () => {
  const g = pong(2); assert.equal(countdown(g), 2); g.point('left'); assert.equal(g.phase, 'serve'); assert.equal(countdown(g), 0);
  while (g.phase !== 'over') g.point('left'); assert.deepEqual(verdict(g), ['P0 wins!', 'Tap Rematch on your phone']);
  const team = pong(7); while (team.phase !== 'over') team.point('right'); const [title, hint] = verdict(team); assert.match(title, /^P\d & P\d win!$/); assert.equal(hint, 'Next in 7: P4 & P5');
});
test('PongArena: what left the TV is on the phone: how far the game goes, the queue, and who plays alone next', () => {
  const g = pong(7), on = g.left.paddles[0].id; assert.deepEqual(phoneStatus(g, 'p6').line, ['P4', 'P5', 'P6']); assert.equal(phoneStatus(g, 'p6').queue, 3); assert.equal(phoneStatus(g, on).target, 3); assert.equal(phoneStatus(g, on).turns, false);
  assert.equal(phoneStatus(pong(3), 'p0').turns, true); assert.equal(phoneStatus(pong(4), 'p0').turns, false); assert.equal(phoneStatus(pong(2), 'p0').target, 5);
});
test('PongArena, giant letters: the same court for the engine, clear of the room code, with room for the scores beside the longest names', () => {
  for (const [W, H] of SCREENS) {
    const k = Math.min(W / 1920, H / 1080), w = W / k, h = H / k, width = courtWidth(W, H), c = wideCourt(w, h, width);
    assert.ok(Math.abs(c.w / c.h - width / PONG.height) < 1e-9); assert.ok(c.x >= 0 && c.x + c.w <= w + 1e-6 && c.y >= 94 - 1e-6 && c.y + c.h <= h - 10 + 1e-6, `${W} x ${H}`);
    assert.ok(scoreRoom(c, 0) > 700); assert.ok(scoreRoom(c, 470) > 200, `${W} x ${H}: ${Math.round(scoreRoom(c, 470))}`);
  }
  assert.deepEqual(['box', 'letters', 'original'].map(nextLook), ['letters', 'original', 'box'], 'round and round'); assert.equal(savedLook(), STANDARD, 'unless this screen remembers something else'); assert.equal(STANDARD, 'original');
  const kept = new Map(); globalThis.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  try { saveLook('letters'); assert.equal(savedLook(), 'letters'); saveLook('neon'); assert.equal(savedLook(), STANDARD); } finally { delete globalThis.localStorage; }
  const server = readFileSync(new URL('../server.js', import.meta.url), 'utf8'); assert.deepEqual(JSON.parse(server.match(/\["original",[^\]]*\]/)[0]), Object.keys(LOOKS)); assert.ok(isLook('letters') && !isLook('toString'));
});
const slither = n => { const g = new SlitherEngine(new Map(Array.from({ length: n }, (_, i) => ['p' + i, createSnake({ id: 'p' + i, name: 'P' + i, color: '#fff', joinedAt: 0 })])), () => 0.5); g.reset(); g.phase = 'playing'; g.food = []; return g; };
const lay = (s, x, y, angle) => { s.angle = s.targetAngle = angle; s.shield = 0; s.segments = Array.from({ length: 26 }, (_, i) => ({ x: x - Math.cos(angle) * i * 5, y: y - Math.sin(angle) * i * 5 })); };
test('SlitherPlay: snakes and the edge are drawn exactly where they hit', () => {
  assert.equal(BODY, HITS, 'drawn as thick as it hits, and both grow by girth()'); assert.equal(girth({ targetLength: 26 }), 1);
  // A drives along beside B: the drawn bodies touch at 2 * BODY.
  for (const [apart, dead] of [[2 * BODY + 0.1, false], [2 * BODY - 0.5, true]]) {
    const g = slither(2), [a, b] = [...g.snakes.values()]; lay(b, 500, 300, 0); lay(a, 420, 300 + apart, 0); g.step(1 / 1000); assert.equal(a.isDead, dead, `${apart} apart`);
  }
  // The map begins INSET inside the engine's edge: the head dies when its outline comes to it.
  for (const [gap, dead] of [[0.2, false], [-0.2, true]]) { const g = slither(1), [a] = [...g.snakes.values()]; lay(a, 300, INSET + BODY + gap, 0); g.step(1 / 1000); assert.equal(a.isDead, dead, `${gap} from the edge`); }
});
test('SlitherPlay: the game is black, words on it can be read, and each of the eight players is a different kind of snake in their own colour', () => {
  assert.equal(GROUND, '#000000'); assert.ok(contrast(PAPER, GROUND) >= 15);
  const players = [...readFileSync(new URL('../server.js', import.meta.url), 'utf8').match(/PLAYER_COLORS = \[([^\]]+)\]/)[1].matchAll(/#[0-9A-F]{6}/gi)].map(m => m[0]), looks = players.map(skin);
  looks.forEach((look, i) => { assert.equal(look.base, mix(players[i].toLowerCase(), TAME, TAMED), 'the colour on the phone'); assert.ok(TAMED <= 0.1); assert.ok(contrast(look.base, GROUND) >= 4.5, 'seen on black'); assert.ok(contrast(look.base, look.rim) >= 3 && contrast(look.pale, look.dark) >= 4.5, players[i]); });
  assert.equal(new Set(looks.map(l => l.marking + l.base)).size, 8); assert.ok(new Set(looks.map(l => l.marking)).size >= 5);
  assert.equal(skin(players[0]), skin(players[0]), 'worked out once'); assert.ok(skin('#c9cdb8').base !== '#c9cdb8', 'wild snakes are the colours of earth');
});
test('SlitherPlay: the map has the whole screen, and the points stand along the top, clear of the time, the room code and each other', () => {
  for (const [W, H] of SCREENS) for (let n = 1; n <= 8; n++) for (const digits of [1, 3, 4, 5]) {
    const k = Math.min(W / 1920, H / 1080), w = W / k, h = H / k, wide = digits * 27, all = chips(n, wide, w), end = 2 * LINE.dot + 12 + wide;
    assert.deepEqual(field(w, h), { x: 0, y: 0, w, h }); assert.equal(all.length, n); assert.ok(LINE.points >= 48);
    for (const c of all) assert.ok(c.x >= LINE.from && c.x + end <= w - LINE.right + 1 && c.y >= 50 && c.y <= 130, `${W} x ${H}, ${n} players, ${digits} digits: ${JSON.stringify(c)}`);
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) assert.ok(Math.abs(all[i].x - all[j].x) >= end + 20 || Math.abs(all[i].y - all[j].y) >= 50);
    if (n <= 4) assert.equal(new Set(all.map(c => c.y)).size, 1, 'one line');
  }
});
test('SlitherPlay: the picture holds every player, as near as that allows, never past the whole map, and gets there without a jump', () => {
  const map = { width: 4800, height: 3000 }; let seed = 5; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const [W, H] of SCREENS) {
    const u = Math.min(W / 1920, H / 1080), f = field(W / u, H / u), whole = far(f, map);
    assert.deepEqual(aim(f, map, []), { x: 2400, y: 1500, k: whole }, 'nobody there: all of it');
    assert.ok(Math.abs(Math.min(f.w / whole / map.width, f.h / whole / map.height) - 1) < 1e-9);
    for (let n = 0; n < 300; n++) {
      const spread = random() ** 2, heads = Array.from({ length: 1 + Math.floor(random() * 8) }, () => ({ x: 10 + (2390 + (random() - 0.5) * 4780 * spread), y: 10 + (1490 + (random() - 0.5) * 2980 * spread) }));
      const c = aim(f, map, heads), hw = f.w / 2 / c.k, hh = f.h / 2 / c.k;
      assert.ok(c.k <= NEAR + 1e-9 && c.k >= whole - 1e-9);
      for (const p of heads) assert.ok(Math.abs(p.x - c.x) <= hw - 9 && Math.abs(p.y - c.y) <= hh - 9, `${W} x ${H}: ${JSON.stringify(p)} in ${JSON.stringify(c)}`);
      // Nearer would cut into the room around somebody, unless it is as near as it goes.
      const xs = heads.map(p => p.x), ys = heads.map(p => p.y);
      if (c.k < NEAR - 1e-9 && c.k > whole + 1e-9) assert.ok(Math.abs(Math.min(f.w / (Math.max(...xs) - Math.min(...xs) + 2 * ROOM), f.h / (Math.max(...ys) - Math.min(...ys) + 2 * ROOM)) - c.k) < 1e-9);
    }
    // Two players close together are as large as the game was before; the picture never shows more earth than a strip beyond the edge.
    const near = aim(f, map, [{ x: 30, y: 30 }, { x: 300, y: 150 }]); assert.equal(near.k, NEAR); assert.ok(near.x - f.w / 2 / near.k >= -91 && near.y - f.h / 2 / near.k >= -91);
    let cam = near; const to = aim(f, map, [{ x: 30, y: 30 }, { x: 4700, y: 2900 }]);
    for (let i = 0; i < 600; i++) { const next = follow(cam, to, 1 / 60); assert.ok(next.k <= cam.k + 1e-12 && next.k >= to.k - 1e-12 && Math.abs(next.x - to.x) <= Math.abs(cam.x - to.x) && Math.abs(next.x - cam.x) < 100); cam = next; }
    assert.ok(Math.abs(cam.k - to.k) < 1e-6 && Math.abs(cam.x - to.x) < 0.01 && Math.abs(cam.y - to.y) < 0.01);
    // A snake that boosts away on wheels stays in the picture while it follows.
    let view = aim(f, map, [{ x: 2400, y: 1500 }, { x: 2500, y: 1500 }]);
    for (let i = 0; i < 480; i++) { const runner = { x: 2500 + 250 * i / 60, y: 1500 }; view = follow(view, aim(f, map, [{ x: 2400, y: 1500 }, runner]), 1 / 60); assert.ok(runner.x < view.x + f.w / 2 / view.k - 120, `after ${i} steps`); }
  }
});
test('SlitherPlay: a name stands where the body is not, stays on the lawn and does not flicker; with five or more only new snakes have one', () => {
  assert.equal(below(false, Math.PI / 2, 400, 130, 800), true, 'down: the body is above'); assert.equal(below(true, -Math.PI / 2, 400, 130, 800), false);
  for (const now of [true, false]) { assert.equal(below(now, 0.1, 400, 130, 800), now); assert.equal(below(now, -Math.PI / 2, 50, 130, 800), true); assert.equal(below(now, Math.PI / 2, 780, 130, 800), false); }
  assert.ok(named(4, { shield: 0 })); assert.ok(!named(5, { shield: 0 })); assert.ok(named(8, { shield: 1 }));
});
test('WormBlitz: nobody sees less of the battle than before, at every screen', () => {
  // Before: 950 units across, at most 2.2 pixels each, on a canvas under a bar of 79 pixels at 1920 x 1080.
  for (const [W, H] of SCREENS.filter(([w]) => w <= 1920)) { const k = Math.min(W / 1920, H / 1080), z = near(W / k) * k, before = Math.min(2.2, (W - 32) / 950); assert.ok(W / z >= (W - 32) / before - 1, `${W} x ${H}, across`); assert.ok((H - STRIP * k) / z >= (H - 111 * k) / before * (W === 1920 ? 0.998 : 0.985), `${W} x ${H}, down`); }
});
test('WormBlitz: the health of worms that stand together never covers itself', () => {
  const crowd = Array.from({ length: 16 }, (_, i) => ({ x: 500 + (i % 4) * 30, y: 600 + (i % 3) * 20, w: 110, h: 58 })), at = stack(crowd);
  assert.equal(at.length, 16); at.forEach((l, i) => { assert.equal(l.x, crowd[i].x); assert.ok(l.y <= crowd[i].y); assert.ok(free(l, at.filter(o => o !== l)), String(i)); });
});
test('WormBlitz: whatever is outside the picture is pointed at from its edge, and nothing that can be seen', () => {
  const box = { left: 24, right: 1896, top: 206, bottom: 918 }, at = (x, y) => edgeOf(x, y, 1920, 942, box);
  assert.equal(at(5, 5), null); assert.equal(at(1919, 941), null); assert.deepEqual(at(-300, 500), { side: 'left', x: 24, y: 500 }); assert.deepEqual(at(2500, -100), { side: 'right', x: 1896, y: 206 });
  assert.deepEqual(at(900, -40), { side: 'top', x: 900, y: 206 }); assert.deepEqual(at(900, 1000), { side: 'bottom', x: 900, y: 918 });
});
test("WormBlitz: the engine's words in the console's voice, and a picture for every weapon", () => {
  assert.equal(calm("LET'S GET READY TO RUMBLE!"), "Let's get ready to rumble!"); assert.equal(calm('The Crumbs got a Mine!'), 'The Crumbs got a Mine!'); assert.equal(calm('-48'), '-48');
  assert.equal(plain('✈️ Air Strike'), 'Air Strike'); assert.equal(plain('48'), '48'); assert.ok(opensTurn('Mia — Fizz', 'Mia', 'Fizz')); assert.ok(!opensTurn('SUDDEN DEATH!', 'Mia', 'Fizz'));
  for (const w of WEAPONS) assert.ok(PICTURES[w.id].length > 0, w.id);
});
test('WormBlitz: the distance to an edge is exact, also around corners', () => {
  const W = 40, H = 30, is = new Uint8Array(W * H); for (const [x, y] of [[5, 5], [20, 12], [21, 12], [22, 12], [33, 25]]) is[y * W + x] = 1;
  const d = distances(is, W, H, 6); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let best = 6; for (let i = 0; i < is.length; i++) if (is[i]) best = Math.min(best, Math.hypot(i % W - x, Math.floor(i / W) - y)); assert.ok(Math.abs(d[y * W + x] - best) < 1e-5, `${x}, ${y}`); }
});
test('server: only the main remote changes the look, only in PongArena, and not while the game is paused', async () => {
  const PORT = 3161, roomCode = '4321', server = spawn(process.execPath, ['server.js'], { env: { ...process.env, SOCKET_PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] }), all = [];
  const once = (s, name) => new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error(`Timeout ${name}`)), 3000); s.once(name, d => { clearTimeout(t); resolve(d); }); });
  try {
    await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('exit', () => reject(new Error(`port ${PORT} in use?`))); });
    const connect = async () => { const s = io(`http://localhost:${PORT}`, { transports: ['websocket'], reconnection: false }); all.push(s); await once(s, 'connect'); return s; };
    const host = await connect(); let event = once(host, 'room_created'); host.emit('host_create_room', { roomCode }); await event;
    const join = async () => { const s = await connect(); event = once(s, 'join_success'); s.emit('player_join', { roomCode, playerName: 'P' }); await event; return s; };
    const main = await join(), guest = await join(); let looks = 0; host.on('player_pong_look', () => looks++);
    const others = []; for (const s of [main, guest]) s.onAny(name => { if (name.includes('look')) others.push(name); });
    const ask = async s => { looks = 0; s.emit('pong_look', { roomCode }); await new Promise(r => setTimeout(r, 120)); return looks; };
    const play = async gameName => { event = once(main, 'game_started'); host.emit('game_started', { gameIndex: 0, gameName }); await event; };
    assert.equal(await ask(main), 0, 'in the menu'); await play('Ghost House'); assert.equal(await ask(main), 0, 'in another game');
    await play('PongArena'); assert.equal(await ask(main), 1); assert.equal(await ask(guest), 0, 'another phone');
    const press = async action => { looks = 0; event = once(main, 'session_state'); main.emit('remote_command', { roomCode, action }); return event; };
    await press('menu'); assert.equal(await ask(main), 0, 'paused');
    // In the menu it is the last entry; it changes the court and leaves the menu open.
    assert.equal((await press('up')).menuIndex, 3); const open = await press('select'); await new Promise(r => setTimeout(r, 60)); assert.equal(looks, 1); assert.equal(open.paused, true); assert.equal(open.confirm, null);
    assert.equal((await press('down')).menuIndex, 0);
    for (const look of Object.keys(LOOKS)) { event = once(main, 'session_state'); host.emit('host_pong_look', { look }); assert.equal((await event).pongLook, look); }
    host.emit('host_pong_look', { look: 'neon' }); main.emit('host_pong_look', { look: 'box' }); assert.equal((await press('down')).pongLook, 'letters', 'only the screen says so, and only a look there is');
    await play('Ghost House'); await press('menu'); assert.equal((await press('up')).menuIndex, 2, 'three entries elsewhere'); await press('look'); await new Promise(r => setTimeout(r, 60)); assert.equal(looks, 0);
    assert.deepEqual(others, [], 'no phone hears of it');
  } finally { for (const s of all) s.disconnect(); server.kill(); }
});
test("the phones of the games in the console's look are the player's colour, with nothing of the old dark look left", () => {
  const read = name => readFileSync(new URL(`../src/components/${name}`, import.meta.url), 'utf8');
  for (const name of ['dash-phone.tsx', 'pong-phone.tsx', 'rhythm-phone.tsx', 'slither-phone.tsx', 'worms-phone.tsx', 'polar-phone.tsx']) { assert.match(read(name), /"data-paint": true, style: \{ background: (status\?\.color \?\? )?player\.color \}/, name); assert.doesNotMatch(read(name), /#[0-9a-f]{3,6}\b|boxShadow|gradient/i, name); }
  for (const name of ['paint-phone.module.css', 'rhythm-phone.module.css', 'rhythm-host.module.css', 'add-music.module.css', 'slither-phone.module.css', 'halves.module.css', 'slither-results.module.css', 'worms-phone.module.css', 'worms-tv.module.css', 'polar-phone.module.css', 'polar-tv.module.css']) assert.doesNotMatch(read(name), /#[0-9a-f]{3,8}\b|gradient|shadow|blur/i, name);
  // SlitherPlay: only the main remote can end the game, so only it has the button.
  assert.match(read('slither-phone.tsx'), /\{main && <button className=\{styles\.lobby\} onClick=\{\(\) => getSocket\(\)\.emit\("gallery_back"/);
  // Playing, the phone is only a controller: everything else is on the TV.
  for (const name of ['slither-phone.tsx', 'polar-phone.tsx', 'pong-phone.tsx', 'dash-phone.tsx']) assert.doesNotMatch(read(name), /status\??\.(score|rivalScore|kills|remaining|boost|players|wins|stamina|clock|best|round|table)\b/, name);
  // DashZone: the whole phone jumps, the moment a finger comes down.
  assert.match(read('dash-phone.tsx'), /styles\.jump\}`\} \{\.\.\.paint\} onPointerDown=\{jump\}/);
});

test('PolarBash: the ice is drawn as large as it carries, larger than before, and everything around it has room', () => {
  assert.equal(HALF_ICE, polar.HALF);
  for (const [w, h] of [[1920, 1080], [1920, 1440], [2560, 1080], [1920, 1200]]) {
    const f = floe(w, h), back = f.y - HALF_ICE * PITCH * f.k, end = f.y + (HALF_ICE * PITCH + THICK) * f.k, left = f.x - HALF_ICE * f.k;
    assert.ok(f.k >= 1.68, `${w}x${h}: ${f.k.toFixed(2)}`); // under the old bar, at 1920 x 1080
    assert.ok(back - 65 * f.k - 53 >= 0, 'a name over a bear at the back edge'); assert.ok(end <= h - 190, 'news and names below'); assert.ok(left >= 400, 'swimmers beside it');
  }
});
test('PolarBash: whoever fell in swims beside the ice, never two in one place, and nobody changes places', () => {
  const bear = (slot, x, fallT, alive = false) => ({ slot, x, fallT, alive }), f = floe(1920, 1080), edge = HALF_ICE * f.k;
  assert.equal(swimmers([bear(0, 10, 0, true)], 1920, 1080).size, 0);
  const all = swimmers([bear(0, -310, 1), bear(1, -305, 4), bear(2, -100, 2), bear(3, 320, 3)], 1920, 1080), places = [...all.values()];
  assert.equal(new Set(places.map(p => `${p.x} ${p.y}`)).size, 4); for (const p of places) assert.ok(Math.abs(p.x - 960) - 190 > edge, 'not on the ice');
  assert.ok(all.get(1).x < 960 && all.get(2).x < 960 && all.get(3).x > 960); assert.ok(all.get(0).x > 960, 'the third on one side goes to the other');
  const first = swimmers([bear(0, -310, 0, true), bear(1, -305, 3), bear(2, -100, 1), bear(3, 320, 2)], 1920, 1080); for (const slot of [1, 2, 3]) assert.deepEqual(first.get(slot), all.get(slot));
});
test('PolarBash: a name never covers another name or somebody else\'s bear', () => {
  const l = (x, y, w = 200) => ({ x, y, w, h: 50 });
  assert.deepEqual(roomFor([l(100, 100), l(600, 100)], [[], []]), [l(100, 100), l(600, 100)]);
  const [low, high] = roomFor([l(100, 100), l(150, 90)], [[], []]); assert.equal(low.y, 100); assert.ok(high.y <= 45);
  assert.deepEqual(roomFor([l(100, 100)], [[{ x: 150, y: 110, w: 100, h: 110 }]]), [null]);
  assert.notEqual(roomFor([l(100, 100), l(150, 90)], [[{ x: 100, y: 100, w: 9, h: 9 }], []])[1], null, 'a name that is not there takes no room');
});
test('PolarBash: the engine\'s news in the words of the console, the bears on their boxes and beside the code for guests', () => {
  assert.equal(news('SUDDEN DEATH — the floe is melting!'), 'The ice is melting!'); assert.equal(news('Mia pushed Tobi into the sea!'), 'Mia pushed Tobi in');
  assert.equal(news('Mia fell in!'), 'Mia fell in'); assert.equal(news('Mia ate a power fish!'), 'Mia ate a fish: stronger pushes');
  const engine = readFileSync(new URL('../src/lib/polar/engine.ts', import.meta.url), 'utf8'); for (const words of ['SUDDEN DEATH', ' into the sea!', ' fell in!', 'a power fish!']) assert.ok(engine.includes(words), words);
  assert.ok(seat(3) + SEATS.wide / 2 <= 1600); assert.ok(CHAMPION.floor <= 660);
  const css = readFileSync(new URL('../src/components/polar-tv.module.css', import.meta.url), 'utf8'); assert.match(css, new RegExp(`\\.seats \\{ position: absolute; left: calc\\(${SEATS.left} [^}]*top: calc\\(${SEATS.floor} [^}]*repeat\\(4, calc\\(${SEATS.wide} [^}]*gap: calc\\(${SEATS.gap} `));
});
