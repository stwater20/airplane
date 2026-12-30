// Run against a local preview with Playwright, like scripts/og_routes.cjs.
// node scripts/check-airframe.cjs http://127.0.0.1:8000
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = new URL(process.argv[2] || 'http://127.0.0.1:8000');
if (!['127.0.0.1','localhost'].includes(base.hostname)) throw Error('Use a local preview server.');

async function check() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ reducedMotion:'reduce', viewport:{width:1024,height:664} });
    page.setDefaultTimeout(60000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', msg => { if (msg.type()==='error') errors.push(msg.text()); });
    await page.goto(new URL('/?origin=TSA&dest=NRT&mode=auto&intro=runway&weather=clear',base).href);
    await page.click('#previewBtn');
    await page.waitForSelector('#menu.apron');
    const checked=await page.evaluate(async()=>{
      const entry=document.querySelector('script[src*="lobby.js"]').src;
      const { previewStand }=await import(entry.replace('lobby.js','main.js'));
      const { LIVERIES, WINTER, progress }=await import(entry.replace('lobby.js','progress.js'));
      const { intercept }=await import(entry.replace('lobby.js','markers.js'));
      const THREE=await import('three');
      const { ac }=window.__sim;
      const vector=(x,y,z)=>new THREE.Vector3(x,y,z);
      const ring={ c:vector(0,100,-1000), n:vector(0,0,-1) };
      const flight={ pos:vector(5,0,0),vel:vector(0,10,-100) };
      if (intercept(flight,ring).offset!==5) throw Error('Intercept does not match velocity');
      flight.vel.z=100;
      if (intercept(flight,ring)) throw Error('Marker shown after crossing');
      const frames=[];
      const saved={...progress.data};
      progress.data.owned=LIVERIES.map(l=>l.id);
      progress.data.winter=true;
      for (const type of ['narrow','wide','biz']) {
        previewStand(type,'day','clear','TSA');
        ac.syncMesh();
        const frame=ac.mesh;
        const { gear,tip }=frame.userData;
        const wings=[], paint=[];
        let shell;
        frame.traverse(o=>{
          if (!o.isMesh) return;
          if (!o.geometry.attributes.position.array.every(Number.isFinite)) throw Error('Invalid vertex');
          if (o.morphTargetInfluences?.length===3) wings.push(o);
          if (o.material?.userData?.livery) paint.push(o.material);
          if (o.material?.emissiveMap?.image.height===1024) shell=o.material;
        });
        if (wings.length!==2 || !shell || !paint.length) throw Error('Missing animated surfaces');
        frame.updateMatrixWorld(true);
        const bottom=new THREE.Box3().setFromObject(gear,true).min.y;
        if (Math.abs(bottom-ac.pos.y+3.4)>.001) throw Error('Tire contact '+type);
        ac.gearPos=0; ac.onGround=false; ac.input.roll=.6; ac.flapPos=4; ac.gLoad=1.5;
        const initial=tip.y;
        ac.syncMesh(.1,'night');
        if (gear.visible || tip.y<=initial || !shell.emissiveIntensity) throw Error('Gear, flex or windows');
        const [a,b]=wings.map(w=>w.morphTargetInfluences);
        if (a[0]!==1 || a[1]===0 || a[1]!==-b[1]) throw Error('Flap or aileron movement');
        ac.gearPos=1; ac.onGround=true; ac.input.roll=0; ac.flapPos=2;
        ac.syncMesh(.1,'day');
        if (!gear.visible || shell.emissiveIntensity) throw Error('Day reset');
        const map=shell.map;
        for (const {id,color} of [...LIVERIES,WINTER,{ id:'company',color:0x00675e }]) {
          progress.data.livery=id;
          previewStand(type,'day','clear','TSA');
          if (paint.some(m=>m.color.getHex()!==color) || shell.map!==map || ac.mesh!==frame) throw Error('Paint '+id);
        }
        await new Promise(requestAnimationFrame);
        frames.push(type);
      }
      Object.assign(progress.data,saved);
      previewStand('paper','day','clear','TSA');
      ac.syncMesh();
      frames.push(ac.type);
      previewStand('narrow','day','clear','TSA');
      return frames;
    });
    assert.deepEqual(checked,['narrow','wide','biz','paper']);
    await page.click('#startBtn');
    await page.waitForFunction(()=>window.__sim.started);
    await page.keyboard.press('c');
    await page.waitForFunction(()=>window.__sim.camMode===4);
    await page.keyboard.press('c');
    await page.waitForSelector('#view.orbit');
    const distance=()=>page.evaluate(()=>window.__sim.ac.mesh.position.distanceTo(window.__sim.camera.position));
    const before=await distance();
    await page.mouse.move(460,300);
    await page.mouse.down();
    await page.mouse.move(565,344);
    await page.mouse.up();
    await page.mouse.wheel(0,-125);
    await page.waitForFunction(d=>window.__sim.ac.mesh.position.distanceTo(window.__sim.camera.position)<d*.95,before);
    assert.equal(await page.evaluate(()=>window.__sim.autoFly),true);
    await page.click('[data-c="auto"]');
    await page.waitForFunction(()=>window.__sim.camMode===0);
    await page.click('[data-c="auto"]');
    await page.click('#viewList');
    await page.click('#viewPanel [data-camera="1"]');
    await page.waitForSelector('body.on-deck');
    await page.click('#viewList');
    await page.click('#viewPanel [data-camera="5"]');
    await page.waitForSelector('body.at-window');
    await page.click('#seatSwitch [data-camera="6"]');
    await page.waitForFunction(()=>window.__sim.viewMode===6);
    await page.click('#seatHide');
    await page.waitForSelector('#cbar',{state:'hidden'});
    await page.mouse.click(460,300);
    await page.waitForSelector('#cbar');
    assert.equal(await page.evaluate(()=>window.__sim.autoFly),true);
    await page.click('[data-c="auto"]');
    await page.waitForFunction(()=>window.__sim.viewMode===0);
    await page.click('[data-c="pause"]');
    await page.click('#voicePanel summary');
    await page.waitForSelector('#voice-captain');
    assert.equal(await page.locator('#voicePanel button').count(),4);
    await page.click('[data-c="resume"]');
    // Run each stand-to-stand flight on the fixed physics clock. Use the
    // caption clock for the cabin briefing so no audio device is required.
    const flights = await page.evaluate(async()=>{
      const entry=document.querySelector('script[src*="lobby.js"]').src;
      const {startGame}=await import(entry.replace('lobby.js','main.js'));
      const {ORIGINS,DESTS}=await import(entry.replace('lobby.js','geo.js'));
      const sim=window.__sim, {ac,ap,casualGame:g}=sim;
      const finished=[];
      sim.fade=fn=>fn();
      sim.audio.pa.setMuted(true);
      sim.voice=false;
      for (const origin of Object.keys(ORIGINS)) for (const dest of Object.keys(DESTS)) {
        startGame({origin,dest,mode:'auto',intro:'gate',plane:'narrow',weather:'clear',tod:'day'});
        sim.paused=true;
        const phases=new Set();
        for (let i=0; i<120*1500 && !ac.crashed && !ac.landed; i++) {
          phases.add(g.stage);
          const dt=1/120, real=dt/sim.timeScale;
          g.step(dt);
          ap.update(ac,dt);
          ac.step(dt);
          sim.audio.pa.tick(real);
        }
        const rw=ap.ilsRunway();
        const offset=Math.hypot(ac.pos.x-rw.cx-330*rw.dirZ,ac.pos.z-rw.cz+330*rw.dirX);
        if (ac.landed?.rw.airport!==dest || ac.landed.vs!==ac.touchdown.vs || !ac.brakes ||
            offset>.01 || ac.vel.length() || g.belt || sim.boarding.group.visible) {
          throw Error('Incorrect parking or touchdown data at '+origin+'–'+dest+' ('+g.stage+')');
        }
        finished.push([...phases].join(' '));
      }
      return finished;
    });
    assert.equal(flights.length,12);
    for (const steps of flights) assert.equal(steps,
      'boarding pushback taxi briefing lineup takeoff climb cruise approach rollout arriving parked');
    assert.deepEqual(errors,[]);
    console.log('Checked airframes, liveries, controls, marker, cabin, cockpit, voice settings and all 12 gate-to-stand routes');
  } finally {
    await browser.close();
  }
}
check().catch(error=>{console.error(error);process.exitCode=1;});
