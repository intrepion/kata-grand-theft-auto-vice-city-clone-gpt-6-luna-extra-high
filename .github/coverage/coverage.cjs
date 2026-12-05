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
    forceRecovery() { state.health = 0; }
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
    map.merge(await page.evaluate(()=>globalThis.__coverage__));
    await Promise.all([page.waitForEvent('load'),page.locator('#restart').click()]);
    await page.waitForFunction(()=>Boolean(globalThis.__coverage__));
    assert.equal(await page.locator('#vehicle-mode').innerText(),'ON FOOT');
    assert.equal(await page.locator('#cash').innerText(),'250');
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
