# Ghost House

One player is the ghost. The shared screen shows a dark mansion where the ghost is **invisible**; only the
ghost's own phone shows where it is. Everybody else walks around with a flashlight and has to burn the ghost
away before it grabs them. 1–8 players, CPU players fill the gaps. Everyone gets a round as the ghost.

## Rules

| Role | Goal | Left thumb | Right thumb |
|---|---|---|---|
| Hunter | Keep the light on the ghost until it is gone, or survive until dawn | Walk | Aim: touching the pad turns the flashlight on |
| Ghost | Grab every hunter before dawn | Glide (through furniture, not walls) | GRAB (short lunge) and SLIP (through one wall) |
| Spirit (a caught hunter) | Help the friends who are left | Float through anything | SEAL a doorway against the ghost, or FLASH the lamp of the room |

- Light on the ghost shows it, slows it, burns it and stops it from grabbing.
- With three hunters or fewer, the first grab is only a fright: you drop your light, can't be grabbed for 3.5 s, and
  the second grab catches you. In bigger groups one grab is enough.
- A flashlight empties in about 12 s; batteries appear around the house, so nobody can stand still for long.
- Tells: candles go out when the ghost passes, SLIP leaves frost on the wall, a grab shows it for a moment, and
  lightning shows everything for half a second.
- A hunter's own phone beats like a heart (and shakes, on Android) when the ghost is near, without a direction.
- After each round the TV draws the path the ghost really took.

## Where things are

- `src/lib/ghost/house.json`: the mansion (walls, doors, furniture, lamps, candles). The game **and** Blender read it.
- `src/lib/ghost/engine.ts`: rules, CPU players, scoring. No drawing, runs at a fixed 60 Hz on the host.
- `src/lib/ghost/render.ts`: WebGL2 picture for the TV. `audio.ts`: sounds made in the browser.
- `src/components/ghost/`: the TV screen and the phone controller. The host/join pages only mount them.
- `docs/ghost-house-models.md`: which models to make in Meshy, with prompts and file names.
- `art/ghost/`: Blender scripts and the Meshy models. `public/games/ghost/`: what they render.

## Secrets stay secret

`ghost_status` goes to one phone at a time. Only the ghost's own status carries its position; a hunter's phone
gets nothing but a heartbeat strength.
