const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const {chromium} = require('playwright');
const {createInstrumenter} = require('istanbul-lib-instrument');
const {createCoverageMap} = require('istanbul-lib-coverage');
const esbuild = require(path.join(root,'node_modules/esbuild'));
async function run() {
  const ins = createInstrumenter({esModules:true,coverageGlobalScope:'globalThis',coverageGlobalScopeFunc:false,parserPlugins:['typescript']});
  const src = ins.instrumentSync(fs.readFileSync(path.join(root,'game.ts'),'utf8'),'game.ts');
  // Test fixture places the avatar at a named mission point to avoid a long walk.
  const fixture = `
  globalThis.neonCoverageFixture = {
    goToMissionPoint() {
      const point = state.job.phase === 'pickup' ? state.job.from : state.job.to;
      player.x = point.x; player.z = point.z;
    },
    isReversing() { return state.driving?.speed < -0.35 && state.cameraTravelReverse; },
    stepAwayFromTraffic() {
      for (let x = -100; x <= 100; x += 5) for (let z = -100; z <= 100; z += 5) {
        if (!collides(x,z,0.7) && traffic.every(car=>Math.hypot(x-car.x,z-car.z)>15)) {
          player.x=x; player.z=z; return;
        }
      }
      throw Error('No traffic-free space');
    },
    setUpBuildingCollision() {
      for (const o of obstacles) {
        const x=o.x+o.w/2,z=o.z-1.10;
        if (!collides(x,z,1.05) && collides(x,z+.12,1.05)) {
          Object.assign(state.driving,{x,z,yaw:0,speed:23.5});
          return;
        }
      }
      throw Error('No accessible building edge');
    },
    forceRecovery() { state.health = 0; },
    trafficAtBounds() {
      const samples = [];
      for (const [axis, direction] of [['x', -1], ['x', 1], ['z', -1], ['z', 1]]) {
        const car = traffic.find(item => item.axis === axis && !item.parked && item !== state.driving);
        const old = { x: car.x, z: car.z, direction: car.direction, speed: car.speed };
        const low = axis === 'x' ? world.minX : world.minZ;
        const high = axis === 'x' ? world.maxX : world.maxZ;
        car[axis] = direction > 0 ? high + 2.9 : low - 2.9;
        car.direction = direction; car.speed = 8;
        updateTraffic(0.06);
        samples.push([car[axis], direction > 0 ? low - 3 : high + 3]);
        Object.assign(car, old);
      }
      return samples;
    },
    stageMap(x, z) {
      player.x = x; player.z = z;
      updateHud();
    },
    patrolScenario() {
      const originalRandom = Math.random;
      const clear = () => police.splice(0).forEach(cop => scene.remove(cop.group));
      clear(); state.heat = 4; state.lastCrime = state.elapsed;
      player.x = 0; player.z = 12;
      try {
        for (const draws of [[.75,.75],[.75,.25],[.25,.75],[.25,.25]]) {
          let index = 0;
          Math.random = () => draws[index++ % draws.length];
          spawnPolice();
        }
        spawnPolice(); // The spawn cap must reject a fifth request.
      } finally { Math.random = originalRandom; }
      const spawning = police.map(cop => [cop.axis,cop.yaw]);
      clear();
      player.x=0; player.z=0;
      const cop=addVehicle(0,1,0,{type:'police',parked:false,speed:0});
      state.heat=1; state.hitWait=0; state.health=100;
      updatePolice(0);
      const hit=state.health;
      updatePolice(0);
      const cooled=state.health;
      const blocker={x:-2,z:-2,w:4,d:4};
      obstacles.push(blocker);
      const [oldX,oldZ,oldYaw]=[cop.x,cop.z,cop.yaw];
      updatePolice(0.04);
      obstacles.pop();
      const blocked = cop.x===oldX && cop.z===oldZ && cop.yaw!==oldYaw;
      clear(); state.hitWait=0;
      state.elapsed=10; state.lastCrime=0; state.heat=1.4;
      updateWorld(0.04);
      const decayed=state.heat;
      clear(); state.heat=0; state.health=100;
      return {spawning,hit,cooled,blocked,decayed};
    },
    blockedWalking() {
      player.x=0; player.z=0;
      const blocker={x:0.55,z:-2,w:2,d:4};
      obstacles.push(blocker);
      const facing=state.camYaw;
      state.camYaw=0;
      keys.add('a'); keys.add('w');
      updateWalking(0.04);
      keys.delete('a'); keys.delete('w');
      obstacles.pop(); state.camYaw=facing;
      return [player.x,player.z];
    },
    blockedDoor() {
      const car=state.driving;
      Object.assign(car,{x:0,z:0,yaw:0,speed:0});
      const blocker={x:1.4,z:-1,w:2,d:2};
      obstacles.push(blocker);
      try { enterExitVehicle(); }
      finally { obstacles.pop(); }
      return [player.x,player.z,state.driving===null];
    },
    recoveryWhileDriving() {
      const car=state.driving;
      state.health=0;
      updateWorld(0);
      return {parked:car.parked,speed:car.speed,health:state.health,driving:!!state.driving};
    }
  };`;
  const inst = esbuild.buildSync({stdin:{contents:src + fixture,loader:'ts',resolveDir:root},bundle:true,format:'iife',write:false}).outputFiles[0].contents;
  const map = createCoverageMap({}); map.addFileCoverage(ins.lastFileCoverage());
  const assets = {'/':['text/html','index.html'],'/style.css':['text/css','style.css'],'/game.bundle.js':['text/javascript',null]};
  const host = http.createServer((req,res)=>{
    const item=assets[new URL(req.url,'http://127.0.0.1').pathname];
    if (!item) {res.writeHead(204).end(); return;}
    res.writeHead(200,{'content-type':item[0]}).end(item[1]?fs.readFileSync(path.join(root,item[1])):inst);
  });
  await new Promise(resolve=>host.listen(0,'127.0.0.1',resolve));
  let browser;
  try {
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    const url='http://127.0.0.1:'+host.address().port;
    const page=await browser.newPage({viewport:{width:1000,height:700}});
    await page.addInitScript(() => {
      let seed = 4801;
      Math.random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
    });
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>route.request().url().startsWith(url+'/')?route.continue():route.fulfill({status:204}));
    await page.goto(url);await page.waitForFunction(()=>document.querySelector('canvas#game').getContext('webgl2')?.drawingBufferWidth > 300);
    assert.equal(await page.locator('#vehicle-mode').innerText(),'ON FOOT');
    assert.equal(await page.locator('#cash').innerText(),'250');
    await page.keyboard.press('e');
    await page.waitForFunction(()=>document.querySelector('#vehicle-mode').textContent==='COUPE');
    await page.keyboard.down('w');
    try { await page.waitForFunction(()=>Number(document.querySelector('#speed').textContent)>0, null, {timeout:10000}); }
    finally { await page.keyboard.up('w'); }
    await page.keyboard.down('s');
    try { await page.waitForFunction(()=>globalThis.neonCoverageFixture.isReversing(),null,{timeout:10000}); }
    finally { await page.keyboard.up('s'); }
    await page.evaluate(()=>globalThis.neonCoverageFixture.setUpBuildingCollision());
    await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('CLIPPED A BUILDING'));
    assert.ok(Number(await page.locator('#health-value').innerText())<100);
    await page.keyboard.press('Space');
    const driveCanvas=await page.locator('#game').boundingBox();
    await page.mouse.move(driveCanvas.x+200,driveCanvas.y+200);
    await page.mouse.down();await page.mouse.move(driveCanvas.x+250,driveCanvas.y+200,{steps:3});await page.mouse.up();
    await page.keyboard.press('e');
    await page.waitForFunction(()=>document.querySelector('#vehicle-mode').textContent==='ON FOOT');
    await page.evaluate(()=>globalThis.neonCoverageFixture.stepAwayFromTraffic());
    await page.keyboard.press('e');
    await page.getByText('NO RIDE CLOSE ENOUGH. WALK A LITTLE.',{exact:true}).waitFor({state:'visible'});
    assert.equal(await page.locator('#vehicle-mode').innerText(),'ON FOOT');
    await page.evaluate(()=>globalThis.neonCoverageFixture.goToMissionPoint());
    await page.waitForFunction(()=>document.querySelector('#mission-phase').textContent.includes('DELIVERY'));
    await page.evaluate(()=>globalThis.neonCoverageFixture.goToMissionPoint());
    await page.waitForFunction(()=>document.querySelector('#cash').textContent==='600');
    await page.evaluate(()=>globalThis.neonCoverageFixture.forceRecovery());
    await page.waitForFunction(()=>document.querySelector('#cash').textContent==='500' && document.querySelector('#health-value').textContent==='100');
    await page.keyboard.down('p');await page.locator('#pause-overlay').waitFor({state:'visible'});
    await page.keyboard.down('p');assert.ok(await page.locator('#pause-overlay').isVisible());await page.keyboard.up('p');
    await page.keyboard.press('p');await page.locator('#pause-overlay').waitFor({state:'hidden'});
    for (const key of ['w','s','a','d','ArrowUp','ArrowLeft']) {
      await page.keyboard.down(key);
      await page.evaluate(()=>new Promise(requestAnimationFrame));
      await page.keyboard.up(key);
    }
    const canvas=page.locator('#game'), bounds=await canvas.boundingBox();
    await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
    await page.mouse.down();assert.ok(await canvas.evaluate(c=>c.classList.contains('looking')));
    await page.mouse.move(bounds.x+bounds.width/2+160,bounds.y+bounds.height/2+20,{steps:4});
    await page.mouse.up();assert.ok(!await canvas.evaluate(c=>c.classList.contains('looking')));
    await page.mouse.wheel(0,260);
    const initial=await canvas.evaluate(c=>c.width);
    await page.setViewportSize({width:760,height:650});
    await page.waitForFunction(before => document.querySelector('canvas#game').width !== before,initial);
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
    await page.evaluate(()=>{
      for(const hidden of [true,false]){
        Object.defineProperty(document,'hidden',{value:hidden,configurable:true});
        document.dispatchEvent(new Event('visibilitychange'));
      }
      delete document.hidden;
    });
    const scripted=await page.evaluate(()=>{
      const f=globalThis.neonCoverageFixture;
      return {traffic:f.trafficAtBounds(),patrol:f.patrolScenario(),walking:f.blockedWalking()};
    });
    assert.equal(scripted.patrol.spawning.length,4);
    assert.deepEqual(scripted.patrol.spawning.map(([axis])=>axis),['z','z','x','x']);
    assert.equal(scripted.patrol.hit,88);
    assert.equal(scripted.patrol.cooled,88);
    assert.equal(scripted.patrol.blocked,true);
    assert.ok(scripted.patrol.decayed<1.4);
    assert.ok(scripted.traffic.every(([position,expected])=>position===expected));
    assert.equal(scripted.walking[0],0);
    assert.ok(scripted.walking[1]>0);
    await page.evaluate(()=>globalThis.neonCoverageFixture.stageMap(35,-25));
    assert.equal(await page.locator('#district').innerText(),'VICE POINT');
    map.merge(await page.evaluate(()=>globalThis.__coverage__));
    await Promise.all([page.waitForEvent('load'),page.locator('#restart').click()]);
    await page.waitForFunction(()=>Boolean(globalThis.__coverage__));
    assert.equal(await page.locator('#vehicle-mode').innerText(),'ON FOOT');
    assert.equal(await page.locator('#cash').innerText(),'250');
    await page.keyboard.press('e');
    await page.waitForFunction(()=>document.querySelector('#vehicle-mode').textContent==='COUPE');
    const exit=await page.evaluate(()=>globalThis.neonCoverageFixture.blockedDoor());
    assert.deepEqual(exit,[-2.25,0,true]);
    await page.keyboard.press('e');
    await page.waitForFunction(()=>document.querySelector('#vehicle-mode').textContent==='COUPE');
    await page.keyboard.down('a');await page.evaluate(()=>new Promise(requestAnimationFrame));await page.keyboard.up('a');
    await page.keyboard.down('d');await page.evaluate(()=>new Promise(requestAnimationFrame));await page.keyboard.up('d');
    const recovery=await page.evaluate(()=>globalThis.neonCoverageFixture.recoveryWhileDriving());
    assert.deepEqual(recovery,{parked:true,speed:0,health:100,driving:false});
    await page.waitForFunction(()=>document.querySelector('#cash').textContent==='150');
    assert.deepEqual(errors,[]);
    map.merge(await page.evaluate(()=>globalThis.__coverage__));
    assert.deepEqual(map.files(),['game.ts']);
    const result={scope:map.files(),summary:map.getCoverageSummary().data};
    console.log(JSON.stringify(result));
  } finally {
    if(browser) await browser.close();
    await new Promise(resolve=>host.close(resolve));
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
