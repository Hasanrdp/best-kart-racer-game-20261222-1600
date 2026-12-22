# Sambal Speedway

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Hasanrdp/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Hasanrdp/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

Eight karts, five laps of the Sunset Bay Circuit, and one very spicy mud
shortcut. An original kart racer that runs offline in a desktop browser
from plain static files — no build step, no network, no libraries.

![The starting grid at Sunset Bay](screenshots/1-grid.jpg)

## How to play

Serve the game folder with any static server, or use the bundled one:

```
node serve.ts        # then open http://localhost:8080
```

- **WASD / arrow keys** — drive
- **SHIFT** — drift through a bend; release to fire the charged boost
  (blue sparks, then orange for the big one)
- **SPACE or mouse click** — use the item in your slot
- **P / ESC** pause, **R** restart, **M** mute
- Pick your kart colour on the title screen with the mouse

## The race

You start on pole against seven rivals (Bimo, Sari, Dewa, Rina, Agus,
Lala and Joko), each with their own pace and preferred racing line. They
brake for corners, drift the long bends, fire their items and ease off or
push on just enough to keep the pack honest.

Glowing **? boxes** hand out four original items, weighted by position so
the back of the pack gets comebacks and the leader gets defence:

- **Sambal Boost** — a fiery burst of speed
- **Coconut Shield** — blocks one hit
- **Mango Peel** — drop it behind you; whoever runs over it spins exactly once
- **Homing Kite** — chases the kart ahead of you

Orange **boost pads** on the straights reward the racing line. Grass
kills your speed, and the dirt **mud shortcut** across the infield
hairpin only pays off if a boost carries you through the mud. The HUD
shows your place, lap, race clock, best lap, live standings, a minimap
with every kart, your item slot and speed; crossing the chequered line
after lap 5 ends the race on a results board with everyone's time.

All art is drawn in code on a canvas, and all sound (engine, countdown,
pickups, a pentatonic loop) is synthesised with WebAudio.

## Layout

```
game/index.html      page shell
game/src/track.js    Sunset Bay spline, surfaces, shortcut, decor scatter
game/src/karts.js    kart physics, drift/boost/spin, grid, AI drivers
game/src/items.js    item boxes, position-weighted draw, peels and kites
game/src/render.js   painted circuit, karts, item boxes, effects
game/src/hud.js      HUD, standings, minimap, menu, results
game/src/audio.js    synthesised engine, effects and music
game/src/main.js     race control, input, fixed-step loop, camera
main.ts              hand-in program: copies game/ + screenshots/, writes dossier.json
vendor/              make.fun dossier library, copied unchanged from the kit
screenshots/         real renders of the game (see shots.json)
```

Hand in with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.
MIT licensed.
