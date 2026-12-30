import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
import ts from 'typescript';
registerHooks({
  resolve: (id, ctx, next) => next(id.startsWith('@/') ? new URL(`../src/${id.slice(2)}.ts`, import.meta.url).href : ctx.parentURL?.includes('/src/lib/') && /^\.\.?\//.test(id) && !/\.(ts|js)$/.test(id) ? `${id}.ts` : id, ctx),
  load: (url, ctx, next) => !url.includes('/src/lib/') ? next(url, ctx) : { format: 'module', shortCircuit: true, source: ts.transpileModule(readFileSync(new URL(url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText },
});
const { Evening, Finish, placesOf, points, RULE, POINTS } = await import('../src/lib/evening.ts');
const { SLITHER, DASH_ZONE, PONG_ARENA, POLAR_BASH, WORM_BLITZ, GHOST_HOUSE } = await import('../src/lib/places.ts');
const [{ PongEngine }, { DashEngine }, { SlitherEngine, createSnake }, { PolarEngine }, { WormsEngine }, { RhythmEngine }, { GhostEngine }] = await Promise.all(['pong', 'dash', 'slither', 'polar', 'worms', 'rhythm', 'ghost'].map(g => import(`../src/lib/${g}/engine.ts`)));
const solo = (...ids) => ids.map((id, i) => ({ ids: [id], place: i + 1 })), P = id => ({ id, name: `N${id}`, color: '#112233', joinedAt: 0, tag: `tag-${id}` });
const evening = ids => { const e = new Evening(); for (const id of ids) e.arrive(P(id)); return e; }, total = e => Object.fromEntries(e.guests.map(g => [g.id, g.points]));

test('points: 10 for first, 2 for last, evenly between, whatever the size; teams share, ties meet in the middle', () => {
  assert.ok(RULE.includes(String(POINTS.first)) && RULE.includes(`last place ${POINTS.last}`) && RULE.length < 150);
  const list = sides => [...points(sides).values()];
  assert.deepEqual(list(solo('a', 'b')), [10, 2]); assert.deepEqual(list(solo('a', 'b', 'c')), [10, 6, 2]); assert.deepEqual(list(solo('a', 'b', 'c', 'd')), [10, 7, 5, 2]); assert.deepEqual(list(solo(...'abcdefgh')), [10, 9, 8, 7, 5, 4, 3, 2]);
  assert.deepEqual([...points([{ ids: ['a', 'b'], place: 1 }, { ids: ['c'], place: 2 }])], [['a', 10], ['b', 10], ['c', 2]]);
  for (let n = 2; n <= 8; n++) { const xs = list(solo(...'abcdefgh'.slice(0, n))); assert.ok(Math.abs(xs.reduce((a, b) => a + b) / n - 6) < 0.26, `about 6 on average with ${n}`); }
  assert.deepEqual(list([{ ids: ['a'], place: 1 }, { ids: ['b'], place: 1 }]), [6, 6]); assert.deepEqual(list([{ ids: ['a'], place: 1 }, { ids: ['b'], place: 2 }, { ids: ['c'], place: 2 }]), [10, 4, 4]);
  assert.equal(points([{ ids: [], place: 1 }, { ids: ['a'], place: 2 }]).size, 0, 'alone against computers'); assert.deepEqual(list([{ ids: [], place: 1 }, { ids: ['a'], place: 2 }, { ids: ['b'], place: 3 }]), [10, 2], 'computers take no place');
});
test('a game is counted once when it ends, and a rematch again', () => {
  const f = new Finish(), s = solo('a', 'b'), g = { over: x => x, places: () => s }; assert.equal(f.once(g, false), null); assert.equal(f.once(g, true), s); assert.equal(f.once(g, true), null); f.once(g, false); assert.equal(f.once(g, true), s);
});
test('late guests start level with the last of those here; whoever leaves keeps row and points; no result changes nothing', () => {
  const e = evening(['a', 'b', 'c']); e.report('Pong', solo('a', 'b', 'c')); e.report('Pong', solo('a', 'b', 'c')); assert.deepEqual(total(e), { a: 20, b: 12, c: 4 });
  e.arrive(P('late')); assert.deepEqual(e.board().rows.map(r => r.id), ['a', 'b', 'c'], 'no row before a first game'); e.leave('c'); e.report('Dash', solo('late', 'a')); assert.deepEqual(total(e), { a: 22, b: 12, c: 4, late: 22 }, 'level with b, who is here; not with c');
  const b = e.board(); assert.deepEqual(b.rows.map(r => [r.id, r.place, r.here, r.gained]), [['a', 1, true, 2], ['late', 1, true, 10], ['b', 3, true, 0], ['c', 4, false, 0]]); assert.equal(b.games, 3);
  e.arrive({ ...P('c'), name: 'New name' }); assert.equal(e.board().rows[3].name, 'New name'); assert.equal(total(e).c, 4);
  const before = e.toString(); assert.equal(e.report('Dash', []), false); assert.equal(e.report('Dash', solo('a')), false); assert.deepEqual(JSON.parse(before).guests, e.guests); assert.equal(e.games, 3); assert.equal(e.board().last, '');
});
test('it survives a reload and a server restart, belongs to the right phone, and ends by itself or on request', () => {
  const now = 1e12, e = evening(['a', 'b']); e.hidden = true; e.report('Polar', solo('b', 'a'), now); const text = e.toString();
  const r = new Evening(); r.load(text, now + 1000); assert.deepEqual([total(r), r.hidden, r.games, r.board().rows[0].here], [{ a: 2, b: 10 }, true, 1, false]); r.arrive(P('a')); assert.equal(r.board().rows[1].here, true);
  r.arrive({ ...P('b2'), tag: 'tag-b' }); assert.deepEqual(total(r), { a: 2, b2: 10 }, 'new number, same phone'); r.arrive({ ...P('b3'), tag: 'tag-b' }); assert.deepEqual(total(r), { a: 2, b2: 10, b3: 0 }, 'a second tab is somebody else');
  r.reset(); assert.deepEqual([total(r), r.games, r.board().rows.length], [{ a: 0, b2: 0, b3: 0 }, 0, 0]);
  const next = new Evening(); next.load(text, now + 13 * 3600e3); assert.deepEqual([next.guests.length, next.games], [0, 0]); e.report('Polar', solo('a', 'b'), now + 13 * 3600e3); assert.deepEqual(total(e), { a: 10, b: 2 });
  for (const junk of [null, '{', 'null', '[]', '{"guests":7}', '{"guests":[null,{"id":5},{"id":"x","points":"9","color":"url(x)","name":{}}]}']) { const j = new Evening(); j.load(junk); assert.ok(j.guests.every(g => g.points === 0 && g.color === '#ffffff' && g.name === 'Player')); j.board(); }
});
test('more than eight: whoever is here goes before whoever left, places stay true', () => {
  const ids = [...'abcdefgh'], e = evening(ids); e.report('Slither', solo(...ids)); e.leave('a'); e.leave('h'); e.arrive(P('i')); e.arrive(P('j')); e.report('Slither', solo('i', 'j'));
  const rows = e.board().rows; assert.equal(rows.length, 8); assert.ok(!rows.some(r => r.id === 'h' || r.id === 'a')); assert.equal(rows.find(r => r.id === 'g').place, 9);
  for (let i = 0; i < 60; i++) { e.arrive(P(`x${i}`)); e.leave(`x${i}`); } assert.ok(e.guests.length <= 40); assert.equal(total(e).b, 9);
});
test('the games report who came where', () => {
  assert.deepEqual(placesOf([3, 1, 3, 2], (a, b) => b - a, x => [x === 1 ? null : `p${x}`]), [{ ids: ['p3'], place: 1 }, { ids: ['p3'], place: 1 }, { ids: ['p2'], place: 3 }, { ids: [], place: 4 }]);
  const pong = new PongEngine(() => .5); for (const id of 'abcd') pong.addPlayer(P(id)); pong.start(); assert.equal(PONG_ARENA.over(pong), false); const right = pong.right.paddles.map(p => p.id); for (let i = 0; i < pong.target; i++) pong.point('right'); assert.ok(PONG_ARENA.over(pong)); assert.deepEqual(PONG_ARENA.places(pong).find(s => s.place === 1).ids, right); assert.equal(PONG_ARENA.places(pong).flatMap(s => s.ids).length, 4);
  const dash = new DashEngine(); for (const id of 'abc') dash.addPlayer(P(id)); dash.startMatch(); dash.addPlayer(P('late')); dash.cubes[1].wins = 3; dash.cubes[2].wins = 1; assert.deepEqual(DASH_ZONE.places(dash), solo('b', 'c', 'a'));
  const snakes = new Map([...'abc'].map(id => [id, createSnake(P(id))])), slither = new SlitherEngine(snakes); snakes.get('c').bank = 9; snakes.get('a').bank = 5; assert.deepEqual(SLITHER.places(slither), solo('c', 'a', 'b'));
  const polar = new PolarEngine(); for (const id of 'ab') polar.addPlayer(P(id)); assert.equal(POLAR_BASH.over(polar), false); const slot = id => polar.bears.find(b => b.playerId === id); slot('b').wins = 3; polar.champion = slot('b').slot; slot('a').knocks = 2; const got = POLAR_BASH.places(polar); assert.deepEqual(got[0], { ids: ['b'], place: 1 }); assert.deepEqual([...points(got)], [['b', 10], ['a', 2]]);
  const worms = new WormsEngine(); for (const id of 'ab') worms.addPlayer(P(id)); worms.startMatch(); assert.equal(WORM_BLITZ.over(worms), false); const team = id => worms.teams.find(t => t.playerId === id); for (const t of worms.teams) if (t !== team('a')) for (const w of t.worms) { w.state = 'dead'; w.hp = 0; } worms.checkWin(); assert.deepEqual([...points(WORM_BLITZ.places(worms))].sort(), [['a', 10], ['b', 2]]); worms.winner = null; assert.deepEqual([...points(WORM_BLITZ.places(worms))].sort(), [['a', 6], ['b', 6]], 'a draw');
  const ghost = new GhostEngine(JSON.parse(readFileSync(new URL('../src/lib/ghost/house.json', import.meta.url), 'utf8'))); for (const id of 'abc') ghost.addPlayer(P(id)); ghost.startMatch(); assert.equal(GHOST_HOUSE.over(ghost), false); const soul = id => ghost.find(id); soul('c').score = 9; soul('a').score = soul('b').score = 4; soul('b').catches = 1; ghost.phase = 'matchover'; assert.deepEqual([...points(GHOST_HOUSE.places(ghost))], [...points(solo('c', 'b', 'a'))]); soul('c').cpu = true; assert.deepEqual(GHOST_HOUSE.places(ghost)[0].ids, [], 'who left and was played on by the computer gets nothing');
  const beat = new RhythmEngine(); for (const id of 'ab') beat.addPlayer(P(id), 0, 0); const chart = { format: 1, level: 0, notes: [{ t: 1000, dir: 'up' }, { t: 2000, dir: 'up' }] }; beat.start({ 0: chart, 1: chart, 2: chart }, 3000); beat.swipe('b', 'up', 1000); assert.deepEqual(beat.places(), solo('b', 'a'));
});

const once = (s, name, good = () => true) => new Promise((resolve, reject) => { const t = setTimeout(() => { s.off(name, f); reject(new Error(`Timeout ${name}`)); }, 3000), f = d => { if (good(d)) { clearTimeout(t); s.off(name, f); resolve(d); } }; s.on(name, f); });
const quiet = async (s, name, act) => { let n = 0; const f = () => n++; s.on(name, f); act(); await new Promise(r => setTimeout(r, 150)); s.off(name, f); assert.equal(n, 0, name); };
test('server: only the main remote turns the score, only the TV reports it, and the phone tag stays between them', async () => {
  const PORT = 3121, roomCode = '4322', key = 'p'.repeat(20), server = spawn(process.execPath, ['server.js'], { env: { ...process.env, SOCKET_PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] }), all = [];
  try {
    await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('exit', () => reject(new Error(`port ${PORT} in use?`))); });
    const connect = async () => { const s = io(`http://localhost:${PORT}`, { transports: ['websocket'], reconnection: false }); all.push(s); await once(s, 'connect'); return s; };
    const tv = await connect(); let wait = once(tv, 'session_state'); tv.emit('host_create_room', { roomCode, hostKey: 'k'.repeat(20) }); assert.deepEqual((await wait).evening, { games: 0, hidden: false });
    const join = async (n, playerKey) => { const s = await connect(), log = []; s.onAny((...a) => log.push(a)); const done = once(s, 'join_success'), seen = once(tv, 'player_joined'); s.emit('player_join', { roomCode, playerName: `P${n}`, playerKey }); await done; return { s, log, tag: (await seen).player.tag }; };
    const a = await join(1, key), b = await join(2); assert.match(a.tag, /^[0-9a-f]{32}$/); assert.equal(b.tag, '');
    wait = once(b.s, 'session_state', s => s.evening.games === 3); tv.emit('host_evening', { games: 3, hidden: true }); assert.deepEqual((await wait).evening, { games: 3, hidden: true });
    await quiet(b.s, 'session_state', () => { a.s.emit('host_evening', { games: 9, hidden: false }); for (const games of [-1, 1.5, '3', 1e9, null]) tv.emit('host_evening', { games, hidden: false }); tv.emit('host_evening', null); });
    for (const action of ['new', 'hide', 'show', 'end']) { wait = once(tv, 'evening_turn'); a.s.emit('evening_turn', { roomCode, action }); assert.deepEqual(await wait, { action }); }
    await quiet(tv, 'evening_turn', () => { b.s.emit('evening_turn', { roomCode, action: 'new' }); a.s.emit('evening_turn', { roomCode, action: 'drop' }); a.s.emit('evening_turn', { roomCode: '9999', action: 'new' }); a.s.emit('evening_turn', null); });
    assert.ok(![...a.log, ...b.log].some(m => JSON.stringify(m).includes(a.tag)), 'no phone sees a tag');
  } finally { for (const s of all) s.disconnect(); server.kill(); }
});
