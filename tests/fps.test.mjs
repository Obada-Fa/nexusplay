import test from 'node:test';
import assert from 'node:assert/strict';
import { FpsMeter } from '../src/lib/fps.ts';
test('fps: current, average and worst second; loading and pauses do not count', () => {
  const m = new FpsMeter(); let t = 1000;
  const run = (ms, dt) => { for (let e = 0; e < ms; e += dt) m.frame(t += dt); };
  m.frame(t += 700); m.frame(t += 700); // slow start
  run(3000, 1000 / 60); assert.ok(Math.abs(m.current - 60) < 1 && Math.abs(m.worst - 60) < 1 && m.longest < 20);
  run(2000, 50); assert.ok(Math.abs(m.current - 20) < 1 && Math.abs(m.worst - 20) < 1 && m.average > 25 && m.average < 50);
  run(2000, 1000 / 60); assert.ok(m.current > 58 && m.worst < 21);
  m.pause(); t += 60000; m.frame(t); assert.ok(m.longest <= 50.1);
});
