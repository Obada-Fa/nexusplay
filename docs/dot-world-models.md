# Dot World: models to make in Meshy

> Not in use since 27 December 2026. The simple Dot World draws no models: every soldier is a plain dot and there are
> no buildings. This page and `art/dots/` are kept in case models come back; the script that packed them,
> `scripts/pack-dots.mjs`, and `src/lib/dots/models.*` are in the git history.

Every model is optional. The game has a simple built-in shape for each one, and a file with the right name replaces it.
On the Earth nothing is drawn as a 3D model: a Blender script turns each model into a cloud of coloured dots, in three
sizes (far away, close up, the phone's build menu).

1. Make the model in Meshy and download it as **GLB**, with textures.
2. Save it in `art/dots/models/` under the exact name below, for example `tower.glb`.
3. Turn it into dots and pack it:

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --factory-startup --python art/dots/dotify.py
node scripts/pack-dots.mjs
```

It takes a few seconds and prints how many dots each model got. To do one model only, add `-- tower` to the first line.
If something faces the wrong way, put `{"tank": 90}` (degrees) in `art/dots/models/turn.json`.

## What makes a model work as dots

A building is only 7 to 17 dots wide, so:

- **Chunky and simple.** Big blocks, thick parts. Thin poles, wires, railings and antennas disappear.
- **Few plain colours.** No dirt, rust, gradients or small patterns: they turn into speckles.
- **One part in plain bright magenta (#FF00FF).** The game swaps it for each nation's colour. Make it a big part (a roof,
  a turret, a wide band), and let nothing else be magenta, pink or purple.
- **One clear shape per model**, different from all the others, so you know it from the sofa.

End every prompt with this, so everything looks like one set:

> low-poly toy model, chunky simple shapes, thick parts, no thin poles or wires, flat plain matte colours, few colours, no dirt, no text, clean silhouette, single object, centred, no ground, no background

## First: what you see all the time

The game draws these now.

| File | Prompt |
|---|---|
| `hq.glb` | Small military headquarters: a wide low beige concrete hall with a smaller block on top, plain bright magenta flat roofs, a fat white radar dish on one corner, one dark gate at the front |
| `tower.glb` | Square stone guard tower, beige, wider platform on top with four battlements, a short thick dark cannon pointing forward, one wide plain bright magenta band around the middle |
| `refinery.glb` | Small industrial works: a fat grey steel tank with a wide plain bright magenta band, next to a beige block with a plain bright magenta flat roof and one thick dark chimney with a red top, a few crates at the front |
| `barracks.glb` | Army barracks: a long half-round olive green hut with beige end walls, one wide plain bright magenta stripe along the top of the roof, a dark door at the front, a few sandbags |

## Then: the army

The game draws these now too.

| File | Prompt |
|---|---|
| `factory.glb` | Small tank factory: a beige hall with a saw-tooth roof of three ridges in plain bright magenta, one big dark gate at the front with a yellow beam above it, one thick dark chimney with a red top |
| `tank.glb` | Chunky toy battle tank seen from the front, olive green hull, dark tracks, plain bright magenta turret, one short thick dark cannon |
| `soldier.glb` | Chunky toy soldier standing straight, big head, olive green helmet, plain bright magenta uniform, dark boots, short thick rifle held upright at the side |
| `ship.glb` | Chunky toy landing ship seen from the front, brown wooden hull, beige cabin with a plain bright magenta flat roof, one fat dark funnel |

## Later: not in the game yet

Wait with these until planes, rockets and trucks are built into the game; the list may still change.

| File | Prompt |
|---|---|
| `airfield.glb` | Small military airfield: a short dark runway with white stripes, a half-round grey steel hangar with a plain bright magenta stripe on top, a small beige control tower with a plain bright magenta flat roof |
| `antiair.glb` | Anti-aircraft gun: a round low concrete base with sandbags around it, a plain bright magenta turret, two short thick dark barrels pointing up |
| `heli.glb` | Chunky toy attack helicopter seen from the side, plain bright magenta round body, big glass nose, olive green tail, thick dark rotor blades, two skids |
| `plane.glb` | Chunky toy fighter plane seen from the side, grey steel body, glass cockpit, plain bright magenta wings and tail, two fat dark engines under the wings |
| `silo.glb` | Rocket launch pad: a round low concrete pad, a fat white rocket standing upright with a red nose, plain bright magenta fins and one plain bright magenta band, a thick grey steel tower beside it |
| `truck.glb` | Chunky toy dump truck seen from the front, plain bright magenta cab, wooden box loaded with crates, four fat dark wheels |
| `rocket.glb` | Fat toy rocket standing upright, white body, red nose, plain bright magenta fins and one plain bright magenta band |
| `bigone.glb` | Fat toy bomb standing upright on its fins, dark grey body with a round top, one yellow band and one plain bright magenta band, four thick red fins |

## Checking a model

Run the two lines above, then look at how many dots it got. About 50 to 140 in size `s` is right for a building.
Far more means the model is too detailed for its size; a shape that looks like a blob as dots needs bigger, simpler parts.
The pictures in `docs/dot-world-looks/` show the built-in shapes after the same script.

Buildings face the viewer. Tanks, trucks, soldiers and ships should face the viewer too; the script turns them so they
drive the right way.
