# Emergence

A web-based evolution sandbox game inspired by the concept of guiding life from a single cell to a spacefaring civilization. Single HTML file, zero dependencies, all assets procedurally generated.

## What It Is

Emergence is a 5-stage game where you design, evolve, and guide an organism through the entire arc of life:

1. **Primordial** — You're a microscopic cell swimming in a primordial ocean. Eat food and smaller organisms to grow. Avoid predators. Discover and attach body parts (flagella, spikes, jaws, eyes, membranes) using a Spore-style drag-and-drop cell editor. Call a mate to evolve. The world starts small and expands as you grow — new, larger threats emerge from the edges.

2. **Land** — Your creature walks on land in an isometric 2.5D world. Explore, forage trees, fight aggressive species or befriend social ones through a key-sequence minigame. Earn mutagen to evolve further. Pick rogue-like evolution cards (50 options across 6 categories) that give combat abilities, stealth, speed, social skills, and more.

3. **Tribe** — Isometric RTS-lite. Control a tribe of your creatures. Gather food from bushes and animals. Build structures (huts, fire pits, tool sheds). Manage diplomacy with rival tribes — gift food to ally or attack to dominate. Win by destroying all enemies or allying with everyone.

4. **Nation** — World map strategy. Start with one city on a planet with two continents. Build land/sea/air units, capture neutral and enemy cities. Manage gold economy. Defeat rival nations to unify the planet.

5. **Cosmos** — Galaxy exploration. Fly your spaceship between 180 stars in a spiral galaxy. Enter star systems, colonize habitable planets, collect 5 ancient artifacts, manage fuel. Reach the galactic core to complete the game.

## How To Play

Open `index.html` in any modern browser. No server needed.

### Controls

| Stage | Controls |
|-------|----------|
| **Primordial** | Mouse to swim. Space = jet boost. E = electric stun. M = call a mate (when bar is full). P = pause. |
| **Land** | WASD to move (isometric-rotated). Click creatures to fight/befriend. Click trees to forage. 1/2/3 to pick evolution cards. |
| **Tribe** | Click/drag to select units. Right-click to command. 1 = build hut, 2 = fire pit, 3 = tool shed. Arrow keys to pan. |
| **Nation** | Click own city to build unit (25 gold). Click unit to select, right-click to command. Scroll to zoom. |
| **Cosmos** | Click star to travel. Click at your star to enter system view. Click planets to colonize/collect. ESC to exit system. WASD to pan. |

### Cell Editor (Primordial)

At game start and when you "call a mate" mid-stage, a drag-and-drop editor opens:

- **6 part categories**: Mouths, Movement, Weapons, Defense, Senses, Utility
- **18 unique parts** that snap to specific slots on your cell body (front, back, sides, top, bottom)
- **Parts are stackable** — more flagella = faster, more spikes = more damage
- **Parts are discovered** by killing creatures (15% drop chance) or collecting golden meteors
- Right-click placed parts to remove them

### Evolution Lab (between stages)

Between major stages, a full creature editor lets you redesign your organism with sliders for body shape, color, pattern, and buttons to add/remove eyes, legs, arms, and tails. Parts earned in earlier stages carry forward.

## Features

- **106 land evolutions** across rogue-like card system (50 Land + 56 cell parts)
- **Creature Gallery** — every creature you design is permanently saved. Past creatures appear as AI in future games.
- **Isometric 2.5D** rendering for Land and Tribe stages
- **Threat escalation** — predators get tougher over time, hunters and apex predators spawn to chase you
- **Living food chain** — predators eat grazers, grazers flee from predators, everything reacts to size
- **Expanding world** — Primordial stage starts in a small pond and grows as you do
- **Spawn animation** — cell division intro when you begin
- **Save/Load** — 3 save slots, auto-save every 60 seconds
- **Pause** — press P anytime, with Resume/Save/Quit menu
- **Procedural audio** — all sounds generated via Web Audio API
- **Procedural graphics** — all visuals drawn with Canvas 2D, no sprites or images
- **Zero dependencies** — single `index.html` file, ~6750 lines

## Technical Details

- **Rendering**: Canvas 2D with isometric projection for Land/Tribe stages
- **Game loop**: Fixed timestep (60Hz) with requestAnimationFrame
- **Collision**: Spatial hash grid for broad-phase, circle-circle narrow-phase
- **Pathfinding**: A* on tile grid (Tribe stage)
- **AI**: State machines for creature/tribe/nation behavior with threat-based priority systems
- **Audio**: Web Audio API oscillators for all sound effects and ambient music
- **Persistence**: localStorage for saves and creature gallery
- **Input**: Mouse, keyboard, and touch support

## File Structure

Everything is in `index.html`:

```
Sections 1-4:   Constants, Vec2/math, Audio, Camera/rendering helpers
Section 4.5:    Isometric utilities (projection, diamond tiles, iso boxes)
Section 5-7:    Particles, Input manager, Spatial hash
Section 8-9:    Creature definition/renderer, Save/gallery system
Section 10:     Evolution Lab (DOM-based creature editor between stages)
Section 10.5:   Cell parts catalog + CellBody class (18 draggable parts)
Section 10.6:   Cell Editor (Canvas-rendered drag-and-drop for Primordial)
Section 11:     Primordial Stage
Section 12:     Land Stage (isometric)
Section 13:     Tribe Stage (isometric)
Section 14:     Nation Stage
Section 15:     Cosmos Stage
Section 16:     Menu, Gallery, Victory screens
Section 17:     Game state machine + main loop
Section 18:     Bootstrap
```

## Copyright

All original content. No trademarked names or copyrighted assets.
- All graphics procedurally generated via Canvas API
- All audio procedurally generated via Web Audio API
- Game mechanics (eat-grow, RTS, 4X, space exploration) are common genre staples
