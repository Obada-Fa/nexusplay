/** The row of games goes round: after the last one comes the first again. */
export const turn = (at: number, by: number, count: number) => ((at + by) % count + count) % count;
/** How many steps ahead of the chosen game this one lies: 0 is the chosen one, `count - 1` the one just passed. */
export const ahead = (index: number, chosen: number, count: number) => turn(index, -chosen, count);
