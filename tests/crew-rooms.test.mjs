// Every room of Clay Crew can be finished with every number of friends, with nothing but the three buttons of a phone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Bots, WAYS } from './helpers-crew.mjs';
import { LEVELS } from '../src/lib/crew/levels.ts';
import { CREW, hits } from '../src/lib/crew/engine.ts';

test('there is a way through every room', () => assert.equal(WAYS.length, LEVELS.length));
for (const [i, room] of LEVELS.entries()) test(`${i + 1}. ${room.title}: done by 2 to 8`, () => {
  for (let n = 2; n <= 8; n++) { const b = new Bots(i, n); try { WAYS[i](b); } catch (e) { e.message = `${n} friends: ${e.message}`; throw e; } assert.equal(b.g.phase, 'done', `${n} friends`); assert.ok(b.g.cleared.has(i)); }
});
test('nobody starts inside something, everything stands in the room, and the words fit', () => {
  for (const [i, room] of LEVELS.entries()) for (let n = 2; n <= 8; n++) {
    assert.ok(room.title.length <= 22 && room.hint.length <= 82, room.title);
    const b = new Bots(i, n), { g } = b, [left, right] = g.level.view; if (!g.level.mode) b.wait(0.2);
    for (const a of g.actors) { assert.ok(![...g.solids, ...g.movers, ...g.crates].some(s => hits({ x: a.x + 0.05, y: a.y + 0.05, w: a.w - 0.1, h: a.h - 0.1 }, s)), `${room.title} ${n}`); assert.ok(a.y > -0.5); }
    for (const at of [g.key, g.door, ...g.pads]) assert.ok(at.x >= left && at.x + at.w <= right, `${room.title} ${n}`);
    for (const m of g.movers) for (const id of [...m.pads, ...(m.also ? [m.also] : [])]) assert.ok(g.pads.some(p => p.id === id), `${room.title}: ${id}`);
  }
  assert.equal(CREW.seats, 8);
});
