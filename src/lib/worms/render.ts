import { fitted, widthOf, write } from "../../look/canvas.ts";
import { face, HOT, INK, OFF, PAPER, TAB } from "../../look/grounds.ts";
import type { Barrel, Crate, Fx, Mine, Proj, Team, Worm, WormsEngine } from "./engine";
import { calm, edgeOf, far, free, near, opensTurn, plain, stack, STRIP, TRAY, type Edge, type Label } from "./look.ts";
import { drawWeaponPicture } from "./pictures.ts";
import { H, THEMES, W } from "./terrain.ts";
import { WEAPON, WEAPONS } from "./weapons.ts";

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** The outline of worms and things, in the engine's units, and of signs, in units of the picture. */
const LINE = 1.7, SIGN = 6;
const SKIN = "#ffb3a1", SOLE = 8; // from the middle of a worm to the ground
const PLATE = 58, FIGURES = 48;

/** Measuring letters is slow, so what fits is measured once a second (the font may arrive late). */
const fits = new Map<string, { text: string; size: number; wide: number }>(); let measured = -1;
function fit(g: Ctx, text: string, size: number, room = Infinity) {
  const key = `${size} ${room} ${text}`; let f = fits.get(key);
  if (!f) { const t = fitted(text, room, size, (a, s) => widthOf(g, a, s)); fits.set(key, f = { ...t, wide: widthOf(g, t.text, t.size) }); }
  return f;
}
function say(g: Ctx, text: string, x: number, y: number, size: number, o: { room?: number; align?: CanvasTextAlign; color?: string } = {}) {
  const f = fit(g, text, size, o.room); write(g, f.text, x, y, f.size, { align: o.align, color: o.color }); return f.wide;
}
function sign(g: Ctx, x: number, y: number, w: number, h: number, fill: string, line = SIGN) { g.fillStyle = INK; g.fillRect(x, y, w, h); g.fillStyle = fill; g.fillRect(x + line, y + line, w - 2 * line, h - 2 * line); }
const alive = (t: Team) => t.worms.filter(w => w.state === "ok").length;
const health = (t: Team) => t.worms.reduce((n, w) => n + (w.state === "ok" ? Math.max(0, Math.ceil(w.shown)) : 0), 0);
const disc = (g: Ctx, x: number, y: number, r: number) => { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); };

export class WormsRenderer {
  /** The middle of the picture and how many pixels one of the engine's units is; the sound uses it too. */
  cam = { x: W / 2, y: H / 2, z: 0.5 };
  private last = 0;
  /** The line of news on show, and since when. */
  private told: { of: WormsEngine["feed"][number] | null; since: number } = { of: null, since: 0 };

  render(ctx: Ctx, g: WormsEngine, vw: number, vh: number, time: number) {
    const dt = this.last ? Math.min(0.05, time - this.last) : 0; this.last = time;
    if (Math.floor(time) !== measured) { measured = Math.floor(time); fits.clear(); }
    const u = Math.min(vw / 1920, vh / 1080), w = vw / u, h = vh / u, theme = g.terrain?.theme ?? THEMES[g.theme];
    ctx.save(); ctx.scale(u, u);
    ctx.fillStyle = theme.sky; ctx.fillRect(0, 0, w, h);
    if (g.terrain && g.phase === "gameover") this.winner(ctx, g, w, h, time);
    else if (g.terrain) this.battle(ctx, g, w, h, u, time, dt);
    ctx.restore();
  }

  private battle(ctx: Ctx, g: WormsEngine, w: number, h: number, u: number, time: number, dt: number) {
    const low = h - STRIP, theme = g.terrain!.theme;
    this.follow(g, w, low, u, dt);
    const z = this.cam.z / u, sh = g.shake * 10, ox = w / 2 - this.cam.x * z + (Math.random() - 0.5) * sh, oy = low / 2 - this.cam.y * z + (Math.random() - 0.5) * sh;
    ctx.save(); ctx.translate(ox, oy); ctx.scale(z, z);
    g.terrain!.land?.draw(ctx, -ox / z, -oy / z, (w - ox) / z, (low - oy) / z);
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    for (const s of g.graves) { ctx.beginPath(); ctx.moveTo(s.x - 6, s.y + 7); ctx.lineTo(s.x - 6, s.y - 5); ctx.arc(s.x, s.y - 5, 6, Math.PI, 0); ctx.lineTo(s.x + 6, s.y + 7); ctx.closePath(); this.inked(ctx, OFF); ctx.fillStyle = s.color; ctx.fillRect(s.x - 4.8, s.y - 1, 9.6, 4); }
    for (const b of g.barrels) this.barrel(ctx, b, time);
    for (const m of g.mines) this.mine(ctx, m, time);
    for (const c of g.crates) this.crate(ctx, c, time);
    for (const pass of [0, 1, 2]) { ctx.fillStyle = [INK, HOT, TAB][pass]; ctx.beginPath(); for (const f of g.flames) { const r = 5 + Math.sin(time * 30 + f.x); disc(ctx, f.x, f.y - 3 + pass, r - [0, 1.5, 3][pass]); } ctx.fill(); }
    const current = ["turnstart", "turn", "retreat"].includes(g.phase) ? g.activeId : -1;
    for (const v of g.worms) if (v.state !== "dead" && v.state !== "drowning") this.worm(ctx, g, v, v.id === current, time);
    for (const p of g.projs) this.shot(ctx, p, time);
    this.effects(ctx, g.fx);
    this.water(ctx, g, theme.water[1], time, -ox / z, (w - ox) / z);
    // The water is one flat colour, so whoever sinks is drawn pale on top of it, with their bubbles.
    ctx.globalAlpha = 0.6; for (const v of g.worms) if (v.state === "drowning") this.worm(ctx, g, v, false, time); ctx.globalAlpha = 1;
    for (const f of g.fx) if (f.kind === "bubble" && f.y > g.waterY) { ctx.beginPath(); ctx.arc(f.x, f.y, f.size, 0, TAU); this.inked(ctx, PAPER, 1); }
    ctx.restore();

    const labels = this.labels(ctx, g, ox, oy, z, w, low, current);
    // Aim and power lie over the labels: whoever shoots upwards has to see them.
    ctx.save(); ctx.translate(ox, oy); ctx.scale(z, z); ctx.lineJoin = ctx.lineCap = "round"; this.aim(ctx, g, time); ctx.restore();
    this.beyond(ctx, g, ox, oy, z, w, low, time, labels);
    this.strip(ctx, g, w, h, low);
    this.top(ctx, g, w, time);
    this.news(ctx, g, w, low);
  }

  // ── Camera ────────────────────────────────────────────────────────────────
  private focus(g: WormsEngine): { x: number; y: number; k: number; wide: boolean } {
    if (g.phase === "intro") return { x: W / 2, y: H * 0.55, k: 1.5, wide: true };
    if (g.dying && g.dying.state === "dying") return { x: g.dying.x, y: g.dying.y, k: 4, wide: false };
    const live = g.projs.filter(p => p.t >= 0);
    if (live.length) {
      const p = live.includes(g.lastProj!) ? g.lastProj! : live[live.length - 1];
      return { x: p.x + p.vx * 0.15, y: p.y + p.vy * 0.1, k: 6, wide: false };
    }
    // Whoever goes under is seen doing it, also when the rising water takes them far from whoever just played.
    const sinks = g.phase === "turn" || g.phase === "turnstart" ? undefined : g.worms.find(w => w.state === "drowning");
    if (sinks) return { x: sinks.x, y: g.waterY - 30, k: 6, wide: false };
    if (g.focusCrate) return { x: g.focusCrate.x, y: Math.max(200, g.focusCrate.y), k: 3, wide: false };
    if (g.targeting && g.phase === "turn") return { x: g.cursor.x, y: g.cursor.y, k: 5, wide: false };
    if (g.phase === "settle" || g.phase === "resolve") {
      let fast: Worm | null = null, sp = 40;
      for (const w of g.worms) if (w.state !== "dead" && !w.grounded && Math.hypot(w.vx, w.vy) > sp) { sp = Math.hypot(w.vx, w.vy); fast = w; }
      if (fast) return { x: fast.x, y: fast.y, k: 5, wide: false };
    }
    const a = g.active;
    return a ? { x: a.x, y: a.y - 30, k: 4, wide: false } : { x: W / 2, y: H / 2, k: 2, wide: true };
  }
  private follow(g: WormsEngine, w: number, h: number, u: number, dt: number) {
    const f = this.focus(g), least = far(w, h), zt = u * (f.wide ? least : Math.max(least, near(w)));
    const c = this.cam, a = 1 - Math.exp(-dt * f.k), az = 1 - Math.exp(-dt * 2);
    if (!dt) { c.x = f.x; c.y = f.y; c.z = zt; }
    c.x += (f.x - c.x) * a; c.y += (f.y - c.y) * a; c.z += (zt - c.z) * az;
    const hw = w * u / 2 / c.z, hh = h * u / 2 / c.z;
    c.x = hw * 2 >= W + 400 ? W / 2 : Math.max(-200 + hw, Math.min(W + 200 - hw, c.x));
    c.y = Math.min(H + 30 - hh, Math.max(-260 + hh, c.y));
  }

  // ── The battle, in the engine's units ─────────────────────────────────────
  private inked(ctx: Ctx, fill: string, line = LINE) { ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = line; ctx.stroke(); }
  private water(ctx: Ctx, g: WormsEngine, fill: string, time: number, x0: number, x1: number) {
    ctx.beginPath(); ctx.moveTo(x0 - 20, H + 400);
    for (let x = Math.floor(x0 / 12) * 12 - 12; x <= x1 + 12; x += 12) ctx.lineTo(x, g.waterY + Math.sin(x * 0.045 + time * 1.4) * 2.6);
    ctx.lineTo(x1 + 20, H + 400); ctx.closePath(); this.inked(ctx, fill, 2.6);
  }
  private barrel(ctx: Ctx, b: Barrel, time: number) {
    ctx.save(); ctx.translate(b.x, b.y);
    ctx.beginPath(); ctx.rect(-7, -9, 14, 18); this.inked(ctx, b.fuse >= 0 && Math.sin(time * 40) > 0 ? PAPER : HOT);
    ctx.fillStyle = INK; ctx.fillRect(-7, -5.6, 14, 1.4); ctx.fillRect(-7, 4.4, 14, 1.4);
    ctx.fillStyle = TAB; ctx.beginPath(); ctx.moveTo(0, -4); ctx.quadraticCurveTo(5, 0.5, 2.6, 3.6); ctx.lineTo(-2.6, 3.6); ctx.quadraticCurveTo(-5, 0.5, 0, -4); ctx.fill();
    ctx.restore();
  }
  private mine(ctx: Ctx, m: Mine, time: number) {
    const on = m.fuse > 0 ? Math.sin(time * 40) > 0 : m.armT > 0 ? false : Math.sin(time * 3 + m.id) > 0;
    ctx.save(); ctx.translate(m.x, m.y);
    if (m.fuse > 0) { ctx.beginPath(); ctx.arc(0, -2, 11, 0, TAU); ctx.strokeStyle = on ? HOT : PAPER; ctx.lineWidth = 2.4; ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, -3.6, 2.6, 0, TAU); this.inked(ctx, on ? HOT : PAPER, 1.4);
    ctx.beginPath(); ctx.moveTo(-6, 4); ctx.quadraticCurveTo(-5.5, -2.8, 0, -2.8); ctx.quadraticCurveTo(5.5, -2.8, 6, 4); ctx.closePath(); this.inked(ctx, OFF, 1.4);
    ctx.restore();
  }
  private crate(ctx: Ctx, c: Crate, time: number) {
    ctx.save(); ctx.translate(c.x, c.y);
    if (c.chute) {
      ctx.rotate(Math.sin(time * 1.7 + c.id) * 0.15); ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-7, -8); ctx.lineTo(-21, -34); ctx.moveTo(7, -8); ctx.lineTo(21, -34); ctx.moveTo(0, -8); ctx.lineTo(0, -34); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-23, -33); ctx.arc(0, -33, 23, Math.PI, 0); ctx.closePath(); this.inked(ctx, HOT);
      ctx.beginPath(); ctx.moveTo(-9, -33); ctx.quadraticCurveTo(-9, -50, 0, -56); ctx.quadraticCurveTo(9, -50, 9, -33); ctx.closePath(); this.inked(ctx, PAPER);
    }
    this.box(ctx, c); ctx.restore();
  }
  private box(ctx: Ctx, c: Crate) {
    ctx.beginPath(); ctx.rect(-8, -8, 16, 16); this.inked(ctx, c.kind === "health" ? PAPER : TAB);
    if (c.kind === "health") { ctx.fillStyle = HOT; ctx.fillRect(-2, -5.5, 4, 11); ctx.fillRect(-5.5, -2, 11, 4); }
    else { ctx.beginPath(); ctx.arc(0, -2, 2.6, Math.PI, Math.PI * 2.4); ctx.lineTo(0, 2); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = INK; ctx.fillRect(-1.1, 3.8, 2.2, 2.2); }
  }

  /** A worm around 0, 0 looking right. `look`: where to, as an angle. */
  private body(ctx: Ctx, color: string, look: number, o: { hurt?: boolean; shut?: boolean; mouth?: boolean; flap?: number }) {
    const flap = o.flap ?? 0;
    ctx.lineJoin = ctx.lineCap = "round";
    // The knot of the headband flies behind the head.
    ctx.beginPath(); ctx.moveTo(-3.6, -8); ctx.lineTo(-10, -11.6 + flap); ctx.lineTo(-9, -4.6 + flap); ctx.closePath(); this.inked(ctx, color);
    ctx.beginPath(); ctx.moveTo(-3.6, -9); ctx.lineTo(-3.6, 0.6); ctx.lineTo(-8.2, 0.6); ctx.arc(-8.2, 4.3, 3.7, -Math.PI / 2, Math.PI / 2, true); ctx.lineTo(1.4, SOLE); ctx.quadraticCurveTo(7.2, SOLE, 7.2, 1.4); ctx.lineTo(7.2, -9); ctx.closePath(); this.inked(ctx, o.hurt ? PAPER : SKIN);
    ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(1.8, -11, 4, 2.4, 0, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.rect(-3.8, -11, 11.2, 4); this.inked(ctx, color);
    for (const x of [2.6, 6.6]) {
      ctx.beginPath(); ctx.arc(x, -3.6, 2.2, 0, TAU); this.inked(ctx, o.shut ? SKIN : PAPER, 1.1);
      ctx.fillStyle = INK; if (o.shut) ctx.fillRect(x - 1.6, -4.1, 3.2, 1); else { ctx.beginPath(); ctx.arc(x + Math.cos(look) * 0.9, -3.6 + Math.sin(look) * 0.9, 1, 0, TAU); ctx.fill(); }
    }
    if (o.mouth) { ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(4.4, 1.6, 1.5, 1.9, 0, 0, TAU); ctx.fill(); }
  }
  private worm(ctx: Ctx, g: WormsEngine, w: Worm, active: boolean, time: number) {
    const team = g.teams[w.team], air = !w.grounded && w.state === "ok";
    const walking = active && w.grounded && (team.keys.has("left") || team.keys.has("right")) && !g.targeting && !g.charging, jet = active && g.jetOn;
    ctx.save();
    ctx.translate(w.x + (w.state === "dying" ? Math.sin(time * 60) * 1.2 : 0), w.y);
    if (air && Math.hypot(w.vx, w.vy) > 160 && !jet) ctx.rotate(w.spin);
    const sq = w.landT > 0 ? 1 - w.landT * 0.8 : walking ? 1 + Math.sin(w.walkT * 28) * 0.05 : 1;
    ctx.translate(0, SOLE); ctx.scale(w.face * (2 - sq), sq); ctx.translate(0, -SOLE - (walking ? Math.abs(Math.sin(w.walkT * 14)) * 1.6 : 0));
    if (jet) { ctx.beginPath(); ctx.moveTo(-14, 4); ctx.lineTo(-10.5, 11 + Math.random() * 6); ctx.lineTo(-7, 4); ctx.closePath(); this.inked(ctx, TAB, 1.2); ctx.beginPath(); ctx.rect(-14, -8, 7, 13); this.inked(ctx, OFF, 1.2); }
    this.body(ctx, team.color, active ? w.aim : Math.sin(time * 0.7 + w.id) * 0.3, { hurt: w.hurtT > 0 && Math.sin(time * 40) > 0, shut: w.blink < 0 || w.state === "dying", mouth: w.hurtT > 0 || air, flap: Math.sin(time * 6 + w.id) * 0.8 + (air ? 2 : 0) });
    if (active && w.state === "ok" && g.phase === "turn" && !walking && !jet && w.grounded) {
      const def = WEAPON[team.weapon], thrown = def.mode === "charge" && team.weapon !== "bazooka";
      ctx.translate(4, 2); if (def.aims) ctx.rotate(w.aim);
      const k = thrown || !def.aims ? 0.24 : 0.34; drawWeaponPicture(ctx, team.weapon, thrown || !def.aims ? 1 : -6, -32 * k, k);
    }
    if (w.state === "dying") { ctx.beginPath(); ctx.rect(8, 2, 8, 6); this.inked(ctx, OFF, 1.2); ctx.beginPath(); ctx.rect(10.5, -2 - Math.max(0, w.dieT - 0.4) * 6, 3, 4); this.inked(ctx, HOT, 1.2); }
    ctx.restore();
  }

  private shot(ctx: Ctx, p: Proj, time: number) {
    if (p.t < 0) return;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
    if (p.kind === "rocket" || p.kind === "homing" || p.kind === "missile") {
      ctx.beginPath(); ctx.moveTo(-6, -2.6); ctx.lineTo(-11 - Math.random() * 5, 0); ctx.lineTo(-6, 2.6); ctx.closePath(); this.inked(ctx, TAB, 1.2);
      ctx.beginPath(); ctx.moveTo(-7, -5.4); ctx.lineTo(-2, -2.6); ctx.lineTo(4, -2.6); ctx.lineTo(9, 0); ctx.lineTo(4, 2.6); ctx.lineTo(-2, 2.6); ctx.lineTo(-7, 5.4); ctx.closePath(); this.inked(ctx, p.kind === "homing" ? HOT : p.kind === "missile" ? OFF : PAPER, 1.4);
    } else if (p.kind === "sheep") { ctx.rotate(-p.rot); ctx.scale(p.face, 1); ctx.translate(0, Math.sin(time * 22) * 0.6); drawWeaponPicture(ctx, "sheep", -11, -11, 0.33); }
    else {
      const id = p.kind === "clusterlet" ? "cluster" : p.kind === "bananette" ? "banana" : p.kind, k = p.kind === "clusterlet" ? 0.15 : p.kind === "bananette" ? 0.2 : p.kind === "holy" || p.kind === "banana" ? 0.28 : 0.24;
      if (p.kind === "holy" || p.kind === "dynamite") ctx.rotate(p.resting ? -p.rot : 0);
      drawWeaponPicture(ctx, id, -31 * k, -38 * k, k);
    }
    ctx.restore();
  }

  private effects(ctx: Ctx, fx: Fx[]) {
    // Clouds and fire of one explosion share an outline: first all of them dark, then all of them in their colour.
    const big = fx.filter(f => f.kind === "smoke" || f.kind === "puff" || f.kind === "fire" && f.size >= 5);
    const size = (f: Fx) => { const k = Math.max(0, f.life / f.max); return f.kind === "fire" ? f.size * (0.3 + k * 0.9) : f.size * (f.size < 6 ? 0.5 + k * 0.6 : Math.min(1, k * 1.8) * 1.5); };
    for (const pass of [0, 1, 2, 3]) {
      ctx.fillStyle = [INK, PAPER, HOT, TAB][pass]; ctx.beginPath(); let any = false;
      for (const f of big) if (!pass || (pass === 1) === (f.kind !== "fire") && (pass === 1 || (pass === 3) === (f.color[3] > "8"))) { const r = size(f) + (pass ? 0 : f.size < 6 ? 0.9 : 1.8); if (r > 0.6) { disc(ctx, f.x, f.y, r); any = true; } }
      if (any) ctx.fill();
    }
    for (const f of fx) {
      const k = Math.max(0, f.life / f.max);
      if (f.kind === "fire" && f.size < 5) { ctx.fillStyle = TAB; ctx.beginPath(); disc(ctx, f.x, f.y, f.size * (0.4 + k * 0.6)); ctx.fill(); }
      else if (f.kind === "spark") { ctx.strokeStyle = INK; ctx.lineWidth = f.size; ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x - f.vx * 0.03, f.y - f.vy * 0.03); ctx.stroke(); }
      else if (f.kind === "chip") { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); const s = f.size * Math.min(1, k * 3); ctx.fillStyle = INK; ctx.fillRect(-s / 2 - 1, -s / 2 - 1, s + 2, s + 2); ctx.fillStyle = f.color; ctx.fillRect(-s / 2, -s / 2, s, s); ctx.restore(); }
      else if (f.kind === "ring") { ctx.strokeStyle = INK; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.arc(f.x, f.y, f.size * (1 - k) + 3, 0, TAU); if (k > 0.05) ctx.stroke(); }
      else if (f.kind === "flash") { ctx.beginPath(); ctx.arc(f.x, f.y, f.size * 0.42, 0, TAU); this.inked(ctx, PAPER, 3); }
      else if (f.kind === "bubble") { ctx.beginPath(); ctx.arc(f.x, f.y, f.size, 0, TAU); this.inked(ctx, PAPER, 1); }
      else if (f.kind === "drop") { ctx.beginPath(); ctx.arc(f.x, f.y, f.size * Math.min(1, k * 2) + 0.4, 0, TAU); this.inked(ctx, f.color, 1); }
      else if (f.kind === "tracer") { ctx.strokeStyle = INK; ctx.lineWidth = 3.4 * k; ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x2 ?? f.x, f.y2 ?? f.y); ctx.stroke(); }
      else if (f.kind === "star") { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.beginPath(); for (let i = 0; i < 8; i++) { const r = (i % 2 ? 0.35 : 1) * f.size * (0.4 + k * 0.6); ctx.lineTo(Math.cos(i / 8 * TAU) * r, Math.sin(i / 8 * TAU) * r); } ctx.closePath(); this.inked(ctx, f.color, 0.8); ctx.restore(); }
      else if (f.kind === "plane") {
        ctx.save(); ctx.translate(f.x, f.y); ctx.scale((Math.sign(f.vx) || 1) * 1.7, 1.7);
        ctx.beginPath(); ctx.moveTo(-32, -13); ctx.lineTo(-25, -13); ctx.lineTo(-19, -5); ctx.lineTo(8, -5); ctx.quadraticCurveTo(26, -5, 28, 3); ctx.quadraticCurveTo(26, 6, 14, 6); ctx.lineTo(-24, 5); ctx.closePath(); this.inked(ctx, OFF, 2);
        ctx.beginPath(); ctx.moveTo(6, 1); ctx.lineTo(-8, 15); ctx.lineTo(-15, 15); ctx.lineTo(-7, 1); ctx.closePath(); this.inked(ctx, f.color, 2);
        ctx.restore();
      }
    }
  }

  private aim(ctx: Ctx, g: WormsEngine, time: number) {
    const w = g.active, t = g.activeTeam;
    if (!w || !t || w.state !== "ok" || g.phase !== "turn") return;
    const cross = (x: number, y: number, r: number, fill: string) => {
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); this.inked(ctx, fill, 2.2);
      ctx.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(x + dx * r * 0.5, y + dy * r * 0.5); ctx.lineTo(x + dx * r * 1.6, y + dy * r * 1.6); } ctx.lineWidth = 2.2; ctx.stroke();
    };
    if (g.targeting) {
      const c = g.cursor;
      if (t.weapon === "teleport") { ctx.save(); ctx.translate(c.x, c.y); ctx.scale(w.face, 1); this.body(ctx, t.color, 0, {}); ctx.restore(); }
      ctx.beginPath(); ctx.arc(c.x, c.y, 15 + Math.sin(time * 6), 0, TAU); ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = t.color; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(c.x + dx * 10, c.y + dy * 10); ctx.lineTo(c.x + dx * 23, c.y + dy * 23); } ctx.stroke();
      // The missiles come in this way.
      if (t.weapon === "airstrike") { ctx.beginPath(); const x = c.x + w.face * 14, y = c.y - 36; ctx.moveTo(x + w.face * 18, y); ctx.lineTo(x, y - 9); ctx.lineTo(x, y + 9); ctx.closePath(); this.inked(ctx, HOT); }
      return;
    }
    if (g.target && t.weapon === "homing") cross(g.target.x, g.target.y, 9 + Math.sin(time * 10), HOT);
    if (!WEAPON[t.weapon].aims || g.jetOn) return;
    const a = w.face === 1 ? w.aim : Math.PI - w.aim, dx = Math.cos(a), dy = Math.sin(a), x = w.x, y = w.y - 2, FROM = 20, TO = 66;
    if (g.charging) { // A wedge that fills up: as wide as the shot is strong.
      const wedge = (to: number) => { const half = 1.5 + 7 * (to - FROM) / (TO - FROM); ctx.beginPath(); ctx.moveTo(x + dx * FROM - dy * 1.5, y + dy * FROM + dx * 1.5); ctx.lineTo(x + dx * to - dy * half, y + dy * to + dx * half); ctx.lineTo(x + dx * to + dy * half, y + dy * to - dx * half); ctx.lineTo(x + dx * FROM + dy * 1.5, y + dy * FROM - dx * 1.5); ctx.closePath(); };
      wedge(TO); this.inked(ctx, PAPER, 4); wedge(FROM + (TO - FROM) * Math.min(1, g.power)); ctx.fillStyle = HOT; ctx.fill();
    } else { ctx.fillStyle = INK; ctx.beginPath(); for (let d = FROM + 4; d < TO; d += 11) disc(ctx, x + dx * d, y + dy * d, 1.8); ctx.fill(); }
    cross(x + dx * (TO + 13), y + dy * (TO + 13), 8, PAPER);
  }

  // ── Signs, in units of the picture ────────────────────────────────────────
  private figures(g: Ctx, text: string, x: number, y: number, fill: string) { const wide = fit(g, text, FIGURES).wide + 26; sign(g, x - wide / 2, y - PLATE / 2, wide, PLATE, fill); say(g, text, x, y + 17, FIGURES, { align: "center" }); }
  private halo(g: Ctx, text: string, x: number, y: number, size: number, fill = INK, rim = PAPER) { g.font = face(size); g.textAlign = "center"; g.lineJoin = "round"; g.lineWidth = 12; g.strokeStyle = rim; g.strokeText(text, x, y); g.fillStyle = fill; g.fillText(text, x, y); }

  private labels(ctx: Ctx, g: WormsEngine, ox: number, oy: number, z: number, w: number, h: number, current: number) {
    const seen = g.worms.filter(v => v.state === "ok" || v.state === "dying").filter(v => { const x = ox + v.x * z, y = oy + v.y * z; return x > 0 && x < w && y > 0 && y < h; }).sort((a, b) => Number(b.id === current) - Number(a.id === current) || a.id - b.id);
    const hp = seen.map(v => String(Math.max(0, Math.ceil(v.shown))));
    // Behind the tab, or right under the top of the picture, the label hangs below its worm.
    const hidden = (v: Worm) => { const y = oy + (v.y - 14) * z - PLATE; return v.id !== current && y < (ox + v.x * z < this.signs ? 200 : 8); };
    const taken: Label[] = [], at = stack(seen.map((v, i): Label => { const wide = fit(ctx, hp[i], FIGURES).wide + 26, x = Math.max(wide / 2 + 8, Math.min(w - wide / 2 - 8, ox + v.x * z)); const own = v.id === current ? 50 : 0, under = hidden(v); if (under) return { x, y: Math.max(236, oy + (v.y + 11) * z + PLATE / 2), w: wide, h: PLATE }; return { x, y: oy + (v.y - 14) * z - (PLATE + own) / 2 - 5, w: Math.max(wide, own && fit(ctx, v.name, 48).wide + 12), h: PLATE + own }; }));
    // Whoever's turn it is always has their name, so its place is kept free.
    seen.forEach((v, i) => { if (v.id === current) { taken.push({ ...at[i] }); at[i].y += 25; at[i].h = PLATE; } });
    taken.push(...at, ...seen.map(v => ({ x: ox + v.x * z, y: oy + v.y * z, w: 20 * z, h: 22 * z })));
    // The other names stand wherever they cover nothing.
    const names: (Label | null)[] = seen.map((v, i) => {
      if (hidden(v)) return null; const l = { x: at[i].x, y: at[i].y - PLATE / 2 - 25, w: fit(ctx, v.name, 48).wide + 12, h: 46 };
      if (v.id !== current && !free(l, taken)) return null; taken.push(l); return l;
    });
    ctx.fillStyle = INK; seen.forEach((v, i) => { const y = oy + (v.y - 14) * z; if (at[i].y + PLATE / 2 + 12 < y) ctx.fillRect(at[i].x - 3, at[i].y, 6, y - at[i].y); });
    seen.forEach((v, i) => {
      const l = at[i], team = g.teams[v.team];
      this.figures(ctx, hp[i], l.x, l.y, v.state === "dying" ? PAPER : team.color);
      if (names[i] && !(v.id === current && g.charging)) this.halo(ctx, v.name, l.x, names[i]!.y + 15, 48);
    });
    for (const p of g.projs) if (p.t >= 0 && ["grenade", "cluster", "banana", "holy", "dynamite"].includes(p.kind)) this.halo(ctx, String(Math.max(1, Math.ceil(p.fuse - p.t))), ox + p.x * z, oy + (p.y - 13) * z, 56);
    // A new turn: an arrow hops above the worm.
    const a = g.active, t = g.activeTeam, first = seen[0]?.id === current ? names[0] : null;
    if (a && t && first && (g.phase === "turnstart" || g.phase === "turn" && g.turnT > g.turnTime - 2.5)) {
      const y = first.y - 34 - Math.abs(Math.sin(g.time * 5)) * 16, x = first.x;
      ctx.beginPath(); ctx.moveTo(x - 17, y - 66); ctx.lineTo(x + 17, y - 66); ctx.lineTo(x + 17, y - 34); ctx.lineTo(x + 36, y - 34); ctx.lineTo(x, y); ctx.lineTo(x - 36, y - 34); ctx.lineTo(x - 17, y - 34); ctx.closePath(); ctx.lineJoin = "round"; this.inked(ctx, t.color, SIGN);
    }
    // Damage rises from behind the health it is taken from, and never lies on it nor on other damage.
    const plates = seen.flatMap((v, i) => names[i] ? [at[i], names[i]!] : [at[i]]);
    for (const f of g.fx) if (f.kind === "text" && f.text) {
      const s = Math.min(1, (1 - f.life / f.max) * 8 + 0.6), full = Math.round(Math.max(48, f.size * z * 1.1)), text = calm(plain(f.text)), l: Label = { x: ox + f.x * z, y: oy + f.y * z - 57, w: fit(ctx, text, full).wide + 10, h: full * 0.86 };
      for (let i = 0; i < 40 && !free(l, plates); i++) l.y -= 8;
      plates.push(l); this.halo(ctx, text, l.x, l.y + full * 0.35, Math.round(full * s), f.color, INK);
    }
    return [...at, ...names.filter(l => l !== null)];
  }

  /** What isn't in the picture gets a pointer at its edge: worms with their health, crates and shots. */
  private beyond(ctx: Ctx, g: WormsEngine, ox: number, oy: number, z: number, w: number, h: number, time: number, labels: Label[]) {
    if (g.phase === "intro") return;
    const box = { left: 24, right: w - 24, top: 296, bottom: h - 24 - (this.choosing(g) ? TRAY - 50 : 0) };
    // Not over the health of a worm that can be seen, nor over the sign about the water.
    const taken: Label[] = [...labels]; if (g.suddenDeath) taken.push({ x: 180, y: h - 80, w: 380, h: 130 });
    const news = this.latest(g); if (news) taken.push({ x: this.newsAt(g, w), y: h - (this.choosing(g) ? TRAY + 84 : 0) - 58, w: fit(ctx, plain(news.text), 48, w - (g.suddenDeath ? 500 : 160) - 48).wide + 60, h: 76 });
    const point = (x: number, y: number, wide: number, tall: number, fill: string, inside: (x: number, y: number) => void) => {
      const e = edgeOf(ox + x * z, oy + y * z, w, h, box); if (!e) return;
      const flat = e.side === "left" || e.side === "right", s = e.side === "left" || e.side === "top" ? 1 : -1, l: Label = { x: flat ? e.x + s * (wide / 2 + 20) : Math.max(wide / 2 + 30, Math.min(w - wide / 2 - 30, e.x)), y: flat ? Math.max(box.top + tall, Math.min(box.bottom - tall, e.y)) : e.y + s * (tall / 2 + 20), w: wide, h: tall };
      // Those that would cover each other line up along the edge.
      // Its arrow needs room as well.
      const whole = (): Label => flat ? { ...l, x: l.x - s * 18, w: l.w + 36 } : { ...l, y: l.y - s * 18, h: l.h + 36 };
      const x0 = l.x, y0 = l.y, room = (v: number, least: number, most: number) => Math.max(least, Math.min(most, v));
      for (let i = 1; i < 300 && !free(whole(), taken); i++) { const by = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 10; if (flat) l.y = room(y0 + by, box.top + tall, box.bottom - tall); else l.x = room(x0 + by, wide / 2 + 30, w - wide / 2 - 30); }
      taken.push(whole()); this.arrow(ctx, e.side, flat ? e.x : l.x, flat ? l.y : e.y, fill); sign(ctx, l.x - wide / 2, l.y - tall / 2, wide, tall, fill); inside(l.x, l.y);
    };
    for (const p of g.projs) if (p.t >= 0) point(p.x, p.y, 58, 58, Math.sin(time * 14) > 0 ? HOT : PAPER, (x, y) => { ctx.fillStyle = INK; ctx.beginPath(); disc(ctx, x, y, 13); ctx.fill(); });
    for (const c of g.crates) point(c.x, c.y, 66, 66, PAPER, (x, y) => { ctx.save(); ctx.translate(x, y); ctx.scale(2.5, 2.5); this.box(ctx, c); ctx.restore(); });
    for (const v of g.worms) if (v.state === "ok" || v.state === "dying") { const hp = String(Math.max(0, Math.ceil(v.shown))); point(v.x, v.y, fit(ctx, hp, FIGURES).wide + 26, PLATE, g.teams[v.team].color, (x, y) => say(ctx, hp, x, y + 17, FIGURES, { align: "center" })); }
  }
  private arrow(ctx: Ctx, side: Edge["side"], x: number, y: number, fill: string) {
    ctx.save(); ctx.translate(x, y); ctx.rotate({ right: 0, bottom: Math.PI / 2, left: Math.PI, top: -Math.PI / 2 }[side]);
    ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-24, -26); ctx.lineTo(-24, 26); ctx.closePath(); ctx.lineJoin = "round"; this.inked(ctx, fill, SIGN); ctx.restore();
  }

  private strip(ctx: Ctx, g: WormsEngine, w: number, h: number, y: number) {
    const [r, gr, b] = g.terrain!.theme.soilA; ctx.fillStyle = INK; ctx.fillRect(0, y - 5, w, STRIP + 5); ctx.fillStyle = `rgb(${r},${gr},${b})`; ctx.fillRect(0, y + 5, w, STRIP);
    const gun = Math.min(600, w * 0.32), room = w - 60 - gun - 40, n = g.teams.length, gap = 30, slot = Math.min(420, (room + gap) / n - gap), most = Math.max(...g.teams.map(health), g.wormsPer * g.wormHp);
    g.teams.forEach((t, i) => {
      const x = 60 + i * (slot + gap), hp = health(t), now = i === g.current && g.phase !== "intro", out = !alive(t), name = fit(ctx, t.name, 48, slot - 20);
      if (now) { ctx.fillStyle = INK; ctx.fillRect(x, y + 14, name.wide + 24, 56); }
      write(ctx, name.text, x + (now ? 12 : 0), y + 58, name.size, { color: now ? PAPER : INK });
      sign(ctx, x, y + 72, slot, 56, out ? OFF : PAPER, 8);
      if (!out) { const full = (slot - 16) * Math.min(1, hp / most); ctx.fillStyle = t.color; ctx.fillRect(x + 8, y + 80, full, 40); if (hp < most) { ctx.fillStyle = INK; ctx.fillRect(x + 8 + full, y + 80, 6, 40); } }
      say(ctx, out ? "Out" : String(hp), x + 20, y + 117, 48);
    });
    const t = g.activeTeam; if (!t || g.phase === "intro") return;
    const def = WEAPON[t.weapon], left = t.ammo[t.weapon], x = w - gun, more = [left >= 0 && `${left} left`, def.fuse && `${t.fuse} s fuse`, t.weapon === "shotgun" && g.shotsLeft > 0 && "1 more shot", g.jetOn && `Fuel ${g.jet.toFixed(1)}`].filter(Boolean).join(", ");
    drawWeaponPicture(ctx, t.weapon, x, y + 16, 1.75); const wide = gun - 112 - 18 - 44;
    if (more) { say(ctx, def.name, x + 130, y + 62, 48, { room: wide }); say(ctx, more, x + 130, y + 117, 48, { room: wide }); } else say(ctx, def.name, x + 130, y + 90, 60, { room: wide });
    if (this.choosing(g)) this.tray(ctx, g, t, w, y);
  }
  private choosing(g: WormsEngine) { return g.activeTeam?.kind === "keyboard" && (g.phase === "turn" || g.phase === "turnstart"); }
  /** A team at the TV's keyboard has no phone to choose its weapon on. */
  private tray(ctx: Ctx, g: WormsEngine, t: Team, w: number, low: number) {
    const cell = Math.min(108, (w - 60 - 150) / WEAPONS.length), wide = cell * WEAPONS.length, x0 = (w - wide) / 2, y = low - 5 - 112;
    sign(ctx, x0 - 74, y, wide + 148, 122, PAPER);
    say(ctx, "Q", x0 - 34, y + 78, 48, { align: "center" }); say(ctx, "E", x0 + wide + 34, y + 78, 48, { align: "center" });
    WEAPONS.forEach((d, i) => {
      const x = x0 + i * cell, off = t.ammo[d.id] === 0 || d.delay >= g.round, on = d.id === t.weapon;
      if (on) { ctx.fillStyle = t.color; ctx.fillRect(x, y + SIGN, cell, 110); ctx.fillStyle = INK; ctx.fillRect(x, y + 104, cell, 12); }
      if (off) ctx.globalAlpha = 0.25; drawWeaponPicture(ctx, d.id, x + 8, y + 20, (cell - 28) / 64 * 0.94); ctx.globalAlpha = 1;
      if (t.ammo[d.id] > 1) this.halo(ctx, String(t.ammo[d.id]), x + cell - 17, y + 100, 48, INK, on ? t.color : PAPER);
    });
    if (g.phase === "turn" && !g.fired && !g.charging) this.line(ctx, g.targeting ? "Arrows move the cross, Space confirms" : calm(WEAPON[t.weapon].hint).replace("FIRE", "Space").replace("UP to", "Up to"), w / 2, low - TRAY - 6, w - 120, PAPER);
  }

  private top(ctx: Ctx, g: WormsEngine, w: number, time: number) {
    const t = g.activeTeam; if (!t || g.phase === "intro") return;
    const small = w < 1700, name = fit(ctx, t.name, 88, small ? 380 : 500), tab = Math.max(260, name.wide + 90 + 50), run = g.phase === "retreat", counts = run || g.phase === "turn" || g.phase === "turnstart";
    ctx.fillStyle = INK; ctx.fillRect(-10, 40, tab + 60, 142); ctx.fillStyle = t.color; ctx.fillRect(-10, 50, tab + 50, 122);
    write(ctx, name.text, 60, 111 + name.size * 0.36, name.size);
    let x = tab + 70;
    if (counts) {
      const left = Math.max(0, Math.ceil(run ? g.phaseT : g.phase === "turn" ? g.turnT : g.turnTime)), hurry = g.phase === "turn" && left <= 5, r = 92 + (hurry ? Math.max(0, Math.sin(time * 10)) * 8 : 0), cx = tab + 80;
      ctx.beginPath(); ctx.arc(cx, 111, r, 0, TAU); this.inked(ctx, g.phase === "turnstart" ? PAPER : HOT, 10); say(ctx, String(left), cx, 111 + 36, 100, { align: "center", color: g.phase === "turnstart" ? INK : PAPER }); x = cx + 120;
      if (run) { this.halo(ctx, "Run!", x + 70, 136, 72); x += 190; }
    }
    this.signs = 720; if (!counts) return;
    const wind = Math.round(Math.abs(g.wind) * 100), arrows = wind ? 1 + Math.floor((wind - 1) / 34) : 0, y = small ? 250 : 111;
    if (small) x = 60; else x = Math.max(x, w / 2 - 200);
    this.halo(ctx, wind ? `Wind ${wind}` : "No wind", x + fit(ctx, wind ? `Wind ${wind}` : "No wind", 56).wide / 2, y + 20, 56); x += fit(ctx, `Wind ${wind}`, 56).wide + 24;
    for (let i = 0; i < arrows; i++) {
      const s = Math.sign(g.wind), ax = x + 36 + i * 80; ctx.beginPath(); for (const [px, py] of [[-32, -17], [2, -17], [2, -36], [36, 0], [2, 36], [2, 17], [-32, 17]]) ctx.lineTo(ax + px * s, y + py); ctx.closePath(); ctx.lineJoin = "round"; this.inked(ctx, PAPER, 8);
    }
    if (!small) this.signs = x + arrows * 80;
  }
  /** How far the signs at the top reach: no health is written behind them. */
  private signs = 720;

  private line(ctx: Ctx, text: string, x: number, y: number, room: number, fill: string, size = 48) { const f = fit(ctx, text, size, room - 48), tall = f.size * 1.32; sign(ctx, x - f.wide / 2 - 24, y - tall / 2, f.wide + 48, tall, fill); write(ctx, f.text, x, y + f.size * 0.35, f.size, { align: "center" }); }
  private newsAt(g: WormsEngine, w: number) { return g.suddenDeath ? w / 2 + 180 : w / 2; }
  /** One line of news at a time. With more to tell each has its moment, so the last one isn't told when it is over. */
  private latest(g: WormsEngine) {
    const now = g.feed.indexOf(this.told.of!), next = now < 0 ? g.feed.at(-1) : now > 0 && g.time - this.told.since > 1.6 ? g.feed[now - 1] : undefined;
    if (next) this.told = { of: next, since: g.time }; else if (now < 0) this.told.of = null;
    return this.told.of;
  }
  private news(ctx: Ctx, g: WormsEngine, w: number, low: number) {
    const t = g.activeTeam, keys = this.choosing(g), bottom = low - (keys ? TRAY + 84 : 0) - 58;
    if (g.suddenDeath) { ctx.fillStyle = INK; ctx.fillRect(-10, bottom - 40, 378, 80); ctx.fillStyle = HOT; ctx.fillRect(-10, bottom - 32, 370, 64); say(ctx, "Water rises", 40, bottom + 17, 52, { color: PAPER }); }
    const f = this.latest(g); if (f) this.line(ctx, plain(f.text), this.newsAt(g, w), bottom, w - (g.suddenDeath ? 500 : 160), PAPER);
    if (g.bannerT > 0 && g.banner && !(t && opensTurn(g.banner, t.name, g.active?.name ?? ""))) this.line(ctx, calm(g.banner), w / 2, 300, w - 160, g.bannerColor.length === 7 ? g.bannerColor : PAPER, 104);
  }

  /** After a battle: the winner, large, on a piece of the land beside the results (components/worms-tv.tsx) and above the code for guests. */
  private winner(ctx: Ctx, g: WormsEngine, w: number, h: number, time: number) {
    if (g.winner === null) return;
    const css = (c: number[]) => `rgb(${c})`, { top, soilA } = g.terrain!.theme, y = h / 2 + 40, x = w - 250, wide = 190;
    ctx.save(); ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(x - wide, y); ctx.lineTo(x + wide, y); ctx.quadraticCurveTo(x + wide, y + 60, x + 80, y + 96); ctx.quadraticCurveTo(x - 20, y + 130, x - 90, y + 88); ctx.quadraticCurveTo(x - wide, y + 60, x - wide, y); ctx.closePath(); this.inked(ctx, css(soilA), 10);
    ctx.beginPath(); ctx.rect(x - wide - 8, y, 2 * wide + 16, 36); this.inked(ctx, css(top), 10);
    ctx.translate(x + 20, y - 4 - Math.abs(Math.sin(time * 4)) * 40); ctx.scale(-15, 15); ctx.translate(0, -SOLE - LINE / 2); this.body(ctx, g.teams[g.winner].color, -0.3, { mouth: true, flap: Math.sin(time * 6) });
    ctx.restore();
  }
}
