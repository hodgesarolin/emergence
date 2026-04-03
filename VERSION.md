# Emergence - Version History

## v3.5.0 - 2026-04-01

### Major Bug Fixes + New Features

**Pause/Save System (was completely broken, now works):**
- Press **P** to pause anytime (or **Escape** in Primordial/Land stages)
- Pause menu shows: **Resume**, **Save Game** (with confirmation), **Quit to Menu**
- Escape unpauses when already paused
- Escape still works for stage-specific actions in Tribe (cancel build) and Cosmos (exit system)
- Game freezes completely while paused, canvas dims
- Pause is dismissed on stage transitions

**Evolution Lab (was broken, now works):**
- Root cause: `innerHTML +=` was destroying event listeners on all previously-added sliders and buttons
- Fix: All section headings now use `createElement` instead of `innerHTML +=`
- All sliders, buttons, and inputs retain their event handlers correctly

**Starting Character Creator:**
- "New Game" now opens a character creator BEFORE the Primordial stage
- Pick: **body shape** (oval/round/blob), **color** (hue/sat/brightness), **pattern** (solid/stripes/spots), **starting trait** (flagellum/cilia/spikes), **eye count** (1-4), and **name**
- Live animated preview shows your cell organism as you customize
- "Begin Evolution" button starts the game with your design

**Your Creature in the World:**
- The organism pool now includes **8 color-shifted variants of YOUR creature** alongside gallery and random creatures
- You'll see organisms that look like relatives of your cell swimming around — same shape, slightly different colors
- Gallery creatures fill the next 8 slots, randoms fill the rest (30 total)

**Creatures Hunt Each Other:**
- Predators now **actively eat smaller grazers, drifters, and even smaller predators** on contact
- Predators **grow** from eating other organisms (+8% radius, heals HP)
- Particle burst effect when a predator catches prey
- Grazers and drifters **flee from ALL bigger predators**, not just the player
- Creates a living food chain: food -> grazers -> small predators -> big predators -> apex -> you

**Spawn Animation:**
- Primordial stage opens with a **cell division animation** — parent cell pinches and splits into your new organism
- Camera zooms in close then pulls out
- "Life begins..." text fades in and out
- Particles emit from the division point
- Lasts 2 seconds, then gameplay starts

**Spawn animation particle fix:** Particles now render during the spawn animation instead of accumulating invisibly.

---

## v3.4.0 - 2026-04-01

### Fewer Evolutions + Full Visual Effects

**Balance: ~8-9 evolution picks per run (down from ~20)**
- Primordial: offer every 55 mutagen (was 25), first at 40
- Land: offer every 45 mutagen (was 20), first at 30
- Each pick now matters much more — choose your build path carefully

**Primordial visuals now cover every evolution:**
- **Pigment**: Body becomes slightly transparent
- **Chromatophore**: Near-invisible when still (body fades to 15% opacity)
- **Elastic Body/Spiral Fin**: Body stretches and pulses rhythmically
- **Nutrient Pore/Enzyme Boost/Mutagen Siphon**: Colored dots orbit inside body (green -> gold)
- **Filter Mouth**: Green filter membrane with lines at front
- **Growth Spurt/Rapid Division**: Pulsing body outline (yellow)
- **Scent Trail**: Orange particle trail behind
- **Regeneration/Super Regen/Eternal**: Green healing pulse (stronger per tier)
- **Gravity Well**: Concentric green dashed rings at 120px and 200px
- **Phantom Form**: Ghost trail (purple afterimages behind)
- **Ink Cloud**: Dark aura appears when active
- All previous visuals still present (shells, cilia, spikes, flagella, tentacles, proboscis/jaw, toxin, electric, jet, eyes, bioluminescence, auras, clones)

**Land stage now has visual effects for all evolutions:**
- **Sprint/Dash**: Blue speed lines when moving fast, dash trail on burst
- **Tough Skin/Thick Hide/Iron Hide/Juggernaut**: Armor ring (thicker per tier)
- **Regen/Fast Regen**: Green healing pulse
- **Camouflage**: Green leaf patches overlay when standing still
- **Stealth/Phantom**: Body fades (20% when still / flickering)
- **Venom Bite/Neurotoxin**: Dripping particles at mouth
- **Thorns**: Red spike triangles around body
- **Pheromone/Pack Call**: Pink orbiting particles
- **Territory Mark**: Orange dashed circle at 120px
- **Keen Eye/Tracker/Echolocation**: Yellow vision radius circle
- **Extinction Event**: Red kill aura with dashed ring at 80px
- **Immortal**: Golden glow
- **Blink/Godspeed**: Purple teleport flash

---

## v3.3.0 - 2026-04-01

### Creature Diversity - 30+ Unique Organisms

Every creature in the game is now visually distinct.

**Primordial:**
- **30-creature pool** generated at stage start (mix of gallery creatures + random)
- Each organism has unique: **color** (full HSL range), **body ratio** (flat to round), **flagella count** (1-3) and length, **eye count** (1-4), **spot patterns**, **mouth type**
- Predators have **visible teeth**, grazers have **filter mouths**, drifters look passive
- **Scared creatures get yellow eyes with dilated pupils** when fleeing
- Hunters/apex keep their distinct red eyes, glowing auras, and spike decorations

**Land:**
- **8 species** (up from 5) each with forced-unique appearance:
  - Different body shapes (oval, round, blob)
  - Different hues spread across the color wheel (0, 30, 60, 120, 180, 220, 270, 320)
  - Different patterns (solid, stripes, spots)
  - Varying eye counts (1-4), mouth types, leg counts (0-6), arm types, tail types
  - Unique names: Scuttler, Blinker, Growler, Strider, Puffer, Lurker, Nibbler, Dasher
  - Varying body sizes (width 20-50, height 15-35)
  - Each creature within a species has slight size variation (radius 13-20)

**CreatureDefinition.random()** now produces much wider variety:
- 30 name prefixes (up from 10)
- Wider body size ranges, body shape randomization
- Mouth size variation (0.5-1.8x)
- Pattern intensity and color offset variation
- Up to 3 arms (up from 2), wider tail length range
- More eye size variation (3-12px)

---

## v3.2.0 - 2026-04-01

### Prey Flee AI - They Run From You

Creatures now react realistically when you're the predator.

**Primordial:**
- **All eatable organisms flee** when you approach (200px for grazers, 180px for smaller predators)
- **Predators flee** if you're 1.2x their size and within 250px (not just 1.5x)
- Fleeing creatures run **directly away** from you with **60% speed boost** and **sharp turns**
- Fleeing creatures **retarget every 0.3-0.8s** (vs 1-3s normally) — continuous panic, not a single "run and stop"
- **Less drag** while fleeing so they maintain momentum
- Hunting feels like a real chase — you need speed evolutions to catch prey

**Land:**
- Creatures being **attacked flee in panic** — they bolt directly away
- Creatures at **<50% HP flee** (even aggressive ones start fleeing at low HP)
- **Non-aggressive creatures scatter** when you charge at them (player moving fast + aimed at them)
- **Herd panic** — when one creature flees, nearby allies of the same species scatter too
- Flee speed is **110 + threat scaling** with very sharp turning (0.09 steer)
- **Walk animation speeds up** during flee (14 vs 8 normal) so it looks frantic

The food chain now works both ways — you're hunting just as much as you're being hunted. Evolve speed to catch prey, or evolve tentacles/gravity well to grab them.

---

## v3.1.0 - 2026-04-01

### Threat System - You ARE Being Hunted

Both Primordial and Land stages now have escalating danger that keeps you on your toes.

**Primordial Stage:**
- **Threat Level** escalates over time (Calm -> Restless -> Dangerous -> Hostile -> Apex Territory)
- **Hunters** spawn every ~30 seconds — orange organisms that specifically target the player with prediction AI
- **Apex Predators** spawn after threat level 4 — massive purple organisms with spikes, jagged mouths, and relentless pursuit
- Hunters use **predictive targeting** — they aim where you're going, not where you are
- Predators have **wider aggro range** (250px+) and chase faster as threat rises
- **Pack behavior** — predators near a hunting predator join the chase
- More predators spawn as threat level increases
- Hunters/Apex have visible HP bars, glowing auras, red angry eyes, and spike decorations so you see them coming

**Land Stage:**
- **Danger Level** escalates (Safe -> Prowling -> Hunting -> Frenzy)
- Aggressive species **retarget faster** (every 0.5-1.5s vs 1.5-4s) for relentless chasing
- Chase speed **scales with threat** (75 + 5 per threat level)
- Aggro range **widens over time** (300 + 20 per level)
- **Pack call AI** — when one creature spots you, it alerts nearby allies to join the hunt
- **Territorial species** now attack even at neutral relations (not just aggressive)
- Aggressive species **respawn** to maintain pressure — you can't just kill them all
- Contact damage **scales with threat** (15 + 2 per level)

Both stages show a **Threat/Danger indicator** on the HUD with color-coded bar.

---

## v3.0.0 - 2026-04-01

### Land Evolution System (50 Evolutions)

Added the same rogue-like card-pick evolution system to the **Land stage**. 50 unique land evolutions across 5 tiers with prerequisite chains, offered every 20 total mutagen earned.

**Land Evolution Categories (6):** Movement, Offense, Defense, Gathering, Social, Utility

**Key Evolution Paths:**
- **Combat path**: Growl -> Fangs -> Venom Bite -> Neurotoxin -> Apex Predator -> Extinction Event
- **Social path**: Charm -> Pheromone -> Pack Call -> Alpha Status -> Hive Mind (all allies)
- **Tank path**: Tough Skin -> Thick Hide -> Iron Hide -> Juggernaut (80% dmg reduction + regen)
- **Speed path**: Sprint -> Dash -> Leap -> Blink (teleport) -> Godspeed (no cooldown)
- **Stealth path**: Camouflage -> Stealth -> Phantom (50% dodge)
- **Nature path**: Forager -> Harvest -> Herbalist -> Nature Bond -> Terraform
- **Legendary**: Immortal (can't die), Ascendance (instant stage win)

**Active Abilities from Land Evolutions:**
- **Space** - Dash/Leap/Blink (movement burst or teleport)
- **E** - War Cry/Warlord (scare or damage nearby enemies)
- **Q** - Intimidate (force creature to flee)

**Passive Effects:** Regeneration, lifesteal, thorns damage, venom DOT, pack allies fight for you, allied species heal you, auto-forage near trees, trees follow you (Terraform), mutagen aura, bounty hunter (2x mutagen), and more.

**Land evolutions carry forward** into the Evolution Lab: combat evos give predator mouth + claws, social give grazer mouth, speed gives extra legs, defense gives tail spikes, vision gives extra eyes.

**Total evolutions across both stages: 106** (56 Primordial + 50 Land)

---

## v2.0.0 - 2026-04-01

### Rogue-Like Cell Evolution System (56 Evolutions)

Complete overhaul of the Primordial stage evolution system. Replaced the fixed 6-part panel with a rogue-like card selection system featuring **56 unique evolutions** across 5 tiers that build on each other through prerequisite chains.

**How it works:**
- Every 25 total mutagen earned, you're offered **3 random evolution cards** to pick from
- Each evolution has prerequisites - you can only be offered evolutions you've unlocked the prereqs for
- Pick one by pressing **1, 2, or 3** - the evolution applies immediately with visual + gameplay effects
- Game pauses during card selection so you can read and choose carefully

**5 Tiers of Evolution:**
| Tier | Cost Range | Examples |
|------|-----------|---------|
| T0 (Starter) | 8-10 | Flagellum, Membrane, Cilia, Eyespot, Pigment, Micro-Spike |
| T1 (Basic) | 12-18 | Dual Flagella, Filter Mouth, Thick Wall, Toxin Gland, Chromatophore |
| T2 (Advanced) | 18-26 | Jet Propulsion, Proboscis, Spiny Shell, Electric Organ, Tentacle, Ink Cloud |
| T3 (Powerful) | 28-35 | Turbo Jet, Crushing Jaw, Tesla Coil, Vampiric Touch, Hive Mind, Phase Shift |
| T4 (Legendary) | 45-50 | Leviathan, Phantom Form, Omnivore Supreme, Storm Organ, Eternal |

**5 Categories:** Movement, Offense, Defense, Gathering, Utility

**Active Abilities (from evolutions):**
- **Space** - Jet Propulsion (speed burst)
- **Q** - Ink Cloud (blind predators)
- **E** - Sonic Pulse (push enemies away)
- **R** - Phase Shift (invulnerability)

**Passive Systems:** Regeneration, lifesteal, poison DOT, clone spawning, food magnetism, corrosive aura, chain lightning, gravity well, thermal healing zones, stealth, and more.

**Evolutions carry forward** into the Evolution Lab based on what you picked - offense evos give predator mouth/claws, movement gives legs/fins, eyes give perception, etc.

---

## v1.0.0 - 2026-04-01

### Initial Release

**Emergence** is a web-based evolution sandbox game. Guide life from a single organism to a spacefaring civilization across 5 stages.

### Features
- **5 Playable Stages**: Primordial, Land, Tribe, Nation, Cosmos
- **Evolution Lab**: Full creature editor between stages with drag-and-drop parts (eyes, mouth, legs, arms, tail), color/pattern customization, and stat system
- **Creature Gallery**: Every creature you create is permanently saved to localStorage. Past creatures appear as AI entities in all stages.
- **Save System**: 3 save slots with auto-save every 60 seconds and on stage transitions
- **Procedural Audio**: All sounds generated via Web Audio API (eat, hurt, build, social, ambient music per stage)
- **Procedural Graphics**: All visuals drawn with Canvas 2D API (no external assets)
- **No Dependencies**: Single HTML file, zero external libraries

### Stage Details
| Stage | Gameplay | Controls |
|-------|----------|----------|
| Primordial | Swim, eat, grow, evolve cell parts | Mouse + keys 1-6, Space |
| Land | Explore, fight or befriend species | WASD + click |
| Tribe | RTS-lite: gather, build, diplomacy | Click select, right-click command |
| Nation | 4X: capture cities, build units | Click/right-click, scroll zoom |
| Cosmos | Fly between stars, colonize, find artifacts | Click stars/planets, WASD pan |

### Technical
- Single file: `index.html` (~4090 lines, 137 KB)
- Fixed timestep game loop (60 Hz) with interpolation
- Spatial hash collision detection
- A* pathfinding (Tribe stage)
- Procedural galaxy generation (spiral arms, 180 stars)
- Creature stat system derived from part composition
- localStorage persistence for saves and creature gallery

### Copyright
- All original content. No trademarked names or copyrighted assets used.
- All graphics procedurally generated via Canvas API
- All audio procedurally generated via Web Audio API
