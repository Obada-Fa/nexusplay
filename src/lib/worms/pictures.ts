import { HOT, INK, OFF, PAPER, TAB } from "../../look/grounds.ts";
import type { WeaponId } from "./weapons.ts";

/** Every weapon as flat shapes in a square of 64: the same on the TV, in a worm's hands and on the phone. What points, points to the right. */
export type Piece = [path: string, fill: string];
const WOOD = "#d98540", GREEN = "#62bf4b", BLUE = "#4db8ff", LEAF = "none";
const round = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
/** The outline of every piece, in the same square. */
export const PIECE_LINE = 4.4;

export const PICTURES: Record<WeaponId, Piece[]> = {
  bazooka: [["M20 38H31V54H20z", INK], ["M4 25H46V40H4z", OFF], ["M46 19H59V46H46z", OFF]],
  homing: [["M20 38H31V54H20z", INK], ["M4 25H46V40H4z", PAPER], ["M14 25H26V40H14z", HOT], ["M46 19H52L61 32.5L52 46H46z", HOT]],
  grenade: [["M38 13H52V26", LEAF], [round(30, 40, 19), GREEN], ["M22 9H38V23H22z", OFF]],
  cluster: [["M38 13H52V26", LEAF], [round(30, 40, 19), HOT], ["M22 9H38V23H22z", OFF], [round(23, 38, 2), INK], [round(36, 36, 2), INK], [round(30, 48, 2), INK]],
  banana: [["M9 12C5 40 28 62 54 50C61 47 60 39 53 39C37 41 24 31 19 11z", TAB], ["M8 6H20V13H8z", INK]],
  holy: [["M27 3H37V9H43V18H37V24H27V18H21V9H27z", PAPER], [round(32, 42, 18), TAB], ["M15 38H49V46H15z", PAPER]],
  dynamite: [["M32 20C32 8 44 14 49 5", LEAF], ["M9 21H24V59H9z", HOT], ["M40 21H55V59H40z", HOT], ["M24 21H40V59H24z", HOT], ["M7 34H57V45H7z", PAPER]],
  mine: [["M9 46a23 20 0 0 1 46 0z", OFF], ["M3 44H61V54H3z", INK], [round(32, 25, 7), HOT]],
  sheep: [["M20 44V57M42 44V57", LEAF], ["M14 47a10 10 0 0 1 -1 -19a11 11 0 0 1 17 -11a11 11 0 0 1 18 9a11 11 0 0 1 -1 21z", PAPER], ["M44 21H52a9 9 0 0 1 0 18H48z", INK]],
  shotgun: [["M3 34L22 24V38L8 49z", WOOD], ["M20 23H61V32H20z", OFF], ["M32 32H50V40H32z", WOOD]],
  bat: [["M4 28H16L44 22a10.5 10.5 0 0 1 0 21L16 37H4z", WOOD]],
  airstrike: [["M4 10H13L21 20H44C54 20 60 26 61 32H14z", OFF], ["M13 41H26L33 47L26 53H13z", HOT], ["M37 45H48L55 51L48 57H37z", HOT]],
  teleport: [[round(32, 32, 26), BLUE], [round(32, 32, 14), PAPER], [round(32, 32, 3), INK]],
  jetpack: [["M12 44L19 60L26 44z", TAB], ["M38 44L45 60L52 44z", TAB], ["M9 16a10 10 0 0 1 20 0V46H9z", OFF], ["M35 16a10 10 0 0 1 20 0V46H35z", OFF]],
  skip: [["M6 12L28 32L6 52z", PAPER], ["M28 12L50 32L28 52z", PAPER], ["M50 12H59V52H50z", INK]],
};

const paths = new Map<WeaponId, [Path2D, string][]>();
/** Draws a weapon with the square's corner at 0, 0. `scale`: units per part of the square. */
export function drawWeaponPicture(g: CanvasRenderingContext2D, id: WeaponId, x: number, y: number, scale: number) {
  let all = paths.get(id); if (!all) paths.set(id, all = PICTURES[id].map(([d, fill]) => [new Path2D(d), fill]));
  g.save(); g.translate(x, y); g.scale(scale, scale); g.lineWidth = PIECE_LINE; g.lineJoin = "round"; g.lineCap = "round"; g.strokeStyle = INK;
  for (const [path, fill] of all) { if (fill !== LEAF) { g.fillStyle = fill; g.fill(path); } g.stroke(path); }
  g.restore();
}
