# Ghost House: models to make in Meshy

Every model is optional. The game has a simple built-in version of each one, and a file with the right name replaces it.

1. Make the model in Meshy and download it as **GLB**, with textures.
2. Save it in `art/ghost/models/` under the exact name below, for example `armchair.glb`.
3. Render and pack the pictures:

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --factory-startup --python art/ghost/house.py
& "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --factory-startup --python art/ghost/cast.py
node scripts/pack-ghost.mjs
```

`house.py` is for furniture (about 20 seconds), `cast.py` for characters (about 50 seconds). Size and position are automatic.
If something faces the wrong way, put `{"armchair": 90}` (degrees) in `art/ghost/models/turn.json`.

End every prompt with this, so everything looks like one set:

> stylized cartoon game asset, chunky rounded shapes, hand-painted textures, slightly spooky old mansion, clean silhouette, single object, no base, no background

## First: the players

They are on screen all the time, so they make the biggest difference. Use a T-pose or A-pose, then Meshy's rigging, and
download with a **walking** animation. An idle and a scared animation are used too if they are in the same file (their
names must contain `walk`, `idle` and `scared`). **The shirt must be plain bright magenta (#FF00FF)**: the game swaps
that for each player's own colour. Nothing else may be magenta.

| File | Prompt |
|---|---|
| `hunter0.glb` | Cute kid explorer, big head, short legs, brown wide-brim hat, plain bright magenta shirt, dark blue trousers |
| `hunter1.glb` | Cute girl, big head, short legs, dark skin, black hair in two puffs, plain bright magenta shirt, dark blue trousers |
| `hunter2.glb` | Cute kid, big head, short legs, ginger hair, magenta wool bobble hat, plain bright magenta sweater, dark blue trousers |
| `hunter3.glb` | Cute kid, big head, short legs, blond hair, magenta baseball cap, plain bright magenta shirt, dark blue trousers |
| `hunter4.glb` | Cute kid, big head, short legs, dark skin, black hair in a top bun, magenta headband, plain bright magenta shirt |
| `hunter5.glb` | Cute kid, big head, short legs, purple pointed witch hat, plain bright magenta shirt, dark blue trousers |
| `hunter6.glb` | Cute kid, big head, short legs, big curly brown afro, plain bright magenta shirt, dark blue trousers |
| `hunter7.glb` | Cute kid, big head, short legs, beige safari helmet, plain bright magenta shirt, dark blue trousers |

Keep the built-in **ghost** for now. It already floats, grabs and burns, and Meshy's rigging is made for bodies with legs.

## Then: the furniture you notice most

| File | Prompt | Shape |
|---|---|---|
| `piano.glb` | Black grand piano, lid closed, gold details, keys at the front | 2 × 2 |
| `fireplace.glb` | Stone fireplace with a dark wood mantel and logs, no fire | 2 × 1, tall |
| `armor.glb` | Suit of armour standing on a small wooden base with a spear and a red plume | 1 × 1, tall |
| `clock.glb` | Tall grandfather clock, dark wood, brass pendulum | 1 × 1, tall |
| `sofa.glb` | Old green velvet sofa with yellow cushions | 4 × 1 |
| `armchair.glb` | Worn red velvet armchair | 1 × 1 |
| `bed.glb` | Four-poster bed without a canopy, seen from the side, headboard on the left, purple quilt | 3 × 2 |
| `rocking_horse.glb` | Old wooden rocking horse with a red saddle | 1 × 1 |
| `dollhouse.glb` | Creepy Victorian dollhouse with lit windows | 2 × 1 |
| `bathtub.glb` | Clawfoot bathtub with bubbles | 2 × 1 |

## If you have credits left

`bookcase` `globe` `dining_table` (with chairs) `sideboard` `counter` `stove` `fridge` `kitchen_table` `desk`
`round_table` `sink` `toilet` `wardrobe` `chest` `dresser` `plant` `crib` `toy_box` `battery`

Exact sizes are in `src/lib/ghost/house.json` (`w` and `h`, in floor tiles). The front faces the viewer.
