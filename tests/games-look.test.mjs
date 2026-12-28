// The games in the console's look: which ones they are, their colours, and texts and shapes that have to fit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
import { otherLook, savedLook } from '../src/lib/pong/look.ts';
import { heads, WORDS } from '../src/lib/rhythm/render.ts';

const light = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** A font in which every letter is half as wide as it is high. */
const width = (text, size) => [...text].length * size / 2;

test('three games have a ground of their own; Ghost House, Dot World and the rest keep the bar and their look', () => {
  assert.deepEqual(Object.keys(GROUNDS).sort(), ['dash', 'pong', 'rhythm']);
  for (const id of Object.keys(GROUNDS)) assert.ok(GAMES.some(g => g.id === id), id);
  for (const id of ['ghost', 'dots', 'snake', 'polarbash', 'worms', 'tower', 'blocks', null, undefined]) assert.equal(groundOf(id), undefined, String(id));
  assert.equal(GROUNDS.pong, GROUNDS.dash, 'PongArena and DashZone share the yellow'); assert.notEqual(GROUNDS.rhythm, GROUNDS.dash);
});
test('dark text is readable on every ground and every player colour, and the canvas has the colours of look.css', () => {
  const css = readFileSync(new URL('../src/look/look.css', import.meta.url), 'utf8'), server = readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  for (const [name, color] of Object.entries({ tab: TAB, hot: HOT, off: OFF, paper: PAPER, ink: INK })) assert.match(css, new RegExp(`--np-${name}: ${color};`));
  const players = [...server.match(/PLAYER_COLORS = \[([^\]]+)\]/)[1].matchAll(/#[0-9A-F]{6}/gi)].map(m => m[0]); assert.equal(players.length, 8);
  for (const color of [...Object.values(GROUNDS), ...players, PAPER, OFF]) assert.ok(contrast(INK, color) >= 4.5, `${color} ${contrast(INK, color).toFixed(1)}`);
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
  assert.equal(otherLook('box'), 'letters'); assert.equal(otherLook('letters'), 'box'); assert.equal(savedLook(), 'box', 'the box, unless this screen remembers something else');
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
    main.emit('remote_command', { roomCode, action: 'menu' }); await new Promise(r => setTimeout(r, 120)); assert.equal(await ask(main), 0, 'paused');
    assert.deepEqual(others, [], 'no phone hears of it');
  } finally { for (const s of all) s.disconnect(); server.kill(); }
});
