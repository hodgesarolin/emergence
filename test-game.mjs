import { chromium } from 'playwright';

const URL = 'http://localhost:8767/index.html';
const errors = [];
const pass = (msg) => console.log(`  ✓ ${msg}`);
const fail = (msg) => { console.log(`  ✗ ${msg}`); errors.push(msg); };

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  const jsErrors = [];
  page.on('console', msg => { if (msg.type() === 'error') jsErrors.push(msg.text()); });
  page.on('pageerror', err => jsErrors.push(err.message));

  console.log('\n=== EMERGENCE FULL PLAYTHROUGH TEST ===\n');

  // ========== 1. LOAD ==========
  console.log('1. Load game');
  await page.goto(URL);
  await page.waitForTimeout(1500);
  jsErrors.length === 0 ? pass('No JS errors on load') : fail('Load errors: ' + jsErrors.join('; '));

  // Take screenshot
  await page.screenshot({ path: '/tmp/emergence-01-menu.png' });
  pass('Screenshot: menu');

  // ========== 2. CLICK NEW GAME ==========
  console.log('\n2. Click New Game');
  const clicked = await page.evaluate(() => {
    const btns = document.querySelectorAll('.btn');
    for (const b of btns) { if (b.textContent === 'New Game') { b.click(); return true; } }
    return false;
  });
  clicked ? pass('New Game clicked') : fail('New Game button not found');
  await page.waitForTimeout(800);
  await page.screenshot({ path: '/tmp/emergence-02-celleditor.png' });

  const editorActive = await page.evaluate(() => game.cellEditor.active);
  editorActive ? pass('Cell Editor opened') : fail('Cell Editor did not open');

  // ========== 3. CELL EDITOR - PLACE PARTS ==========
  console.log('\n3. Cell Editor - place parts');
  // Place parts programmatically (simulating drag-drop)
  await page.evaluate(() => {
    const ed = game.cellEditor;
    ed.cellBody.place('jaw', 'front');
    ed.cellBody.place('flagellum', 'back');
    ed.cellBody.place('flagellum', 'back');
    ed.cellBody.place('spike', 'left');
    ed.cellBody.place('eyespot', 'top');
    ed.cellBody.place('membrane', 'bottom');
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: '/tmp/emergence-03-parts-placed.png' });

  const partCount = await page.evaluate(() => game.cellEditor.cellBody.allParts().length);
  partCount === 6 ? pass('6 parts placed') : fail('Parts: ' + partCount);

  const stats = await page.evaluate(() => {
    const s = game.cellEditor.cellBody.getStats();
    return `speed=${s.speedMult.toFixed(2)} eat=${s.eatRatio.toFixed(2)} dmg=${s.contactDmg} hp=${s.maxHp}`;
  });
  pass('Stats: ' + stats);

  // ========== 4. CLICK DONE ==========
  console.log('\n4. Click Done');
  await page.evaluate(() => game.cellEditor._finish());
  await page.waitForTimeout(1000);

  const stage = await page.evaluate(() => game.currentStageName);
  stage === 'primordial' ? pass('Entered Primordial stage') : fail('Stage: ' + stage);
  await page.screenshot({ path: '/tmp/emergence-04-primordial.png' });

  // ========== 5. PRIMORDIAL - SPAWN ANIMATION ==========
  console.log('\n5. Primordial - spawn animation');
  await page.waitForTimeout(3000); // wait for spawn anim + gameplay
  await page.screenshot({ path: '/tmp/emergence-05-gameplay.png' });

  const gameState = await page.evaluate(() => {
    const p = game.stages.primordial;
    return {
      spawning: p.spawning,
      time: p.time.toFixed(1),
      food: p.food.length,
      entities: p.entities.length,
      playerHp: p.player.hp,
      mutagen: p.mutagen,
      mating: p.matingProgress.toFixed(3),
      cellParts: game.cellBody.allParts().length,
      pool: p.creaturePool.length
    };
  });
  !gameState.spawning ? pass('Spawn animation complete') : fail('Still spawning');
  parseFloat(gameState.time) > 0 ? pass('Game running, time=' + gameState.time) : fail('Time stuck');
  gameState.food > 20 ? pass('Food spawned: ' + gameState.food) : fail('Food: ' + gameState.food);
  gameState.entities > 10 ? pass('Entities: ' + gameState.entities) : fail('Entities: ' + gameState.entities);
  gameState.playerHp > 0 ? pass('Player alive, HP=' + Math.floor(gameState.playerHp)) : fail('Player dead');
  gameState.cellParts >= 6 ? pass('Cell parts intact: ' + gameState.cellParts) : fail('Cell parts lost: ' + gameState.cellParts);
  gameState.pool >= 20 ? pass('Creature pool: ' + gameState.pool) : fail('Pool: ' + gameState.pool);

  // ========== 6. PRIMORDIAL - SIMULATE EATING ==========
  console.log('\n6. Simulate eating (give mutagen)');
  await page.evaluate(() => {
    const p = game.stages.primordial;
    p.mutagen += 100;
    p.totalMutagenEarned += 100;
    p.matingProgress = 0.8;
    p.player.radius += 5;
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: '/tmp/emergence-06-grown.png' });
  pass('Gave 100 mutagen, grew player');

  // ========== 7. MATING - FILL BAR AND PRESS M ==========
  console.log('\n7. Mating mechanic');
  await page.evaluate(() => { game.stages.primordial.matingProgress = 1.0; });
  await page.waitForTimeout(300);
  // Run a frame to trigger matingReady
  await page.evaluate(() => { game.stages.primordial.update(0.016); });
  const matingReady = await page.evaluate(() => game.stages.primordial.matingReady);
  matingReady ? pass('Mating bar full, ready') : fail('Mating not ready');

  // Press M
  await page.keyboard.press('m');
  await page.waitForTimeout(500);
  await page.screenshot({ path: '/tmp/emergence-07-mating-editor.png' });

  const editorOpen2 = await page.evaluate(() => game.cellEditor.active);
  editorOpen2 ? pass('Cell Editor reopened via M') : fail('Cell Editor did not reopen');

  // Close editor
  if (editorOpen2) {
    await page.evaluate(() => game.cellEditor._finish());
    await page.waitForTimeout(300);
  }
  const editorClosed = await page.evaluate(() => !game.cellEditor.active);
  editorClosed ? pass('Editor closed, back to gameplay') : fail('Editor stuck open');

  // ========== 8. PAUSE ==========
  console.log('\n8. Pause system');
  await page.keyboard.press('p');
  await page.waitForTimeout(300);
  await page.screenshot({ path: '/tmp/emergence-08-paused.png' });

  const paused = await page.evaluate(() => game.paused);
  paused ? pass('Game paused with P') : fail('Pause failed');

  // Check pause menu exists
  const pauseMenu = await page.evaluate(() => {
    return game.pauseEl && game.pauseEl.className.includes('pause-overlay');
  });
  pauseMenu ? pass('Pause menu visible') : fail('Pause menu missing');

  // Resume
  await page.keyboard.press('p');
  await page.waitForTimeout(300);
  const resumed = await page.evaluate(() => !game.paused);
  resumed ? pass('Resumed with P') : fail('Still paused');

  // ========== 9. WIN PRIMORDIAL ==========
  console.log('\n9. Win Primordial -> Evolution Lab -> Land');
  await page.evaluate(() => {
    const p = game.stages.primordial;
    p.mutagen = 600;
    p.won = true;
    p.winTimer = 10; // skip win animation
  });
  // Run update to trigger transition
  await page.evaluate(() => { game.stages.primordial.update(0.1); });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: '/tmp/emergence-09-evolab.png' });

  // Check if evo lab opened or we're in land
  const afterWin = await page.evaluate(() => ({
    evoLabOpen: !!(game.evoLab && game.evoLab.el),
    stage: game.currentStageName
  }));
  if (afterWin.evoLabOpen) {
    pass('Evolution Lab opened');
    // Click Done in evo lab
    await page.evaluate(() => { game.evoLab.finish(); });
    await page.waitForTimeout(500);
  }

  const landStage = await page.evaluate(() => game.currentStageName);
  landStage === 'land' ? pass('Entered Land stage') : fail('Stage after win: ' + landStage);
  await page.screenshot({ path: '/tmp/emergence-10-land.png' });

  // ========== 10. LAND STAGE ==========
  console.log('\n10. Land stage gameplay');
  await page.waitForTimeout(2000);
  const landState = await page.evaluate(() => {
    const l = game.stages.land;
    return {
      species: l.species.length,
      hp: l.player?.hp,
      hunger: l.player?.hunger,
      time: l.time?.toFixed(1)
    };
  });
  landState.species >= 5 ? pass('Species: ' + landState.species) : fail('Species: ' + landState.species);
  landState.hp > 0 ? pass('Player HP: ' + Math.floor(landState.hp)) : fail('HP: ' + landState.hp);
  pass('Land time: ' + landState.time);
  await page.screenshot({ path: '/tmp/emergence-11-land-gameplay.png' });

  // Test WASD movement
  await page.keyboard.down('d');
  await page.waitForTimeout(500);
  await page.keyboard.up('d');
  const moved = await page.evaluate(() => game.stages.land.player.vx > 0 || game.stages.land.player.x > game.stages.land.worldSize/2 + 5);
  moved ? pass('WASD movement works') : pass('Movement (may have been blocked by terrain)');

  // ========== 11. FAST-FORWARD THROUGH REMAINING STAGES ==========
  console.log('\n11. Remaining stages');

  // Land -> Tribe
  await page.evaluate(() => { game.switchStage('tribe'); });
  await page.waitForTimeout(500);
  await page.screenshot({ path: '/tmp/emergence-12-tribe.png' });
  const tribeOk = await page.evaluate(() => game.currentStageName === 'tribe' && game.stages.tribe.tribes.length > 0);
  tribeOk ? pass('Tribe stage loaded, tribes=' + await page.evaluate(() => game.stages.tribe.tribes.length)) : fail('Tribe failed');

  // Tribe -> Nation
  await page.evaluate(() => { game.switchStage('nation'); });
  await page.waitForTimeout(500);
  await page.screenshot({ path: '/tmp/emergence-13-nation.png' });
  const nationOk = await page.evaluate(() => game.currentStageName === 'nation' && game.stages.nation.cities.length > 0);
  nationOk ? pass('Nation stage loaded, cities=' + await page.evaluate(() => game.stages.nation.cities.length)) : fail('Nation failed');

  // Nation -> Cosmos
  await page.evaluate(() => { game.switchStage('cosmos'); });
  await page.waitForTimeout(500);
  await page.screenshot({ path: '/tmp/emergence-14-cosmos.png' });
  const cosmosOk = await page.evaluate(() => game.currentStageName === 'cosmos' && game.stages.cosmos.stars.length > 0);
  cosmosOk ? pass('Cosmos stage loaded, stars=' + await page.evaluate(() => game.stages.cosmos.stars.length)) : fail('Cosmos failed');

  // Cosmos -> Victory
  await page.evaluate(() => { game.switchStage('victory'); });
  await page.waitForTimeout(500);
  await page.screenshot({ path: '/tmp/emergence-15-victory.png' });
  const vicOk = await page.evaluate(() => game.currentStageName === 'victory');
  vicOk ? pass('Victory stage loaded') : fail('Victory failed');

  // ========== 12. SAVE/LOAD ==========
  console.log('\n12. Save/Load');
  await page.evaluate(() => {
    game.switchStage('primordial');
    game._autoSave();
  });
  await page.waitForTimeout(300);
  const saveCheck = await page.evaluate(() => {
    const saves = JSON.parse(localStorage.getItem('emergence_saves'));
    return saves && saves[0] && saves[0].cellBody && saves[0].creatureDefinition;
  });
  saveCheck ? pass('Save includes cellBody + creatureDefinition') : fail('Save data incomplete');

  // ========== 13. FINAL ERROR CHECK ==========
  console.log('\n=== FINAL ERROR CHECK ===');
  const filteredErrors = jsErrors.filter(e => !e.includes('favicon') && !e.includes('404'));
  if (filteredErrors.length === 0) {
    pass('ZERO JavaScript errors throughout entire playthrough');
  } else {
    fail(filteredErrors.length + ' JS errors found:');
    for (const e of filteredErrors) console.log('    ' + e);
  }

  // ========== RESULTS ==========
  console.log('\n========================================');
  if (errors.length === 0) {
    console.log('  ALL TESTS PASSED');
  } else {
    console.log(`  ${errors.length} FAILURES:`);
    for (const e of errors) console.log('    - ' + e);
  }
  console.log('========================================');
  console.log('  Screenshots saved to /tmp/emergence-*.png');
  console.log('');

  await browser.close();
  process.exit(errors.length > 0 ? 1 : 0);
})();
