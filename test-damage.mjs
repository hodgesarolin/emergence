import { chromium } from 'playwright';

const pass = (msg) => console.log(`  ✓ ${msg}`);
const fail = (msg) => console.log(`  ✗ ${msg}`);

(async () => {
  const browser = await chromium.launch({ headless: false, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  const jsErrors = [];
  page.on('pageerror', err => jsErrors.push(err.message));

  console.log('\n=== DAMAGE & DEATH TEST ===\n');

  await page.goto('file:///Users/dhodges/git/sspore/index.html');
  await page.waitForTimeout(1500);

  // Start game quickly
  await page.evaluate(() => {
    for (const b of document.querySelectorAll('.btn')) { if (b.textContent === 'New Game') { b.click(); break; } }
  });
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const ed = game.cellEditor;
    ed.cellBody.place('jaw', 'front');
    ed.cellBody.place('flagellum', 'back');
    ed._finish();
  });
  await page.waitForTimeout(3500); // wait for spawn

  // ==========================================
  // PRIMORDIAL: Can you take damage?
  // ==========================================
  console.log('=== PRIMORDIAL ===');

  const startHp = await page.evaluate(() => game.stages.primordial.player.hp);
  pass('Starting HP: ' + startHp);

  // Spawn a predator right on top of the player
  await page.evaluate(() => {
    const p = game.stages.primordial;
    const px = p.player.x, py = p.player.y;
    p.entities.push({
      x: px + 20, y: py, vx: 0, vy: 0,
      radius: 40, type: 'predator', hp: 200, maxHp: 200,
      alive: true, targetX: px, targetY: py, retargetTimer: 0,
      color: '#f44', visDef: null, flagellaPhase: 0,
      aggroRange: 500, chaseSpeed: 150,
      bodyRatio: 0.7, flagellaCount: 1, flagellaLen: 0.8, eyeCount: 2,
      hasSpots: false, spotCount: 0, spotHueShift: 0, _fleeing: false
    });
  });

  // Let it attack for 2 seconds
  await page.waitForTimeout(2000);
  const afterDmg = await page.evaluate(() => Math.floor(game.stages.primordial.player.hp));
  const tookDamage = afterDmg < startHp;
  tookDamage ? pass('Took damage! HP: ' + startHp + ' -> ' + afterDmg) : fail('No damage taken. HP still ' + afterDmg);

  // Test death
  await page.evaluate(() => { game.stages.primordial.player.hp = 1; });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: '/tmp/emergence-dmg-primordial.png' });

  const diedOrReset = await page.evaluate(() => {
    const p = game.stages.primordial;
    // If player died, init() was called, resetting HP to max
    return p.player.hp > 50; // if reset happened, HP would be back to full
  });
  diedOrReset ? pass('Player died and respawned (HP reset)') : fail('Player at ' + await page.evaluate(() => Math.floor(game.stages.primordial.player.hp)) + ' HP');

  // ==========================================
  // PRIMORDIAL: Do hunters actually chase?
  // ==========================================
  console.log('\n=== HUNTER CHASE TEST ===');

  // Spawn a hunter far away and check if it moves toward player
  const hunterTest = await page.evaluate(() => {
    const p = game.stages.primordial;
    const px = p.player.x, py = p.player.y;
    const hunter = {
      x: px + 400, y: py, vx: 0, vy: 0,
      radius: 45, type: 'hunter', hp: 300, maxHp: 300,
      alive: true, targetX: px, targetY: py, retargetTimer: 0,
      color: '#f82', visDef: null, flagellaPhase: 0,
      aggroRange: 500, chaseSpeed: 150,
      bodyRatio: 0.6, flagellaCount: 3, flagellaLen: 1, eyeCount: 3,
      hasSpots: false, spotCount: 0, spotHueShift: 0, _fleeing: false
    };
    p.entities.push(hunter);
    return { startDist: 400, hunterX: hunter.x };
  });

  await page.waitForTimeout(2000);
  const hunterMoved = await page.evaluate(() => {
    const p = game.stages.primordial;
    const px = p.player.x, py = p.player.y;
    // Find the hunter (largest non-apex entity)
    const hunters = p.entities.filter(e => e.type === 'hunter' && e.alive);
    if (hunters.length === 0) return { moved: false, reason: 'no hunters found' };
    const h = hunters[0];
    const dist = Math.hypot(h.x - px, h.y - py);
    return { moved: dist < 350, dist: Math.floor(dist), hx: Math.floor(h.x), hy: Math.floor(h.y) };
  });
  hunterMoved.moved ? pass('Hunter chased player! Distance: ' + hunterMoved.dist + 'px') : fail('Hunter did not chase. Dist: ' + hunterMoved.dist);

  // ==========================================
  // PRIMORDIAL: Do prey flee?
  // ==========================================
  console.log('\n=== PREY FLEE TEST ===');

  // Make player big, spawn small grazer nearby
  await page.evaluate(() => {
    const p = game.stages.primordial;
    p.player.radius = 50; // big player
    p.player.hp = 200;
    const px = p.player.x, py = p.player.y;
    p.entities.push({
      x: px + 60, y: py, vx: 0, vy: 0,
      radius: 10, type: 'grazer', hp: 30, maxHp: 30,
      alive: true, targetX: px + 60, targetY: py, retargetTimer: 0,
      color: '#48f', visDef: null, flagellaPhase: 0,
      aggroRange: 0, chaseSpeed: 0,
      bodyRatio: 0.7, flagellaCount: 1, flagellaLen: 0.8, eyeCount: 1,
      hasSpots: false, spotCount: 0, spotHueShift: 0, _fleeing: false
    });
  });

  await page.waitForTimeout(1500);
  const preyFled = await page.evaluate(() => {
    const p = game.stages.primordial;
    const px = p.player.x, py = p.player.y;
    const grazers = p.entities.filter(e => e.type === 'grazer' && e.alive && e.radius < 15);
    if (grazers.length === 0) return { fled: true, reason: 'eaten or fled off-screen' };
    const nearest = grazers.reduce((best, g) => {
      const d = Math.hypot(g.x - px, g.y - py);
      return d < best.dist ? { dist: d, g } : best;
    }, { dist: Infinity });
    return { fled: nearest.dist > 100, dist: Math.floor(nearest.dist), fleeing: nearest.g?._fleeing };
  });
  preyFled.fled ? pass('Prey fled from player! Dist: ' + (preyFled.dist || 'gone')) : fail('Prey stayed. Dist: ' + preyFled.dist + ' fleeing: ' + preyFled.fleeing);

  // ==========================================
  // PRIMORDIAL: Entity vs Entity
  // ==========================================
  console.log('\n=== ENTITY VS ENTITY ===');

  const eveTest = await page.evaluate(() => {
    const p = game.stages.primordial;
    // Spawn a big predator and a small grazer near each other, far from player
    const bx = 500, by = 500;
    p.entities.push({
      x: bx, y: by, vx: 0, vy: 0,
      radius: 35, type: 'predator', hp: 150, maxHp: 150,
      alive: true, targetX: bx + 30, targetY: by, retargetTimer: 0,
      color: '#f44', visDef: null, flagellaPhase: 0,
      aggroRange: 300, chaseSpeed: 100,
      bodyRatio: 0.7, flagellaCount: 1, flagellaLen: 0.8, eyeCount: 2,
      hasSpots: false, spotCount: 0, spotHueShift: 0, _fleeing: false
    });
    p.entities.push({
      x: bx + 30, y: by, vx: 0, vy: 0,
      radius: 8, type: 'grazer', hp: 20, maxHp: 20,
      alive: true, targetX: bx + 30, targetY: by, retargetTimer: 0,
      color: '#48f', visDef: null, flagellaPhase: 0,
      aggroRange: 0, chaseSpeed: 0,
      bodyRatio: 0.7, flagellaCount: 1, flagellaLen: 0.8, eyeCount: 1,
      hasSpots: false, spotCount: 0, spotHueShift: 0, _fleeing: false
    });
    return p.entities.length;
  });

  await page.waitForTimeout(2000);
  const eveResult = await page.evaluate(() => {
    const p = game.stages.primordial;
    // Check if the small grazer was eaten (no longer alive, or gone)
    const smallGrazers = p.entities.filter(e => e.type === 'grazer' && e.radius < 12 && e.alive);
    const bigPreds = p.entities.filter(e => e.type === 'predator' && e.radius > 30 && e.alive);
    return {
      grazersLeft: smallGrazers.length,
      predAlive: bigPreds.length > 0,
      predGrew: bigPreds.length > 0 ? bigPreds[0].radius > 35 : false
    };
  });
  (eveResult.grazersLeft === 0 || eveResult.predGrew) ?
    pass('Predator ate grazer! Grazers left: ' + eveResult.grazersLeft + ', pred grew: ' + eveResult.predGrew) :
    fail('No entity-vs-entity eating. Grazers: ' + eveResult.grazersLeft);

  // ==========================================
  // LAND: Can you take damage?
  // ==========================================
  console.log('\n=== LAND STAGE ===');
  await page.evaluate(() => game.switchStage('land'));
  await page.waitForTimeout(1000);

  const landStartHp = await page.evaluate(() => Math.floor(game.stages.land.player.hp));
  pass('Land starting HP: ' + landStartHp);

  // Spawn aggressive creature on top of player
  await page.evaluate(() => {
    const l = game.stages.land;
    const sp = l.species.find(s => s.personality === 'aggressive');
    if (sp) {
      sp.relation = -50;
      sp.creatures.push({
        x: l.player.x + 10, y: l.player.y,
        vx: 0, vy: 0, radius: 16, angle: 0, walkPhase: 0,
        hp: 200, maxHp: 200, alive: true,
        state: 'chase', targetX: l.player.x, targetY: l.player.y,
        retargetTimer: 0, _poisoned: 0, _paralyzed: 0
      });
    }
  });

  await page.waitForTimeout(2000);
  const landAfterDmg = await page.evaluate(() => Math.floor(game.stages.land.player.hp));
  landAfterDmg < landStartHp ? pass('Land: took damage! HP: ' + landStartHp + ' -> ' + landAfterDmg) : fail('Land: no damage. HP: ' + landAfterDmg);

  // Test land death
  await page.evaluate(() => { game.stages.land.player.hp = 1; });
  await page.waitForTimeout(1500);
  const landReset = await page.evaluate(() => game.stages.land.player.hp > 50);
  landReset ? pass('Land: died and respawned') : fail('Land: HP=' + await page.evaluate(() => Math.floor(game.stages.land.player.hp)));

  // ==========================================
  // LAND: Hunger mechanic
  // ==========================================
  console.log('\n=== HUNGER TEST ===');
  await page.evaluate(() => {
    const l = game.stages.land;
    l.player.hunger = 5; // nearly starving
    l.player.hp = 100;
  });
  await page.waitForTimeout(3000);
  const hungerResult = await page.evaluate(() => {
    const l = game.stages.land;
    return { hunger: Math.floor(l.player.hunger), hp: Math.floor(l.player.hp) };
  });
  hungerResult.hp < 100 ? pass('Hunger drains HP! Hunger=' + hungerResult.hunger + ' HP=' + hungerResult.hp) : fail('Hunger had no effect');

  // ==========================================
  // COSMOS: Ship damage
  // ==========================================
  console.log('\n=== COSMOS ===');
  await page.evaluate(() => game.switchStage('cosmos'));
  await page.waitForTimeout(1000);

  const cosmosStartHp = await page.evaluate(() => game.stages.cosmos.ship.hp);
  pass('Ship HP: ' + cosmosStartHp);

  // Spawn enemy on top of ship
  await page.evaluate(() => {
    const c = game.stages.cosmos;
    c.enemies.push({
      x: c.ship.x + 5, y: c.ship.y,
      vx: 0, vy: 0, hp: 50, maxHp: 50, radius: 6, alive: true
    });
  });
  await page.waitForTimeout(2000);
  const cosmosAfter = await page.evaluate(() => Math.floor(game.stages.cosmos.ship.hp));
  cosmosAfter < cosmosStartHp ? pass('Cosmos: ship took damage! HP: ' + cosmosStartHp + ' -> ' + cosmosAfter) : fail('Cosmos: no damage. HP: ' + cosmosAfter);

  // ==========================================
  // TRIBE: Units take damage in combat
  // ==========================================
  console.log('\n=== TRIBE COMBAT ===');
  await page.evaluate(() => game.switchStage('tribe'));
  await page.waitForTimeout(1000);

  const tribeCombat = await page.evaluate(() => {
    const t = game.stages.tribe;
    const playerUnit = t.tribes[0].units[0];
    const enemyTribe = t.tribes[1];
    if (!enemyTribe || !enemyTribe.units[0]) return { result: 'no enemy tribe' };
    const enemy = enemyTribe.units[0];
    // Move them next to each other
    const startHp = playerUnit.hp;
    enemy.x = playerUnit.x + 10;
    enemy.y = playerUnit.y;
    enemy.state = 'attack';
    enemy.attackTarget = playerUnit;
    return { startHp, enemyHp: enemy.hp };
  });

  await page.waitForTimeout(2000);
  const tribeResult = await page.evaluate(() => {
    const t = game.stages.tribe;
    const u = t.tribes[0].units[0];
    return u ? { hp: Math.floor(u.hp), alive: u.alive } : { hp: 0, alive: false };
  });
  tribeResult.hp < tribeCombat.startHp ? pass('Tribe: unit took damage! HP: ' + tribeCombat.startHp + ' -> ' + tribeResult.hp) : fail('Tribe: no damage');

  // ==========================================
  // RESULTS
  // ==========================================
  console.log('\n=== RESULTS ===');
  console.log('  JS Errors:', jsErrors.length);
  for (const e of jsErrors) console.log('    -', e);
  console.log('');

  await browser.close();
})();
