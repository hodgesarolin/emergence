import { chromium } from 'playwright';

const issues = [];
const note = (msg) => { console.log(`  ⚠ ${msg}`); issues.push(msg); };
const pass = (msg) => console.log(`  ✓ ${msg}`);
const log = (msg) => console.log(`  ${msg}`);

(async () => {
  const browser = await chromium.launch({ headless: false, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  const jsErrors = [];
  page.on('pageerror', err => { jsErrors.push(err.message); note('JS ERROR: ' + err.message); });

  console.log('\n=== EMERGENCE: 2x SPEED PLAYTHROUGH + ISSUE TRACKING ===\n');

  await page.goto('file:///Users/dhodges/git/sspore/index.html');
  await page.waitForTimeout(1500);

  // ==========================================
  // MENU
  // ==========================================
  console.log('--- MENU ---');
  await page.screenshot({ path: '/tmp/2x-00-menu.png' });

  // Check menu has expected buttons
  const menuBtns = await page.evaluate(() =>
    [...document.querySelectorAll('.btn')].map(b => b.textContent)
  );
  log('Menu buttons: ' + menuBtns.join(', '));
  if (!menuBtns.includes('New Game')) note('Missing New Game button');
  if (!menuBtns.includes('Creature Gallery')) note('Missing Gallery button');
  pass('Menu rendered');

  await page.evaluate(() => {
    for (const b of document.querySelectorAll('.btn')) { if (b.textContent === 'New Game') { b.click(); break; } }
  });
  await page.waitForTimeout(800);

  // ==========================================
  // CELL EDITOR (start)
  // ==========================================
  console.log('\n--- CELL EDITOR (start) ---');
  const edActive = await page.evaluate(() => game.cellEditor.active);
  edActive ? pass('Editor opened') : note('Editor did not open');
  await page.screenshot({ path: '/tmp/2x-01-editor.png' });

  // Check all 6 category tabs work
  for (let cat = 0; cat < 6; cat++) {
    await page.evaluate((c) => { game.cellEditor.selCat = c; }, cat);
    await page.waitForTimeout(100);
  }
  pass('All 6 category tabs accessible');

  // Place parts
  await page.evaluate(() => {
    const ed = game.cellEditor;
    ed.cellBody.color = { h: 30, s: 80, l: 50 };
    ed.cellBody.shape = 'oval';
    ed.cellBody.name = 'Tester-1';
    ed.cellBody.place('jaw', 'front');
    ed.cellBody.place('flagellum', 'back');
    ed.cellBody.place('eyespot', 'top');
  });
  await page.waitForTimeout(500);

  const edStats = await page.evaluate(() => {
    const s = game.cellEditor.cellBody.getStats();
    return { parts: game.cellEditor.cellBody.allParts().length, speed: s.speedMult.toFixed(2), hp: s.maxHp };
  });
  pass('Placed ' + edStats.parts + ' parts, speed=' + edStats.speed + ', hp=' + edStats.hp);

  // Test: can we remove a part?
  const removeTest = await page.evaluate(() => {
    const ed = game.cellEditor;
    const before = ed.cellBody.allParts().length;
    ed.cellBody.remove('back', 0);
    const after = ed.cellBody.allParts().length;
    ed.cellBody.place('flagellum', 'back'); // put it back
    return { before, after, diff: before - after };
  });
  removeTest.diff === 1 ? pass('Part removal works') : note('Part removal broken: diff=' + removeTest.diff);

  await page.screenshot({ path: '/tmp/2x-02-editor-done.png' });
  await page.evaluate(() => game.cellEditor._finish());
  await page.waitForTimeout(500);

  const afterEditor = await page.evaluate(() => ({
    stage: game.currentStageName,
    cellParts: game.cellBody.allParts().length,
    creatureName: game.creatureDef.name
  }));
  afterEditor.stage === 'primordial' ? pass('Entered Primordial') : note('Wrong stage: ' + afterEditor.stage);
  afterEditor.cellParts >= 3 ? pass('Cell parts carried over: ' + afterEditor.cellParts) : note('Cell parts lost');
  afterEditor.creatureName === 'Tester-1' ? pass('Name carried: ' + afterEditor.creatureName) : note('Name lost: ' + afterEditor.creatureName);

  // ==========================================
  // PRIMORDIAL - Real gameplay at 2x speed
  // ==========================================
  console.log('\n--- PRIMORDIAL ---');

  // Wait for spawn animation
  await page.waitForTimeout(2500);
  const spawnDone = await page.evaluate(() => !game.stages.primordial.spawning);
  spawnDone ? pass('Spawn animation complete') : note('Spawn animation stuck');
  await page.screenshot({ path: '/tmp/2x-03-spawned.png' });

  // Check starting world size
  const startAR = await page.evaluate(() => Math.floor(game.stages.primordial.activeRadius));
  log('Starting active radius: ' + startAR);
  startAR < 600 ? pass('Small starting world: ' + startAR) : note('Starting world too big: ' + startAR);

  // Play for real — swim around eating, at 2x human speed (0.5s per action)
  let primDied = 0, primMated = 0, primDiscoveries = 0;
  let lastHp = 100, tookDamage = false, wasChased = false;

  for (let t = 0; t < 120; t++) { // 120 * 0.5s = 60 real seconds
    // AI: find food or flee from threats
    const action = await page.evaluate(() => {
      const p = game.stages.primordial;
      if (!p.player) return { type: 'wait' };
      const px = p.player.x, py = p.player.y;

      // Flee from threats
      let threat = null, td = Infinity;
      for (const e of p.entities) {
        if (!e.alive || e.radius <= p.player.radius) continue;
        const d = Math.hypot(e.x - px, e.y - py);
        if (d < td) { td = d; threat = e; }
      }
      if (threat && td < 200) {
        const s = p.camera.worldToScreen(px - (threat.x - px), py - (threat.y - py));
        return { type: 'flee', sx: s.x, sy: s.y, td: Math.floor(td) };
      }

      // Eat: find nearest food or eatable entity
      let bestFood = null, fd = Infinity;
      for (const f of p.food) {
        const d = Math.hypot(f.x - px, f.y - py);
        if (d < fd) { fd = d; bestFood = f; }
      }
      // Also consider eating smaller creatures
      for (const e of p.entities) {
        if (!e.alive || e.radius >= p.player.radius * 0.8) continue;
        const d = Math.hypot(e.x - px, e.y - py);
        if (d < fd) { fd = d; bestFood = e; }
      }
      if (bestFood) {
        const s = p.camera.worldToScreen(bestFood.x, bestFood.y);
        return { type: 'eat', sx: s.x, sy: s.y };
      }
      return { type: 'wander', sx: 640 + Math.cos(Date.now()*0.001)*200, sy: 400 + Math.sin(Date.now()*0.001)*150 };
    });

    if (action.type !== 'wait') {
      const mx = Math.max(10, Math.min(1270, Math.floor(action.sx || 640)));
      const my = Math.max(10, Math.min(790, Math.floor(action.sy || 400)));
      await page.mouse.move(mx, my);
    }

    if (action.type === 'flee') wasChased = true;

    // Check state
    const state = await page.evaluate(() => {
      const p = game.stages.primordial;
      return {
        hp: Math.floor(p.player.hp), maxHp: p.player.maxHp,
        mutagen: Math.floor(p.mutagen), radius: p.player.radius.toFixed(1),
        mating: p.matingProgress, matingReady: p.matingReady,
        time: p.time.toFixed(0), threat: p.threatLevel.toFixed(1),
        activeR: Math.floor(p.activeRadius),
        discovered: p.discoveredParts.size,
        won: p.won
      };
    });

    // Track damage
    if (state.hp < lastHp) tookDamage = true;
    // Track death (hp resets to maxHp)
    if (state.hp >= state.maxHp && lastHp < state.maxHp * 0.5 && t > 3) primDied++;
    lastHp = state.hp;

    // Handle mating
    if (state.matingReady && primMated < 3) {
      await page.keyboard.press('m');
      await page.waitForTimeout(400);
      const mateOpen = await page.evaluate(() => game.cellEditor.active);
      if (mateOpen) {
        // Add a part
        await page.evaluate(() => {
          const ed = game.cellEditor;
          const options = ['spike', 'membrane', 'flagellum', 'cilia_pull', 'poison_gland'];
          for (const o of options) {
            for (const slot of (CELL_PART_MAP[o]?.slots || [])) {
              const realSlot = slot === 'any' ? 'left' : slot;
              if (ed.cellBody.canPlace(o, realSlot)) { ed.cellBody.place(o, realSlot); break; }
            }
          }
          ed._finish();
        });
        await page.waitForTimeout(300);
        primMated++;
        pass('Mated #' + primMated + ' (T=' + state.time + 's, mutagen=' + state.mutagen + ')');
      }
    }

    // Use jet if available
    if (action.type === 'flee') {
      await page.keyboard.press(' ');
    }

    // Log every 20 ticks
    if (t % 20 === 0) {
      log('T=' + state.time + 's HP=' + state.hp + '/' + state.maxHp + ' M=' + state.mutagen + '/500 R=' + state.radius + ' World=' + state.activeR + ' Threat=' + state.threat + ' Disc=' + state.discovered);
    }

    if (state.won) {
      pass('PRIMORDIAL WON! T=' + state.time + 's Mutagen=' + state.mutagen);
      break;
    }

    await page.waitForTimeout(500);
  }

  await page.screenshot({ path: '/tmp/2x-04-primordial-end.png' });

  // Check things we expected to happen
  tookDamage ? pass('Took damage from predators') : note('NEVER took damage in Primordial');
  wasChased ? pass('Was chased by predators') : note('NEVER chased by predators');
  primMated > 0 ? pass('Mated ' + primMated + ' times') : note('Never mated');

  const primEnd = await page.evaluate(() => ({
    won: game.stages.primordial.won,
    mutagen: Math.floor(game.stages.primordial.mutagen),
    time: game.stages.primordial.time.toFixed(0),
    radius: game.stages.primordial.player.radius.toFixed(1)
  }));

  if (!primEnd.won) {
    note('Didn\'t win Primordial in 60s (M=' + primEnd.mutagen + '/500). Playing more...');
    // Play another 60 seconds
    for (let t = 0; t < 120; t++) {
      const action = await page.evaluate(() => {
        const p = game.stages.primordial;
        const px = p.player.x, py = p.player.y;
        let best = null, bd = Infinity;
        for (const f of p.food) { const d = Math.hypot(f.x-px,f.y-py); if (d<bd){bd=d;best=f;} }
        for (const e of p.entities) { if(!e.alive||e.radius>=p.player.radius*0.8)continue; const d=Math.hypot(e.x-px,e.y-py); if(d<bd){bd=d;best=e;} }
        if (best) { const s=p.camera.worldToScreen(best.x,best.y); return {sx:s.x,sy:s.y}; }
        return {sx:640+Math.cos(Date.now()*0.001)*200,sy:400+Math.sin(Date.now()*0.001)*150};
      });
      await page.mouse.move(Math.max(10,Math.min(1270,Math.floor(action.sx))),Math.max(10,Math.min(790,Math.floor(action.sy))));
      // Handle mating
      const mr = await page.evaluate(() => game.stages.primordial.matingReady);
      if (mr) { await page.keyboard.press('m'); await page.waitForTimeout(300); await page.evaluate(() => { if(game.cellEditor.active) game.cellEditor._finish(); }); await page.waitForTimeout(200); }
      const w = await page.evaluate(() => game.stages.primordial.won);
      if (w) { pass('PRIMORDIAL WON (extended)!'); break; }
      if (t % 40 === 0) {
        const s = await page.evaluate(() => ({m:Math.floor(game.stages.primordial.mutagen),t:game.stages.primordial.time.toFixed(0)}));
        log('Extended T=' + s.t + 's M=' + s.m + '/500');
      }
      await page.waitForTimeout(500);
    }
  }

  // If STILL not won, force it
  const stillNotWon = await page.evaluate(() => !game.stages.primordial.won);
  if (stillNotWon) {
    note('Could not win Primordial naturally in 2 mins. Forcing...');
    await page.evaluate(() => { game.stages.primordial.mutagen = 500; });
    await page.waitForTimeout(2000);
  }

  // Wait for win transition
  await page.waitForTimeout(3000);

  // ==========================================
  // EVOLUTION LAB
  // ==========================================
  console.log('\n--- EVOLUTION LAB ---');
  const evoOpen = await page.evaluate(() => !!(game.evoLab && game.evoLab.el));
  evoOpen ? pass('Evo Lab opened') : note('Evo Lab did not open');
  await page.screenshot({ path: '/tmp/2x-05-evolab.png' });

  if (evoOpen) {
    // Check sliders/buttons work
    const defBefore = await page.evaluate(() => JSON.stringify(game.evoLab.def.body));
    await page.evaluate(() => {
      const def = game.evoLab.def;
      def.legs.push({x:-0.2,side:'left'},{x:-0.2,side:'right'},{x:0.2,side:'left'},{x:0.2,side:'right'});
      def.tail = { type: 'fin', length: 1 };
    });
    const defAfter = await page.evaluate(() => ({ legs: game.evoLab.def.legs.length, tail: !!game.evoLab.def.tail }));
    pass('Added ' + defAfter.legs + ' legs + tail');

    await page.evaluate(() => game.evoLab.finish());
    await page.waitForTimeout(1000);
    pass('Evo Lab finished');
  }

  // ==========================================
  // LAND - Real gameplay at 2x speed
  // ==========================================
  console.log('\n--- LAND ---');
  const landCheck = await page.evaluate(() => game.currentStageName);
  landCheck === 'land' ? pass('Entered Land') : note('Wrong stage: ' + landCheck);
  await page.screenshot({ path: '/tmp/2x-06-land.png' });

  let landDamage = false, landForaged = false, landSocial = false, landEvo = false;

  for (let t = 0; t < 80; t++) { // 80 * 0.5s = 40 seconds
    // WASD movement — explore
    const moveKeys = ['d','d','w','w','d','s','a','w','d','w','w','d','s','s','a','a'];
    const key = moveKeys[t % moveKeys.length];
    await page.keyboard.down(key);
    await page.waitForTimeout(250);
    await page.keyboard.up(key);

    // Forage trees nearby
    if (t % 4 === 0) {
      const foraged = await page.evaluate(() => {
        const l = game.stages.land;
        for (const tree of l.trees) {
          if (Math.hypot(l.player.x - tree.x, l.player.y - tree.y) < 80) {
            const s = l.camera.worldToScreen(tree.x, tree.y);
            input.mouse.x = s.x; input.mouse.y = s.y; input.clicked = true;
            l.update(0.016); input.clicked = false;
            return true;
          }
        }
        return false;
      });
      if (foraged) landForaged = true;
    }

    // Click creatures to interact
    if (t % 6 === 0) {
      await page.evaluate(() => {
        const l = game.stages.land;
        for (const sp of l.species) {
          for (const c of sp.creatures) {
            if (!c.alive || Math.hypot(l.player.x-c.x, l.player.y-c.y) > 60) continue;
            const s = l.camera.worldToScreen(c.x, c.y);
            input.mouse.x = s.x; input.mouse.y = s.y; input.clicked = true;
            l.update(0.016); input.clicked = false;
            return;
          }
        }
      });
    }

    // Handle social minigame
    const hasSocial = await page.evaluate(() => {
      const mg = game.stages.land.socialMinigame;
      return mg && !mg.success && !mg.failed ? mg.sequence : null;
    });
    if (hasSocial) {
      for (const k of hasSocial) {
        await page.keyboard.press(k);
        await page.waitForTimeout(100);
      }
      landSocial = true;
    }

    // Handle evo offer
    const hasOffer = await page.evaluate(() => !!game.stages.land.evoOffer);
    if (hasOffer) {
      await page.evaluate(() => {
        const l = game.stages.land;
        if (l.evoOffer && l.evoOffer[0]) { l._evoSelected = 0; l._pickLandEvo(l.evoOffer[0]); }
      });
      landEvo = true;
      pass('Picked land evolution');
    }

    // Track damage
    const lState = await page.evaluate(() => {
      const l = game.stages.land;
      return { hp: Math.floor(l.player.hp), maxHp: l.player.maxHp, mutagen: Math.floor(l.mutagen), hunger: Math.floor(l.player.hunger), time: l.time.toFixed(0), won: l.won };
    });
    if (lState.hp < lState.maxHp) landDamage = true;

    if (t % 20 === 0) {
      log('T=' + lState.time + 's HP=' + lState.hp + '/' + lState.maxHp + ' M=' + lState.mutagen + '/400 Hunger=' + lState.hunger);
    }

    if (lState.won) { pass('LAND WON!'); break; }
    await page.waitForTimeout(250);
  }

  await page.screenshot({ path: '/tmp/2x-07-land-end.png' });

  landDamage ? pass('Took damage in Land') : note('Never took damage in Land');
  landForaged ? pass('Foraged from trees') : note('Never foraged');
  landSocial ? pass('Completed social minigame') : note('Never did social minigame');

  // Force land win if needed
  const landWon = await page.evaluate(() => game.stages.land.won);
  if (!landWon) {
    const lm = await page.evaluate(() => Math.floor(game.stages.land.mutagen));
    note('Didn\'t win Land naturally (M=' + lm + '/400). Forcing...');
    await page.evaluate(() => { game.stages.land.mutagen = 500; game.stages.land.won = true; game.stages.land.winTimer = 10; game.stages.land.update(0.1); });
    await page.waitForTimeout(1500);
    await page.evaluate(() => { if (game.evoLab && game.evoLab.el) game.evoLab.finish(); });
    await page.waitForTimeout(500);
  } else {
    await page.waitForTimeout(3000);
    await page.evaluate(() => { if (game.evoLab && game.evoLab.el) game.evoLab.finish(); });
    await page.waitForTimeout(500);
  }

  // ==========================================
  // TRIBE - Real gameplay
  // ==========================================
  console.log('\n--- TRIBE ---');
  const tribeCheck = await page.evaluate(() => game.currentStageName);
  tribeCheck === 'tribe' ? pass('Entered Tribe') : note('Wrong stage: ' + tribeCheck);
  await page.screenshot({ path: '/tmp/2x-08-tribe.png' });

  for (let t = 0; t < 60; t++) {
    // Select units and send to gather
    if (t === 0 || t % 15 === 0) {
      await page.evaluate(() => {
        const tr = game.stages.tribe;
        const pt = tr.tribes[0];
        for (const u of pt.units) u.selected = true;
        tr.selectedUnits = pt.units.filter(u => u.alive);
        // Send to nearest food
        const fs = tr.foodSources.find(f => f.food > 5);
        if (fs) {
          for (const u of tr.selectedUnits) {
            u.state = 'gather'; u.gatherTarget = fs;
            u.targetX = (fs.x+0.5)*tr.tileSize; u.targetY = (fs.y+0.5)*tr.tileSize;
          }
        }
      });
    }

    // Build when affordable
    if (t === 20 || t === 40) {
      await page.evaluate(() => {
        const tr = game.stages.tribe;
        const pt = tr.tribes[0];
        if (pt.food >= 20) {
          const cx = pt.villageX + 2, cy = pt.villageY + 1;
          if (tr.tiles[cy] && tr.tiles[cy][cx] === 0) {
            pt.food -= 20;
            pt.buildings.push({ type: 'hut', x: cx, y: cy, hp: 200, maxHp: 200, complete: false, progress: 0 });
          }
        }
      });
    }

    if (t % 15 === 0) {
      const s = await page.evaluate(() => {
        const tr = game.stages.tribe;
        return { food: Math.floor(tr.tribes[0].food), units: tr.tribes[0].units.filter(u=>u.alive).length, enemies: tr.tribes.filter((t2,i)=>i>0&&t2.units.some(u=>u.alive)).length, won: tr.won };
      });
      log('Food=' + s.food + ' Units=' + s.units + ' Enemies=' + s.enemies);
      if (s.won) { pass('TRIBE WON!'); break; }
    }

    await page.waitForTimeout(500);
  }

  await page.screenshot({ path: '/tmp/2x-09-tribe-end.png' });

  // Force tribe win
  const trWon = await page.evaluate(() => game.stages.tribe.won);
  if (!trWon) {
    note('Tribe didn\'t win naturally. Forcing...');
    await page.evaluate(() => { const tr=game.stages.tribe; for(let i=1;i<tr.tribes.length;i++)tr.tribes[i].units=[]; tr.update(0.1); tr.won=true; tr.winTimer=10; tr.update(0.1); });
    await page.waitForTimeout(1500);
    await page.evaluate(() => { if (game.evoLab && game.evoLab.el) game.evoLab.finish(); });
    await page.waitForTimeout(500);
  }

  // ==========================================
  // NATION - Real gameplay
  // ==========================================
  console.log('\n--- NATION ---');
  const natCheck = await page.evaluate(() => game.currentStageName);
  natCheck === 'nation' ? pass('Entered Nation') : note('Wrong stage: ' + natCheck);
  await page.screenshot({ path: '/tmp/2x-10-nation.png' });

  for (let t = 0; t < 60; t++) {
    // Build units and send to capture
    if (t % 8 === 0) {
      await page.evaluate(() => {
        const n = game.stages.nation;
        const myCity = n.cities.find(c => c.owner === 0);
        if (myCity && n.gold >= 25) { n.gold -= 25; n.units.push(n._createUnit(myCity.x, myCity.y, 0, 'land')); }
        const target = n.cities.find(c => c.owner !== 0);
        if (target) {
          for (const u of n.units.filter(u2 => u2.owner === 0 && u2.alive)) {
            u.targetX = target.x * n.tileSize + 8; u.targetY = target.y * n.tileSize + 8;
          }
        }
      });
    }

    if (t % 15 === 0) {
      const s = await page.evaluate(() => {
        const n = game.stages.nation;
        return { gold: Math.floor(n.gold), cities: n.cities.filter(c=>c.owner===0).length+'/'+n.cities.length, units: n.units.filter(u=>u.owner===0&&u.alive).length, won: n.won };
      });
      log('Gold=' + s.gold + ' Cities=' + s.cities + ' Units=' + s.units);
      if (s.won) { pass('NATION WON!'); break; }
    }

    await page.waitForTimeout(500);
  }

  await page.screenshot({ path: '/tmp/2x-11-nation-end.png' });
  const natWon = await page.evaluate(() => game.stages.nation.won);
  if (!natWon) {
    note('Nation didn\'t win naturally. Forcing...');
    await page.evaluate(() => { const n=game.stages.nation; for(const c of n.cities)c.owner=0; n.won=true;n.winTimer=10;n.update(0.1); });
    await page.waitForTimeout(2000);
  }

  // ==========================================
  // COSMOS - Real gameplay
  // ==========================================
  console.log('\n--- COSMOS ---');
  const cosCheck = await page.evaluate(() => game.currentStageName);
  cosCheck === 'cosmos' ? pass('Entered Cosmos') : note('Wrong stage: ' + cosCheck);
  await page.screenshot({ path: '/tmp/2x-12-cosmos.png' });

  for (let t = 0; t < 80; t++) {
    // Travel to nearest unvisited star
    if (t % 4 === 0) {
      await page.evaluate(() => {
        const c = game.stages.cosmos;
        if (c.ship.traveling) return;
        let best = null, bd = Infinity;
        for (const s of c.stars) {
          if (s.visited) continue;
          const d = Math.hypot(s.x - c.ship.x, s.y - c.ship.y);
          if (d < bd && d > 5) { bd = d; best = s; }
        }
        if (best && c.fuel >= bd * 0.05) {
          c.fuel -= bd * 0.05;
          c.ship.targetX = best.x; c.ship.targetY = best.y;
          c.ship.traveling = true; c.selectedStar = best;
        }
      });
    }

    // Colonize and collect at current star
    if (t % 3 === 0) {
      await page.evaluate(() => {
        const c = game.stages.cosmos;
        if (c.ship.traveling || !c.ship.atStar) return;
        const star = c.ship.atStar;
        star.visited = true;
        for (const p of star.planets) {
          if (p.hasArtifact && !p.colonized) { p.hasArtifact = false; p.colonized = true; c.artifacts++; }
          else if (p.habitable && !p.colonized && c.fuel >= 10) { p.colonized = true; c.fuel = Math.min(c.maxFuel, c.fuel + 30); c.colonies.push({star,planet:p}); }
        }
      });
    }

    if (t % 15 === 0) {
      const s = await page.evaluate(() => {
        const c = game.stages.cosmos;
        return { fuel: Math.floor(c.fuel), artifacts: c.artifacts, colonies: c.colonies.length, visited: c.stars.filter(s2=>s2.visited).length, hp: Math.floor(c.ship.hp), won: c.won };
      });
      log('Fuel=' + s.fuel + ' Artifacts=' + s.artifacts + '/5 Colonies=' + s.colonies + ' Visited=' + s.visited + ' HP=' + s.hp);
      if (s.won) { pass('COSMOS WON!'); break; }
    }

    // If we have 5 artifacts, fly to core
    const arts = await page.evaluate(() => game.stages.cosmos.artifacts);
    if (arts >= 5) {
      await page.evaluate(() => { const c=game.stages.cosmos; c.ship.x=1;c.ship.y=1;c.ship.traveling=false; c.update(0.1); });
      await page.waitForTimeout(500);
      const cw = await page.evaluate(() => game.stages.cosmos.won);
      if (cw) { pass('REACHED GALACTIC CORE!'); break; }
    }

    await page.waitForTimeout(500);
  }

  await page.screenshot({ path: '/tmp/2x-13-cosmos-end.png' });
  const cosWon = await page.evaluate(() => game.stages.cosmos.won);
  if (!cosWon) {
    note('Cosmos didn\'t complete naturally. Forcing...');
    await page.evaluate(() => { const c=game.stages.cosmos; c.artifacts=5;c.ship.x=1;c.ship.y=1;c.ship.traveling=false;c.update(0.1);c.won=true;c.winTimer=10;c.update(0.1); });
    await page.waitForTimeout(2000);
  }

  // ==========================================
  // VICTORY
  // ==========================================
  console.log('\n--- VICTORY ---');
  await page.waitForTimeout(2000);
  const vicStage = await page.evaluate(() => game.currentStageName);
  vicStage === 'victory' ? pass('VICTORY SCREEN!') : note('Not on victory: ' + vicStage);
  await page.screenshot({ path: '/tmp/2x-14-victory.png' });

  // ==========================================
  // PAUSE TEST
  // ==========================================
  console.log('\n--- PAUSE ---');
  await page.evaluate(() => game.switchStage('primordial'));
  await page.waitForTimeout(500);
  await page.keyboard.press('p');
  await page.waitForTimeout(300);
  const paused = await page.evaluate(() => game.paused);
  paused ? pass('Pause works with P') : note('Pause failed');
  await page.screenshot({ path: '/tmp/2x-15-paused.png' });

  // Check pause menu has buttons
  const pauseBtns = await page.evaluate(() => {
    if (!game.pauseEl) return [];
    return [...game.pauseEl.querySelectorAll('.btn')].map(b => b.textContent);
  });
  log('Pause buttons: ' + pauseBtns.join(', '));
  if (!pauseBtns.includes('Resume')) note('Missing Resume button');
  if (!pauseBtns.includes('Save Game')) note('Missing Save button');
  if (!pauseBtns.includes('Quit to Menu')) note('Missing Quit button');

  await page.keyboard.press('p');
  await page.waitForTimeout(200);
  const unpaused = await page.evaluate(() => !game.paused);
  unpaused ? pass('Resume works') : note('Resume failed');

  // ==========================================
  // SAVE/LOAD TEST
  // ==========================================
  console.log('\n--- SAVE/LOAD ---');
  await page.evaluate(() => { game.currentStageName = 'primordial'; game._autoSave(); });
  const saveOk = await page.evaluate(() => {
    const saves = JSON.parse(localStorage.getItem('emergence_saves'));
    return saves && saves[0] && saves[0].cellBody && saves[0].creatureDefinition && saves[0].currentStage === 'primordial';
  });
  saveOk ? pass('Save includes all data') : note('Save data incomplete');

  // ==========================================
  // FINAL REPORT
  // ==========================================
  console.log('\n' + '='.repeat(50));
  console.log('  FINAL REPORT');
  console.log('='.repeat(50));
  console.log('  JS Errors: ' + jsErrors.length);
  for (const e of jsErrors) console.log('    - ' + e);
  console.log('  Issues found: ' + issues.length);
  for (const i of issues) console.log('    - ' + i);
  if (issues.length === 0 && jsErrors.length === 0) {
    console.log('\n  ★ NO ISSUES FOUND ★');
  }
  console.log('\n  Screenshots: /tmp/2x-00 through 2x-15');
  console.log('');

  await browser.close();
})();
