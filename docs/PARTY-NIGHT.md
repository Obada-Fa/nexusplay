# Party night with Nexus Play

**[you]** = only you can check this, with your real TV, phones and network. Everything else was tried in the running game, with simulated phones.

## The day before

1. In the project folder, type `npm run party`. Wait for `Ready`, `Game server ready` and `Tower Tumble: ready` (about half a minute). Keep that window open. It starts Tower Tumble too, from the folder `tower-tumble` next to this one.
2. Open **`http://localhost:3000`** in **Chrome** on the TV's computer. Use the same browser and the same address every time, and no private window: your songs, the TV set-up and the score are kept for that address only.
3. Click once on the page, otherwise the browser keeps the sound off. Press **F11** for full screen **[you]**.
4. **[you] Phones.** Try one real phone of each type (one iPhone, one Android), on the Wi-Fi your guests will use. Scan the code, join, play one round of DashZone, lock the phone for ten seconds and unlock it. It must return to its place.
   - The page doesn't open? Press **Phone can't connect?** on the TV, then **Try the next address**, and scan again. The browser remembers what you chose.
   - No address works? Let ports 3000, 3001 and 8090 through this computer's firewall, for your home network only (8090 is Tower Tumble). Test: `http://<address>:3001/health` on the phone must show `"status":"ok"`.
5. **[you] Sound.** Set the TV's volume high, and use the game's own volume as the knob: **+**, **−** and **M** on the keyboard.
6. **ArrowJam.** Choose it, press **Add music** on a phone (or click **Add my music** on the TV's computer) and pick your songs. **[you]** Try it once with a real iPhone and a real Android phone: a music file and a video. Start one: **Set up this TV** plays a beat for 10 seconds, and everybody swipes up along with it. Do it on the party TV, with the soundbar on **[you]**.
7. On the main remote the menus are swiped, not pressed: swipe to move (hold to keep going), tap for OK. Try it in the game menu.
8. Keep a copy of your song files on this computer: the browser can lose its own copy when the disk is nearly full.
9. The game keeps the TV's screen on while its page is open as `http://localhost:3000`. **[you]** Leave the TV for longer than its sleep time once to see that it works; if not, turn off sleep, screen saver and automatic lock. Put two or three phone chargers near the sofa.

## On the night

1. Type `npm start`: the same without building, ready in a few seconds. Never start it twice.
2. Open `http://localhost:3000`, click once, press F11.
3. Join with your own phone **first**: the first phone is the main remote.
4. Yesterday's points still there? On your phone: **☰**, **Scores**, **Start a new evening**, **Yes, start again**.

**How guests join:** connect to your Wi-Fi, scan the QR code with the camera, type a name, press **Join**. No camera? Type the address under the code in the phone's browser, then the four digits. Latecomers can join at any time: the code is also in the pause menu and next to the results.

**Guests' own music:** in ArrowJam, between songs, every phone has **Add music**: a music file or a video from the phone, only its sound counts. Keep the phone on until it says **On the TV**.

**What the main remote can do:** choose and start a game, skip the rules (**Start now**), start Tower Tumble without whoever isn't ready (**Start now** again, also when you don't play), set up a game, open **Menu ☰** (resume, restart, return to lobby), change the TV's volume, and between games, under **☰**: hide or reset the **Scores**, and **Pass the remote** to somebody else. If that phone disappears, the next player gets the remote by itself. Choosing a game, the **Menu ☰** and the set-up of PolarBash, WormBlitz and Ghost House are swiped: swipe to choose, tap for OK; in the Menu ☰, left and right change the volume.

## Another computer as the TV

The game keeps running on this computer. The other one (for example a friend's laptop on the TV) only opens the page in **Chrome**; nothing is installed there. Tried from this computer through its network address with two simulated phones, not yet with a real second computer **[you]**.

1. Connect both computers to the **same Wi-Fi** (not a guest Wi-Fi, which keeps devices apart). VPN off on both.
2. **This computer:** type `npm run party`, and `npm start` from then on. The window says `Phones reach this computer at …`: write that address down, for example `192.168.1.20`. Don't let this computer go to sleep while you play.
3. **The laptop:** open `http://<address>:3000/host` (not `localhost`). Click once on the page, press **F11**.
4. Doesn't open? Let ports **3000** and **3001** through this computer's firewall, for your home network only (this computer's firewall is `ufw`: `sudo ufw allow from 192.168.1.0/24 to any port 3000,3001 proto tcp`, with your own network's first three numbers). With the Nexus TV kit's `server.js` it is one port, **8091**. Test on the laptop: `http://<address>:3001/health` must show `"status":"ok"`.
5. **Sleep on the laptop.** Over `http://` a browser can't keep the screen on: turn off sleep, screen saver, automatic lock and "sleep when the lid closes", and plug in the charger **[you]**.
6. Sound and picture come from the laptop: check its output is the TV or soundbar, and do ArrowJam's **Set up this TV** again **[you]**.

What is different:

- **Tower Tumble doesn't work** from another computer (its tile says why). All the other games do.
- **Your own songs** are added from the phones, or on the laptop from the laptop's files, and stay in the laptop's browser. So do the set-up and the evening score. All of it is tied to the address: if this computer gets a new one, they are not there. Fix the address in your router, and keep copies of the songs.
- The QR code shows this computer's address by itself.

## A good order

| 2–4 people | One game | 5–8 people | One game |
|---|---|---|---|
| 1. SlitherPlay | 10 min | 1. SlitherPlay (all) | 10 min |
| 2. DashZone | 1 min | 2. DashZone (all) | 1–2 min |
| 3. PongArena | 1–4 min with two, 1 min with 3–4 | 3. ArrowJam (4) | 1½ min a song |
| 4. ArrowJam | 1½ min a song | 4. PongArena (4) | under 1 min |
| 5. PolarBash | 2–5 min | 5. PolarBash (4) | 2–5 min |
| 6. WormBlitz | 3–5 min, 4 teams 5–9 min | 6. WormBlitz (4) | 5–9 min |
| 7. Tower Tumble | 3–8 min | 7. Tower Tumble (4) | 3–8 min |
| 8. Ghost House | 2–6 min | 8. Ghost House (all) | 5–15 min, short 3–6 min |

- (all) = everybody at once; (4) = four play, the others take turns.
- Times for SlitherPlay and ArrowJam are fixed; the others come from simulated players, so yours will differ.
- Tower Tumble: hold the phone sideways. With three, two play against one, and somebody else plays alone each time. Matches against the computer give no points. With five or more, winners stay and whoever waits comes in next. Alone: tap READY, then choose the computer's level.
- Ghost House: whoever is the ghost keeps their phone hidden, it shows where the ghost is. The others look at the TV. Dim the room if you can: the picture is dark. With many people choose **Short** in the set-up (3 rounds at most).
- WormBlitz: leave the match on **Party** (2 worms, 25 s turns): about 6 to 9 minutes with four. **Classic** (4 worms, 45 s) takes much longer. Play it last.
- Every finished game gives points, short or long. A game you stop gives none.

## If something goes wrong

| What you see | What to do |
|---|---|
| Phone can't open the page | Same Wi-Fi, not the guest Wi-Fi; mobile data and VPN off. Then **Phone can't connect?** on the TV. |
| Phone: "can't reach the game" | Check the Wi-Fi, and that the window with `npm start` is still open. If both are fine, the firewall blocks port 3001. |
| Phone locked or closed | Unlock it, or scan the code again and press **Join**: same name and colour. Within 45 seconds the score of that game is kept too. |
| "This room is full" | 8 phones is the most. Who stops presses **Leave** in the menu. |
| TV: "Sound is off" | Click once on the page. Still quiet: press **M**, then check the TV's own volume. |
| TV page closed, frozen | Open `http://localhost:3000` again within 2 minutes. Everybody is still in; only the running game stops. |
| TV: "Lost the game server" | Press Ctrl+C in the window and type `npm start` again. Everybody returns by themselves. The running game is lost, and the main remote may move: **☰**, **Pass the remote**. |
| `address already in use` when starting | It is already running in another window. Use that one. |
| Phone: "can't open Tower Tumble", other games work | The firewall blocks port 8090. Test: `http://<address>:8090/health` on the phone must show `"ok":true`. |
| Tower Tumble's tile is grey | It says why. Usually: start again with `npm run party`. The other games work without it. |
| TV: "Lost Tower Tumble. Reconnecting…" | It starts again by itself in a few seconds. |
| Tower Tumble waits for somebody who isn't ready | **Start now** at the top of the main remote, or **Enter** on the TV's keyboard. If nobody on one side is there, the computer plays it. |
| TV: other room, 0 players | The game is open in two tabs. Close the new one. |
| Phone: "Connection lost" while adding music | Keep the phone on and on the same Wi-Fi, then **Try again**. With `npm run party` the phone also needs port 3001. |
| Phone: "The TV can't read that file" | Use an MP3. A song needs at least 20 seconds and a clear beat. |
| Arrows off the beat | ArrowJam's list: **Set up this TV**. Only one song wrong: **Fix the arrows**. |
| A game takes too long | **Menu ☰**, swipe to **Return to lobby**, tap, swipe to **Yes**, tap. |
