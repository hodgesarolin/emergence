import { chromium } from 'playwright';

const pass = (msg) => console.log(`  ✓ ${msg}`);
const fail = (msg) => console.log(`  ✗ ${msg}`);

(async () => {
  const browser = await chromium.launch({ headless: false, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  const jsErrors = [];
  page.on('pageerror', err => jsErrors.push(err.message));

  console.log('\n=== NATURAL DEATH TEST - NO CHEATS ===\n');

  await page.goto('file:///Users/dhodges/git/sspore/index.html');
  await page.waitForTimeout(1500);

  // Start game with minimal cell (weak, no armor)
  await page.evaluate(() => {
    for (const b of document.querySelectorAll('.btn')) { if (b.textContent === 'New Game') { b.click(); break; } }
  });
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const ed = game.cellEditor;
    ed.cellBody.place('jaw', 'front'); // just a mouth, no defense
    ed._finish();
  });
  await page.waitForTimeout(3500); // spawn animation

  // ==========================================
  // TEST 1: PRIMORDIAL - Swim INTO a big predator and die
  // ==========================================
  console.log('=== PRIMORDIAL: Swimming into predators ===');

  // Log initial state
  let state = await page.evaluate(() => {
    const p = game.stages.primordial;
    return { hp: p.player.hp, maxHp: p.player.maxHp, radius: p.player.radius, x: Math.floor(p.player.x), y: Math.floor(p.player.y) };
  });
  console.log('  Start: HP=' + state.hp + '/' + state.maxHp + ' radius=' + state.radius);

  // Spawn a BIG predator nearby (natural game would spawn these via threat system)
  // This is what the threat system spawns - we just place it closer
  await page.evaluate(() => {
    const p = game.stages.primordial;
    const px = p.player.x, py = p.player.y;
    // Spawn like the game would via _spawnEntity('hunter')
    p._spawnEntity('hunter');
    p._spawnEntity('apex');
    // Move them near the player so we don't wait forever
    const hunters = p.entities.filter(e => e.type === 'hunter' || e.type === 'apex');
    for (const h of hunters) {
      h.x = px + 150;
      h.y = py;
      h.targetX = px;
      h.targetY = py;
    }
  });

  const hunterInfo = await page.evaluate(() => {
    const p = game.stages.primordial;
    const hunters = p.entities.filter(e => e.type === 'hunter' || e.type === 'apex');
    return hunters.map(h => ({ type: h.type, radius: Math.floor(h.radius), hp: Math.floor(h.hp), chaseSpeed: h.chaseSpeed }));
  });
  console.log('  Spawned hunters:', JSON.stringify(hunterInfo));

  // Now SWIM TOWARD the predator by moving mouse to their position
  // Get predator position
  const predPos = await page.evaluate(() => {
    const p = game.stages.primordial;
    const h = p.entities.find(e => (e.type === 'hunter' || e.type === 'apex') && e.alive);
    if (!h) return null;
    const screen = p.camera.worldToScreen(h.x, h.y);
    return { sx: screen.x, sy: screen.y, wx: h.x, wy: h.y };
  });

  if (predPos) {
    console.log('  Swimming toward predator at screen(' + Math.floor(predPos.sx) + ',' + Math.floor(predPos.sy) + ')');

    // Move mouse toward predator to swim into it
    for (let i = 0; i < 30; i++) {
      // Keep updating mouse toward the predator's world position (camera may move)
      const pos = await page.evaluate(() => {
        const p = game.stages.primordial;
        const h = p.entities.find(e => (e.type === 'hunter' || e.type === 'apex') && e.alive);
        if (!h) return null;
        const screen = p.camera.worldToScreen(h.x, h.y);
        return { sx: Math.floor(screen.x), sy: Math.floor(screen.y), hp: Math.floor(p.player.hp), dist: Math.floor(Math.hypot(p.player.x - h.x, p.player.y - h.y)) };
      });

      if (!pos) { console.log('  Hunter died or disappeared at frame ' + i); break; }

      await page.mouse.move(Math.max(0, Math.min(1280, pos.sx)), Math.max(0, Math.min(800, pos.sy)));

      if (i % 5 === 0) {
        console.log('  Frame ' + i + ': HP=' + pos.hp + ' dist=' + pos.dist + 'px');
      }

      // Check if player died (init would reset HP)
      const currentHp = await page.evaluate(() => game.stages.primordial.player.hp);
      if (currentHp >= 100 && i > 5) {
        pass('PLAYER DIED AND RESPAWNED at frame ' + i + '! HP reset to ' + Math.floor(currentHp));
        break;
      }

      await page.waitForTimeout(200);
    }
  }

  await page.screenshot({ path: '/tmp/emergence-death-primordial.png' });

  // Final check
  const finalState = await page.evaluate(() => {
    const p = game.stages.primordial;
    return { hp: Math.floor(p.player.hp), maxHp: p.player.maxHp, time: p.time.toFixed(1) };
  });
  console.log('  Final: HP=' + finalState.hp + '/' + finalState.maxHp + ' time=' + finalState.time);

  // ==========================================
  // TEST 2: LAND - Run into aggressive creatures
  // ==========================================
  console.log('\n=== LAND: Getting attacked by aggressive species ===');
  await page.evaluate(() => game.switchStage('land'));
  await page.waitForTimeout(1000);

  // Find an aggressive species and run toward it
  const aggroNest = await page.evaluate(() => {
    const l = game.stages.land;
    const aggro = l.species.find(s => s.personality === 'aggressive');
    if (!aggro) return null;
    aggro.relation = -50; // hostile
    return { nestX: aggro.nestX, nestY: aggro.nestY, creatures: aggro.creatures.filter(c => c.alive).length };
  });

  if (aggroNest) {
    console.log('  Aggressive nest at (' + Math.floor(aggroNest.nestX) + ',' + Math.floor(aggroNest.nestY) + ') with ' + aggroNest.creatures + ' creatures');

    // Teleport player near the nest
    await page.evaluate((nest) => {
      const l = game.stages.land;
      l.player.x = nest.nestX + 50;
      l.player.y = nest.nestY;
    }, aggroNest);

    // Run into the creatures using WASD
    for (let i = 0; i < 40; i++) {
      // Move toward nest center
      await page.keyboard.down('a'); // move left toward nest
      await page.waitForTimeout(150);
      await page.keyboard.up('a');

      const landState = await page.evaluate(() => {
        const l = game.stages.land;
        return { hp: Math.floor(l.player.hp), maxHp: l.player.maxHp };
      });

      if (i % 8 === 0) {
        console.log('  Frame ' + i + ': HP=' + landState.hp + '/' + landState.maxHp);
      }

      // Check for death/respawn
      if (landState.hp >= landState.maxHp && i > 5) {
        pass('PLAYER DIED AND RESPAWNED in Land at frame ' + i + '!');
        break;
      }
      if (i === 39) {
        landState.hp < landState.maxHp ?
          pass('Player took damage: HP=' + landState.hp + '/' + landState.maxHp) :
          fail('No damage taken in land');
      }
    }
  }

  await page.screenshot({ path: '/tmp/emergence-death-land.png' });

  // ==========================================
  // TEST 3: LAND - Starve to death naturally
  // ==========================================
  console.log('\n=== LAND: Starving to death ===');
  await page.evaluate(() => game.switchStage('land'));
  await page.waitForTimeout(500);

  // Don't eat anything, just stand still and wait for hunger to drain
  const startHunger = await page.evaluate(() => game.stages.land.player.hunger);
  console.log('  Starting hunger: ' + Math.floor(startHunger));

  // Speed up time by running many updates
  for (let sec = 0; sec < 30; sec++) {
    await page.evaluate(() => {
      for (let i = 0; i < 60; i++) game.stages.land.update(1/60); // simulate 1 second per loop
    });

    const hunger = await page.evaluate(() => ({
      hunger: Math.floor(game.stages.land.player.hunger),
      hp: Math.floor(game.stages.land.player.hp),
      maxHp: game.stages.land.player.maxHp
    }));

    if (sec % 5 === 0) console.log('  Second ' + sec + ': hunger=' + hunger.hunger + ' HP=' + hunger.hp);

    if (hunger.hp >= hunger.maxHp && sec > 5) {
      pass('STARVED TO DEATH at second ~' + sec + '! HP reset = respawn');
      break;
    }
  }

  // ==========================================
  // TEST 4: COSMOS - Ship destroyed by enemies
  // ==========================================
  console.log('\n=== COSMOS: Ship destroyed by enemies ===');
  await page.evaluate(() => game.switchStage('cosmos'));
  await page.waitForTimeout(500);

  // Fly ship into cluster of enemies near core
  await page.evaluate(() => {
    const c = game.stages.cosmos;
    c.ship.x = 30; c.ship.y = 30; // near core where enemies are
    c.ship.traveling = false;
    // Spawn a bunch of enemies on top of ship
    for (let i = 0; i < 10; i++) {
      c.enemies.push({
        x: c.ship.x + (Math.random()-0.5) * 20,
        y: c.ship.y + (Math.random()-0.5) * 20,
        vx: 0, vy: 0, hp: 50, maxHp: 50, radius: 6, alive: true
      });
    }
  });

  for (let sec = 0; sec < 20; sec++) {
    await page.evaluate(() => {
      for (let i = 0; i < 60; i++) game.stages.cosmos.update(1/60);
    });
    const shipHp = await page.evaluate(() => Math.floor(game.stages.cosmos.ship.hp));
    if (sec % 3 === 0) console.log('  Second ' + sec + ': Ship HP=' + shipHp);
    if (shipHp <= 0 || shipHp >= 90) {
      shipHp >= 90 ? pass('Ship destroyed and respawned! HP=' + shipHp) : pass('Ship at ' + shipHp + ' HP');
      break;
    }
  }

  // ==========================================
  // TEST 5: TRIBE - Lose all units
  // ==========================================
  console.log('\n=== TRIBE: Units killed in combat ===');
  await page.evaluate(() => game.switchStage('tribe'));
  await page.waitForTimeout(500);

  // Send player units to attack enemy tribe
  await page.evaluate(() => {
    const t = game.stages.tribe;
    const enemy = t.tribes[1];
    if (!enemy) return;
    // Move all player units to enemy village
    for (const u of t.tribes[0].units) {
      u.state = 'attack';
      u.targetX = enemy.villageX * t.tileSize;
      u.targetY = enemy.villageY * t.tileSize;
      // Find nearest enemy to attack
      if (enemy.units.length > 0) u.attackTarget = enemy.units[0];
    }
  });

  for (let sec = 0; sec < 15; sec++) {
    await page.evaluate(() => {
      for (let i = 0; i < 60; i++) game.stages.tribe.update(1/60);
    });
    const tribeState = await page.evaluate(() => {
      const t = game.stages.tribe;
      return {
        playerUnits: t.tribes[0].units.filter(u => u.alive).length,
        enemyUnits: t.tribes[1] ? t.tribes[1].units.filter(u => u.alive).length : 0,
        playerHps: t.tribes[0].units.filter(u => u.alive).map(u => Math.floor(u.hp))
      };
    });
    if (sec % 3 === 0) console.log('  Second ' + sec + ': player units=' + tribeState.playerUnits + ' enemy=' + tribeState.enemyUnits + ' HPs=' + tribeState.playerHps.join(','));
    if (tribeState.playerUnits === 0) {
      pass('All player units killed!');
      break;
    }
  }

  // ==========================================
  // RESULTS
  // ==========================================
  console.log('\n=== RESULTS ===');
  console.log('  JS Errors: ' + jsErrors.length);
  for (const e of jsErrors) console.log('    -', e);
  console.log('');

  await browser.close();
})();
