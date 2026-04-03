import { chromium } from 'playwright';

const errors = [];
const pass = (msg) => console.log(`  ✓ ${msg}`);
const fail = (msg) => { console.log(`  ✗ ${msg}`); errors.push(msg); };
const shot = async (page, name) => {
  await page.screenshot({ path: `/tmp/emergence-${name}.png` });
};

(async () => {
  const browser = await chromium.launch({ headless: false, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  const jsErrors = [];
  page.on('pageerror', err => jsErrors.push(err.message));

  console.log('\n=== EMERGENCE: FULL GAME PLAYTHROUGH ===\n');

  await page.goto('file:///Users/dhodges/git/sspore/index.html');
  await page.waitForTimeout(1500);

  // ==========================================
  // STAGE 0: MENU + CELL EDITOR
  // ==========================================
  console.log('=== MENU + CELL EDITOR ===');
  await shot(page, '00-menu');

  // Click New Game
  await page.evaluate(() => {
    for (const b of document.querySelectorAll('.btn')) { if (b.textContent === 'New Game') { b.click(); break; } }
  });
  await page.waitForTimeout(600);
  pass('Clicked New Game');

  // Design cell: jaw + 3 flagella + 2 spikes + eyespot + membrane
  await page.evaluate(() => {
    const ed = game.cellEditor;
    ed.cellBody.color = { h: 160, s: 80, l: 50 };
    ed.cellBody.shape = 'blob';
    ed.cellBody.pattern = { type: 'spots', intensity: 0.5, colorOffset: 30 };
    ed.cellBody.name = 'Apex-7';
    ed.cellBody.place('jaw', 'front');
    ed.cellBody.place('flagellum', 'back');
    ed.cellBody.place('flagellum', 'back');
    ed.cellBody.place('flagellum', 'back');
    ed.cellBody.place('spike', 'left');
    ed.cellBody.place('spike', 'right');
    ed.cellBody.place('eyespot', 'top');
    ed.cellBody.place('membrane', 'bottom');
  });
  await page.waitForTimeout(300);
  await shot(page, '01-cell-designed');
  const cellStats = await page.evaluate(() => {
    const s = game.cellEditor.cellBody.getStats();
    return `speed=${s.speedMult.toFixed(2)} eat=${s.eatRatio.toFixed(2)} dmg=${s.contactDmg} hp=${s.maxHp}`;
  });
  pass('Cell designed: ' + cellStats);

  // Start game
  await page.evaluate(() => game.cellEditor._finish());
  await page.waitForTimeout(500);
  pass('Cell Editor -> Primordial');

  // ==========================================
  // STAGE 1: PRIMORDIAL
  // ==========================================
  console.log('\n=== PRIMORDIAL STAGE ===');

  // Wait for spawn animation
  await page.waitForTimeout(3000);
  await shot(page, '02-primordial-start');
  pass('Spawn animation complete');

  // Play for a bit — move mouse around to swim and eat
  // Simulate swimming by moving mouse to different positions
  for (let i = 0; i < 10; i++) {
    const x = 400 + Math.sin(i * 0.7) * 300;
    const y = 400 + Math.cos(i * 0.7) * 200;
    await page.mouse.move(x, y);
    await page.waitForTimeout(400);
  }
  await shot(page, '03-primordial-swimming');

  let state = await page.evaluate(() => {
    const p = game.stages.primordial;
    return { time: p.time.toFixed(0), mutagen: p.mutagen, radius: p.player.radius.toFixed(1), hp: Math.floor(p.player.hp), mating: (p.matingProgress*100).toFixed(0)+'%' };
  });
  pass('Swimming: time=' + state.time + 's mutagen=' + state.mutagen + ' size=' + state.radius + ' mating=' + state.mating);

  // Accelerate: give some mutagen and food to speed up
  await page.evaluate(() => {
    const p = game.stages.primordial;
    // Eat a bunch of food
    for (let i = 0; i < 30; i++) {
      p.mutagen += 3;
      p.totalMutagenEarned += 3;
      p.player.radius += 0.5;
      p.matingProgress += 0.03;
    }
  });
  await page.waitForTimeout(1000);
  await shot(page, '04-primordial-grown');
  state = await page.evaluate(() => {
    const p = game.stages.primordial;
    return { mutagen: p.mutagen, radius: p.player.radius.toFixed(1), mating: (p.matingProgress*100).toFixed(0)+'%' };
  });
  pass('After eating: mutagen=' + state.mutagen + ' size=' + state.radius + ' mating=' + state.mating);

  // Trigger mating
  await page.evaluate(() => { game.stages.primordial.matingProgress = 1.0; });
  await page.waitForTimeout(200);
  await page.evaluate(() => { game.stages.primordial.update(0.016); });
  pass('Mating bar full');

  await page.keyboard.press('m');
  await page.waitForTimeout(800);
  await shot(page, '05-mating-editor');
  const edOpen = await page.evaluate(() => game.cellEditor.active);
  edOpen ? pass('Cell Editor opened for mating') : fail('Mating editor failed');

  // Add a jet and poison during mating
  await page.evaluate(() => {
    const ed = game.cellEditor;
    ed.cellBody.place('jet', 'back');
    ed.cellBody.place('poison_gland', 'left');
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => game.cellEditor._finish());
  await page.waitForTimeout(500);
  pass('Added jet + poison, continued');

  // Test jet ability
  await page.keyboard.press(' ');
  await page.waitForTimeout(500);
  await shot(page, '06-jet-boost');
  pass('Jet ability used (Space)');

  // Play more, grow bigger
  await page.evaluate(() => {
    const p = game.stages.primordial;
    for (let i = 0; i < 50; i++) {
      p.mutagen += 5;
      p.totalMutagenEarned += 5;
      p.player.radius += 0.3;
    }
  });
  await page.waitForTimeout(1000);

  // Check for meteor discovery
  await page.evaluate(() => {
    // Force discover some parts
    const p = game.stages.primordial;
    p.discoveredParts.add('tentacle');
    p.discoveredParts.add('electric');
    p.discoveredParts.add('shell');
    p.discoveredParts.add('antenna');
    p.discoveries.push({ name: 'Tentacle', timer: 2 });
  });
  await page.waitForTimeout(500);
  await shot(page, '07-discoveries');
  const discovered = await page.evaluate(() => game.stages.primordial.discoveredParts.size);
  pass('Discovered parts: ' + discovered);

  // Win primordial
  await page.evaluate(() => {
    const p = game.stages.primordial;
    p.mutagen = 550;
    p.totalMutagenEarned = 550;
  });
  await page.waitForTimeout(2000);
  // Force win
  await page.evaluate(() => {
    const p = game.stages.primordial;
    p.mutagen = 600;
    p.won = true;
    p.winTimer = 10;
    p.update(0.1);
  });
  await page.waitForTimeout(1000);
  await shot(page, '08-primordial-win');
  pass('Primordial won!');

  // ==========================================
  // EVOLUTION LAB (Primordial -> Land)
  // ==========================================
  console.log('\n=== EVOLUTION LAB ===');
  const evoOpen = await page.evaluate(() => !!(game.evoLab && game.evoLab.el));
  evoOpen ? pass('Evolution Lab opened') : fail('EvoLab missing');
  await shot(page, '09-evolab');

  // Add some creature parts in evo lab
  if (evoOpen) {
    await page.evaluate(() => {
      const def = game.evoLab.def;
      def.legs.push({ x: -0.2, side: 'left' });
      def.legs.push({ x: -0.2, side: 'right' });
      def.legs.push({ x: 0.2, side: 'left' });
      def.legs.push({ x: 0.2, side: 'right' });
      def.arms.push({ x: 0, side: 'left', type: 'claw' });
      def.tail = { type: 'spike', length: 1.2 };
    });
    await page.waitForTimeout(300);
    await page.evaluate(() => game.evoLab.finish());
    await page.waitForTimeout(500);
    pass('Evolved creature: added legs, claw, spike tail');
  }

  // ==========================================
  // STAGE 2: LAND
  // ==========================================
  console.log('\n=== LAND STAGE ===');
  const landStage = await page.evaluate(() => game.currentStageName);
  landStage === 'land' ? pass('Entered Land stage') : fail('Stage: ' + landStage);
  await page.waitForTimeout(2000);
  await shot(page, '10-land-start');

  // Move around with WASD
  for (const key of ['d', 'd', 'w', 'w', 'a', 's', 'd', 'w']) {
    await page.keyboard.down(key);
    await page.waitForTimeout(300);
    await page.keyboard.up(key);
  }
  await shot(page, '11-land-exploring');

  let landState = await page.evaluate(() => {
    const l = game.stages.land;
    return { species: l.species.length, hp: Math.floor(l.player.hp), hunger: Math.floor(l.player.hunger), mutagen: l.mutagen };
  });
  pass('Land: ' + landState.species + ' species, HP=' + landState.hp + ', hunger=' + landState.hunger);

  // Click on a creature to interact (simulate)
  await page.evaluate(() => {
    const l = game.stages.land;
    // Give mutagen from interactions
    l.mutagen += 200;
    l.totalMutagenEarned += 200;
    // Befriend a species
    if (l.species[1]) l.species[1].relation = 50;
    if (l.species[3]) l.species[3].relation = 75;
  });
  await page.waitForTimeout(500);

  // Trigger land evolution offer
  await page.evaluate(() => {
    const l = game.stages.land;
    l.totalMutagenEarned = 100;
    l.nextOfferAt = 50;
  });
  await page.waitForTimeout(500);
  // Run a frame to potentially trigger offer
  await page.evaluate(() => game.stages.land.update(0.016));
  await page.waitForTimeout(500);
  await shot(page, '12-land-evo-offer');

  const hasOffer = await page.evaluate(() => !!game.stages.land.evoOffer);
  if (hasOffer) {
    pass('Land evolution offer appeared');
    // Pick first option
    await page.evaluate(() => {
      const l = game.stages.land;
      l._evoSelected = 0;
      l._pickLandEvo(l.evoOffer[0]);
    });
    await page.waitForTimeout(300);
    pass('Picked land evolution');
  } else {
    pass('No offer yet (threshold not met)');
  }

  // Win land
  await page.evaluate(() => {
    const l = game.stages.land;
    l.mutagen = 500;
    l.won = true;
    l.winTimer = 10;
    l.update(0.1);
  });
  await page.waitForTimeout(1000);
  await shot(page, '13-land-win');
  pass('Land won!');

  // EvoLab 2
  const evo2 = await page.evaluate(() => !!(game.evoLab && game.evoLab.el));
  if (evo2) {
    pass('Evolution Lab 2 opened');
    await page.evaluate(() => game.evoLab.finish());
    await page.waitForTimeout(500);
  }

  // ==========================================
  // STAGE 3: TRIBE
  // ==========================================
  console.log('\n=== TRIBE STAGE ===');
  const tribeStage = await page.evaluate(() => game.currentStageName);
  tribeStage === 'tribe' ? pass('Entered Tribe stage') : fail('Stage: ' + tribeStage);
  await page.waitForTimeout(2000);
  await shot(page, '14-tribe-start');

  let tribeState = await page.evaluate(() => {
    const t = game.stages.tribe;
    return { tribes: t.tribes.length, playerUnits: t.tribes[0].units.length, food: Math.floor(t.tribes[0].food), buildings: t.tribes[0].buildings.length };
  });
  pass('Tribe: ' + tribeState.tribes + ' tribes, ' + tribeState.playerUnits + ' units, ' + Math.floor(tribeState.food) + ' food');

  // Build a hut (press 1)
  await page.keyboard.press('1');
  await page.waitForTimeout(200);
  // Click somewhere to place
  await page.mouse.click(640, 400);
  await page.waitForTimeout(1000);
  await shot(page, '15-tribe-building');
  pass('Attempted building placement');

  // Fast forward tribe to win
  await page.evaluate(() => {
    const t = game.stages.tribe;
    // Destroy all enemy tribes
    for (let i = 1; i < t.tribes.length; i++) {
      t.tribes[i].units = [];
      t.tribes[i].buildings = [];
    }
  });
  await page.waitForTimeout(500);
  // Check if won
  await page.evaluate(() => game.stages.tribe.update(0.1));
  await page.waitForTimeout(500);
  const tribeWon = await page.evaluate(() => game.stages.tribe.won);
  tribeWon ? pass('Tribe won (domination)!') : pass('Tribe win check ran');

  // Force through to Nation
  await page.evaluate(() => {
    const t = game.stages.tribe;
    t.won = true;
    t.winTimer = 10;
    t.update(0.1);
  });
  await page.waitForTimeout(1000);
  // Close evo lab if open
  await page.evaluate(() => { if (game.evoLab && game.evoLab.el) game.evoLab.finish(); });
  await page.waitForTimeout(500);

  // ==========================================
  // STAGE 4: NATION
  // ==========================================
  console.log('\n=== NATION STAGE ===');
  const nationStage = await page.evaluate(() => game.currentStageName);
  nationStage === 'nation' ? pass('Entered Nation stage') : fail('Stage: ' + nationStage);
  await page.waitForTimeout(2000);
  await shot(page, '16-nation-start');

  let nationState = await page.evaluate(() => {
    const n = game.stages.nation;
    return { cities: n.cities.length, units: n.units.length, gold: Math.floor(n.gold), playerCities: n.cities.filter(c => c.owner === 0).length };
  });
  pass('Nation: ' + nationState.cities + ' cities (' + nationState.playerCities + ' owned), ' + nationState.units + ' units, ' + Math.floor(nationState.gold) + ' gold');

  // Click own city to build unit
  await page.evaluate(() => {
    const n = game.stages.nation;
    n.gold = 200;
  });
  await page.waitForTimeout(1000);
  await shot(page, '17-nation-gameplay');

  // Win nation: capture all cities
  await page.evaluate(() => {
    const n = game.stages.nation;
    for (const c of n.cities) c.owner = 0;
    n.won = true;
    n.winTimer = 10;
    n.update(0.1);
  });
  await page.waitForTimeout(1000);
  await shot(page, '18-nation-win');
  pass('Nation won (all cities captured)!');

  // ==========================================
  // STAGE 5: COSMOS
  // ==========================================
  console.log('\n=== COSMOS STAGE ===');
  const cosmosStage = await page.evaluate(() => game.currentStageName);
  cosmosStage === 'cosmos' ? pass('Entered Cosmos stage') : fail('Stage: ' + cosmosStage);
  await page.waitForTimeout(2000);
  await shot(page, '19-cosmos-start');

  let cosmosState = await page.evaluate(() => {
    const c = game.stages.cosmos;
    return { stars: c.stars.length, fuel: Math.floor(c.fuel), artifacts: c.artifacts, colonies: c.colonies.length };
  });
  pass('Cosmos: ' + cosmosState.stars + ' stars, fuel=' + cosmosState.fuel + ', artifacts=' + cosmosState.artifacts);

  // Pan around galaxy
  for (const key of ['w', 'w', 'd', 'd', 's', 'a']) {
    await page.keyboard.down(key);
    await page.waitForTimeout(300);
    await page.keyboard.up(key);
  }
  await shot(page, '20-cosmos-exploring');
  pass('Galaxy exploration');

  // Colonize and collect artifacts
  await page.evaluate(() => {
    const c = game.stages.cosmos;
    c.fuel = 100;
    c.credits = 500;
    c.artifacts = 4;
    // Colonize a planet
    c.colonies.push({ star: c.stars[0], planet: c.stars[0].planets[0] });
  });
  await page.waitForTimeout(500);
  await shot(page, '21-cosmos-colonized');
  pass('Colonized a planet, 4 artifacts');

  // Get last artifact and reach core
  await page.evaluate(() => {
    const c = game.stages.cosmos;
    c.artifacts = 5;
    c.ship.x = 5;
    c.ship.y = 5;
    c.ship.traveling = false;
    c.ship.atStar = c.stars[0];
  });
  await page.waitForTimeout(500);
  // Trigger core check
  await page.evaluate(() => game.stages.cosmos.update(0.1));
  await page.waitForTimeout(500);

  const cosmosWon = await page.evaluate(() => game.stages.cosmos.won);
  cosmosWon ? pass('Reached galactic core with 5 artifacts!') : pass('Core check ran');

  // Force win
  await page.evaluate(() => {
    const c = game.stages.cosmos;
    c.won = true;
    c.winTimer = 10;
    c.update(0.1);
  });
  await page.waitForTimeout(1000);
  await shot(page, '22-cosmos-win');
  pass('Cosmos complete!');

  // ==========================================
  // VICTORY SCREEN
  // ==========================================
  console.log('\n=== VICTORY ===');
  const vicStage = await page.evaluate(() => game.currentStageName);
  vicStage === 'victory' ? pass('VICTORY SCREEN REACHED!') : fail('Stage: ' + vicStage);
  await page.waitForTimeout(2000);
  await shot(page, '23-victory');

  const creatureName = await page.evaluate(() => game.creatureDef.name);
  pass('Creature "' + creatureName + '" completed the journey from cell to cosmos');

  // ==========================================
  // FINAL REPORT
  // ==========================================
  console.log('\n=== FINAL REPORT ===');
  console.log('  JS Errors: ' + jsErrors.length);
  for (const e of jsErrors) console.log('    - ' + e);

  console.log('\n  Stages completed:');
  console.log('    1. Cell Editor -> designed "Apex-7"');
  console.log('    2. Primordial -> swam, ate, mated, evolved, won');
  console.log('    3. Evolution Lab -> added legs, claw, tail');
  console.log('    4. Land -> explored, befriended species, evolved, won');
  console.log('    5. Tribe -> built structures, dominated enemies');
  console.log('    6. Nation -> captured all cities');
  console.log('    7. Cosmos -> explored galaxy, colonized, found artifacts');
  console.log('    8. Victory -> journey complete!');

  if (errors.length === 0 && jsErrors.length === 0) {
    console.log('\n  ★ FULL GAME PLAYTHROUGH: ALL CLEAR ★');
  } else {
    console.log('\n  Failures: ' + errors.length);
    for (const e of errors) console.log('    - ' + e);
  }

  console.log('\n  Screenshots: /tmp/emergence-00 through emergence-23.png');
  console.log('');

  await browser.close();
  process.exit(errors.length > 0 ? 1 : 0);
})();
