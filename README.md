This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## The other games and how many can play

- **DashZone**, 1–8: alone it is a high-score run. With two or more everybody has a cube on the same
  course; the last one running gets a point, first to 3 wins.
- **PongArena**, 1–8: one plays the computer, two duel, three play two against one (someone else is
  alone each game), four play two against two. From five on there is a queue: winners stay.
- **PolarBash**, 1–4 bears, computer bears fill up; **WormBlitz**, 1–4 teams. With more phones the
  winner stays after a match and the others make room for whoever is waiting.

## Speed check on another computer

The game runs in the browser of the computer that shows `/host`; phones only send button presses. So
to know whether, say, an old iMac is quick enough for the TV, open the page there and read the frame rate.

1. On the computer with this project, stop `npm run dev` if it runs (development mode is slower), then:

   ```bash
   npm run build
   npm run dev:server     # terminal 1: game server, port 3001
   npm run start          # terminal 2: the pages, port 3000
   ```

2. Find that computer's address: `hostname -I` on Linux (the first number, like `192.168.1.20`),
   `ipconfig` on Windows. A firewall there must let ports 3000 and 3001 through.
3. On the computer you want to test, on the same network, open `http://<address>:3000/host?fps=1`
   in Chrome. Make the window full screen (F11, or Ctrl+Cmd+F on a Mac), close other programs, and
   plug a laptop into power.
4. Join with at least two phones through the QR code. The more phones, the better the test.
5. Play each game for two minutes. The numbers stand at the top of the screen and start over with
   every game. Read them **before** you go back to the lobby. Don't switch to another window or tab.
6. Write down for every game:

   | Game | Phones | now | avg | worst | longest frame | Felt smooth? |
   |---|---|---|---|---|---|---|
   | SlitherPlay | | | | | | |
   | DashZone | | | | | | |
   | PongArena | | | | | | |
   | PolarBash | | | | | | |
   | WormBlitz | | | | | | |

   Also note the computer, the browser, the screen's resolution and its refresh rate (usually 60 Hz).

**now** is the last second, **avg** the whole game, **worst** the slowest full second and **longest
frame** the longest hitch. The first second and pauses don't count. On a 60 Hz screen an avg of 58 or more
with a worst above 50 is fine; an avg under 50, or a worst under 30, is visible. A single long frame of
100 ms or so is one hiccup. Without `?fps=1` nothing is measured or shown.

## SlitherPlay

Run `npm install` and `npm run dev`. Open `/host` on the shared screen and have
players scan its QR code or open `/join` on the same network. Select SlitherPlay
and press Enter (or START on a phone). Keep the host tab visible while playing.

- Designed for 2–4 players; the room accepts up to 8, with a larger arena for 5–8.
- Three-minute rounds. Eat orbs for points and length; cut off another snake for
  100 points. Head-on collisions eliminate both players. Your own tail is safe.
- Steer with the phone joystick; hold the lightning button to boost. Boost burns
  earned length, but banked points survive boosts and deaths.
- After a crash, respawn from your phone after a short cooldown. A dotted shield
  provides 2.5 seconds of protection. Highest points wins; eliminations and then
  current length break ties. Start a rematch from any phone or with Enter on the host.
- Desktop controllers also support WASD/arrow keys and Space/Shift to boost.
- Returning to the gallery preserves the connected player roster. If a phone
  disconnects, its seat is held for 45 seconds and it returns by itself. If the host page
  reloads, closes or loses the server, the room is held for 2 minutes: open `/host` in the same browser and everyone
  is still seated, but a running match stops.

The Slither simulation uses a fixed 60 Hz step, spatial collision buckets, capped
body/particle/orb counts, a cached arena background, and 10 Hz phone HUD updates.
It runs on the host; phones send controls through the local Socket.io relay.

Verify Slither gameplay and the eight-player network flow with:

```bash
node --test tests/slither*.mjs
```

## ArrowJam: playing your own songs

1. Open the game on the TV's computer at `http://localhost:3000` and choose **ArrowJam**.
2. Click **Add my music** with the mouse and pick one or more files, or drag them onto the page. MP3 and WAV always work; M4A, OGG and FLAC work in Chrome. A song may last 20 seconds to 15 minutes and be 200 MB.
3. The TV makes the arrows itself, in a few seconds per song. Pick the song with the main remote.
4. Arrows too fast, too slow or beside the beat? Choose **Fix the arrows**: half or double speed, tap along, earlier or later. This TV remembers it for that song.

The files stay in the browser: nothing is uploaded, copied or stored. After the page is reloaded, choose them again.

The first song starts with **Set up this TV**: a beat plays and everybody swipes up along with it, so the game knows how late the TV's sound is. Do it again after changing the TV, soundbar or picture mode. If the TV says that sound is off, press any key on it once.
