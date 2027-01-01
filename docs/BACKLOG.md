# Nexus Play backlog

From the audit of 2026-12-24: every game played with a headless shared screen (1920×1080) and two or three emulated phones, portrait 390×760 and landscape 844×340. Ordered per section by how much a player notices it. Size: S (one file, small), M (a few files), L (a design or a session of its own). "Done" means fixed and rechecked in the running app, not on real phones or a real TV.

## Owner feedback, 24 December 2026

**Playtest, 24 December 2026** (about 270,000 simulated games plus real ones in the browser). The numbers below use assumed
players: "good" reacts in 0.2 s, a "party guest" in 0.3 s. "Checked" means confirmed again with a separate calculation or in
the code. The other numbers come from the playtest only. The rows say what was found; a row marked done says what was changed since.

| # | Item | Status | Size |
|---|------|--------|------|
| D7 | DashZone alone: "it jumps and lands on the spike right away" is right. Half of the obstacle groups are pairs, and **22% of all groups leave less than 0.1 s to start the jump** (18% looking at each group alone, checked). 13% of the gaps are shorter than a jump (checked). A good player survives 7 s on average, and about 65% of their crashes are not their fault. Proposal: at least 8 or 9 frames instead of 4, larger gaps, and check groups together with the next one. | done (branch pong-dash, simulated players and one headless round, not real phones): every jump has at least 8 frames to start (race 9), also after jumping the group before as late as possible; groups are never closer than a jump. It gets harder by narrowing from 12 frames to that over 45 s. Simulated solo run, party guest with phone delay: 4.3 s → 7.5 s; good: 6.8 s → 47 s | S |
| D8 | DashZone: spikes are drawn as triangles but hit as rectangles (checked in the code), so 38 to 90% of the crashes on spikes don't touch what you see. Proposal: a hit area shaped like the spike. | done (branch pong-dash): a spike is hit as the triangle that is drawn, with the cube's hit box a little smaller than the picture | S |
| P9 | PongArena one against one is far too slow: **the ball needs 4.0 s to cross at the serve and 2.0 s at top speed, reached after 15 hits** (checked). Players who follow the ball return 97 to 100%, so a match takes 9 minutes or never ends. Proposal: 2.5 times as fast one against one (1.6 s to cross), 1.5 times in teams; then party guests return about 80%. | done (branch pong-dash): 1.6 s to cross one against one, 1.8 s in teams (1.5 times), faster with every hit; the first serve waits longer and flies flatter. A held paddle speeds up after a moment. Simulated party guests return 83% (teams 75–77%), a match takes about 1 minute; two very good players can still rally for many minutes | S |
| P11 | PongArena: the computer misses only 1% of the balls, so people practically never win (P7). On an upright phone, ▲ and ▼ are next to each other instead of above each other. Proposal: a computer that returns about 80%, and buttons above each other. | done (branch pong-dash): the computer returns about 80% and puts its paddle just past the ball when it misses; ▲ is above ▼ on an upright phone. The picture on the rules card still shows a phone held sideways | S |
| W20 | WormBlitz is too long for a party: 21 minutes with four players, 92 s between your turns, 88% waiting; with two people a computer team joins by itself. Proposal: a short party setting (2 worms, 25 s turns, earlier sudden death) and no computer team from two people on. | done on branch fair-short: Party (default: 2 worms, 25 s, 80 hp, sudden death early) or Classic in the set-up; a computer team only joins one person. Measured: 2 people 11.7 to about 6 min, 4 people 21 to about 11 min. Shortened again: a worm trembling on a steep slope no longer holds up the turn for 14 s, crates fall during the next turn, shorter pauses. Simulated: 4 people about 6 min and 43 s between turns, 2 people about 3.5 min. Classic is unchanged | M |
| W21 | WormBlitz: the Homing Missile hurts its shooter twice as much as the enemy (10.9 against 5.5). | done on branch fair-short: cause was the missile blowing up on terrain next to the shooter before it started to turn; it now flies clear for 0.3 s and turns after 0.15 s (own-team damage 10.7 to 0.2) | S |
| B20 | PolarBash: the third player gets the Trickster by default and wins about 40% of the games with four players (25% would be fair); with two people the computer bears win 92%. Proposal: everybody starts as All-Rounder, and computer bears stop preferring people. | done on branch fair-short: everybody starts as All-Rounder, computer bears react slower and miss more, Trickster recovers 1.3 (was 1.6); two people against two computer bears: a person wins 49% (was 8%) | S |
| S20 | SlitherPlay is the fairest game, but 3 minutes drag with two or three players. Proposal: 1.5 to 2 minutes for small groups, and a warning before the shield ends. | the other way round: rounds are 10 minutes, because players wanted more time. The warning is still proposed | S |
| A20 | ArrowJam: Pixel Panic on Hard has 319 arrows less than 0.25 s apart, too fast to swipe; Easy can score more than Hard; skipping the timing set-up costs party guests 16 points of accuracy. | proposed | M |
| P10 | Themes for PongArena, chosen inside the game. The owner likes the three simple looks for this (box, giant letters, pixel characters as paddles; pictures from 24 December). | idea, after the playtest numbers | M |
| C33 | The look of the whole console is rejected: "very AI-ish, glowy, smooth, edgy", with emojis. New design for the console, all games and the phones; the functions stay. In the code now: about 105 glow, blur, shadow and gradient effects in 16 files, and 56 emojis. | direction chosen, see below; still pictures first | L |
| C34 | The phone remote is for gamers, everybody understands swiping: no buttons to move through the menus, one swipe is one step. Replaces C32. | done: the game menu, the pause menu and the set-up of PolarBash and WormBlitz are one swipe area (swipe = one step, hold = repeat, tap = OK). READY, the top bar, Score, Pass remote and in-game controls stay buttons; Tower Tumble's lobby is that game's own page. Tried with emulated touch, not yet on real phones | M |

**Direction for C33 (owner, 24 December 2026):** green and yellow as the theme, with green or purple as the accent; fresh and playful, for young gamers. Not dark, not black with neon lights. The hand-drawn paper style stays only in Tower Tumble. No code before the owner has picked a picture. After the first pictures the owner said: simplify, "it's too cluttered", and the accent becomes a reddish orange. Also dark outlines around the shapes. **It is about Nexus Play itself** (start screen, game menu, phone remote, pause, scores), not about a theme for one game; the neon look does not fit there. The first pictures all showed PongArena and were read as Pong themes.

**Design rule from the owner, for everything new:** no glow, neon, blur, glass, shiny gradients, sci-fi purple and blue, or emojis.

## Whole console

| # | Item | Status | Size |
|---|------|--------|------|
| C1 | A phone that locked, reloaded or lost Wi-Fi came back as a new player: score, bear, team and main remote gone, name typed again. | done: the seat is held 45 s, reload and QR rescan return to it, the TV says who is missing | M |
| C2 | Join, Ready, Respawn and Lobby buttons were thin slivers: a CSS reset cancelled all padding and margins. | done | S |
| C3 | TV text was 9–12 px at any screen size. | done: HUD, header, menu and home scale with the screen (up to 3.5×) | M |
| C4 | The phone remote didn't say which game was selected, and phones that can't choose showed dead buttons. | done | S |
| C5 | Phone text at 10–20% white was unreadable. | done: 60% or more, 11 px or larger | S |
| C6 | No way to leave a room, so the seat stayed taken until the tab closed. | done: Leave button in the lobby | S |
| C7 | A dropped phone was noticed only after about 45 s. | done: about 10 s | S |
| C8 | Players without a name were all called "Player". | done: "Player 1", "Player 2"; the phone remembers its name | S |
| C9 | If the shared screen reloads or loses the server, the room and the running game are gone and everyone has to scan again. | done: the room is held 2 minutes for the same browser, phones wait and return by themselves, also after a server restart. The running match stops and both screens say so | M |
| C10 | Phones go to sleep during play. The browser's wake lock needs https, which a LAN address doesn't have. | open, see CONSOLE-PLAN | M |
| C11 | Only WormBlitz has sound. | done: effects made in code for all games, one volume and mute for everything, on the TV and the main remote | M |
| C12 | Anyone who can reach the server can create a room; codes have 4 digits and joining has no rate limit. Fine at home, not on the internet. | open | S |
| C13 | Extra phones beyond a game's limit can only watch. | done: everybody gets a turn. SlitherPlay and DashZone take all 8, PongArena has a queue, in PolarBash and WormBlitz the winner stays and up to three others make room | M |
| C14 | Main remote can't be handed to someone else on purpose. | done: Pass remote in the menu; the TV names the holder, who also sets up PolarBash and WormBlitz | S |
| C15 | `npm run dev`, `build` and `lint` failed on Linux: the shared drive has no execute permission. | done: the scripts call `node …` directly, as Tower Tumble does; `npm test` added | S |
| C17 | New guests didn't know the rules or the controls. | done: a card before the game for whoever hasn't seen it, main remote skips it | M |
| C16 | After a server restart (not a TV reload) players return as new ones: colours and the main remote follow who reconnects first, scores are gone. | partly: the score of the evening finds them again; colours and the main remote don't | S |
| C26 | No score for the whole evening. | done: points for places over all six games (`src/lib/evening.ts`), on the menu and next to results; survives a reload, a server restart and guests who come and go | M |
| C18 | Two of the eight player colours were teal, one emerald and one pale blue: hard to tell apart on a TV. | done: red, blue, yellow, green, violet, orange, white, pink | S |
| C19 | A dropped phone held up READY for everybody in PolarBash and WormBlitz until its seat ran out (45 s). | done: nobody waits for it, and it is passed over in the queue | S |
| C20 | Nobody knows how fast the games run on the owner's other computer. | ready to measure: `/host?fps=1`, steps in the README | S |
| C21 | A late guest found no room code during PongArena and DashZone, and no QR code outside the menu. | done: code always in the header; QR, code and address in the pause menu, lobbies and results | S |
| C22 | The QR code was light on dark and small: hard or impossible to scan for some phones. The address could be a Docker or VPN one. | done: dark on white, larger; Wi-Fi address first, `LAN_IP` to choose | S |
| C23 | After 45 s away a guest came back as somebody new. | done: same player, name and free colour as long as the room exists; that match's score is gone | S |
| C24 | `npm start` started only the pages. | done: `npm run party` builds and starts everything, `npm start` starts both | S |
| C25 | The join form had to be scrolled on small or sideways phones. The TV didn't show who had joined. | done | S |
| C26 | Only trying shows which address of the computer phones can reach, and changing it meant a restart with `LAN_IP`. A phone that opened the page but got no answer from the game server waited for ever. | done: **Phone can't connect?** in the menu and the pause menu tries the next address and remembers it; the phone says what is wrong and what to try | M |
| C27 | Two guests with the same name couldn't be told apart ("Mia can start now"). | done: the second one is "Mia 2" | S |
| C28 | The TV's computer may go to sleep or start its screen saver, because phones don't count as using it. | done: the TV page holds a screen wake lock while its room is open (`src/lib/awake.ts`) | S |
| C17 | The TV's titles lost the bottom of the "y" and "g" (SlitherPlay, PongArena). | done | S |
| C29 | Another computer as the TV (the game runs on this one): the page is then on plain `http`, without the browser's secure features. | done: menu, QR code, the six games, own songs, sound, TV reload and evening score work, normal and kit (headless, through the LAN address). Not tried on a real second computer | S |
| C30 | Another computer as the TV: the screen may go to sleep (no wake lock over `http`), and Tower Tumble needs the TV on the computer that runs it. | open: steps in PARTY-NIGHT; Tower Tumble would need another way to trust the TV | M |
| C31 | `npm run kit` overwrote the app's build, and `npm start` after it left phones offline. | done: the app's build is set aside while the kit is built | S |
| C32 | The console's main menu remote still has small ← Start → buttons. | replaced by C34 | S |

## SlitherPlay

| # | Item | Status | Size |
|---|------|--------|------|
| S1 | Two snakes started aimed at each other and crashed within 3 s if nobody steered. | done: they aim past the centre | S |
| S2 | Rematch only by clicking on the TV. | done: PLAY AGAIN on every phone, ENTER on the TV | S |
| S3 | Joystick was 140 px and stuck to the screen edge. | done: up to 210 px with margins | S |
| S4 | A crash says "Game over / DEFEATED" although you respawn after a moment. | done: "You crashed!", points kept, and a countdown | S |
| S6 | A stray "Play again" wiped the results, and "Copy link" did nothing over plain http. | done: results stay 5 s; copying works there too | S |
| S5 | Phone doesn't show your place in the ranking. | done: during play, after a crash and at the end | S |
| S7 | The field was one small screen, and there was nothing to do but eat and cut off. | done: one big open map with a picture that follows the players, wild snakes, boxes with guns, wheels, shields, magnets and mines, and a shop that is paid with the snake's own length | L |
| S8 | The grass, the frame and the list on the left were not liked. | done: black and full screen, points along the top, four guns, hold to fire, snakes that grow thicker | L |

## PongArena

| # | Item | Status | Size |
|---|------|--------|------|
| P1 | The end screen was a dead end ("press BACK", and there is no BACK). | done: Rematch on the phones, ENTER on the TV | S |
| P2 | Speed followed the screen's refresh rate (twice as fast at 120 Hz) and the court grew with the window. | done: fixed 60 Hz and a court of fixed height | M |
| P3 | Names 12 px, score nearly invisible, both paddles white. | done: large, in player colours | S |
| P4 | The ball restarted at once after a point. | done: 0.75 s pause | S |
| P5 | Phone showed no score or result; paddle buttons were small. | done | S |
| P6 | Players 3–8 can't play. | done: two against one, two against two, and a queue from five on. The paddle sizes come from simulated games: check with people | M |
| P8 | Winners can stay on court for as long as they win. | open: a limit (say three games) if it bothers people | S |
| P7 | The computer paddle hardly ever misses. | open, question 3 | S |
| P12 | Nobody catches the serve (owner, 1 January 2027): start slower, then faster and faster, and whoever lost the point serves. | done, to be felt on real phones: the first serve of a game at half speed, later ones at 60%, and every hit makes the ball 1.25 times as fast until it is at the usual speed. The ball lies on the paddle that let it past; holding ▲ or ▼ aims it, and it leaves by itself after 1.25 s. Simulated people who react in 0.3 to 0.4 s return 83 to 93% of the first serves (before: 51 to 63%) and 52 to 58% of the later ones (29 to 44%); a match takes about 50 s instead of 20 to 25 s. | S |
| P13 | The dark neon court from before the new look is the standard again; only the court, not the menus (owner, 1 January 2027). | done: "Look" in the game's menu goes through Original (standard), Board and Letters, and the screen remembers it | S |

## DashZone

| # | Item | Status | Size |
|---|------|--------|------|
| D1 | Some obstacle groups couldn't be cleared. | done: every group leaves at least 4 frames to jump (tested) | S |
| D2 | A tap on the moment of the crash restarted at once, so nobody saw the score. | done: 0.7 s pause | S |
| D3 | Speed followed the refresh rate; cube and obstacles were tiny on a TV. | done | M |
| D4 | Score nearly invisible, no best score, nothing on the phone after a crash. | done: score, best and vibration | S |
| D5 | All phones move one cube. | done: one cube each on a shared course, last one running wins, first to 3 | L |
| D6 | The best score is forgotten when the page closes. | open, belongs to shared stats | S |

## PolarBash

| # | Item | Status | Size |
|---|------|--------|------|
| B1 | READY button was a sliver, and cut off in landscape. | done: whole at 844×340 and 740×320, also with a home indicator | S |
| B2 | Every phone showed stage arrows, but only the first player's worked. | done: hidden for the others | S |
| B3 | Player cards overlap the bottom edge of the ice a little. | done: the ice stays above the cards and below the clock | S |
| B5 | Bears had the colour of their place, not of the player. | done; white becomes grey-blue on the ice, computer bears take free colours | S |
| B4 | After falling in you wait up to a minute with nothing to do. | open, question 5 | M |

## WormBlitz

| # | Item | Status | Size |
|---|------|--------|------|
| W1 | FIRE pressed in the first 1.5 s of a turn was ignored, even while held. | done: it counts when the turn starts, and the phone says GET READY | S |
| W2 | In landscape the lobby's READY button was off the screen. | done | S |
| W3 | Lobby arrows were 32 px. | done: 44 px | S |
| W4 | The phone's CPU row doesn't show the number of CPU teams. | done, for every player | S |
| W5 | Waiting phones can't look at their arsenal. | open | M |

## ArrowJam

Built 2026-12-24 from `.scratch/rhythm/DESIGN.md`. Checked with emulated phones and test music made in code, not with real phones, a real TV or real recordings.

| # | Item | Status | Size |
|---|------|--------|------|
| A1 | Swipe arrows in time with the music, 1–4 at once, more take turns, own music files with automatic arrows. | done | L |
| A2 | Try it on the real TV with real phones and five or six real songs: timing, set-up, how the four songs sound. | open, before New Year's Eve | S |
| A8 | In "Set up this TV", the remote's right arrow didn't reach Skip. | done | S |
| A9 | With eight phones one person swaps per song, so the last in line waits four songs. | open, question 6 | S |
| A10 | The main remote chose songs with five small buttons. | done: one swipe area over most of the screen (swipe to move, hold to keep moving, tap for OK; arrow keys, Enter and screen readers too). Not tried on a real phone | S |
| A11 | During a song, a swipe that starts in the very corner of the phone (inside the rounded frame) isn't noticed. | open | S |
| A3 | Own files had to be chosen again after the TV page reloads. | done: kept in the TV's browser (`src/lib/rhythm/vault.ts`), with their arrows and corrections; nothing is decoded before a song is played | M |
| A4 | Songs can't be removed from or sorted in the list. | done: remove one or all, after asking. Sorting: open | S |
| A5 | *Pass the storm* (fog for the leader) and *Together at the end* (shared last beats), from the design. | open | M |
| A6 | Eight narrow single-lane tracks, so nobody waits. | open, question 6 | M |
| A7 | StepMania and osu! arrow files. | not planned, see the design | L |

## PackDrift

Owner feedback from playing it, 30 December 2026. We take these one by one, and the owner says which is next.

| # | What | State | Size |
|---|---|---|---|
| K1 | The computer karts win too much (noticed with the snail). | done, simulated players only: all computers were equally strong, and the one that won a round stayed in while the others changed. They now drive a little slower, and wait when they are far ahead of everybody who plays; the snail is the slowest. | S |
| K2 | One press steers too far; it should be calmer. | done: a tap turns less than 9 degrees, holding builds up to the full turn. To be felt on real phones. | S |
| K3 | Both arrows together: back up a little, to dodge somebody. | done, on phones and on the keyboard. | S |
| K4 | Too few pictures a second on a friend's laptop. Comes before anything bigger. | done, still to be tried on that laptop: the ground is drawn once in squares (0.8 → 0.15 ms a picture on a fast graphics card), everything is ready before the start instead of when it is first seen, only the name that changed is sewn again, and a computer that is still too slow draws a smaller picture. | M |
| K5 | The camera looks down too much from above. Tilt it back a little, so more of the road ahead and the karts' backs are seen. The owner had said so in the first planning chat already. Fine as it is until then. | done, to be seen on the TV: tilted back from 53 to 43 degrees above the cloth. Who drops out of the picture stays the same, and the two rows at the start stand further apart. | M |
| K6 | Choose your own car instead of getting the one of your colour. | done: before a match everybody picks a free kart on their phone, and it wears the colour of its player. | M |
| K7 | The colours make no sense on the objects: a pink toilet, a purple toaster. Proposal: real-life colours (white toilet, metal toaster), and the player's colour on the driver or a stripe. Goes well with K6. | done, to be seen on the TV: a metal toaster with a purple band and a white toilet with a pink seat and lid, their drivers in the player's colour. The other six already had a colour that fits, and keep it. | M |
| K8 | Boxes on the track. | done: yarn ball (tangles whoever is ahead), loose button (skid), elastic band (boost), tea cosy (takes one hit), steam iron (flattens), moth (goes for the leader). Whoever is behind gets the stronger ones. Holding a bend winds up a small boost. Balanced with simulated players only: rounds of about 20 to 35 seconds. | L |
| K9 | Driving across the cloth is quicker than the road, for example past the pins. | done: a rope lies along both sides of the road. Before, a cut could win up to 7 seconds; a test now checks that the quickest line stays on the road. | M |
| K10 | Steering is still a little too aggressive. | done, to be felt on real phones: a short press turns about half as much as before. | S |
| K11 | A wider road, above all with more than four. | done: 29% wider, on a longer loop with rounder bends. The lead that wins a round shrinks from second 12 on, so rounds stay short. | M |
| K12 | The map needs more details and personality. | done, first go: a sewing table with a tape measure, scissors, pincushion, knitted sheep, one sock, and arrows before the bends. | M |
| K13 | Two more maps, in case the first one isn't much fun. | done, to be felt on real phones: Homework (exercise book, coloured pencils, a sliding eraser, highlighter arrows that sling you ahead) and Breakfast (chocolate biscuits on milk; where the edge is bitten off, with a dark and red line, there is no rope, and you fall in). Everybody votes before each match. | L |
| K14 | Countdown, winner signs, sounds and music. | done, sound not heard by a person yet: every weapon has its own sound, and a tune that gets quicker when the round gets tight. | M |
| K15 | A critical look at the whole game: what could be better? | done, to be felt on real phones: easier computers, a start boost (both sides just before GO), players who are out throw a button every 8 seconds, a warning before you drop out, a line in the final duel, the weapon under the thumbs, controls explained, less memory. Still open: with eight players about 2.6 are out within the first 8 seconds (simulated). | L |
| K16 | No display that is unclear or broken, and good races with three or four. | done, to be felt on real phones: a thread from each name to its kart at the start, weapon and wins large, the winner sign says why, the phone says who won the round; softer road edge, stragglers are pulled along early in a round (rounds of about 20 s with four, 29 s with three), the start boost forgives a late press, 3-2-1 after a pause. Open: reloading the TV page in mid-race still stops the game. | L |

## Token Night, roulette and updates

Owner feedback of 29 and 30 December 2026. Nothing of this is built further until the owner picks what is next.

| # | What | State | Size |
|---|---|---|---|
| N1 | **Token Night**, a mode next to the evening score. Winning earns tokens (proposal: 30, second place 15 with three or more sides), partners split them, and your tokens stay yours. People sitting out bet on who wins. Decided by the owner: whoever has the fewest tokens picks a partner first, and people bet their own tokens too, not only free ones. Steps: tokens and payouts; line-up and betting; partners; a finale with double tokens. The hard part is the line-up, because each game now decides for itself who sits out. | tokens, line-up, betting and roulette with tokens built on branch `token-night` (30 December 2026, `docs/TOKEN-NIGHT.md`), not tried on real phones; partners and the finale open | L |
| N2 | **Roulette** into the menu and onto the TV. The rules, the server and the phone are ready; the TV screen is missing. The owner loves the 3D look of the speed test of 24 December (wooden wheel, green table, chips, soft lights): keep it exactly, and finish the game with it. | next | L |
| N3 | Roulette's phone screen may get another design later. Good for now. | later | M |
| N4 | **A push to `main` reaches the TV by itself.** Today the TV package is built by a schedule that should run every 15 minutes, but GitHub starts it only every 4 to 9 hours, and then somebody still has to press Update now on the TV. Wanted: the push starts the package at once, and the TV installs it when nobody is using it. | half done: the TV installs new games by itself when nobody has used it for 5 minutes. Open: a push that starts the package at once. That needs a key in this repository that may start the workflow in the TV's. | M |

## Questions for the owner

1. Answered: sound is made in code. Still open: background music for the games without any.
2. Answered: more than two can play almost everything. Still to confirm: in PolarBash and WormBlitz the winner stays and the others swap out, as in Pong.
3. Computer paddle: easier, or a choice of three levels?
4. Answered: one cube per player, last one running wins. Still to confirm: cubes that crash in the same frame for first place each get a point, if they outlasted somebody.
5. PolarBash: let players who fell in throw snowballs or steer an ice floe?
6. ArrowJam: name, the same 100,000 points on every level, 90 seconds of an own song by default, and one player swapping out per song: keep these?
7. Score of the evening: every finished game counts the same, so five short PongArena games give as much as five long WormBlitz battles. Should long games count double?
