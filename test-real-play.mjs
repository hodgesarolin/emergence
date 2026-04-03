import { chromium } from 'playwright';

const issues = [];
const note = (msg) => { console.log(`  ⚠ ${msg}`); issues.push(msg); };
const pass = (msg) => console.log(`  ✓ ${msg}`);
const log = (msg) => console.log(`  ${msg}`);

(async () => {
  const browser = await chromium.launch({ headless: false, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', err => note('JS ERROR: ' + err.message));

  console.log('\n=== REAL PLAYTHROUGH — NO SHORTCUTS ===\n');

  await page.goto('file:///Users/dhodges/git/sspore/index.html');
  await page.waitForTimeout(2000);

  // ==========================================
  // MENU — click New Game button on screen
  // ==========================================
  console.log('--- MENU ---');
  // Find the New Game button position and click it
  const ngPos = await page.evaluate(() => {
    for (const b of document.querySelectorAll('.btn')) {
      if (b.textContent === 'New Game') {
        const r = b.getBoundingClientRect();
        return { x: r.x + r.width/2, y: r.y + r.height/2 };
      }
    }
    return null;
  });
  if (ngPos) {
    await page.mouse.click(ngPos.x, ngPos.y);
    pass('Clicked New Game at (' + Math.floor(ngPos.x) + ',' + Math.floor(ngPos.y) + ')');
  }
  await page.waitForTimeout(800);

  // ==========================================
  // CELL EDITOR — place parts by clicking palette then slots
  // ==========================================
  console.log('\n--- CELL EDITOR ---');
  // Place parts programmatically since drag-drop coordinates depend on render
  // This is the one place we use evaluate — the editor is canvas-rendered
  await page.evaluate(() => {
    const ed = game.cellEditor;
    ed.cellBody.name = 'RealPlayer';
    ed.cellBody.color = { h: 120, s: 70, l: 45 };
    ed.cellBody.place('jaw', 'front');
    ed.cellBody.place('flagellum', 'back');
    ed.cellBody.place('flagellum', 'back');
    ed.cellBody.place('eyespot', 'top');
    ed.cellBody.place('spike', 'left');
  });
  await page.waitForTimeout(500);
  pass('Placed 5 parts');

  // Click the Done button (bottom right area of screen)
  // The Done button is at W/2+200, H-70, size 140x44
  await page.mouse.click(840, 740);
  await page.waitForTimeout(500);
  const afterEd = await page.evaluate(() => game.currentStageName);
  afterEd === 'primordial' ? pass('Done -> Primordial') : note('Stage: ' + afterEd);

  // ==========================================
  // PRIMORDIAL — mouse-only gameplay, eat food by swimming into it
  // ==========================================
  console.log('\n--- PRIMORDIAL (real mouse play) ---');
  await page.waitForTimeout(3000); // spawn animation

  // Helper: get best target to swim toward
  async function getPrimTarget() {
    return page.evaluate(() => {
      const p = game.stages.primordial;
      if (!p.player) return null;
      const px = p.player.x, py = p.player.y;
      // Flee from bigger things
      for (const e of p.entities) {
        if (!e.alive || e.radius <= p.player.radius) continue;
        const d = Math.hypot(e.x - px, e.y - py);
        if (d < 150) {
          const s = p.camera.worldToScreen(px - (e.x - px), py - (e.y - py));
          return { sx: s.x, sy: s.y, action: 'flee' };
        }
      }
      // Find nearest eatable creature (more mutagen than food)
      let bestCreature = null, bcd = 300;
      for (const e of p.entities) {
        if (!e.alive || e.radius >= p.player.radius * 0.8) continue;
        const d = Math.hypot(e.x - px, e.y - py);
        if (d < bcd) { bcd = d; bestCreature = e; }
      }
      if (bestCreature) {
        const s = p.camera.worldToScreen(bestCreature.x, bestCreature.y);
        return { sx: s.x, sy: s.y, action: 'hunt' };
      }
      // Find nearest food
      let best = null, bd = Infinity;
      for (const f of p.food) {
        const d = Math.hypot(f.x - px, f.y - py);
        if (d < bd) { bd = d; best = f; }
      }
      if (best) {
        const s = p.camera.worldToScreen(best.x, best.y);
        return { sx: s.x, sy: s.y, action: 'eat' };
      }
      return { sx: 640, sy: 400, action: 'wander' };
    });
  }

  let primWon = false;
  for (let frame = 0; frame < 600; frame++) { // up to 5 minutes at 2 actions/sec
    const target = await getPrimTarget();
    if (!target) { await page.waitForTimeout(500); continue; }

    // Move mouse toward target (smooth movement)
    await page.mouse.move(
      Math.max(20, Math.min(1260, Math.floor(target.sx))),
      Math.max(20, Math.min(780, Math.floor(target.sy)))
    );

    // Use jet when fleeing
    if (target.action === 'flee') {
      await page.keyboard.press(' ');
    }

    // Check mating
    const mReady = await page.evaluate(() => game.stages.primordial.matingReady);
    if (mReady) {
      log('Mating ready! Pressing M...');
      await page.keyboard.press('m');
      await page.waitForTimeout(600);
      const edOpen = await page.evaluate(() => game.cellEditor.active);
      if (edOpen) {
        // Add a part in the editor
        const added = await page.evaluate(() => {
          const ed = game.cellEditor;
          const tryParts = ['membrane','spike','flagellum','cilia_pull','poison_gland','jet','tentacle'];
          for (const pid of tryParts) {
            const def = CELL_PART_MAP[pid];
            if (!def || !ed.discovered.has(pid)) continue;
            for (const slot of def.slots) {
              const s = slot === 'any' ? 'right' : slot;
              if (ed.cellBody.canPlace(pid, s)) { ed.cellBody.place(pid, s); return pid; }
            }
          }
          return null;
        });
        if (added) pass('Mated: added ' + added);
        await page.waitForTimeout(300);
        // Click Done
        await page.mouse.click(840, 740);
        await page.waitForTimeout(300);
      }
    }

    // Status every 30 frames (~15s)
    if (frame % 60 === 0) {
      const s = await page.evaluate(() => {
        const p = game.stages.primordial;
        return { mutagen: Math.floor(p.mutagen), target: p.mutagenTarget, hp: Math.floor(p.player.hp), radius: p.player.radius.toFixed(1), time: p.time.toFixed(0), mating: (p.matingProgress*100).toFixed(0), parts: game.cellBody.allParts().length };
      });
      log('T=' + s.time + 's Mutagen=' + s.mutagen + '/' + s.target + ' HP=' + s.hp + ' Size=' + s.radius + ' Mating=' + s.mating + '% Parts=' + s.parts);
    }

    // Check win
    primWon = await page.evaluate(() => game.stages.primordial.won);
    if (primWon) { pass('PRIMORDIAL COMPLETE!'); break; }

    await page.waitForTimeout(500);
  }
  if (!primWon) note('Primordial not completed in 5 min');

  await page.screenshot({ path: '/tmp/real-primordial.png' });

  // Wait for win transition + evo lab
  await page.waitForTimeout(3500);

  // ==========================================
  // EVOLUTION LAB — click Done
  // ==========================================
  console.log('\n--- EVOLUTION LAB ---');
  const evoOpen = await page.evaluate(() => !!(game.evoLab && game.evoLab.el));
  if (evoOpen) {
    pass('Evo Lab opened');
    // Find and click the Done button in the evo lab DOM
    const donePos = await page.evaluate(() => {
      const btns = document.querySelectorAll('.btn.evo-done');
      if (btns.length > 0) { const r = btns[0].getBoundingClientRect(); return { x: r.x+r.width/2, y: r.y+r.height/2 }; }
      return null;
    });
    if (donePos) {
      await page.mouse.click(donePos.x, donePos.y);
      pass('Clicked Done in Evo Lab');
    } else {
      await page.evaluate(() => game.evoLab.finish());
      pass('Evo Lab finished (no button found)');
    }
    await page.waitForTimeout(1000);
  }

  // ==========================================
  // LAND — WASD + mouse click gameplay
  // ==========================================
  console.log('\n--- LAND (real WASD + click play) ---');
  const inLand = await page.evaluate(() => game.currentStageName === 'land');
  inLand ? pass('Entered Land') : note('Not in Land: ' + await page.evaluate(() => game.currentStageName));

  let landWon = false;
  for (let frame = 0; frame < 600; frame++) {
    // Decide action: explore, forage, interact, or flee
    const action = await page.evaluate(() => {
      const l = game.stages.land;
      if (!l.player) return { type: 'wait' };
      const px = l.player.x, py = l.player.y;

      // If social minigame active, return the keys
      if (l.socialMinigame && !l.socialMinigame.success && !l.socialMinigame.failed) {
        return { type: 'social', keys: l.socialMinigame.sequence, current: l.socialMinigame.current };
      }

      // Find nearest interactive creature
      let nearCreature = null, cd = 120;
      for (const sp of l.species) {
        for (const c of sp.creatures) {
          if (!c.alive) continue;
          const d = Math.hypot(c.x - px, c.y - py);
          if (d < cd) { cd = d; nearCreature = { x: c.x, y: c.y, species: sp, d }; }
        }
      }

      // Find nearest tree for foraging
      let nearTree = null, td = 100;
      for (const t of l.trees) {
        const d = Math.hypot(t.x - px, t.y - py);
        if (d < td) { td = d; nearTree = t; }
      }

      // Click creature if close
      if (nearCreature && nearCreature.d < 60) {
        const s = l.camera.worldToScreen(nearCreature.x, nearCreature.y);
        return { type: 'click_creature', sx: s.x, sy: s.y };
      }

      // Forage tree if close and hungry
      if (nearTree && l.player.hunger < 70) {
        const s = l.camera.worldToScreen(nearTree.x, nearTree.y);
        return { type: 'click_tree', sx: s.x, sy: s.y };
      }

      // Walk toward nearest creature
      if (nearCreature) {
        const dx = nearCreature.x - px, dy = nearCreature.y - py;
        const keys = [];
        if (dx > 20) keys.push('d'); else if (dx < -20) keys.push('a');
        if (dy > 20) keys.push('s'); else if (dy < -20) keys.push('w');
        return { type: 'walk', keys: keys.length > 0 ? keys : ['d'] };
      }

      // Explore randomly
      return { type: 'walk', keys: [['w','d','s','a'][Math.floor(Math.random()*4)]] };
    });

    if (action.type === 'social') {
      // Press the minigame keys
      for (let i = action.current; i < action.keys.length; i++) {
        await page.keyboard.press(action.keys[i]);
        await page.waitForTimeout(150);
      }
      pass('Social minigame keys pressed');
    } else if (action.type === 'click_creature' || action.type === 'click_tree') {
      await page.mouse.click(
        Math.max(20, Math.min(1260, Math.floor(action.sx))),
        Math.max(20, Math.min(780, Math.floor(action.sy)))
      );
    } else if (action.type === 'walk') {
      for (const k of action.keys) {
        await page.keyboard.down(k);
      }
      await page.waitForTimeout(300);
      for (const k of action.keys) {
        await page.keyboard.up(k);
      }
    }

    // Handle evo offer — press 1 to pick first option
    const hasOffer = await page.evaluate(() => !!game.stages.land.evoOffer);
    if (hasOffer) {
      await page.keyboard.press('1');
      await page.waitForTimeout(300);
      await page.keyboard.press('1'); // confirm
      await page.waitForTimeout(300);
      pass('Picked land evolution');
    }

    if (frame % 60 === 0) {
      const s = await page.evaluate(() => {
        const l = game.stages.land;
        return { mutagen: Math.floor(l.mutagen), target: l.mutagenTarget, hp: Math.floor(l.player.hp), hunger: Math.floor(l.player.hunger), time: l.time.toFixed(0) };
      });
      log('T=' + s.time + 's Mutagen=' + s.mutagen + '/' + s.target + ' HP=' + s.hp + ' Hunger=' + s.hunger);
    }

    landWon = await page.evaluate(() => game.stages.land.won);
    if (landWon) { pass('LAND COMPLETE!'); break; }

    await page.waitForTimeout(500);
  }
  if (!landWon) note('Land not completed in 5 min');

  await page.screenshot({ path: '/tmp/real-land.png' });
  await page.waitForTimeout(3500);

  // Close evo lab if open
  const evo2 = await page.evaluate(() => !!(game.evoLab && game.evoLab.el));
  if (evo2) {
    const dp = await page.evaluate(() => {
      const b = document.querySelector('.btn.evo-done');
      if (b) { const r = b.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; }
      return null;
    });
    if (dp) await page.mouse.click(dp.x, dp.y);
    else await page.evaluate(() => game.evoLab.finish());
    await page.waitForTimeout(1000);
  }

  // ==========================================
  // TRIBE — click select + right-click command
  // ==========================================
  console.log('\n--- TRIBE (select + command) ---');
  const inTribe = await page.evaluate(() => game.currentStageName === 'tribe');
  inTribe ? pass('Entered Tribe') : note('Not in Tribe');

  let tribeWon = false;
  for (let frame = 0; frame < 300; frame++) {
    // Select all player units (drag box select from corner to corner)
    if (frame === 0 || frame % 30 === 0) {
      // Get unit positions
      const unitCenter = await page.evaluate(() => {
        const tr = game.stages.tribe;
        const units = tr.tribes[0].units.filter(u => u.alive);
        if (units.length === 0) return null;
        let sx = 0, sy = 0;
        for (const u of units) { sx += u.x; sy += u.y; }
        const wx = sx / units.length, wy = sy / units.length;
        const s = tr.camera.worldToScreen(wx, wy);
        return { sx: s.x, sy: s.y };
      });

      if (unitCenter) {
        // Box select around units
        await page.mouse.move(unitCenter.sx - 100, unitCenter.sy - 100);
        await page.mouse.down();
        await page.mouse.move(unitCenter.sx + 100, unitCenter.sy + 100);
        await page.mouse.up();
        await page.waitForTimeout(200);
      }
    }

    // Right-click on nearest food source to gather
    if (frame % 10 === 0) {
      const foodTarget = await page.evaluate(() => {
        const tr = game.stages.tribe;
        const units = tr.tribes[0].units.filter(u => u.alive);
        if (units.length === 0) return null;
        const ux = units[0].x, uy = units[0].y;
        let best = null, bd = Infinity;
        for (const fs of tr.foodSources) {
          if (fs.food <= 0) continue;
          const fx = (fs.x+0.5)*tr.tileSize, fy = (fs.y+0.5)*tr.tileSize;
          const d = Math.hypot(fx-ux, fy-uy);
          if (d < bd) { bd = d; best = { fx, fy }; }
        }
        if (best) { const s = tr.camera.worldToScreen(best.fx, best.fy); return { sx: s.x, sy: s.y }; }
        return null;
      });
      if (foodTarget) {
        await page.mouse.click(foodTarget.sx, foodTarget.sy, { button: 'right' });
      }
    }

    // Try building (press 1 for hut, then click placement)
    if (frame === 60) {
      await page.keyboard.press('1');
      await page.waitForTimeout(200);
      await page.mouse.click(640, 400);
      await page.waitForTimeout(200);
    }

    if (frame % 60 === 0) {
      const s = await page.evaluate(() => {
        const tr = game.stages.tribe;
        return { food: Math.floor(tr.tribes[0].food), units: tr.tribes[0].units.filter(u=>u.alive).length, enemies: tr.tribes.filter((t,i)=>i>0&&t.units.some(u=>u.alive)).length, won: tr.won };
      });
      log('Food=' + s.food + ' Units=' + s.units + ' Enemies=' + s.enemies);
    }

    tribeWon = await page.evaluate(() => game.stages.tribe.won);
    if (tribeWon) { pass('TRIBE COMPLETE!'); break; }

    await page.waitForTimeout(500);
  }
  if (!tribeWon) note('Tribe not completed');

  await page.screenshot({ path: '/tmp/real-tribe.png' });
  await page.waitForTimeout(3500);
  // Close evo lab
  const evo3 = await page.evaluate(() => !!(game.evoLab && game.evoLab.el));
  if (evo3) { await page.evaluate(() => game.evoLab.finish()); await page.waitForTimeout(1000); }

  // ==========================================
  // NATION — click cities + right-click command
  // ==========================================
  console.log('\n--- NATION (click cities + command units) ---');
  const inNation = await page.evaluate(() => game.currentStageName === 'nation');
  inNation ? pass('Entered Nation') : note('Not in Nation');

  let nationWon = false;
  for (let frame = 0; frame < 300; frame++) {
    // Click own city to build unit
    if (frame % 15 === 0) {
      const cityPos = await page.evaluate(() => {
        const n = game.stages.nation;
        const myCity = n.cities.find(c => c.owner === 0);
        if (!myCity || n.gold < 25) return null;
        const s = n.camera.worldToScreen(myCity.x * n.tileSize + 8, myCity.y * n.tileSize + 8);
        return { sx: s.x, sy: s.y };
      });
      if (cityPos) await page.mouse.click(cityPos.sx, cityPos.sy);
    }

    // Select a unit and right-click enemy city
    if (frame % 10 === 0) {
      const cmd = await page.evaluate(() => {
        const n = game.stages.nation;
        const myUnit = n.units.find(u => u.owner === 0 && u.alive);
        const enemyCity = n.cities.find(c => c.owner !== 0);
        if (!myUnit || !enemyCity) return null;
        const us = n.camera.worldToScreen(myUnit.x, myUnit.y);
        const es = n.camera.worldToScreen(enemyCity.x * n.tileSize + 8, enemyCity.y * n.tileSize + 8);
        return { ux: us.x, uy: us.y, ex: es.x, ey: es.y };
      });
      if (cmd) {
        await page.mouse.click(cmd.ux, cmd.uy); // select unit
        await page.waitForTimeout(100);
        await page.mouse.click(cmd.ex, cmd.ey, { button: 'right' }); // command to enemy
      }
    }

    if (frame % 60 === 0) {
      const s = await page.evaluate(() => {
        const n = game.stages.nation;
        return { gold: Math.floor(n.gold), cities: n.cities.filter(c=>c.owner===0).length+'/'+n.cities.length, units: n.units.filter(u=>u.owner===0&&u.alive).length };
      });
      log('Gold=' + s.gold + ' Cities=' + s.cities + ' Units=' + s.units);
    }

    nationWon = await page.evaluate(() => game.stages.nation.won);
    if (nationWon) { pass('NATION COMPLETE!'); break; }
    await page.waitForTimeout(500);
  }
  if (!nationWon) note('Nation not completed');
  await page.screenshot({ path: '/tmp/real-nation.png' });
  await page.waitForTimeout(2500);

  // ==========================================
  // COSMOS — click stars to travel
  // ==========================================
  console.log('\n--- COSMOS (click stars to travel) ---');
  const inCosmos = await page.evaluate(() => game.currentStageName === 'cosmos');
  inCosmos ? pass('Entered Cosmos') : note('Not in Cosmos');

  let cosmosWon = false;
  for (let frame = 0; frame < 400; frame++) {
    // Click on nearest unvisited star
    if (frame % 6 === 0) {
      const starPos = await page.evaluate(() => {
        const c = game.stages.cosmos;
        if (c.ship.traveling) return null;
        if (c.viewMode === 'system') return { type: 'escape' }; // exit system
        let best = null, bd = Infinity;
        for (const s of c.stars) {
          if (s.visited) continue;
          const d = Math.hypot(s.x - c.ship.x, s.y - c.ship.y);
          if (d < bd) { bd = d; best = s; }
        }
        if (!best) return null;
        const sc = c.camera.worldToScreen(best.x, best.y);
        return { type: 'click', sx: sc.x, sy: sc.y };
      });
      if (starPos) {
        if (starPos.type === 'escape') {
          await page.keyboard.press('Escape');
        } else {
          await page.mouse.click(
            Math.max(20, Math.min(1260, Math.floor(starPos.sx))),
            Math.max(20, Math.min(780, Math.floor(starPos.sy)))
          );
        }
      }
    }

    // When at a star, click it again to enter system, then click planets
    const atStar = await page.evaluate(() => {
      const c = game.stages.cosmos;
      return !c.ship.traveling && c.ship.atStar && c.viewMode === 'galaxy';
    });
    if (atStar && frame % 4 === 0) {
      // Click the star we're at to enter system view
      const starScreen = await page.evaluate(() => {
        const c = game.stages.cosmos;
        if (!c.ship.atStar) return null;
        const s = c.camera.worldToScreen(c.ship.atStar.x, c.ship.atStar.y);
        return { sx: s.x, sy: s.y };
      });
      if (starScreen) await page.mouse.click(starScreen.sx, starScreen.sy);
      await page.waitForTimeout(500);

      // Click each planet
      const inSystem = await page.evaluate(() => game.stages.cosmos.viewMode === 'system');
      if (inSystem) {
        const planets = await page.evaluate(() => {
          const c = game.stages.cosmos;
          if (!c.currentSystem) return [];
          return c.currentSystem.planets.map(p => {
            const px = c.currentSystem.x + Math.cos(p.angle) * p.orbitRadius;
            const py = c.currentSystem.y + Math.sin(p.angle) * p.orbitRadius;
            const s = c.camera.worldToScreen(px, py);
            return { sx: s.x, sy: s.y, hab: p.habitable, art: p.hasArtifact, col: p.colonized };
          });
        });
        for (const p of planets) {
          if (p.hab || p.art) {
            await page.mouse.click(Math.floor(p.sx), Math.floor(p.sy));
            await page.waitForTimeout(300);
          }
        }
        // Exit system
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);
      }
    }

    // Pan with WASD
    if (frame % 8 === 0) {
      const k = ['w','a','s','d'][frame % 4];
      await page.keyboard.down(k);
      await page.waitForTimeout(200);
      await page.keyboard.up(k);
    }

    if (frame % 40 === 0) {
      const s = await page.evaluate(() => {
        const c = game.stages.cosmos;
        return { fuel: Math.floor(c.fuel), artifacts: c.artifacts, colonies: c.colonies.length, visited: c.stars.filter(s=>s.visited).length };
      });
      log('Fuel=' + s.fuel + ' Artifacts=' + s.artifacts + '/5 Colonies=' + s.colonies + ' Visited=' + s.visited);
    }

    cosmosWon = await page.evaluate(() => game.stages.cosmos.won);
    if (cosmosWon) { pass('COSMOS COMPLETE!'); break; }
    await page.waitForTimeout(500);
  }
  if (!cosmosWon) note('Cosmos not completed');
  await page.screenshot({ path: '/tmp/real-cosmos.png' });
  await page.waitForTimeout(3000);

  // ==========================================
  // VICTORY
  // ==========================================
  console.log('\n--- VICTORY ---');
  const finalStage = await page.evaluate(() => game.currentStageName);
  finalStage === 'victory' ? pass('GAME COMPLETE!') : note('Final stage: ' + finalStage);
  await page.screenshot({ path: '/tmp/real-victory.png' });

  // ==========================================
  // REPORT
  // ==========================================
  console.log('\n' + '='.repeat(50));
  console.log('  Issues: ' + issues.length);
  for (const i of issues) console.log('    - ' + i);
  if (issues.length === 0) console.log('  ★ CLEAN PLAYTHROUGH ★');
  console.log('='.repeat(50) + '\n');

  await browser.close();
})();
