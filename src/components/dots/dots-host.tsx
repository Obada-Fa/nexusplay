"use client";

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { getSocket } from "@/lib/socket";
import { Finish, type Side } from "@/lib/evening";
import { DOT_WORLD } from "@/lib/places";
import type { DotsInput, Player } from "@/types/socket";
import { DotsAudio } from "@/lib/dots/audio";
import { DotsEngine } from "@/lib/dots/engine";
import { INK, mix, PAPER, TEXT } from "@/lib/dots/figures";
import { DotsRenderer, type Layout } from "@/lib/dots/render";
import { RES, STEP_RAD, World } from "@/lib/dots/world";
import { DotModel, ResIcon, resSvg } from "./pictures";
import s from "./dots.module.css";

type Snapshot = ReturnType<DotsEngine["snapshot"]>;
const color = (c: string) => ({ "--c": c } as CSSProperties);
const time = (t: number) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
const GIVES = ["buildings", "soldiers", "tanks, towers", "tanks"];
const Crown = () => <svg viewBox="0 0 20 16" className={s.crown} aria-hidden="true"><path d="M1 15V3l5 5 4-7 4 7 5-5v12z" /></svg>;

/** Runs Dot World on the TV: the Earth in front, everybody's orders come from the phones. */
export function DotsHost({ roomCode, players, paused, away, zoom, isLead, onRest, onFinish }: {
  roomCode: string; players: RefObject<Map<string, Player>>; paused: RefObject<boolean>; away: RefObject<Set<string>>; zoom: number;
  /** Whether this player sets up the game: the main remote, if it is one of `seated`. */
  isLead: (id: string, seated: string[]) => boolean; onRest: (resting: boolean) => void; onFinish: (places: Side[] | null) => void;
}) {
  const stage = useRef<HTMLDivElement>(null), side = useRef<HTMLDivElement>(null), map = useRef<HTMLDivElement>(null), names = useRef<HTMLDivElement>(null), lands = useRef<HTMLDivElement>(null), counts = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null), speed = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const box = stage.current; if (!box) return;
    const world = new World(), game = new DotsEngine(world), audio = new DotsAudio(), finish = new Finish(), sock = getSocket(), canvas = document.createElement("canvas");
    for (const p of players.current.values()) game.addPlayer(p);
    box.append(canvas); for (const el of [names.current, lands.current, counts.current]) el?.replaceChildren();
    let view: DotsRenderer | null = null, raf = 0, last = 0, acc = 0, hudAt = 0, mapAt = 0, homesAt = 0, homes: number[] = [], lead = -1, top = 0;
    try { view = new DotsRenderer(canvas, world); } catch (e) { queueMicrotask(() => setError(e instanceof Error ? e.message : String(e))); }
    if (process.env.NODE_ENV !== "production") Object.assign(window, { dotsGame: game, dotsView: view });

    // With &fps=1 in the address the TV shows how long a picture takes, for checking on a slow laptop.
    const meter = new URLSearchParams(window.location.search).has("fps") ? { frames: 0, work: 0, since: 0 } : null;
    let layout: Layout = { x: 0, y: 0, r: 1, w: 1, map: null }, covered: DOMRect[] = [];
    /** Under the clock, the news, the legend and the small map nothing is written on the Earth. */
    const hidden = (x: number, y: number) => covered.some(r => x > r.left - 12 && x < r.right + 12 && y > r.top - 12 && y < r.bottom + 12);
    const measure = () => {
      // While a match runs the Earth has the whole screen; before and after, the panel on the right has its part.
      const all = box.getBoundingClientRect(), right = side.current?.getBoundingClientRect(), m = map.current?.getBoundingClientRect(), free = right && right.width > 0 ? right.left - all.left : all.width; top = bar.current?.getBoundingClientRect().height ?? 0;
      covered = [...(names.current?.parentElement?.querySelectorAll("[data-cover]") ?? [])].map(el => { const r = el.getBoundingClientRect(); return new DOMRect(r.left - all.left, r.top - all.top, r.width, r.height); }).filter(r => r.width > 0);
      layout = { x: free / 2, y: (all.height + top) / 2, r: Math.max(40, Math.min((all.height - top) * 0.46, free * 0.47)), w: free, map: m && m.width > 0 ? { x: m.left - all.left, y: m.top - all.top, w: m.width, h: m.height } : null };
    };
    const mids = world.countries.map(c => world.vec(world.land[c.mid])), roots = world.countries.map(c => Math.sqrt(c.dots.length)), tints: number[] = world.countries.map(() => -2), sizes: number[] = world.countries.map(() => 0);
    const lines = world.countries.map(c => c.name.length > 11 && c.name.includes(" ") ? [c.name.slice(0, c.name.lastIndexOf(" ")), c.name.slice(c.name.lastIndexOf(" ") + 1)] : [c.name]), wides = lines.map(l => Math.max(...l.map(t => t.length))), tall = lines.map(l => l.length);
    const bySize = world.countries.map((_, i) => i).sort((a, b) => roots[b] - roots[a]), taken: number[][] = [];
    /** Everything that is written on the Earth goes straight to the page, because it moves every frame: the names of the lands, of the nations, and how big every army is. */
    const label = (ts: number) => {
      const N = names.current, L = lands.current, C = counts.current; if (!N || !L || !C || !view) return; const war = game.phase === "playing", H = box.clientHeight;
      if (ts - homesAt > 700) { homesAt = ts; homes = game.nations.map(n => n.gone ? -1 : game.home(n)); const best = game.ranking()[0]; lead = war && best ? game.nations.indexOf(best) : -1; }
      // Lands: the name and what the land gives, as big as the land allows. A name too small to read from the sofa is left out.
      while (L.children.length < world.countries.length) { const c = world.countries[L.children.length], el = document.createElement("span"); el.style.display = "none"; el.innerHTML = `${c.name.length > 11 && c.name.includes(" ") ? c.name.replace(/ (?=[^ ]*$)/, "<br>") : c.name}${resSvg(c.gives)}`; L.append(el); }
      const show = game.phase === "playing" || game.phase === "pick"; taken.length = 0;
      // The biggest lands first: a name that would lie on one already written is left out.
      for (const i of bySize) {
        const el = L.children[i] as HTMLElement, at = show ? view.spot(mids[i], layout) : null, size = at ? Math.min(32, at.r * STEP_RAD * roots[i] * 0.2 * (0.5 + 0.5 * at.d)) : 0; let on = at !== null && size >= 12.5 && at.x > 40 && at.x < layout.w - 40 && at.y > top + 14 && at.y < H - 30 && !hidden(at.x, at.y + size);
        if (on) { const wide = wides[i] * size * 0.31 + 6, y0 = at!.y + at!.r * STEP_RAD * 1.1, y1 = y0 + size * (tall[i] * 1.05 + 1.1); for (const t of taken) if (at!.x - wide < t[1] && at!.x + wide > t[0] && y0 < t[3] && y1 > t[2]) { on = false; break; } if (on) taken.push([at!.x - wide, at!.x + wide, y0, y1]); }
        if (!on) { if (sizes[i]) { sizes[i] = 0; el.style.display = "none"; } continue; }
        const px = Math.round(size); if (sizes[i] !== px) { if (!sizes[i]) el.style.display = ""; sizes[i] = px; el.style.fontSize = `${px}px`; }
        // On a nation's bright colour the name is dark with a light edge; on free land, in the night, it is the other way round.
        const o = game.holder[i]; if (tints[i] !== o) { tints[i] = o; const n = o >= 0 ? game.nations[o] : undefined; el.style.setProperty("--h", n ? mix(n.color, "#ffffff", 0.5) : PAPER); el.style.setProperty("--t", n ? INK : TEXT); }
        el.style.transform = `translate(${at!.x.toFixed(1)}px, ${(at!.y + at!.r * STEP_RAD * 1.1).toFixed(1)}px) translate(-50%, 0)`;
      }
      while (N.children.length < 8) N.append(document.createElement("span"));
      for (let i = 0; i < 8; i++) {
        const el = N.children[i] as HTMLElement, n = game.nations[i], at = n && homes[i] >= 0 && game.phase !== "lobby" && game.phase !== "matchover" ? view.spot(world.vec(world.land[homes[i]]), layout) : null, on = at !== null && at.x > 30 && at.x < layout.w - 30 && at.y > top + 40 && !hidden(at.x, at.y - 30);
        el.style.display = on ? "" : "none"; if (!on) continue;
        if (el.textContent !== n.name) el.textContent = n.name; el.className = i === lead ? s.first : "";
        el.style.setProperty("--c", n.color); el.style.opacity = String(Math.min(1, (at!.d - 0.25) * 5)); el.style.transform = `translate(${at!.x.toFixed(1)}px, ${(at!.y - at!.r * (war ? 0.082 : 0.1)).toFixed(1)}px) translate(-50%, -100%)`;
      }
      const B = view.badges; while (C.children.length < Math.min(60, B.length)) C.append(document.createElement("span"));
      for (let i = 0; i < C.children.length; i++) {
        const el = C.children[i] as HTMLElement, b = B[i], on = b !== undefined && b.x > 10 && b.x < layout.w - 10 && b.y > top + 8 && !hidden(b.x, b.y);
        el.style.display = on ? "" : "none"; if (!on) continue;
        if (el.textContent !== b.text) el.textContent = b.text; el.style.setProperty("--c", b.color); el.style.transform = `translate(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px) translate(-50%, -50%)`;
      }
    };

    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame);
      if (paused.current) { last = 0; acc = 0; audio.rest(); return; }
      // A slow TV draws fewer pictures, but the match keeps its pace: up to a quarter of a second is caught up per picture.
      const dt = last ? Math.min((ts - last) / 1000, 0.25) : 0; acc += dt; last = ts;
      while (acc >= 1 / 60) { game.step(1 / 60); acc -= 1 / 60; }
      for (const e of game.happened.splice(0)) { audio.play(e, game); view?.event(e, game); }
      audio.music(game, dt);
      if (ts - hudAt > 150) {
        hudAt = ts; measure(); setHud(game.snapshot()); onRest(game.phase === "lobby" || game.phase === "matchover"); onFinish(finish.once(DOT_WORLD, game));
        // The map itself changes slowly for a hand on a phone, so it goes out half as often.
        const withMap = ts - mapAt > 290; if (withMap) mapAt = ts;
        for (const id of players.current.keys()) if (!away.current.has(id)) sock.emit("dots_status", { ...game.status(id, withMap), lead: isLead(id, game.humans.map(h => h.id)) });
      }
      const before = performance.now();
      if (view) { view.render(game, ts / 1000, dt, layout); label(ts); }
      if (meter && view) { meter.frames++; meter.work += performance.now() - before; if (ts - meter.since > 1000) { if (speed.current) speed.current.textContent = `${(1000 / Math.max(1, meter.frames) * (ts - meter.since) / 1000).toFixed(1)} ms a picture, ${(meter.work / Math.max(1, meter.frames)).toFixed(1)} ms of it drawing, ${view.drawn} dots on top of the Earth`; meter.frames = 0; meter.work = 0; meter.since = ts; } }
    };
    raf = requestAnimationFrame(frame);

    const joined = ({ player }: { player: Player }) => { game.addPlayer(player); };
    const left = ({ playerId }: { playerId: string }) => game.removePlayer(playerId);
    const input = ({ playerId, action }: { playerId: string; action: DotsInput }) => {
      if (paused.current || (action.kind === "lobby" && !isLead(playerId, game.humans.map(h => h.id)))) return;
      game.input(playerId, action);
    };
    const key = (e: KeyboardEvent) => {
      if (paused.current || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase();
      if (k === "enter") { if (game.phase === "lobby" && game.humans.length) game.startPick(); else if (game.phase === "matchover" && game.timer <= 0) game.toLobby(); }
      else if (k === "c") game.setCpus(game.cpus >= 7 ? 0 : game.cpus + 1);
      else if (k === "l") game.setLength(game.length + 1);
    };
    sock.on("player_joined", joined); sock.on("player_left", left); sock.on("player_dots_input", input); window.addEventListener("keydown", key);
    return () => { cancelAnimationFrame(raf); audio.rest(); sock.off("player_joined", joined); sock.off("player_left", left); sock.off("player_dots_input", input); window.removeEventListener("keydown", key); view?.dispose(); canvas.remove(); };
  }, [players, paused, away, isLead, onRest, onFinish]);

  const phase = hud?.phase ?? "lobby", win = hud?.winner, alive = hud?.nations.filter(n => !n.gone) ?? [], free = Math.max(0, 100 - alive.reduce((k, n) => k + n.share, 0));
  const ranks = hud && <div className={`${s.ranks} ${s.beside}`}>{hud.nations.map(n => <div key={n.id} className={n.gone ? s.gone : ""} style={color(n.color)}><i /><span>{n.name}</span><b>{n.gone ? "Beaten" : `${n.share}%`}</b><em><u style={{ width: `${Math.min(100, n.share / 60 * 100)}%` }} /></em></div>)}</div>;
  return (
    <div className={`${s.tv} ${phase === "playing" ? s.zoomed : ""}`} style={{ "--s": `${14 * zoom}px` } as CSSProperties}>
      <div ref={stage} className={s.stage} />
      <div ref={lands} className={s.lands} />
      <div ref={counts} className={s.counts} />
      <div ref={names} className={s.names} />
      {/* Who leads, always: every nation's part of the Earth, the biggest first. */}
      <div ref={bar} className={s.race} style={phase === "playing" ? undefined : { display: "none" }}>
        {alive.map((n, i) => <div key={n.id} style={{ ...color(n.color), flexGrow: n.share }}><span>{i === 0 && <Crown />}<em>{n.name}</em></span><b>{n.share}%</b></div>)}
        <div className={s.rest} style={{ flexGrow: free * 0.7 }}><span>free</span></div>
      </div>
      {phase === "playing" && hud && <>
        <div className={s.clockCard} data-cover><b className={`${s.clock} ${hud.clock <= 30 ? s.late : ""}`}>{time(hud.clock)}</b><span>{hud.truce > 0 ? <>Borders open in <b>{time(hud.truce)}</b></> : "60% of the Earth wins"}</span><em>Join <b>{roomCode}</b></em></div>
        <div className={s.news} data-cover>{hud.news.map((k, i) => <p key={`${i}${k.text}`} style={color(k.color || TEXT)}><i />{k.text}</p>)}</div>
        <div className={s.gives} data-cover>{RES.map((r, i) => <p key={r}><ResIcon kind={i} /><b>{r[0].toUpperCase() + r.slice(1)}</b><span>{GIVES[i]}</span></p>)}</div>
      </>}
      <div ref={side} className={s.side} style={phase === "playing" ? { display: "none" } : undefined}>
        <header><h1>Dot World</h1>{phase !== "lobby" && <span className={s.join}>Join<b>{roomCode}</b></span>}</header>
        {phase === "lobby" && hud && <>
          <p className={s.lead}>Take the Earth, land by land.</p>
          <ul className={s.how}>
            <li><DotModel name="soldier" color="#f2542d" /><span><b>Tap your army</b>, then the land it should take. Every land gives gold, food, steel or oil.</span></li>
            <li><DotModel name="refinery" color="#f2542d" /><span>A <b>Works</b> makes a land give much more.</span></li>
            <li><DotModel name="barracks" color="#f2542d" /><span><b>Barracks</b> train soldiers, a <b>tank factory</b> builds tanks.</span></li>
            <li><DotModel name="tower" color="#f2542d" /><span>A <b>tower</b> guards a land. Tanks break towers.</span></li>
          </ul>
          <div className={s.set}><span>Computer players<b>{hud.cpus}</b></span><span>Match<b>{hud.minutes} min</b></span></div>
          <p className={s.hint}>Everybody taps Ready on their phone.</p>
          <div className={`${s.people} ${s.beside}`}>{hud.humans.length ? hud.humans.map(h => <span key={h.id} style={color(h.color)}><i />{h.name}<b>{h.ready ? "Ready" : ""}</b></span>) : <p>Scan the code to join.</p>}</div>
        </>}
        {phase === "pick" && hud && <>
          <div className={s.clock}>{hud.timer}</div>
          <p className={s.lead}>Choose the land you start in: turn the Earth on your phone and tap it.</p>
          <div className={s.people}>{hud.nations.map(n => <span key={n.id} style={color(n.color)}><i />{n.name}<b>{n.ready ? "Ready" : n.place}</b></span>)}</div>
        </>}
        {phase === "matchover" && hud && win && <>
          <div className={s.winner} style={color(win.color)}><DotModel name="hq" color={win.color} /><h2>{win.name} wins</h2><p>{hud.how}</p></div>
          <p className={s.hint}>Tap Play again on a phone for the next match.</p>
          {ranks}
        </>}
      </div>
      <div ref={map} className={s.mini} data-cover style={phase === "playing" ? undefined : { display: "none" }} />
      <div ref={speed} className={s.speed} />
      {error && <div className={s.oops}>{error}</div>}
    </div>
  );
}
