import type { KartId } from "./engine.ts";

/** The eight player colours, in wool: each still the colour the phone and the menu show. */
export const WOOL: Record<KartId, string> = {
  trolley: "#c5432e", shoe: "#3f8fb8", banana: "#e3cc48", snail: "#66a356", toaster: "#9a62ad", duck: "#e08434", bath: "#f7eed9", toilet: "#e9a3ae",
};

/** Things that have a colour of their own in real life. On these the player's colour is on the driver and a part; a shoe, a duck and a snail's shell come in any colour. */
const OBJECT: Partial<Record<KartId, string>> = { trolley: "#aab4b6", banana: WOOL.banana, bath: WOOL.bath, toaster: "#aab4b6", toilet: "#f3ecdc" };
export const bodyOf = (kart: KartId, paint: KartId) => kart === "trolley" && paint === kart ? WOOL.trolley : OBJECT[kart] ?? WOOL[paint];
