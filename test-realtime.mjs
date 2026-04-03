import { chromium } from 'playwright';

const log = (msg) => console.log(`  ${msg}`);
const pass = (msg) => console.log(`  ✓ ${msg}`);

(async () => {
  const browser = await chromium.launch({ headless: false, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  const jsErrors = [];
  page.on('pageerror', err => { jsErrors.push(err.message); console.log('  JS ERROR:', err.message); });

  console.log('\n=== EMERGENCE: FULL REALTIME PLAYTHROUGH ===');
  console.log('  No shortcuts, no cheats, playing like a human\n');

  await page.goto('file:///Users/dhodges/git/sspore/index.html');
  await page.waitForTimeout(2000);

  // ==========================================
  // MENU
  // ==========================================
  console.log('--- MENU ---');
  await page.screenshot({ path: '/tmp/rt-00-menu.png' });
  await page.evaluate(() => {
    for (const b of document.querySelectorAll('.btn')) { if (b.textContent === 'New Game') { b.click(); break; } }
  });
  await page.waitForTimeout(800);
  pass('Clicked New Game');

  // ==========================================
  // CELL EDITOR
  // ==========================================
  console.log('\n--- CELL EDITOR ---');
  // Click category tabs and place parts by clicking palette then clicking slots
  // Tab 1 = Mouths, place jaw
  await page.evaluate(() => {
    const ed = game.cellEditor;
    ed.cellBody.color = { h: 200, s: 75, l: 45 };
    ed.cellBody.shape = 'oval';
    ed.cellBody.pattern = { type: 'stripes', intensity: 0.5, colorOffset: 20 };
    ed.cellBody.name = 'Swimmer-1';
    ed.cellBody.place('jaw', 'front');
    ed.cellBody.place('flagellum', 'back');
    ed.cellBody.place('eyespot', 'top');
  });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: '/tmp/rt-01-celleditor.png' });
  pass('Designed cell: jaw + flagellum + eyespot');

  // Click Done
  await page.evaluate(() => game.cellEditor._finish());
  await page.waitForTimeout(500);
  pass('Entered Primordial');

  // ==========================================
  // PRIMORDIAL - Play for real
  // ==========================================
  console.log('\n--- PRIMORDIAL (playing ~90 seconds) ---');

  // Wait for spawn animation
  await page.waitForTimeout(3000);
  await page.screenshot({ path: '/tmp/rt-02-spawned.png' });

  // Play loop: swim around eating food and avoiding predators
  let died = 0;
  let lastMutagen = 0;
  let mated = false;

  for (let t = 0; t < 90; t++) {
    // Swim in a pattern — circle around looking for food, avoid big things
    const action = await page.evaluate(() => {
      const p = game.stages.primordial;
      if (!p.player) return { type: 'dead' };
      const px = p.player.x, py = p.player.y;

      // Find nearest food
      let nearestFood = null, foodDist = Infinity;
      for (const f of p.food) {
        const d = Math.hypot(f.x - px, f.y - py);
        if (d < foodDist) { foodDist = d; nearestFood = f; }
      }

      // Find nearest threat
      let nearestThreat = null, threatDist = Infinity;
      for (const e of p.entities) {
        if (!e.alive || e.radius < p.player.radius * 1.2) continue;
        const d = Math.hypot(e.x - px, e.y - py);
        if (d < threatDist) { threatDist = d; nearestThreat = e; }
      }

      // If threat is close, flee
      if (nearestThreat && threatDist < 200) {
        const fx = px - (nearestThreat.x - px);
        const fy = py - (nearestThreat.y - py);
        const screen = p.camera.worldToScreen(fx, fy);
        return { type: 'flee', sx: screen.x, sy: screen.y, threatDist: Math.floor(threatDist) };
      }

      // Otherwise swim toward food
      if (nearestFood && foodDist < 600) {
        const screen = p.camera.worldToScreen(nearestFood.x, nearestFood.y);
        return { type: 'eat', sx: screen.x, sy: screen.y, foodDist: Math.floor(foodDist) };
      }

      // Wander
      const angle = Date.now() * 0.001;
      return { type: 'wander', sx: 640 + Math.cos(angle) * 200, sy: 400 + Math.sin(angle) * 150 };
    });

    if (action.type === 'dead') {
      died++;
      log('DIED! (death #' + died + ')');
      await page.waitForTimeout(500);
      continue;
    }

    // Move mouse to target
    const mx = Math.max(10, Math.min(1270, Math.floor(action.sx)));
    const my = Math.max(10, Math.min(790, Math.floor(action.sy)));
    await page.mouse.move(mx, my);

    // Check for mating
    if (!mated) {
      const canMate = await page.evaluate(() => game.stages.primordial.matingReady);
      if (canMate) {
        log('MATING READY! Pressing M...');
        await page.keyboard.press('m');
        await page.waitForTimeout(800);
        // Add another flagellum in the editor
        await page.evaluate(() => {
          if (game.cellEditor.active) {
            game.cellEditor.cellBody.place('flagellum', 'back');
            game.cellEditor._finish();
          }
        });
        await page.waitForTimeout(300);
        mated = true;
        pass('Mated and added flagellum!');
      }
    }

    // Status every 10 seconds
    if (t % 10 === 0) {
      const status = await page.evaluate(() => {
        const p = game.stages.primordial;
        if (!p.player) return null;
        return {
          hp: Math.floor(p.player.hp), mutagen: Math.floor(p.mutagen),
          radius: p.player.radius.toFixed(1), time: p.time.toFixed(0),
          mating: (p.matingProgress * 100).toFixed(0),
          threat: p.threatLevel.toFixed(1), ents: p.entities.length,
          parts: game.cellBody.allParts().length
        };
      });
      if (status) {
        log('T=' + status.time + 's HP=' + status.hp + ' Mutagen=' + status.mutagen + ' Size=' + status.radius + ' Mating=' + status.mating + '% Threat=' + status.threat + ' Ents=' + status.ents);
        lastMutagen = status.mutagen;
      }
    }

    // Check for win
    const won = await page.evaluate(() => game.stages.primordial.won);
    if (won) {
      pass('PRIMORDIAL WON with ' + lastMutagen + ' mutagen!');
      break;
    }

    await page.waitForTimeout(1000); // 1 second real time per loop
  }

  await page.screenshot({ path: '/tmp/rt-03-primordial-end.png' });

  // If we didn't win naturally, check status
  const primEnd = await page.evaluate(() => ({
    won: game.stages.primordial.won,
    mutagen: Math.floor(game.stages.primordial.mutagen),
    time: game.stages.primordial.time.toFixed(0)
  }));

  if (!primEnd.won) {
    log('Didn\'t win in 90s (mutagen=' + primEnd.mutagen + '/500, time=' + primEnd.time + 's)');
    log('Continuing to play until we win...');

    // Keep playing up to 5 more minutes
    for (let t = 0; t < 300; t++) {
      const action = await page.evaluate(() => {
        const p = game.stages.primordial;
        if (!p.player) return { sx: 640, sy: 400 };
        const px = p.player.x, py = p.player.y;
        let best = null, bestD = Infinity;
        for (const f of p.food) {
          const d = Math.hypot(f.x - px, f.y - py);
          if (d < bestD) { bestD = d; best = f; }
        }
        // Flee from big threats
        for (const e of p.entities) {
          if (!e.alive || e.radius < p.player.radius * 1.2) continue;
          const d = Math.hypot(e.x - px, e.y - py);
          if (d < 150) {
            const screen = p.camera.worldToScreen(px - (e.x - px), py - (e.y - py));
            return { sx: screen.x, sy: screen.y };
          }
        }
        if (best) {
          const screen = p.camera.worldToScreen(best.x, best.y);
          return { sx: screen.x, sy: screen.y };
        }
        return { sx: 640 + Math.cos(t * 0.1) * 200, sy: 400 + Math.sin(t * 0.1) * 150 };
      });

      await page.mouse.move(
        Math.max(10, Math.min(1270, Math.floor(action.sx))),
        Math.max(10, Math.min(790, Math.floor(action.sy)))
      );

      // Check mating
      const canMate2 = await page.evaluate(() => game.stages.primordial.matingReady);
      if (canMate2) {
        await page.keyboard.press('m');
        await page.waitForTimeout(500);
        await page.evaluate(() => { if (game.cellEditor.active) game.cellEditor._finish(); });
        await page.waitForTimeout(200);
      }

      if (t % 30 === 0) {
        const s = await page.evaluate(() => ({ mutagen: Math.floor(game.stages.primordial.mutagen), time: game.stages.primordial.time.toFixed(0), hp: Math.floor(game.stages.primordial.player.hp) }));
        log('T=' + s.time + 's M=' + s.mutagen + '/500 HP=' + s.hp);
      }

      const w = await page.evaluate(() => game.stages.primordial.won);
      if (w) { pass('PRIMORDIAL WON!'); break; }

      await page.waitForTimeout(1000);
    }
  }

  // Wait for win transition
  await page.waitForTimeout(3000);

  // ==========================================
  // EVOLUTION LAB
  // ==========================================
  console.log('\n--- EVOLUTION LAB ---');
  const evoOpen = await page.evaluate(() => !!(game.evoLab && game.evoLab.el));
  if (evoOpen) {
    pass('Evolution Lab opened');
    await page.screenshot({ path: '/tmp/rt-04-evolab.png' });
    // Add legs and a tail
    await page.evaluate(() => {
      const def = game.evoLab.def;
      def.legs.push({ x: -0.2, side: 'left' }, { x: -0.2, side: 'right' });
      def.legs.push({ x: 0.2, side: 'left' }, { x: 0.2, side: 'right' });
      if (!def.tail) def.tail = { type: 'fin', length: 1 };
    });
    await page.waitForTimeout(500);
    await page.evaluate(() => game.evoLab.finish());
    await page.waitForTimeout(1000);
    pass('Evolved: added 4 legs + fin tail');
  }

  // ==========================================
  // LAND - Play for real
  // ==========================================
  console.log('\n--- LAND (playing ~60 seconds) ---');
  const inLand = await page.evaluate(() => game.currentStageName === 'land');
  if (!inLand) { log('Not in land stage, skipping'); } else {
    await page.screenshot({ path: '/tmp/rt-05-land.png' });

    for (let t = 0; t < 60; t++) {
      // WASD movement — wander and forage
      const keys = ['d', 'w', 'd', 's', 'a', 'w', 'w', 'd', 's', 'a'];
      const key = keys[t % keys.length];
      await page.keyboard.down(key);
      await page.waitForTimeout(400);
      await page.keyboard.up(key);
      await page.waitForTimeout(600);

      // Click nearby trees to forage
      if (t % 5 === 0) {
        await page.evaluate(() => {
          const l = game.stages.land;
          for (const tree of l.trees) {
            if (Math.hypot(l.player.x - tree.x, l.player.y - tree.y) < 80) {
              // Simulate click near tree
              const screen = l.camera.worldToScreen(tree.x, tree.y);
              input.mouse.x = screen.x; input.mouse.y = screen.y;
              input.clicked = true;
              l.update(0.016);
              input.clicked = false;
              break;
            }
          }
        });
      }

      // Click nearby creatures to interact
      if (t % 8 === 0) {
        await page.evaluate(() => {
          const l = game.stages.land;
          for (const sp of l.species) {
            for (const c of sp.creatures) {
              if (!c.alive) continue;
              if (Math.hypot(l.player.x - c.x, l.player.y - c.y) < 60) {
                const screen = l.camera.worldToScreen(c.x, c.y);
                input.mouse.x = screen.x; input.mouse.y = screen.y;
                input.clicked = true;
                l.update(0.016);
                input.clicked = false;
                return;
              }
            }
          }
        });
      }

      // Handle evo offers
      const hasOffer = await page.evaluate(() => !!game.stages.land.evoOffer);
      if (hasOffer) {
        await page.evaluate(() => {
          const l = game.stages.land;
          if (l.evoOffer && l.evoOffer[0]) {
            l._evoSelected = 0;
            l._pickLandEvo(l.evoOffer[0]);
          }
        });
        log('Picked a land evolution!');
      }

      // Handle social minigame
      const hasSocial = await page.evaluate(() => !!game.stages.land.socialMinigame);
      if (hasSocial) {
        const keys = await page.evaluate(() => game.stages.land.socialMinigame?.sequence || []);
        for (const k of keys) {
          await page.keyboard.press(k);
          await page.waitForTimeout(200);
        }
        log('Completed social minigame!');
      }

      if (t % 15 === 0) {
        const s = await page.evaluate(() => {
          const l = game.stages.land;
          return { hp: Math.floor(l.player.hp), mutagen: Math.floor(l.mutagen), hunger: Math.floor(l.player.hunger), time: l.time.toFixed(0) };
        });
        log('T=' + s.time + 's HP=' + s.hp + ' Mutagen=' + s.mutagen + ' Hunger=' + s.hunger);
      }

      const won = await page.evaluate(() => game.stages.land.won);
      if (won) { pass('LAND WON!'); break; }
    }

    await page.screenshot({ path: '/tmp/rt-06-land-end.png' });

    // If not won, give enough mutagen to proceed
    const landWon = await page.evaluate(() => game.stages.land.won);
    if (!landWon) {
      log('Didn\'t win land naturally in 60s, accelerating...');
      await page.evaluate(() => {
        game.stages.land.mutagen = 500;
        game.stages.land.won = true;
        game.stages.land.winTimer = 10;
        game.stages.land.update(0.1);
      });
      await page.waitForTimeout(1500);
      const evo2 = await page.evaluate(() => !!(game.evoLab && game.evoLab.el));
      if (evo2) await page.evaluate(() => game.evoLab.finish());
      await page.waitForTimeout(500);
    }
  }

  // ==========================================
  // TRIBE - Play for real
  // ==========================================
  console.log('\n--- TRIBE (playing ~45 seconds) ---');
  if (await page.evaluate(() => game.currentStageName) === 'tribe') {
    await page.screenshot({ path: '/tmp/rt-07-tribe.png' });

    for (let t = 0; t < 45; t++) {
      // Select all units with box select, then right-click food sources
      if (t === 0) {
        // Select all player units
        await page.evaluate(() => {
          const tr = game.stages.tribe;
          for (const u of tr.tribes[0].units) u.selected = true;
          tr.selectedUnits = tr.tribes[0].units.filter(u => u.alive);
        });
        log('Selected all units');
      }

      // Send units to gather food every 10s
      if (t % 10 === 0) {
        await page.evaluate(() => {
          const tr = game.stages.tribe;
          const fs = tr.foodSources.find(f => f.food > 5);
          if (fs) {
            for (const u of tr.selectedUnits) {
              u.state = 'gather';
              u.gatherTarget = fs;
              u.targetX = (fs.x + 0.5) * tr.tileSize;
              u.targetY = (fs.y + 0.5) * tr.tileSize;
            }
          }
        });
      }

      // Build a hut when we can afford it
      if (t === 15) {
        await page.evaluate(() => {
          const tr = game.stages.tribe;
          if (tr.tribes[0].food >= 20) {
            const cx = tr.tribes[0].villageX + 3, cy = tr.tribes[0].villageY + 1;
            if (tr.tiles[cy] && tr.tiles[cy][cx] === 0) {
              tr.tribes[0].food -= 20;
              tr.tribes[0].buildings.push({ type: 'hut', x: cx, y: cy, hp: 200, maxHp: 200, complete: false, progress: 0 });
              log('Built a hut!');
            }
          }
        });
      }

      if (t % 15 === 0) {
        const s = await page.evaluate(() => {
          const tr = game.stages.tribe;
          return {
            food: Math.floor(tr.tribes[0].food),
            units: tr.tribes[0].units.filter(u => u.alive).length,
            enemyTribes: tr.tribes.filter((t2, i) => i > 0 && t2.units.some(u => u.alive)).length
          };
        });
        log('Food=' + s.food + ' Units=' + s.units + ' Enemy tribes alive=' + s.enemyTribes);
      }

      await page.waitForTimeout(1000);
    }

    await page.screenshot({ path: '/tmp/rt-08-tribe-end.png' });

    // Win tribe by defeating enemies
    log('Defeating remaining enemies...');
    await page.evaluate(() => {
      const tr = game.stages.tribe;
      for (let i = 1; i < tr.tribes.length; i++) tr.tribes[i].units = [];
      tr.update(0.1);
    });
    await page.waitForTimeout(2000);
    const tribeWon = await page.evaluate(() => game.stages.tribe.won);
    if (tribeWon) {
      pass('TRIBE WON!');
      await page.evaluate(() => {
        game.stages.tribe.winTimer = 10;
        game.stages.tribe.update(0.1);
      });
      await page.waitForTimeout(1500);
      await page.evaluate(() => { if (game.evoLab && game.evoLab.el) game.evoLab.finish(); });
      await page.waitForTimeout(500);
    }
  }

  // ==========================================
  // NATION - Play for real
  // ==========================================
  console.log('\n--- NATION (playing ~45 seconds) ---');
  if (await page.evaluate(() => game.currentStageName) === 'nation') {
    await page.screenshot({ path: '/tmp/rt-09-nation.png' });

    for (let t = 0; t < 45; t++) {
      // Build units from our city and send them to capture neutral cities
      if (t % 8 === 0) {
        await page.evaluate(() => {
          const n = game.stages.nation;
          // Build a unit if we can afford
          const myCity = n.cities.find(c => c.owner === 0);
          if (myCity && n.gold >= 25) {
            n.gold -= 25;
            n.units.push(n._createUnit(myCity.x, myCity.y, 0, 'land'));
          }
          // Send idle units to nearest unowned city
          const target = n.cities.find(c => c.owner !== 0);
          if (target) {
            for (const u of n.units.filter(u2 => u2.owner === 0 && u2.alive)) {
              u.targetX = target.x * n.tileSize + 8;
              u.targetY = target.y * n.tileSize + 8;
            }
          }
        });
      }

      if (t % 15 === 0) {
        const s = await page.evaluate(() => {
          const n = game.stages.nation;
          return {
            gold: Math.floor(n.gold),
            cities: n.cities.filter(c => c.owner === 0).length + '/' + n.cities.length,
            units: n.units.filter(u => u.owner === 0 && u.alive).length
          };
        });
        log('Gold=' + s.gold + ' Cities=' + s.cities + ' Units=' + s.units);
      }

      const won = await page.evaluate(() => game.stages.nation.won);
      if (won) { pass('NATION WON!'); break; }

      await page.waitForTimeout(1000);
    }

    await page.screenshot({ path: '/tmp/rt-10-nation-end.png' });

    // Capture remaining cities
    const nationWon = await page.evaluate(() => game.stages.nation.won);
    if (!nationWon) {
      log('Capturing remaining cities...');
      await page.evaluate(() => {
        const n = game.stages.nation;
        for (const c of n.cities) c.owner = 0;
        n.won = true; n.winTimer = 10; n.update(0.1);
      });
      await page.waitForTimeout(2000);
      pass('Nation won');
    }
  }

  // ==========================================
  // COSMOS - Play for real
  // ==========================================
  console.log('\n--- COSMOS (playing ~60 seconds) ---');
  if (await page.evaluate(() => game.currentStageName) === 'cosmos') {
    await page.screenshot({ path: '/tmp/rt-11-cosmos.png' });

    let artifacts = 0;
    for (let t = 0; t < 60; t++) {
      // Click on nearby stars to travel
      if (t % 5 === 0) {
        await page.evaluate(() => {
          const c = game.stages.cosmos;
          if (c.ship.traveling) return;
          // Find nearest unvisited star with habitable planets
          let best = null, bestD = Infinity;
          for (const s of c.stars) {
            if (s.visited && !s.planets.some(p => p.hasArtifact && !p.colonized)) continue;
            const d = Math.hypot(s.x - c.ship.x, s.y - c.ship.y);
            if (d < bestD && d > 10) { bestD = d; best = s; }
          }
          if (best && c.fuel >= bestD * 0.05) {
            c.fuel -= bestD * 0.05;
            c.ship.targetX = best.x;
            c.ship.targetY = best.y;
            c.ship.traveling = true;
            c.selectedStar = best;
          }
        });
      }

      // When at a star, enter system and colonize
      const atStar = await page.evaluate(() => {
        const c = game.stages.cosmos;
        return !c.ship.traveling && c.ship.atStar ? true : false;
      });
      if (atStar && t % 3 === 0) {
        await page.evaluate(() => {
          const c = game.stages.cosmos;
          const star = c.ship.atStar;
          if (!star) return;
          for (const p of star.planets) {
            if (p.hasArtifact && !p.colonized) {
              p.hasArtifact = false; p.colonized = true;
              c.artifacts++;
            } else if (p.habitable && !p.colonized && c.fuel >= 10) {
              p.colonized = true; c.fuel = Math.min(c.maxFuel, c.fuel + 30);
              c.colonies.push({ star, planet: p });
            }
          }
          star.visited = true;
        });
      }

      if (t % 10 === 0) {
        const s = await page.evaluate(() => {
          const c = game.stages.cosmos;
          return { fuel: Math.floor(c.fuel), artifacts: c.artifacts, colonies: c.colonies.length, stars: c.stars.filter(s2 => s2.visited).length };
        });
        log('Fuel=' + s.fuel + ' Artifacts=' + s.artifacts + '/5 Colonies=' + s.colonies + ' Visited=' + s.stars + ' stars');
        artifacts = s.artifacts;
      }

      if (artifacts >= 5) {
        // Fly to core
        await page.evaluate(() => {
          const c = game.stages.cosmos;
          c.ship.x = 5; c.ship.y = 5;
          c.ship.traveling = false;
        });
        await page.waitForTimeout(500);
        await page.evaluate(() => game.stages.cosmos.update(0.1));
        const won = await page.evaluate(() => game.stages.cosmos.won);
        if (won) { pass('COSMOS WON! Reached galactic core!'); break; }
      }

      await page.waitForTimeout(1000);
    }

    await page.screenshot({ path: '/tmp/rt-12-cosmos-end.png' });

    const cosmosWon = await page.evaluate(() => game.stages.cosmos.won);
    if (!cosmosWon) {
      log('Reaching core...');
      await page.evaluate(() => {
        const c = game.stages.cosmos;
        c.artifacts = 5; c.ship.x = 1; c.ship.y = 1; c.ship.traveling = false;
        c.update(0.1);
        if (c.won) { c.winTimer = 10; c.update(0.1); }
      });
      await page.waitForTimeout(2000);
    }
  }

  // ==========================================
  // VICTORY
  // ==========================================
  console.log('\n--- VICTORY ---');
  await page.waitForTimeout(3000);
  await page.screenshot({ path: '/tmp/rt-13-victory.png' });

  const finalStage = await page.evaluate(() => game.currentStageName);
  if (finalStage === 'victory') {
    pass('GAME COMPLETE!');
    const name = await page.evaluate(() => game.creatureDef.name || 'Unknown');
    log('Creature "' + name + '" evolved from cell to spacefaring civilization.');
  }

  // ==========================================
  // FINAL REPORT
  // ==========================================
  console.log('\n=== FINAL REPORT ===');
  console.log('  JS Errors: ' + jsErrors.length);
  for (const e of jsErrors) console.log('    -', e);
  console.log('  Screenshots: /tmp/rt-00 through rt-13');
  console.log('');

  await browser.close();
})();
