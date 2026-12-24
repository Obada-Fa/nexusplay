// The console's look: which games are on the menu and have a symbol, the row that goes round, names that fit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAMES } from '../src/lib/games.ts';
import { ahead, turn } from '../src/look/shelf.ts';
import { fitLines, fitText, LINE } from '../src/look/fit.ts';
import { firstThatFits, message } from '../src/look/status.ts';
import { podium } from '../src/look/podium.ts';
import { ENTRIES, question } from '../src/look/pause.ts';

const source = path => readFileSync(new URL(`../src/look/${path}`, import.meta.url), 'utf8');

test('every game is on the menu, Tower Tumble in the kit too; a symbol belongs to a game, and a game without one gets its first letter; Snake waits', () => {
  process.env.NEXT_PUBLIC_NEXUS_KIT = '1';
  return import('../src/lib/games.ts?kit').then(kit => {
    const ids = GAMES.map(g => g.id); assert.deepEqual(kit.GAMES.map(g => g.id), ids);
    assert.ok(ids.length >= 9); assert.ok(ids.includes('tower')); assert.ok(!GAMES.some(g => g.name === 'Snake'));
    const symbols = [...source('game-symbol.tsx').matchAll(/^ {2}(\w+): </gm)].map(m => m[1]);
    assert.ok(symbols.length >= 10); assert.deepEqual(symbols.filter(id => id !== 'blocks' && !ids.includes(id)), []);
    assert.match(source('game-symbol.tsx'), /SYMBOLS\[id\] \?\? <text/);
  }).finally(() => delete process.env.NEXT_PUBLIC_NEXUS_KIT);
});

test('the row goes round in both directions', () => {
  assert.equal(turn(8, 1, 9), 0); assert.equal(turn(0, -1, 9), 8); assert.equal(turn(3, 1, 9), 4); assert.equal(turn(0, -10, 9), 8);
  assert.deepEqual([7, 8, 0, 1, 6].map(i => ahead(i, 7, 9)), [0, 1, 2, 3, 8]);
});

test('names fit: one line while it is large, then two, broken between words if there are any', () => {
  const width = text => [...text].reduce((sum, c) => sum + (c === 'W' ? 0.95 : c === 'i' ? 0.28 : 0.58), 0), room = 520, tall = 230, most = 100;
  const fits = name => { const f = fitText(name, room, tall, most, width); for (const l of f.lines) assert.ok(width(l) * f.size <= room, name); assert.ok(f.lines.length * f.size * LINE <= tall, name); assert.ok(f.size >= 48, `${name} ${f.size}`); return f; };
  assert.deepEqual(fits('Ada'), { lines: ['Ada'], size: 100 }); assert.equal(fits('Alexandra').lines.length, 1);
  assert.deepEqual(fits('Anna Maria Lopez').lines, ['Anna Maria', 'Lopez']); assert.deepEqual(fits('Wolfgang-Wilhelm').lines, ['Wolfgang-', 'Wilhelm']);
  assert.equal(fits('W'.repeat(16)).lines.length, 2); assert.equal(fits('Bartholomeusssss').lines.join(''), 'Bartholomeusssss');
  assert.deepEqual(fits('👩‍👩‍👧'.repeat(1)).lines, ['👩‍👩‍👧']); assert.equal(fitText('', room, tall, most, width).size, most);
});

test('letters stay readable: a long name goes to two lines before it gets smaller than 48, broken in the middle if it has no words', () => {
  const width = text => [...text].reduce((sum, c) => sum + (c === 'W' ? 0.95 : 0.58), 0);
  assert.deepEqual(fitText('W'.repeat(16), 620, 101, 64, width), { lines: ['W'.repeat(8), 'W'.repeat(8)], size: 48 });
  assert.deepEqual(fitText('Bartholomeusssss', 620, 101, 64, width), { lines: ['Bartholomeusssss'], size: 64 });
  assert.deepEqual(fitLines(['Ada', 'W'.repeat(16)], 932, 230, 150, width), { lines: ['Ada', 'W'.repeat(16)], size: 61 });
});

test('one message at a time, the most urgent first, and a shorter one where there is less room', () => {
  const calm = { server: 'ok', soundOff: false, lost: [], interrupted: '' }, first = now => message({ ...calm, ...now })[0] ?? '';
  assert.equal(first({}), ''); assert.match(first({ server: 'lost', soundOff: true, lost: ['Ada'], interrupted: 'DashZone' }), /^Lost the game server/); assert.match(first({ server: 'never' }), /doesn't answer/);
  assert.match(first({ soundOff: true, lost: ['Ada'] }), /^Sound is off/); assert.match(first({ lost: ['Ada'], interrupted: 'DashZone' }), /^Ada lost/); assert.match(first({ interrupted: 'DashZone' }), /DashZone was stopped/);
  assert.match(first({ lost: ['Ada', 'Bo'] }), /^Ada and Bo lost/); assert.match(first({ lost: ['Ada', 'Bo', 'Cem'] }), /^3 players lost/);
  const width = text => text.length; assert.equal(firstThatFits(['long enough', 'short'], 11, width), 'long enough'); assert.equal(firstThatFits(['long enough', 'short'], 10, width), 'short');
  assert.equal(firstThatFits(['long enough', 'short'], 2, width), 'short'); assert.equal(firstThatFits([], 10, width), '');
});

test('scores: the first on the dock, two who are level both, and with more of them everybody is in the list', () => {
  const rows = (...points) => points.map((p, i) => ({ name: `P${i}`, points: p, place: points.indexOf(p) + 1 })), look = (...points) => { const { top, points: n, rest } = podium(rows(...points)); return [top, n, rest.map(r => r.place)]; };
  assert.deepEqual(look(), [['No points yet'], 0, []]); assert.deepEqual(look(10), [['P0'], 10, []]); assert.deepEqual(look(42, 36, 31, 31), [['P0'], 42, [2, 3, 3]]);
  assert.deepEqual(look(20, 20, 9), [['P0', 'P1'], 20, [3]]); assert.deepEqual(look(20, 20, 20, 9), [['3 in the lead'], 20, [1, 1, 1, 4]]);
});

test('pause: the entries are in the order the server counts, and only the two that end a game ask first', () => {
  const server = readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.deepEqual(ENTRIES.map(([action]) => action), JSON.parse(server.match(/\["resume",[^\]]*\]/)[0]));
  assert.equal(question(null), null);
  assert.deepEqual(question('restart'), { title: 'Restart game?', yes: 'Yes, restart game' });
  assert.deepEqual(question('lobby'), { title: 'Return to lobby?', yes: 'Yes, return to lobby' });
});

test('the look stays out of the games: its rules for buttons and headings would win from theirs', () => {
  const page = readFileSync(new URL('../src/app/join/page.tsx', import.meta.url), 'utf8');
  assert.match(page, /className=\{`np-unit \$\{look\.shell\} \$\{look\.unit\}`\}/);
  assert.match(page, /session\?\.gameName && !card \? look\.dark : look\.look/);
});
