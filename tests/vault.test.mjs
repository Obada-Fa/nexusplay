import test from 'node:test';
import assert from 'node:assert/strict';
import { Library, OWN } from '../src/lib/rhythm/library.ts';
import { readBeats, readCard, same, space, VaultError } from '../src/lib/rhythm/vault.ts';
import { fakeSong, RATE } from './helpers-fake-song.mjs';

/** The browser's database, without a browser. What goes in is copied, as there. */
class Shelf {
  cards = new Map(); files = new Map(); heard = new Map(); room = Infinity; off = false; reads = 0;
  check() { if (this.off) throw new VaultError('off'); }
  async list() { this.check(); return [...this.cards.values()].map(c => readCard(structuredClone(c))).sort((a, b) => a.added - b.added); }
  async add(card, file) { this.check(); if (this.files.size >= this.room) throw new VaultError('full'); this.cards.set(card.id, structuredClone(card)); this.files.set(card.id, new Blob([await file.arrayBuffer()])); }
  async update(card, beats) { this.check(); this.cards.set(card.id, structuredClone(card)); if (beats) this.heard.set(card.id, structuredClone(beats)); }
  async file(id) { this.check(); this.reads++; return this.files.get(id) ?? null; }
  async beats(id) { this.check(); return readBeats(this.heard.get(id)); }
  async remove(ids) { this.check(); for (const id of ids) for (const m of [this.cards, this.files, this.heard]) m.delete(id); }
}
const pcm = new Map([1, 2, 3, 4].map(seed => [seed, fakeSong({ seed, bars: 14, tempo: () => 100 + seed * 8 }).pcm]));
let opened = 0;
/** File text: "song <seed> <tags>". The sound follows from the seed alone. */
const open = async file => { opened++; const [kind, seed] = (await file.text()).split(' '); if (kind !== 'song') throw new Error('no music'); const x = pcm.get(+seed); return { length: x.length, sampleRate: RATE, duration: x.length / RATE, numberOfChannels: 1, getChannelData: () => x }; };
const file = (seed, name = `Song ${seed}.mp3`, tags = '') => new File([`song ${seed} ${tags}`], name, { lastModified: 1000 + seed });
const library = shelf => { const l = new Library(shelf, open); l.said = []; l.onSay = t => l.said.push(t); return l; };
const settled = async l => { for (let i = 0; i < 2000; i++) { if (l.loaded && !l.own.some(s => s.kept === 'new' || s.state === 'waiting' || s.state === 'busy') && !l.working) return; await new Promise(r => setTimeout(r, 5)); } throw new Error('never settled'); };
const titles = l => l.own.map(s => s.title);

test('own songs are back after a reload, each with its own arrows and corrections, and nothing is decoded until one is played', async () => {
  const shelf = new Shelf(), a = library(shelf); a.add([file(1), file(2), file(3)]); await settled(a);
  assert.deepEqual(titles(a), ['Song 1', 'Song 2', 'Song 3']); assert.equal(a.mine.count, 3); assert.equal(a.mine.loose, 0);
  const before = {}; for (let s of a.own) { a.setFix(s = (await a.ready(s)).song, { shift: 10 * s.title.at(-1) }); before[s.title] = await a.ready(s); }
  await new Promise(r => setTimeout(r, 10));
  const b = library(shelf); b.saved = a.saved; await b.loaded; b.songs.forEach(s => { if (!s.tune) s.fix = b.saved.fixes[s.print]; });
  opened = shelf.reads = 0; void b.work(); await settled(b);
  assert.deepEqual(titles(b), ['Song 1', 'Song 2', 'Song 3']); assert.ok(b.own.every(s => s.state === 'ready' && /beats a minute/.test(s.note) && !s.analysis && !s.file)); assert.equal(opened + shelf.reads, 0, 'the list alone reads no sound');
  for (const s of [...b.own].reverse()) { const now = await b.ready(s), was = before[s.title]; assert.equal(s.fix.shift, 10 * s.title.at(-1)); assert.deepEqual(now.charts, was.charts); assert.deepEqual([now.from, now.length], [was.from, was.length]); }
  assert.equal(opened, 3); assert.equal(b.own.filter(s => s.analysis).length, 1, 'only the last one is in the memory'); b.rest(); assert.equal(b.own.filter(s => s.analysis).length, 0);
});
test('the same song twice: same file, same bytes under another name, same sound with other tags', async () => {
  const shelf = new Shelf(), l = library(shelf); l.add([file(1), file(2)]); await settled(l);
  const id = l.own[0].id; assert.equal(l.add([file(1)]), id, 'the list goes to the one that is there'); assert.match(l.said.pop(), /Song 1.*already/); await settled(l);
  l.add([file(1, 'Copy.mp3')]); await settled(l); assert.match(l.said.pop(), /“Song 1” is already/);
  l.add([file(2, 'Retagged.mp3', 'tags')]); const late = l.own.at(-1); assert.equal((await l.ready(late)).song.title, 'Song 2', 'who waited for it gets the one that stayed'); await settled(l); assert.match(l.said.pop(), /“Song 2” is already/);
  l.add([file(1), file(2)]); assert.match(l.said.pop(), /2 songs were already/); await settled(l);
  assert.deepEqual(titles(l), ['Song 1', 'Song 2']); assert.equal(shelf.files.size, 2); assert.equal(shelf.cards.size, 2);
});
test('a full disk or a private window: the songs still play, the screen says so, and room is used once there is some', async () => {
  const shelf = new Shelf(); shelf.room = 1; const l = library(shelf); l.add([file(1), file(2), file(3)]); await settled(l);
  assert.equal(l.mine.loose, 2); assert.match(l.mine.why, /disk is full/); assert.equal(l.said.filter(t => /disk is full/.test(t)).length, 1, 'said once'); assert.ok(l.own.every(s => s.state === 'ready'));
  assert.ok((await l.ready(l.own[2])).charts[0].notes.length > 10);
  await l.remove([l.own[0]]); await settled(l); assert.equal(l.mine.loose, 1); shelf.room = 9; await l.remove([]); await settled(l); assert.equal(l.mine.loose, 0); assert.equal(shelf.heard.size, 2);
  const none = new Shelf(); none.off = true; const p = library(none); p.add([file(1), file(2)]); await settled(p); assert.equal(p.mine.loose, 2); assert.match(p.mine.why, /private window/); assert.ok((await p.ready(p.own[1])).buffer);
});
test('broken, silent and stubborn files are refused with a reason and leave nothing behind; too many are stopped', async () => {
  const shelf = new Shelf(), l = library(shelf); l.add([new File(['junk'], '<img src=x onerror=alert(1)>.mp3'), file(1)]); await settled(l); await new Promise(r => setTimeout(r, 10));
  assert.equal(l.own[0].state, 'bad'); assert.match(l.own[0].error, /can't read/); assert.equal(shelf.files.size, 1); await assert.rejects(l.ready(l.own[0]), /can't read/); assert.equal(l.mine.count, 1);
  const card = { ...[...shelf.cards.values()][0], id: 'own-0123456789abcdef', print: '', tries: 3 }; shelf.cards.set(card.id, card); const again = library(shelf); await again.loaded; assert.equal(again.own.find(s => s.id === card.id).state, 'bad');
  l.add(Array.from({ length: OWN.most + 5 }, (_, i) => new File([`junk ${i}`], `${i}.mp3`))); assert.equal(l.own.length, OWN.most); assert.match(l.said.at(-1), /Not everything fits/);
});
test('removing one or all deletes the files too, also while they are being prepared; the built-in songs stay', async () => {
  const shelf = new Shelf(), l = library(shelf), builtIn = l.songs.length; l.add([file(1), file(2), file(3), file(4)]); await settled(l);
  const gone = []; l.onGone = i => gone.push(i); await l.remove([l.own[1]]); assert.deepEqual(gone, [builtIn + 1]); assert.deepEqual(titles(l), ['Song 1', 'Song 3', 'Song 4']); assert.equal(shelf.files.size, 3);
  await l.remove(l.songs); await settled(l); assert.equal(l.songs.length, builtIn); assert.deepEqual([shelf.files.size, shelf.cards.size, shelf.heard.size], [0, 0, 0]);
  l.add([file(1), file(2)]); await new Promise(r => setTimeout(r, 1)); await l.remove(l.own); await settled(l); await new Promise(r => setTimeout(r, 30)); assert.deepEqual([shelf.files.size, shelf.cards.size, l.own.length], [0, 0, 0]);
});
test('what is stored is checked on reading, sizes read well, files are compared by content', async () => {
  assert.equal(readCard(null), null); assert.equal(readCard({ id: '../x' }), null); const c = readCard({ id: 'own-0123456789abcdef', title: 7, size: 'x', tries: -1, note: 'n'.repeat(999) }); assert.deepEqual([c.title, c.size, c.tries, c.note.length], ['Song', 0, 0, 120]);
  assert.equal(readBeats({ version: 1, onset: new Float32Array(4), loud: new Float32Array(3) }), null); assert.deepEqual([space(1234567), space(84e6), space(1.94e9)], ['1.2 MB', '84 MB', '1.9 GB']);
  const x = new Uint8Array(3000).fill(1), y = x.slice(); y[2999] = 2; assert.equal(await same(new Blob([x]), new Blob([x.slice()]), 1000), true); assert.equal(await same(new Blob([x]), new Blob([y]), 1000), false);
});
test('a song from a phone is answered when its arrows are made; one that can’t be used doesn’t stay in the list', async () => {
  const shelf = new Shelf(), l = library(shelf);
  assert.deepEqual(await l.receive(file(1)), { why: '', title: 'Song 1', text: '' });
  assert.equal((await l.receive(file(1))).why, 'there'); assert.equal((await l.receive(file(1, 'Copy.mp3'))).why, 'there');
  const bad = await l.receive(new File(['junk'], 'clip.mp4')); assert.equal(bad.why, 'no'); assert.match(bad.text, /^The TV can't read/); await settled(l);
  assert.deepEqual(titles(l), ['Song 1']); assert.equal(shelf.files.size, 1);
  l.allowed = false; let done = false; const later = l.receive(file(2)).then(x => { done = true; return x; });
  await new Promise(r => setTimeout(r, 450)); assert.equal(done, false); assert.equal(l.own[1].state, 'waiting', 'no arrows while a song plays');
  l.allowed = true; void l.work(); assert.equal((await later).why, '');
  l.add(Array.from({ length: OWN.most }, (_, i) => new File([`junk ${i}`], `${i}.mp3`))); assert.equal((await l.receive(file(3))).why, 'full');
});
