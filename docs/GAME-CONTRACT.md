# Game contract, version 1

How a game with its own server and pages runs inside Nexus Play. Tower Tumble is the first. The six built-in games don't use it yet.

**Who does what.** The console owns the room, QR code, names, line-up, waiting list, menu, volume, dropped phones and score. The game owns everything between "these people play" and "this side won". Without the console the game works as it always did.

**Where it runs.** The console opens two pages of the game in a frame, from the same computer name as its own page and the game's port:
TV `http://localhost:8090/host?console=3000`, phone `http://<address the phone used>:8090/?console=3000`. The number is the console's own port.

**Is it there?** The game answers `GET /health` with `"ok": true, "contract": 1`. Another number, no answer or no such field: the tile says so and doesn't start.

## Messages

`window.postMessage` with `{ nexus: 1, type, ... }`. Both ends check, for every message: the sender is that very window, the origin is exactly `http://<own computer name>:<port>`, and the shape is right. Anything else is ignored. The target is always that origin, never `"*"`. Names are text, never markup.

| TV page | Message | Meaning |
|---|---|---|
| game → console | `ready` | Loaded. Repeated until `init` comes. |
| console → game | `init {code, players, waiting, next: false}` | Who plays. `players: [{id, name, side: 0\|1, spot: 0\|1, here}]`; `waiting`: names, next one first; `code`: the room. |
| console → game | `players {players, waiting, next}` | The complete line-up again after any change. `next: true` answers `again`: these play the next match. |
| console → game | `pause`, `resume`, `restart` | From the console's menu. The game's clocks stand still in a pause. |
| console → game | `start` | Enter on the TV, or "Start now" on the main remote (in the lobby only, also when its owner doesn't play): go on without waiting for everybody. |
| console → game | `sound {gain}` | 0 to 1; 0 is mute. Sent again when the browser allows sound. |
| console → game | `ticket {id}` | A phone needs a ticket. |
| game → console | `ticket {id, ticket}` | One-time ticket for that player. |
| game → console | `state {resting, over, online}` | `resting`: lobby or results. `over`: results. `online`: the page reaches its own server. |
| game → console | `result {matchId, ranking: [{ids, place}]}` | Once per finished match. Teammates are one entry; a computer side has no ids. A stopped match sends nothing. |
| game → console | `again` | The players want another match. The console answers with `players`, `next: true`. |

| Phone page | Message | Meaning |
|---|---|---|
| game → console | `ticket` | Needs a ticket: first load, reload, or the game's server restarted. Repeated until one works. |
| console → game | `ticket {ticket}` | To use once. |
| console → game | `after {then: "stay" \| "out" \| null}` | On the results: what this player does next when others are waiting. |
| game → console | `wide` | After a tap: please use the full screen, sideways. |

There is no `stop`: the console removes the frame, and the game's server closes the line-up when its TV page is gone.

## Tickets

1. The game's server only believes a TV page on the same computer. That page gives it the line-up; from then on nobody else gets a place.
2. A phone's frame asks. The request goes phone page → console server → TV page → game's TV page → game's server, and the ticket comes back the same way. The console server sends it to that one phone only.
3. A ticket is random, valid for 30 seconds, for one player and one use. A new one cancels the older one.
4. Phones talk to the game's port directly. The console forwards nothing, so a phone can never look like the TV.

## Dropped phones

The console decides. It holds a seat for 45 seconds and tells the game only `here: false`, `here: true`, or a line-up without that player. The game has no hold time of its own then. Meanwhile it does what suits it (Tower Tumble: a teammate takes over, otherwise the match waits). Somebody who waits takes a place that becomes free; if nobody waits, the computer plays on.

## Changed from the plan

- `ranking` lists sides, not single players: the score needs to know who shared a place. `score` and `vsCpu` were not needed.
- The console gives seats (`side`, `spot`), because it also knows who waits.
- New: `again`, `start`, `sound`, `after`, `wide`, and tickets. Gone: `stop`.
- Colours stay in the console: in Tower Tumble a colour means a side.

A change that an older game or console would misunderstand gets a new version number.
