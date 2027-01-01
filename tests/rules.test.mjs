import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
import { RULES, RulesSeen, RULES_SECONDS } from '../src/lib/rules.ts';
import { GAMES } from '../src/lib/games.ts';

const source = name => readFileSync(new URL(`../src/lib/${name}/engine.ts`, import.meta.url), 'utf8');
test('every game has at most three short lines, whose numbers are those of the game', () => {
  assert.deepEqual(Object.keys(RULES).sort(), [...GAMES.map(g => g.id), 'roulette-tokens'].sort());
  for (const [id, r] of Object.entries(RULES)) for (let n = 0; n <= 8; n++) { const lines = r.lines(n); assert.ok(lines.length <= 3 && lines.every(l => l.length <= 42), `${id}: ${lines}`); assert.ok(r.middle || (r.left && r.right)); }
  const says = (id, n, text) => assert.ok(RULES[id].lines(n).join(' ').includes(text), `${id} ${n}: ${text}`), has = (name, text) => assert.ok(source(name).includes(text), `${name}: ${text}`);
  has('slither', 'duration: 600'); says('snake', 4, '10 minutes'); has('dash', 'wins: 3'); says('dash', 2, 'First to 3'); says('dash', 1, 'best score');
  has('pong', 'win: 5'); has('pong', 'queueWin: 3'); says('pong', 2, 'First to 5'); says('pong', 4, 'First to 5'); says('pong', 5, 'First to 3'); has('polar', 'winsNeeded: 3'); says('polarbash', 4, '3 rounds');
  has('blocks', 'wins: 3'); says('blocks', 2, 'First to 3'); says('blocks', 1, 'your best'); has('kart', 'wins: 3'); says('kart', 2, 'First to 3');
  assert.ok(RULES_SECONDS >= 8 && RULES_SECONDS <= 15);
});
test('the card is shown to whoever has not seen it, once per game', () => {
  const seen = new RulesSeen(); assert.ok(seen.needed('pong', [])); assert.ok(seen.needed('pong', ['a', 'b']));
  seen.shown('pong', ['a', 'b']); assert.ok(!seen.needed('pong', ['a', 'b'])); assert.ok(!seen.needed('pong', ['b'])); assert.ok(!seen.needed('pong', []));
  assert.ok(seen.needed('pong', ['a', 'c']), 'a new guest'); assert.ok(seen.needed('dash', ['a']), 'another game');
});

const once = (s, name, ok = () => true) => new Promise((resolve, reject) => { const t = setTimeout(() => { s.off(name, f); reject(new Error(`Timeout ${name}`)); }, 3000), f = d => { if (ok(d)) { clearTimeout(t); s.off(name, f); resolve(d); } }; s.on(name, f); });
const quiet = async (s, name, act, ms = 150) => { let n = 0; const f = () => n++; s.on(name, f); act(); await new Promise(r => setTimeout(r, ms)); s.off(name, f); assert.equal(n, 0, name); };
test('server: the card holds the game, only the main remote skips it or turns the sound, the screen has the last word', async () => {
  const PORT = 3119, roomCode = '4321', server = spawn(process.execPath, ['server.js'], { env: { ...process.env, SOCKET_PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] }), all = [];
  try {
    await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('exit', () => reject(new Error(`port ${PORT} in use?`))); });
    const connect = async () => { const s = io(`http://localhost:${PORT}`, { transports: ['websocket'], reconnection: false }); all.push(s); await once(s, 'connect'); return s; };
    const tv = await connect(); let wait = once(tv, 'session_state'); tv.emit('host_create_room', { roomCode, hostKey: 'k'.repeat(20) }); let state = await wait;
    assert.equal(state.rules, false); assert.deepEqual(state.sound, { volume: 8, muted: false, blocked: false });
    const join = async n => { const s = await connect(), done = once(s, 'join_success'); s.emit('player_join', { roomCode, playerName: `P${n}` }); await done; return s; }, a = await join(1), b = await join(2);
    // Sound: the TV reports, the main remote asks, nobody else does.
    wait = once(b, 'session_state', s => s.sound.blocked); tv.emit('host_sound', { volume: 5, muted: true, blocked: true }); assert.deepEqual((await wait).sound, { volume: 5, muted: true, blocked: true });
    await quiet(b, 'session_state', () => { a.emit('host_sound', { volume: 1, muted: false, blocked: false }); tv.emit('host_sound', { volume: 11 }); tv.emit('host_sound', { volume: 'x' }); });
    wait = once(tv, 'sound_turn'); a.emit('sound_turn', { roomCode, action: 'up' }); assert.deepEqual(await wait, { action: 'up' });
    await quiet(tv, 'sound_turn', () => { b.emit('sound_turn', { roomCode, action: 'up' }); a.emit('sound_turn', { roomCode, action: 'max' }); });
    // Card: no input reaches the game, and the game starts when the TV says so.
    wait = once(b, 'session_state', s => s.rules); tv.emit('game_started', { gameIndex: 1, gameName: 'DashZone', rules: true }); state = await wait; assert.equal(state.gameName, 'DashZone');
    await quiet(tv, 'player_dash_jump', () => a.emit('dash_jump', { roomCode })); await quiet(tv, 'rules_skip', () => b.emit('rules_skip', { roomCode }));
    wait = once(tv, 'rules_skip'); a.emit('rules_skip', { roomCode }); await wait; await quiet(b, 'session_state', () => a.emit('rules_done', {}));
    wait = once(b, 'session_state', s => !s.rules); tv.emit('rules_done', {}); assert.equal((await wait).revision, state.revision, 'phones keep their controller');
    wait = once(tv, 'player_dash_jump'); a.emit('dash_jump', { roomCode }); await wait; await quiet(tv, 'rules_skip', () => a.emit('rules_skip', { roomCode }));
    // A restart has no card; the menu during a card holds it; going back takes it away.
    wait = once(b, 'session_state', s => s.revision > state.revision); tv.emit('game_started', { gameIndex: 1, gameName: 'DashZone' }); assert.equal((await wait).rules, false);
    wait = once(b, 'session_state', s => s.rules); tv.emit('game_started', { gameIndex: 1, gameName: 'DashZone', rules: true }); await wait;
    wait = once(b, 'session_state', s => s.paused); a.emit('remote_command', { roomCode, action: 'menu' }); assert.ok((await wait).rules); await quiet(tv, 'rules_skip', () => a.emit('rules_skip', { roomCode }));
    wait = once(b, 'session_state', s => !s.gameName); tv.emit('game_ended', { roomCode }); assert.equal((await wait).rules, false);
  } finally { for (const s of all) s.disconnect(); server.kill(); }
});
