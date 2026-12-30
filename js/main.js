import { setupVoicePanel } from './voices.js?v=20261230234456';
import { cityName, missionText, stopName, t as tr } from './terminal-text.js?v=20261230234456';
import * as THREE from 'three';
import { buildWorld, runways, terrainHeight } from './world.js?v=20261230234456';
import { Aircraft, GEAR_H, FLAP_NAMES, PLANE_TYPES, buildAircraftModel, flightEmblem } from './aircraft.js?v=20261230234456';
import { Autopilot } from './autopilot.js?v=20261230234456';
import { HUD } from './hud.js?v=20261230234456';
import { arrivalReport } from './passport.js?v=20261230234456';
import { storePhoto } from './album.js?v=20261230234456';
import { MISSIONS, lightAt, missionsFor } from './journeys.js?v=20261230234456';
import { filmCamera, scenicCamera, SCENIC_FOV, SHOT_SECONDS } from './tour.js?v=20261230234456';
import { Casual } from './casual.js?v=20261230234456';
import { audio, achieve, toast, refreshCoins } from './lobby.js?v=20261230234456';
import { SpeedFX } from './effects.js?v=20261230234456';
import { Winter } from './winter.js?v=20261230234456';
import { Taoyuan } from './taoyuan.js?v=20261230234456';
import { DESTS, ORIGINS } from './geo.js?v=20261230234456';
import { Boarding } from './boarding.js?v=20261230234456';
import { progress, todayKey, inSeason } from './progress.js?v=20261230234456';
import { Terrain } from './terrain.js?v=20261230234456';
import { viewControls } from './view-controls.js?v=20261230234456';
import { CabinWindow } from './cabin.js?v=20261230234456';
import { Cockpit } from './cockpit.js?v=20261230234456';
import { EasterEggs } from './eastereggs.js?v=20261230234456';
import { landmarks } from './landmarks.js?v=20261230234456';
import { Scenery } from './scenery.js?v=20261230234456';
import { Traffic } from './traffic.js?v=20261230234456';
const HOME = tr('https://airplane.sectools.tw/', 'https://airplane.sectools.tw/en/');   // 分享用網址
// 介面圖示用 SVG（不用 emoji／內建符號）
const STAR_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/></svg>';
const CHECK_SVG = '<svg class="tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const RING_SVG = '<svg class="tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="7"/></svg>';

const renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true });
// 自動畫質：依實際每秒畫面數調整解析度（手機上避免卡頓）
const PR_MAX = Math.min(devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1.5 : 2);
const quality = { pr: PR_MAX, acc: 0, frames: 0, cool: 0, slow: 0, fast: 0, ceiling: PR_MAX };
renderer.setPixelRatio(quality.pr);
function adaptQuality(dt) {
  if (document.hidden) return;
  quality.acc += dt; quality.frames++; quality.cool -= dt;
  if (quality.acc < 3) return;
  const fps = quality.frames / quality.acc;
  quality.acc = 0; quality.frames = 0;
  if (quality.cool > 0) return;
  // 連續兩次偏慢才降、連續三次很順才升，而且不再升回曾經太慢的解析度 → 不會來回切換造成閃爍
  quality.slow = fps < 34 ? quality.slow + 1 : 0;
  quality.fast = fps > 58 ? quality.fast + 1 : 0;
  let pr = quality.pr;
  if (quality.slow >= 2) { quality.ceiling = Math.max(0.6, pr - 0.1); pr = Math.max(0.6, pr - 0.25); }
  else if (quality.fast >= 3 && pr + 0.1 <= quality.ceiling) pr += 0.1;
  if (Math.abs(pr - quality.pr) > 0.01) {
    quality.pr = pr; quality.cool = 8; quality.slow = quality.fast = 0;
    renderer.setPixelRatio(pr);
  }
}
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
// 即時陰影：只在飛機附近、低空時開啟
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('view').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.5, 2.5e6);
const env = buildWorld(scene);
const { sun, sky } = env;
const SHADOW = 70;
// Keep the shadow shader compiled. Update its map only near the ground.
sun.castShadow = true;
renderer.shadowMap.autoUpdate = false;
sun.shadow.mapSize.set(matchMedia('(pointer: coarse)').matches ? 1024 : 2048, matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -SHADOW, right: SHADOW, top: SHADOW, bottom: -SHADOW, near: 10, far: 2500 });
sun.shadow.bias = -.00006; sun.shadow.normalBias = .12;
// 小型物件投射陰影；地面平面只接收；大量實例（城市建築）不投射以免太耗效能
function castShadows(root) {
  root.traverse((o) => {
    if (!o.isMesh || o.geometry?.type === 'PlaneGeometry') return;
    if (o.isInstancedMesh && (o.count > 400 || o.userData.parked)) return;
    const mats = [].concat(o.material);
    if (mats.some((m) => !m || m.isShaderMaterial || m.transparent)) return;
    o.castShadow = true;
  });
}
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scenery = new Scenery(scene);
const sights = landmarks(scene);
const terrain = new Terrain(scene);
terrain.load().then(() => {
  env.useTerrain((x, z) => terrain.heightAt(x, z));
  scenery.spawnShips(terrainHeight);
}).catch((e) => console.warn('真實地形載入失敗，使用手工地形', e))
  .finally(() => sights.populate(terrainHeight));
const traffic = new Traffic(scene);
const taoyuan = new Taoyuan(scene);
let boarding = new Boarding(scene);
const fx = new SpeedFX(scene);
fx.initRain(scene);
fx.initTips(scene);
fx.initSnow(scene);
scene.add(camera);
const cockpit = new Cockpit(camera);
const cabin = new CabinWindow(camera);
const ac = new Aircraft();
scene.add(ac.mesh);
const ap = new Autopilot();
const hud = new HUD(document.getElementById('hud'));

ac.placeOnRunway(boarding.rw, -1);
ap.hdg = boarding.rw.heading;

castShadows(ac.mesh);
castShadows(boarding.group);
let camScale = 1;            // 依機型大小調整追蹤距離
const sim = { ac, ap, camera, taoyuan, env, terrain, boarding, quality, timeScale: 1, paused: true, camMode: 0, started: false, casual: true, voice: true, tilt: false };
sim.audio = audio;
sim.runways = runways;
window.__sim = sim;
const casual = new Casual(scene, sim, (m) => toast(m));
const views = viewControls(sim, casual, cameraOrder, selectCamera);
// 彩蛋：地標、巨型扭蛋、UFO
const eggs = new EasterEggs(scene, sim, (id, msg, opts = {}) => {
  toast(msg);
  sim.audio.chime(); try { if (!sim.cinema) navigator.vibrate?.([40, 60, 40]); } catch { /* 不支援 */ }
  if (opts.coins) { progress.addCoins(opts.coins); casual.score += opts.coins; refreshCoins(); }
  if (!sim.autoUsed && !sim.jumped) achieve(id); else if (['tp101', 'skytree', 'capsule', 'ufo'].includes(id)) achieve(id);
});
sim.eggs = eggs;
const winter = sim.winter = new Winter(scene, sim);
winter.onCaught = () => {
  casual.explain(tr('追上雪橇了！他分了一袋禮物給我們，金幣 +300。', 'You caught the sleigh! He shared a sack of gifts with us: +300 coins.'), true);
  progress.addCoins(300); refreshCoins(); achieve('sleigh');
  try { if (!sim.cinema) navigator.vibrate?.([40, 60, 40]); } catch { /* 不支援 */ }
};
sim.casualGame = casual;
const SCALES = [1, 2, 4, 8, 16, 32, 64];
const CAM_NAMES = [tr('追蹤視角', 'Chase view'), tr('駕駛艙', 'Cockpit'), tr('自由環繞', 'Free orbit'), tr('塔台／地面', 'Tower view'), tr('機翼視角', 'Wing view'), tr('左側靠窗', 'Left window'), tr('右側靠窗', 'Right window')];

// ───── 輸入 ─────
const keys = new Set();
const tapped = new Set();
const KONAMI = 'arrowup,arrowup,arrowdown,arrowdown,arrowleft,arrowright,arrowleft,arrowright,b,a';
const konami = [];   // 本幀內按過的鍵（快速點按也能生效）
// 以實體按鍵位置判斷，避免中文輸入法影響 e.key
function keyName(e) {
  const c = e.code || '';
  if (c.startsWith('Key')) return c.slice(3).toLowerCase();
  if (c.startsWith('Arrow')) return c.toLowerCase();
  if (c === 'Space') return ' ';
  if (c.startsWith('Shift')) return 'shift';
  if (c.startsWith('Control')) return 'control';
  if (c === 'Enter' || c === 'NumpadEnter') return 'enter';
  if (c === 'Escape') return 'escape';
  return (e.key || '').toLowerCase();
}
addEventListener('keydown', (e) => {
  if (document.getElementById('pauseSheet').open && keyName(e) === 'p' && !e.repeat) { pause(false); return; }
  if (!sim.started || document.querySelector('dialog[open]') || e.target.tagName === 'INPUT') return;
  if (e.target.closest?.('button, a') && ['Enter', 'Space'].includes(e.code)) return;
  if (shownResult) {
    if (e.code === 'Enter' && !e.repeat) restart();
    return;
  }
  const k = keyName(e);
  if (!views.panel.hidden) {
    views.close();
    if (k === 'escape') return;
  }
  if (document.body.classList.contains('seat-clean') && k !== 'f') {
    document.body.classList.remove('seat-clean');
    if (k === 'escape') return;
  }
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'pageup', 'pagedown'].includes(k)) e.preventDefault();
  if (e.repeat) { keys.add(k); return; }
  keys.add(k); tapped.add(k);
  // 秘技：↑↑↓↓←→←→BA → 彩虹煙霧
  konami.push(k); if (konami.length > 10) konami.shift();
  if (konami.join(',') === KONAMI) {
    konami.length = 0;
    sim.rainbow = fx.rainbow = !sim.rainbow;
    toast(sim.rainbow ? tr('秘技成功：彩虹煙霧！', 'Secret code: rainbow smoke!') : tr('彩虹煙霧關閉', 'Rainbow smoke off'));
    if (sim.rainbow) achieve('rainbow');
  }
  if (sim.casual) {
    if (sim.cinema && !['p','escape','i'].includes(k)) return;
    // 電腦快捷鍵：等同點下方工具列按鈕（UI 狀態會一起同步）
    const press = (c) => document.querySelector(`[data-c="${c}"]`)?.click();
    const map = { c: 'cam', p: 'pause', escape: 'pause', v: 'voice', m: 'music', o: 'auto', j: 'jump', f: 'photo', i:'cinema' };
    if (map[k]) press(map[k]);
    if ((k === ' ' || k === 'enter') && getComputedStyle(document.getElementById('skipBtn')).display !== 'none') press('skip');
    if (k === 'h' || k === '/') document.getElementById('kbHelp')?.classList.toggle('show');
    return;
  }
  switch (k) {
    case 'r': case 'shift': ac.throttle = Math.min(1, ac.throttle + 0.05); break;
    case 'f': case 'control': ac.throttle = Math.max(0, ac.throttle - 0.05); break;
    case 'g': ac.gearDown = !ac.gearDown; toast(ac.gearDown ? tr('起落架 放下', 'Gear down') : tr('起落架 收起', 'Gear up')); break;
    case 'z': ac.flaps = Math.max(0, ac.flaps - 1); toast(`${tr('襟翼', 'Flaps')} ${FLAP_NAMES[ac.flaps]}`); break;
    case 'x': ac.flaps = Math.min(4, ac.flaps + 1); toast(`${tr('襟翼', 'Flaps')} ${FLAP_NAMES[ac.flaps]}`); break;
    case 'b': ac.brakes = !ac.brakes; break;
    case 'h': ac.spoilers = !ac.spoilers; toast(ac.spoilers ? tr('減速板 展開', 'Speedbrakes out') : tr('減速板 收回', 'Speedbrakes in')); break;
    case 'c': cycleCam(); break;
    case 'p': pause(true); break;
    case 't': setScale(1); break;
    case 'y': setScale(-1); break;
    case 'm': hud.mapZoom = (hud.mapZoom + 1) % 4; break;
    case 'k': ap.toggleAP(ac); break;
    case 'u': ap.athr = !ap.athr; toast(ap.athr ? tr('自動油門 接通', 'Autothrottle on') : tr('自動油門 斷開', 'Autothrottle off')); break;
    case 'n': ap.lat = ap.lat === 'NAV' ? 'HDG' : 'NAV'; if (ap.lat === 'HDG') ap.hdg = Math.round(ac.attitude().heading); toast(`${tr('側向模式', 'Lateral mode')} ${ap.lat}`); break;
    case 'l': ap.appArmed = !ap.appArmed; toast(ap.appArmed ? tr(`APPR 待命（將截獲 ${DESTS[ap.dest].rwyId} ILS）`, `APPR armed for ILS ${DESTS[ap.dest].rwyId}`) : tr('APPR 取消', 'APPR off')); break;
    case 'escape': pause(true); break;
  }
});
addEventListener('keyup', (e) => keys.delete(keyName(e)));

function cameraOrder() {
  return !sim.casual ? [0, 1, 2, 3, 4]
    : sim.autoFly || casual.tour ? [0, 4, 2, 5, 6, 1, 3] : [0, 4, 1, 3];
}
function cycleCam() {
  if (sim.casual && casual.stage === 'boarding') {
    toast(tr('登機結束後就能切換視角。','Views open after boarding.'));
    return;
  }
  const order = cameraOrder();
  selectCamera(order[(order.indexOf(sim.camMode) + 1) % order.length]);
}
function selectCamera(mode) {
  views.close();
  document.getElementById('jumpSheet').classList.add('hidden');
  orbitPointers.clear();
  drag.active = false;
  sim.camMode = mode;
  sim.resetCam = true;
  if (mode >= 5) return;
  if (sim.camMode === 2) {
    toast(tr('自由環繞 · 拖曳轉動，雙指或滾輪縮放', 'Orbit · Drag to rotate, pinch or scroll to zoom'));
    return;
  }
  toast(sim.camMode === 0 && casual.tour ? tr('地標跟拍', 'Landmark view') : CAM_NAMES[sim.camMode]);
}
addEventListener('blur', () => keys.clear());

function setScale(dir) {
  const i = SCALES.indexOf(sim.timeScale);
  sim.timeScale = SCALES[Math.max(0, Math.min(SCALES.length - 1, i + dir))];
  const agl = ac.pos.y - GEAR_H - terrainHeight(ac.pos.x, ac.pos.z);
  if (sim.timeScale > 4 && (ac.onGround || agl < 3000 * 0.3048)) { sim.timeScale = 4; toast(tr('高度 3000 ft 以下最多 x4', 'Limited to x4 below 3,000 ft')); return; }
  toast(`${tr('時間加速', 'Time')} x${sim.timeScale}`);
}

// 滑鼠環繞
const orbit = { yaw: 2.12, pitch: .18, radius: 1, dist: 70 };
const orbitPointers = new Map();
const zoomOrbit = (factor) => { orbit.radius = THREE.MathUtils.clamp(orbit.radius * factor, .54, 3.2); };
const pinchSpan = () => {
  const [a,b] = orbitPointers.values();
  return Math.max(1, a.distanceTo(b));
};
const view = renderer.domElement;
// 輕鬆模式：在畫面任意處按住拖曳＝虛擬搖桿
const drag = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };
view.style.touchAction = 'none';
view.addEventListener('pointerdown', (e) => {
  if (sim.cinema) { setCinema(false); return; }
  if (!sim.started || sim.paused) return;
  if (document.body.classList.contains('seat-clean')) {
    document.body.classList.remove('seat-clean');
    return;
  }
  if (sim.camMode === 2) {
    if (orbitPointers.size < 2) {
      orbitPointers.set(e.pointerId,new THREE.Vector2(e.clientX,e.clientY));
      try { view.setPointerCapture(e.pointerId); } catch { /* Synthetic input */ }
    }
    return;
  }
  if (drag.active) return;
  if (sim.casual && (sim.ctrl === 'buttons' || !['climb', 'approach'].includes(casual.stage))) return;
  if (sim.casual) {
    Object.assign(drag, { active: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY });
    try { view.setPointerCapture(e.pointerId); } catch { /* 合成事件或舊瀏覽器 */ }
    return;
  }
});
const endDrag = (e) => { if (e.pointerId === drag.id) drag.active = false; orbitPointers.delete(e.pointerId); };
addEventListener('pointerup', endDrag);
addEventListener('pointercancel', endDrag);
view.addEventListener('lostpointercapture', endDrag);
addEventListener('blur', () => { drag.active = false; orbitPointers.clear(); });
addEventListener('pointermove', (e) => {
  if (drag.active && e.pointerId === drag.id) { drag.x = e.clientX; drag.y = e.clientY; return; }
  const last=orbitPointers.get(e.pointerId);
  if (!last || sim.camMode!==2 || sim.paused) return;
  if (orbitPointers.size===2) {
    const before=pinchSpan();
    last.set(e.clientX,e.clientY);
    zoomOrbit(before/pinchSpan());
  } else {
    orbit.yaw -= (e.clientX-last.x)*.007;
    orbit.pitch = THREE.MathUtils.clamp(orbit.pitch+(e.clientY-last.y)*.006,-1.36,1.36);
    last.set(e.clientX,e.clientY);
  }
});
view.addEventListener('wheel', (e) => {
  if (!sim.started || sim.paused || sim.cinema) return;
  const factor = Math.exp(THREE.MathUtils.clamp(e.deltaY*(e.deltaMode ? .04 : .0014),-.24,.24));
  if (sim.camMode===2) zoomOrbit(factor);
  else if (sim.camMode===0 && !casual.tour) orbit.dist = THREE.MathUtils.clamp(orbit.dist*factor,35,2000);
}, { passive:true });

// 觸控/螢幕按鈕（行動裝置）
const touch = { pitch: 0, roll: 0 };
document.querySelectorAll('[data-key]').forEach((b) => {
  const k = b.dataset.key;
  const hold = b.dataset.hold !== undefined;
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (hold) { keys.add(k); b.classList.add('held'); try { b.setPointerCapture(e.pointerId); } catch { /* 舊瀏覽器 */ } } else dispatchEvent(new KeyboardEvent('keydown', { key: k }));
  });
  if (hold) for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => { keys.delete(k); b.classList.remove('held'); });
});
const stick = document.getElementById('stick');
if (stick) {
  const knob = stick.querySelector('.knob');
  const move = (e) => {
    const r = stick.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 2 - 1, y = ((e.clientY - r.top) / r.height) * 2 - 1;
    touch.roll = Math.max(-1, Math.min(1, x)); touch.pitch = Math.max(-1, Math.min(1, y));
    knob.style.transform = `translate(${touch.roll * 40}px, ${touch.pitch * 40}px)`;
  };
  stick.addEventListener('pointerdown', (e) => { stick.setPointerCapture(e.pointerId); move(e); });
  stick.addEventListener('pointermove', (e) => { if (e.buttons) move(e); });
  stick.addEventListener('pointerup', () => { touch.pitch = touch.roll = 0; knob.style.transform = ''; });
}

// AP 面板
function bindAdj(id, fn) {
  document.querySelectorAll(`[data-adj="${id}"]`).forEach((b) => b.addEventListener('click', () => { fn(Number(b.dataset.d)); updatePanel(); }));
}
bindAdj('spd', (d) => { ap.spd = Math.max(120, Math.min(340, ap.spd + d)); });
bindAdj('hdg', (d) => { ap.hdg = (ap.hdg + d + 360) % 360; if (ap.lat !== 'HDG' && ap.lat !== 'LOC') ap.lat = 'HDG'; });
bindAdj('alt', (d) => { ap.alt = Math.max(1000, Math.min(41000, ap.alt + d)); });
document.querySelectorAll('[data-btn]').forEach((b) => b.addEventListener('click', () => {
  dispatchEvent(new KeyboardEvent('keydown', { key: b.dataset.btn }));
  b.blur();
}));
function updatePanel() {
  document.getElementById('apSpd').textContent = ap.spd;
  document.getElementById('apHdg').textContent = ap.lat === 'NAV' ? 'NAV' : String(Math.round(ap.hdg)).padStart(3, '0');
  document.getElementById('apAlt').textContent = ap.alt >= 18000 ? `FL${Math.round(ap.alt / 100)}` : ap.alt;
  const set = (id, on) => document.getElementById(id).classList.toggle('on', on);
  set('bAP', ap.ap); set('bATHR', ap.athr); set('bNAV', ap.lat === 'NAV'); set('bAPPR', ap.appArmed || ap.lat === 'LOC');
}

// 傾斜手機操控
const tilt = { x: 0, y: 0, b0: null, g0: null };
function onOrient(e) {
  const ang = (screen.orientation?.angle ?? window.orientation ?? 0) % 360;
  let lr, fb;
  if (ang === 90) { lr = e.beta; fb = -e.gamma; } else if (ang === 270 || ang === -90) { lr = -e.beta; fb = e.gamma; } else { lr = e.gamma; fb = e.beta; }
  if (tilt.b0 === null) tilt.b0 = fb;
  tilt.x = Math.max(-1, Math.min(1, lr / 22));
  tilt.y = Math.max(-1, Math.min(1, (fb - tilt.b0) / 18));   // 手機上緣往自己傾＝爬升
}
async function toggleTilt(b) {
  if (!sim.tilt) {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
        if (await DeviceOrientationEvent.requestPermission() !== 'granted') { toast(tr('未取得傾斜感應權限', 'Motion access was not granted')); return; }
      }
    } catch { toast(tr('此裝置不支援傾斜操控', 'Tilt control is not supported on this device')); return; }
    tilt.b0 = null;
    addEventListener('deviceorientation', onOrient);
    sim.tilt = true; toast(tr('傾斜操控：左右傾＝轉彎，上緣往自己＝爬升', 'Tilt left or right to turn. Tip the top edge toward you to climb'));
  } else {
    removeEventListener('deviceorientation', onOrient);
    sim.tilt = false; tilt.x = tilt.y = 0; toast(tr('改回拖曳操控', 'Back to drag control'));
  }
  b.classList.toggle('on', sim.tilt);
}
// 切到別的 App 時自動暫停
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    voicePanel.stop();
    if (sim.started && !sim.paused) { sim.paused = true; sim.autoPaused = true; }
    sim.audio.suspend();
  } else {
    if (!sim.paused || sim.autoPaused) { sim.audio.resume(); }
    if (sim.autoPaused) { sim.paused = false; sim.autoPaused = false; }
  }
});

const pauseSheet = document.getElementById('pauseSheet');
const voicePanel = setupVoicePanel(tr, () => casual.clips);
document.querySelector('[data-c="voice"]').setAttribute('aria-pressed','true');
function pause(on) {
  if (shownResult) return;
  sim.paused = on;
  keys.clear(); tapped.clear(); drag.active = false;
  if (on) {
    const status = sim.cinema ? tr('療癒飛行', 'Cinematic') : sim.casual ? (sim.autoFly ? tr('自動飛行', 'Autopilot') : tr('輕鬆飛行', 'Casual')) : tr('專業模式', 'Professional');
    document.getElementById('pauseInfo').textContent = `${tr(ORIGINS[sim.plan.origin].zh, ORIGINS[sim.plan.origin].city)} → ${cityName(DESTS[ap.dest])} · ${status}${tr('。結束本次飛行將放棄未結算的分數。', '. If you end the flight now, you lose this score.')}`;
    document.getElementById('taskReport').innerHTML = sim.casual ? missionsFor(sim.plan).map(([id,mission]) => {
      const m = missionText(id, mission);
      const done = casual.completed.has(id);
      const detail = id === 'explore' ? sim.photoStops.size+'/'+casual.stops.length : id === 'low' ? Math.min(2,casual.lowHits)+'/2' : '';
      return `<div class="task"><b>${done ? CHECK_SVG : RING_SVG}${m.title}</b><em>${done ? tr('完成', 'Done') : detail}</em><small>${m.hint}</small></div>`;
    }).join('') : '';
    voicePanel.section.hidden = !sim.casual || sim.cinema;
    pauseSheet.showModal();
    sim.audio.suspend();
  } else {
    voicePanel.stop();
    voicePanel.section.open = false;
    pauseSheet.close();
    sim.audio.resume();
  }
}
pauseSheet.oncancel = (e) => { e.preventDefault(); pause(false); };

sim.fade = (cb) => {
  const f = document.getElementById('fade');
  f.classList.add('on');
  setTimeout(() => { fx.reset(); cb(); setTimeout(() => f.classList.remove('on'), 150); }, 480);
};
// 拍照：把當下畫面加上浮水印，可分享或下載
// Both the downloadable snapshot and passport use the same bilingual caption.
// Keep credits on their own baseline, even on a portrait phone.
function labelPhoto(g, w, h, shot) {
  const tall=h>w;
  const unit=Math.min(w/1000,h/480);
  const badge=flightEmblem();
  g.save();
  g.translate(0,h);
  g.scale(unit,unit);
  const width=w/unit, height=tall ? 142 : 85, size=tall ? 76 : 49;
  const wash=g.createLinearGradient(0,-height*1.6,0,0);
  wash.addColorStop(0,'#00272500');
  wash.addColorStop(.54,'#002723ad');
  wash.addColorStop(1,'#002723eb');
  g.fillStyle=wash; g.fillRect(0,-height*1.6,width,height*1.6);
  g.drawImage(badge,28,-height*.54-size*.5,size,size);
  const x=40+size, location=shot ? stopName(shot.name) : cityName(DESTS[ap.dest]);
  const line=(text,px,y,color,align='left')=>{
    g.fillStyle=color;
    g.font=(align==='left' ? '600 ' : '500 ')+px+'px system-ui, "PingFang TC", sans-serif';
    g.textAlign=align; g.textBaseline='middle';
    g.fillText(text,align==='left' ? x : width-28,y,align==='left' ? width*.49-x : width*.49-28);
  };
  line('SecTools Airlines',tall ? 25 : 15,-height*.7,'#b9efdf');
  line(location,tall ? 37 : 24,-height*.36,'#fffdf3');
  line(sim.plan.origin+'   →   '+ap.dest,tall ? 31 : 20,-height*.74,'#ffdb9c','right');
  line('airplane.sectools.tw',tall ? 21 : 13,-height*.47,'#fffdf4','right');
  if (scene.userData.streetSource) {
    line('© OpenStreetMap contributors · openstreetmap.org/copyright',tall ? 17 : 12,-height*.22,'#d5e7e1','right');
  }
  g.restore();
}

function takePhoto(postcard = false) {
  const shot = casual.tour;
  if (postcard && (!shot || casual.stage !== 'cruise' || sim.photoStops.has(shot.name))) return;
  if (postcard && sim.camMode === 6) { selectCamera(5); return; }
  if (postcard && sim.camMode !== 0 && sim.camMode !== 5) { sim.camMode = 0; sim.resetCam = true; return; }
  renderer.render(scene, camera);
  const src = renderer.domElement;
  const w = src.width, h = src.height;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  labelPhoto(g,w,h,sim.camMode === 6 ? null : shot);
  if (!sim.cinema) {
    const flash = document.getElementById('flash');
    flash.classList.remove('on'); void flash.offsetWidth;
    flash.classList.add('on');
    sim.audio.shutter();
  }
  achieve('photo');
  if (postcard) {
    const points = Math.abs(shot.elapsed - SHOT_SECONDS / 2) <= 2 ? 300 : 100;
    casual.score += points;
    const url = c.toDataURL('image/jpeg', .88);
    sim.photoStops.set(shot.name, url);
    const photos = sim.photoStops;
    storePhoto(shot.name,url,ap.dest,todayKey()).catch(() => {
      if (sim.photoStops === photos) document.getElementById('albumStatus').textContent = tr('無法寫入圖鑑，請在離開前下載照片。', 'Could not save to the album. Download your photos before leaving.');
    });
    if (photos.size === casual.stops.length) casual.complete('explore');
    document.getElementById('capture').disabled = true;
    document.getElementById('shootLabel').textContent = tr('已收進相簿', 'Saved');
    casual.flashText = `${points === 300 ? 'PERFECT' : tr('取景成功', 'Nice shot')} +${points}`;
    casual.flashCol = '#ffde63'; casual.flash = 1;
    return;
  }
  c.toBlob(async (blob) => {
    if (!blob) { toast(tr('照片無法儲存，請再試一次', 'Could not save. Try again.')); return; }
    const file = new File([blob], `sectools-airlines-${Date.now()}.jpg`, { type: 'image/jpeg' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: tr('資安航空', 'SecTools Airlines'), text: tr(`我在資安航空飛向${DESTS[ap.dest].zh} ${HOME}`, `Flying to ${DESTS[ap.dest].city} with SecTools Airlines ${HOME}`) }); return; }
    } catch (error) { if (error.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast(tr('照片已儲存', 'Photo saved'));
  }, 'image/jpeg', 0.9);
}

function applyLivery() {
  const col = progress.livery().color;
  ac.mesh.userData.repaint?.(col);
  ac.mesh.traverse((o) => { if (o.material?.userData?.livery) o.material.color.setHex(col); });
}
applyLivery();

const TODS = ['day', 'dawn', 'sunset', 'night'];
function pickTime() {
  const { tod, weather } = sim.plan;
  const roll = Math.random();
  env.weather = weather === 'random' ? (roll < .35 ? 'rain' : roll > .7 && inSeason() ? 'snow' : 'clear') : weather === 'dynamic' ? 'clear' : weather;
  env.setTime(tod === 'random' ? TODS[Math.floor(Math.random() * 4)] : tod === 'story' ? lightAt(sim,'depart') : tod);
}

// 切換機型時保留既有機體與登機場景，反覆預覽不會重建模型。
const fleet = new Map([['narrow', ac.mesh]]);
const stands = new Map([['TPE:narrow', boarding]]);
ac.type = 'narrow';
function setPlane(type, origin) {
  const spec = PLANE_TYPES[type];
  if (ac.type !== type) {
    scene.remove(ac.mesh);
    if (!fleet.has(type)) {
      const mesh = buildAircraftModel(progress.livery().color, type);
      castShadows(mesh);
      fleet.set(type, mesh);
    }
    ac.mesh = fleet.get(type);
    ac.type = type;
    scene.add(ac.mesh);
  }
  const key = origin + ':' + type;
  if (stands.get(key) !== boarding) {
    scene.remove(boarding.group);
    if (!stands.has(key)) {
      const stand = new Boarding(scene, spec.scale, spec.pax, origin);
      castShadows(stand.group);
      stands.set(key, stand);
    }
    boarding = sim.boarding = stands.get(key);
    scene.add(boarding.group);
  }
  camScale = .75 + spec.scale * .25;
  ap.bankMax = spec.bank;
  casual.comfortK = spec.comfort;
  applyLivery();
}

let previewing = false;
export function previewStand(type, tod, weather, origin = 'TPE') {
  if (sim.started) return;
  const changed = ac.type !== type || boarding.rw.airport !== origin;
  setPlane(type, origin);
  if (!previewing || changed) boarding.start(ac);
  env.weather = ['rain', 'snow'].includes(weather) ? weather : 'clear';
  env.setTime(TODS.includes(tod) ? tod : 'day');
  if (!previewing) {
    previewing = true;
    sim.paused = false;
    frame();
  }
}

export function startGame(plan) {
  const easy = plan.mode !== 'pro';
  sim.plan = plan;
  sim.daily = !!plan.seed;
  sim.ctrl = progress.data.ctrl || 'drag';
  document.body.classList.toggle('btnmode', sim.ctrl === 'buttons');
  ap.setRoute(plan.dest, plan.origin);
  document.getElementById('hOrigin').textContent = plan.origin;
  ac.dest = plan.dest;
  setPlane(plan.plane, plan.origin);
  const spec = PLANE_TYPES[ac.type];
  sim.casual = easy;
  document.body.classList.toggle('casual', easy);
  document.body.classList.toggle('pro', !easy);
  camera.clearViewOffset();
  sim.started = true;
  ac.rollRateMax = easy ? spec.roll : 0.26;

  document.body.classList.add('playing');
  // 電腦版：開場自動秀一次鍵盤說明
  if (plan.mode === 'casual' && progress.data.intro==='runway' && matchMedia('(pointer: fine)').matches) {
    const kb = document.getElementById('kbHelp'); kb.classList.add('show');
    clearTimeout(sim.kbT); sim.kbT = setTimeout(() => kb.classList.remove('show'), 9000);
  }
  beginFlight(false);
  if (!previewing) frame();
}

function setAuto(on) {
  sim.autoFly = on;
  if (!on && sim.casual && (sim.camMode===2 || sim.camMode>=5) && !casual.tour) {
    sim.camMode=0;
    sim.resetCam=true;
    orbitPointers.clear();
  }
  if (on) {
    sim.autoUsed = true;
    kbAxis.x = kbAxis.y = 0;
    if (sim.tilt) toggleTilt(document.querySelector('[data-c="tilt"]'));
  }
  const btn = document.querySelector('[data-c="auto"]');
  btn.classList.toggle('on', on);
  btn.setAttribute('aria-pressed', String(on));
  document.body.classList.toggle('auto', on);
}

const still = matchMedia('(prefers-reduced-motion: reduce)');
let hintTimer;
function setCinema(on) {
  sim.cinema = sim.audio.cinema = on;
  sim.cutTime = 0;
  sim.cutStage = '';
  sim.camMode = 0;
  sim.resetCam = true;
  drag.active = false;
  keys.clear(); tapped.clear();
  document.body.classList.toggle('cinema', on);
  const hint = document.getElementById('cinemaHint');
  clearTimeout(hintTimer);
  hint.classList.toggle('show',on);
  if (on) {
    setAuto(true);
    document.getElementById('jumpSheet').classList.add('hidden');
    sim.audio.pa.cancel();
    hintTimer = setTimeout(() => hint.classList.remove('show'), 3300);
  }
}
const enterFilm = document.getElementById('filmConfirm');
document.getElementById('filmStart').onclick = () => {
  enterFilm.close();
  setCinema(true);
};
enterFilm.onclose = () => {
  sim.paused = false;
  sim.audio.resume();
};
function toggleCinema() {
  if (sim.cinema) { setCinema(false); return; }
  if (sim.autoUsed || sim.jumped) { setCinema(true); return; }
  sim.paused = true;
  keys.clear(); tapped.clear();
  sim.audio.suspend();
  enterFilm.showModal();
}
function beginFlight(replay) {
  sim.audio.pa.cancel();
  orbitPointers.clear();
  sim.autoUsed = sim.jumped = false;
  sim.paused = false;
  sim.camMode = 0;
  sim.timeScale = 1;
  sim.resetCam = true;
  sim.briefT = sim.boardCamT = 0;
  sim.photoStops = new Map();
  document.getElementById('albumStatus').textContent = '';
  document.getElementById('result').querySelector('.sheet').scrollTop = 0;
  document.getElementById('album').replaceChildren();
  document.getElementById('jumpSheet').classList.add('hidden');
  keys.clear(); tapped.clear();
  drag.active = false;
  kbAxis.x = kbAxis.y = ap.assist.x = ap.assist.y = 0;
  acc = 0;
  setAuto(sim.plan.mode === 'auto');
  setCinema(sim.plan.mode === 'cinema');
  pickTime(); applyLivery(); eggs.resetFlight();
  winter.start(!!sim.plan.event);
  sim.audio.festive = !!sim.plan.event;
  boarding.stop();
  const startRunway = boarding.rw;
  ac.placeOnRunway(startRunway, -1);
  ac.t = 0; ac.ias = 0; ac.tas = 0; ac.mach = 0;
  Object.assign(ap, { ap: false, athr: false, lat: 'HDG', vert: 'ALT', appArmed: false, wp: 1, hdg: startRunway.heading, assistGain: 0, prevIas: null });
  if (!sim.casual) { toast(tr('油門 R 推到 100%，速度 150 kt 時按 S/↓ 拉起', 'Hold R for full thrust. At 150 kt, pull up with S or ↓')); return; }
  casual.daily = sim.plan.seed || 0;
  casual.reset();
  if (sim.daily || replay || (sim.plan.intro ?? (sim.autoFly ? 'runway' : progress.data.intro)) === 'runway') casual.startTakeoff();
  else { boarding.start(ac); casual.setStage('boarding'); }
}
document.querySelectorAll('[data-jump]').forEach((b) => b.addEventListener('click', () => {
  document.getElementById('jumpSheet').classList.add('hidden');
  sim.jumped = true;
  casual.fadeTo(() => casual.jumpTo(b.dataset.jump));
}));
// 工具列滑鼠提示加上快捷鍵
{ const K = { pause: 'P', cam: 'C', voice: 'V', music: 'M', auto: 'O', jump: 'J', photo: 'F' };
  document.querySelectorAll('#cbar [data-c]').forEach((b) => { if (K[b.dataset.c]) b.title = `${b.getAttribute('aria-label')}${tr('（', ' (')}${K[b.dataset.c]}${tr('）', ')')}`; }); }
document.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => {
  const c = b.dataset.c;
  views.close();
  if (c === 'cinema') toggleCinema();
  if (c === 'cam') cycleCam();
  if (c === 'skip') { if (casual.stage === 'cruise') casual.fadeTo(() => casual.toApproach()); else casual.skipBriefing(); }
  if (c === 'music') { sim.audio.musicOn = !sim.audio.musicOn; b.classList.toggle('off', !sim.audio.musicOn); }
  if (c === 'tilt') { if (sim.autoFly) setAuto(false); toggleTilt(b); }
  if (c === 'capture') takePhoto(true);
  if (c === 'photo') takePhoto((sim.camMode === 0 || sim.camMode === 5) && !!casual.tour && !sim.photoStops.has(casual.tour.name));
  if (c === 'auto') {
    setAuto(!sim.autoFly);
    toast(sim.autoFly ? tr('自動飛行已開啟，本趟不列入紀錄', 'Autopilot on. This flight will not set a record') : tr('自動飛行已關閉', 'Autopilot off'));
  }
  if (c === 'jump') document.getElementById('jumpSheet').classList.toggle('hidden');
  if (c === 'pause' || c === 'resume') pause(c === 'pause');
  if (c === 'menu') {
    voicePanel.stop();
    sim.audio.pa.cancel();
    location.reload();
  }
  if (c === 'voice') {
    sim.voice = !sim.voice; b.classList.toggle('off', !sim.voice);
    b.setAttribute('aria-pressed',String(sim.voice));
    sim.audio.pa.setMuted(!sim.voice);
    toast(sim.voice ? tr('語音廣播開啟，可在暫停選單試聽','Voice on. Preview voices in Pause.') : tr('語音廣播關閉','Voice off'));
  }
  b.blur();
}));

function restart() {
  fx.reset();
  beginFlight(true);
  document.getElementById('result').classList.add('hidden');
  shownResult = false;
}
document.getElementById('againBtn').addEventListener('click', restart);

let shownResult = false;
let lastShare = '';
document.getElementById('shareBtn').addEventListener('click', async () => {
  const url = HOME;
  try {
    if (navigator.share) await navigator.share({ title: tr('飛向日本｜資安航空', 'Fly to Japan | SecTools Airlines'), text: lastShare, url });
    else { await navigator.clipboard.writeText(`${lastShare} ${url}`); toast(tr('已複製分享文字', 'Copied to clipboard')); }
  } catch { /* 使用者取消分享 */ }
});

function showResult() {
  if (shownResult) return;
  shownResult = true;
  if (ac.crashed) sim.audio.pa.cancel();
  views.close();
  document.body.classList.remove('seat-clean');
  if (sim.cinema) setCinema(false);
  const completed = [...casual.completed];
  arrivalReport(sim, completed);
  document.getElementById('toast').classList.remove('show');
  sim.timeScale = 1;
  const el = document.getElementById('result');
  const title = el.querySelector('h2'), body = el.querySelector('p');
  const welcome = tr(`歡迎來到${DESTS[ap.dest].zh}！`, `Welcome to ${DESTS[ap.dest].city}!`);
  document.getElementById('rExtra').innerHTML = '';
  document.getElementById('rStars').innerHTML = '';
  if (sim.casual && !ac.crashed) {
    const vs = Math.round(ac.landed.vs);
    const [bonus, grade] = casual.landingBonus(vs);
    const comfortBonus = Math.round(casual.comfort * 5);
    const missionBonus = completed.reduce((sum,id) => sum + MISSIONS[id].points,0);
    const total = casual.score + bonus + comfortBonus + missionBonus;
    const stars = casual.stars(vs);
    const coins = casual.coinsGot + Math.floor(total / 200);
    const assisted = sim.autoUsed || sim.jumped;          // 自動飛行或跳關：不列入紀錄
    const best = assisted ? (progress.addCoins(coins), false) : progress.finishFlight(total, coins);
    const dailyBest = sim.daily && !assisted ? progress.dailyBest(total) : false;
    if (vs > -300) sim.audio.applause(vs > -150 ? 5 : 3);
    if (!assisted) {
      achieve('first');
      if (vs > -150) achieve('butter');
      if (casual.bestCombo >= 10) achieve('combo10');
      if (casual.total && casual.hits === casual.total) achieve('allrings');
      if (casual.perfects >= 5) achieve('perfect5');
      if (env.mode === 'night') achieve('night');
      if (env.mode === 'dawn') achieve('dawn');
      if (env.weather === 'rain') achieve('rain');
      if (env.weather === 'snow') achieve('snow');
      if (sim.daily) achieve('daily');
      if (progress.data.flights >= 10) achieve('veteran');
      if (casual.comfort >= 95) achieve('comfort');
      if (ap.dest === 'KIX') achieve('kix');
      if (ap.dest === 'OKA') achieve('oka');
      const flown = new Set([...(progress.data.routes || []), ap.dest]);
      progress.data.routes = [...flown]; progress.save();
      if (flown.size >= 3) achieve('allroutes');
      if (Object.keys(DESTS).every(code => flown.has(code))) achieve('japan');
    }
    const newPaint = sim.plan.event && !sim.jumped && progress.giveWinter();
    title.innerHTML = welcome + (assisted ? `<span class="autoTag">${sim.autoUsed ? tr('自動飛行', 'Autopilot') : tr('跳關', 'Skipped')}${tr('・不列入紀錄', ' · Not ranked')}</span>` : '');
    body.innerHTML = `${grade}${tr('・乘客滿意', ' · Comfort')} +${comfortBonus}<b>${total.toLocaleString()}</b>`;
    document.getElementById('rStars').innerHTML = `
      <div class="stars">${[1, 2, 3].map((i) => `<span class="${i <= stars ? 'on' : ''}" style="animation-delay:${i * 0.18}s">${STAR_SVG}</span>`).join('')}</div>`;
    document.getElementById('rExtra').innerHTML = `
      ${sim.daily ? `<div class="badge">${tr('今日挑戰', 'Daily flight')}${dailyBest ? tr(' 新紀錄！', ': new best!') : `${tr('・今天最佳', " · Today's best")} ${(progress.data.daily?.date === todayKey() ? progress.data.daily.best : 0).toLocaleString()}`}</div>` : best ? `<div class="badge">${tr('新紀錄！', 'New record!')}</div>` : progress.data.best ? `<div class="muted">${tr('最佳紀錄', 'Best score')} ${progress.data.best.toLocaleString()}</div>` : ''}
      <div class="stats">
        <div><b>${casual.hits}/${casual.total}</b><span>${tr('穿環', 'Rings')}</span></div>
        <div><b>${casual.perfects}</b><span>PERFECT</span></div>
        <div><b>×${casual.bestCombo || 0}</b><span>${tr('最高連擊', 'Combo')}</span></div>
        <div><b>${Math.round(casual.comfort)}%</b><span>${tr('滿意度', 'Comfort')}</span></div>
        <div><b>+${coins}</b><span>${tr('金幣', 'Coins')}</span></div>
      </div>${newPaint ? `<p class="newPaint"><i></i>${tr('獲得限定塗裝「聖誕紅」，下次起飛就會套用', 'New livery: Christmas red. It is on your plane for the next flight')}</p>` : ''}`;
    lastShare = tr(`${sim.daily ? `今日挑戰（${todayKey()}）` : sim.plan.event ? '聖誕夜航！' : ''}我開資安航空從${ORIGINS[sim.plan.origin].zh}飛到${DESTS[ap.dest].zh}，拿到 ${stars} 顆星、${total.toLocaleString()} 分！你也來試試：`,
      `${sim.daily ? `Daily flight ${todayKey()}: ` : sim.plan.event ? 'Christmas flight! ' : ''}I flew SecTools Airlines from ${ORIGINS[sim.plan.origin].city} to ${DESTS[ap.dest].city} and got ${stars} ${stars === 1 ? 'star' : 'stars'} and ${total.toLocaleString()} points. Your turn:`);
    document.getElementById('shareBtn').classList.remove('hidden');
    refreshCoins();
  } else if (ac.crashed) {
    title.textContent = tr('飛行中止', 'Flight ended');
    body.textContent = ac.crashReason;
  } else {
    const t = ac.landed;
    const vs = Math.round(t.vs);
    const grade = vs > -120 ? tr('奶油般完美！', 'Smooth as butter!') : vs > -240 ? tr('漂亮的落地', 'Nice landing') : vs > -400 ? tr('略重但安全', 'A bit firm, but safe') : tr('重落地，乘客受驚', 'Hard landing. That woke everyone up');
    const mins = Math.round(t.time / 60);
    title.textContent = welcome;
    body.innerHTML = tr(`${grade}<br>接地垂直速度 ${vs} fpm ・ 接地速度 ${Math.round(t.ias)} kt<br>跑道 ${t.rw.id} ・ 飛行時間 ${Math.floor(mins / 60)} 小時 ${mins % 60} 分`,
      `${grade}<br>Touchdown at ${vs} fpm and ${Math.round(t.ias)} kt<br>Runway ${t.rw.id} · Flight time ${Math.floor(mins / 60)} h ${mins % 60} min`);
  }
  if (!sim.casual || ac.crashed) document.getElementById('shareBtn').classList.add('hidden');
  if (sim.photoStops.size) {
    const album = document.getElementById('album');
    const caption = document.createElement('small');
    caption.textContent = `${tr('旅途相片', 'Photos')} ${sim.photoStops.size}/${casual.stops.length} · ${tr('點選照片下載', 'Select one to download')}`;
    album.append(caption);
    for (const [name, url] of sim.photoStops) {
      const link = document.createElement('a'), img = new Image();
      link.href = img.src = url; link.download = `SecTools-${stopName(name)}.jpg`;
      img.alt = stopName(name); link.append(img); album.append(link);
    }
  }
  el.classList.remove('hidden');
}

// ───── 主迴圈 ─────
const clock = new THREE.Clock();
const FIXED = 1 / 120;
let acc = 0;
const camPos = new THREE.Vector3(), camTarget = new THREE.Vector3();
const smoothCam = new THREE.Vector3();
let camInit = false;
let camRoll = 0;
const camFwd = new THREE.Vector3(0, 0, -1);

const kbAxis = { x: 0, y: 0 };
function readControls(dt) {
  const k = (...ks) => ks.some((x) => keys.has(x) || tapped.has(x));
  if (sim.casual) {
    if (sim.cinema || casual.stage !== 'climb' && casual.stage !== 'approach') {
      // 看風景、滑行及起降時沒有穿環操控，觸碰螢幕不應解除下一段的自動穿環。
      drag.active = false;
      kbAxis.x = kbAxis.y = ap.assist.x = ap.assist.y = 0;
      tapped.clear();
      return;
    }
    // 鍵盤：按住時逐漸加大舵量（約 0.35 秒到滿），放開時較快回中，轉向更細膩不會一下甩太多
    const kx = (k('d', 'arrowright') ? 1 : 0) - (k('a', 'arrowleft') ? 1 : 0);
    const ky = (k('w', 'arrowup') ? 1 : 0) - (k('s', 'arrowdown') ? 1 : 0);
    const ramp = (cur, tgt) => { const r = (tgt === 0 || Math.sign(tgt) !== Math.sign(cur) ? 6 : 3) * dt; return cur + Math.max(-r, Math.min(r, tgt - cur)); };
    kbAxis.x = ramp(kbAxis.x, kx); kbAxis.y = ramp(kbAxis.y, ky);
    if (Math.abs(kbAxis.x) < 0.02 && !kx) kbAxis.x = 0;
    if (Math.abs(kbAxis.y) < 0.02 && !ky) kbAxis.y = 0;
    let x = kbAxis.x, y = kbAxis.y;
    const portrait = innerHeight > innerWidth;
    const R = sim.stickR = portrait ? 46 : 60;           // 直式手機：拇指移動距離小，搖桿更靈敏
    if (drag.active) {
      // 浮動搖桿：拇指拖超過範圍時，中心跟著移動，反向操作不用拖回原點
      const dx = drag.x - drag.ox, dy = drag.y - drag.oy;
      if (Math.abs(dx) > R) drag.ox = drag.x - Math.sign(dx) * R;
      if (Math.abs(dy) > R) drag.oy = drag.y - Math.sign(dy) * R;
      const dead = (v) => Math.sign(v) * Math.max(0, (Math.abs(v) - 0.08) / 0.92);
      x += dead((drag.x - drag.ox) / R);
      y += dead(-(drag.y - drag.oy) / R) * (portrait ? 0.8 : 1);   // 往上拖＝爬升
    }
    if (sim.tilt) { x += tilt.x; y += tilt.y; }
    // 點按畫面不會誤斷開，方向鍵、傾斜或確實拖曳時才交還操控。
    if (sim.autoFly && (kx || ky || Math.abs(x) > .12 || Math.abs(y) > .12)) {
      setAuto(false);
      sim.camMode = 0; sim.resetCam = true;
      toast(tr('已接手穿環操控', 'You have control'));
    }
    if (sim.autoFly) {
      ap.assist.x = ap.assist.y = 0;
      tapped.clear();
      return;
    }
    // 瞄準輔助：操控時把飛機拉向圓環；直式手機高度輔助更強，玩家專心左右轉就好
    const steering = drag.active || sim.tilt || x || y;
    if (steering && casual.ring) {
      const r = casual.ring, rel = r.c.clone().sub(ac.pos);
      const lat = rel.x * -r.n.z + rel.z * r.n.x;
      const latV = ac.vel.x * -r.n.z + ac.vel.z * r.n.x;           // 側向速度，用來阻尼避免左右來回晃
      x += Math.max(-0.3, Math.min(0.3, lat / 250 - latV / 45));
      const vk = portrait ? 0.7 : 0.4;
      y += Math.max(-vk, Math.min(vk, rel.y / 70 - ac.vel.y / 30));
    }
    const sm = (cur, tgt) => cur + (Math.max(-1, Math.min(1, tgt)) - cur) * Math.min(1, dt * 10);
    ap.assist.x = sm(ap.assist.x, x);
    ap.assist.y = sm(ap.assist.y, y);
    tapped.clear();
    return;
  }
  const axis = (neg, pos) => (k(...pos) ? 1 : 0) - (k(...neg) ? 1 : 0);
  // S/↓ = 拉桿（機頭上），W/↑ = 推桿
  const pitch = axis(['w', 'arrowup'], ['s', 'arrowdown']) + touch.pitch;  // 搖桿往下拖 = 拉桿
  const roll = axis(['a', 'arrowleft'], ['d', 'arrowright']) + touch.roll;
  const yaw = axis(['q'], ['e']);
  const manual = Math.abs(pitch) > 0.05 || Math.abs(roll) > 0.05;
  if (ap.ap && manual) { ap.ap = false; toast(tr('自動駕駛已斷開（手動操縱）', 'Autopilot off. You have control')); }
  if (!ap.ap) {
    const s = (cur, tgt, rate) => cur + Math.max(-rate * dt, Math.min(rate * dt, tgt - cur));
    ac.input.pitch = s(ac.input.pitch, Math.max(-1, Math.min(1, pitch)), 3);
    ac.input.roll = s(ac.input.roll, Math.max(-1, Math.min(1, roll)), 4);
    ac.input.yaw = s(ac.input.yaw, yaw, 3);
  }
  if (k('r', 'shift')) { ac.throttle = Math.min(1, ac.throttle + dt * 0.5); if (ap.athr) { ap.athr = false; toast(tr('自動油門斷開', 'Autothrottle off')); } }
  if (k('f', 'control')) { ac.throttle = Math.max(0, ac.throttle - dt * 0.5); if (ap.athr) { ap.athr = false; toast(tr('自動油門斷開', 'Autothrottle off')); } }
  ac.brakesHeld = k(' ');
  tapped.clear();
}

function updateCamera(dt) {
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(ac.quat);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(ac.quat);
  const mode = sim.casual && casual.stage === 'boarding' ? 0 : sim.camMode;
  ac.mesh.visible = mode !== 1;
  if (mode !== sim.viewMode) {
    view.parentElement.classList.toggle('orbit',mode===2);
    document.body.classList.toggle('at-window',mode>=5);
    document.body.classList.toggle('on-deck',mode===1);
    document.body.classList.remove('seat-clean');
    if (mode!==2) orbitPointers.clear();
    sim.viewMode=mode;
  }
  if (mode !== sim.controlsMode || casual.stage !== sim.controlsStage || sim.autoFly !== sim.controlsAuto) {
    views.sync();
    sim.controlsMode = mode;
    sim.controlsStage = casual.stage;
    sim.controlsAuto = sim.autoFly;
  }
  const touring = mode === 0 && sim.casual && casual.tour;
  if (!sim.started) {
    sim.menuT = (sim.menuT || 0) + (still.matches ? 0 : dt);
    const a = .75 + Math.sin(sim.menuT * .06) * .45;
    const runway = new THREE.Vector3(boarding.rw.dirX, 0, boarding.rw.dirZ);
    const side = new THREE.Vector3(-runway.z, 0, runway.x);
    const center = ac.pos.clone().addScaledVector(side, -6);
    // 留出玻璃選單的空間，直式把飛機移到標題與面板之間。
    const landscape = innerWidth >= 600 && innerHeight <= 575;
    const compact = innerWidth <= 900 && !landscape;
    const radius = (compact ? Math.max(50,36/camera.aspect) : 46) * PLANE_TYPES[ac.type].scale;
    camera.fov = compact ? 80 : 65;
    const shiftX = compact ? 0 : landscape ? .24 : .18;
    const shiftY = compact ? .5 - Math.max(.24, 175/innerHeight) : landscape ? .015 : -.073;
    camera.setViewOffset(innerWidth, innerHeight, innerWidth*shiftX, innerHeight*shiftY, innerWidth, innerHeight);
    camera.position.copy(center).addScaledVector(side, -Math.cos(a) * radius)
      .addScaledVector(runway, Math.sin(a) * radius).setY(ac.pos.y + 9 + Math.sin(sim.menuT * .09) * 3);
    camera.up.set(0, 1, 0);
    camera.lookAt(center.x, ac.pos.y - 1, center.z);
    camInit = false;
  } else if ((mode === 0 || sim.cinema) && sim.casual && ['pushback','taxi','briefing','lineup','arriving','parked'].includes(casual.stage)) {
    // A low apron tracking shot, following the nose through each turn.
    const push=casual.stage==='pushback', hold=casual.stage==='briefing';
    const park=casual.stage==='parked' || casual.stage==='arriving' && casual.taxi.length-casual.taxi.distance<110;
    const turn=casual.stage==='lineup';
    const f=fwd.setY(0).normalize(), side=new THREE.Vector3(-f.z,0,f.x);
    sim.briefT=(sim.briefT||0)+dt;
    const angle=push ? 2.40 : park ? -.54 : hold ? 1.2+.35*Math.cos(sim.briefT*.15) : turn ? -.43 : -.77;
    const dist=(push?48:park?62:hold?58:65)*Math.max(.94,ac.mesh.scale.x)*Math.max(1,.86/camera.aspect);
    camera.position.copy(ac.mesh.position).addScaledVector(f,-dist*Math.cos(angle)).addScaledVector(side,dist*Math.sin(angle));
    camera.position.y+=dist*(push ? .18:park ? .215:hold ? .14:.32);
    camera.up.set(0,1,0);
    camera.lookAt(camTarget.copy(ac.mesh.position).addScaledVector(f,push?5:hold?0:10));
    camera.fov=camera.aspect<1?72:49;
    camInit=false;
  } else if (sim.cinema && casual.stage!=='boarding') {
    if (casual.stage !== sim.cutStage) { sim.cutTime = 0; sim.cutStage = casual.stage; }
    sim.cutTime += dt;
    filmCamera(camera, ac, casual, sim.cutTime, still.matches);
    camInit = false;
  } else if (touring) {
    scenicCamera(camera, ac, casual.tour.target);
    camInit = false;
  } else if (sim.casual && casual.stage === 'boarding') {
    const b=boarding, scale=Math.max(.94,b.sc);
    sim.boardCamT=(sim.boardCamT||0)+dt;
    const sweep=still.matches ? 0 : Math.sin(sim.boardCamT*.15);
    const distance=Math.max(1,.93/camera.aspect);
    camera.position.copy(b.W(-36*distance*scale,11*scale,(-29*distance+6*sweep)*scale));
    camera.up.set(0,1,0);
    camera.lookAt(b.W(-5*scale,3*scale,-8*scale));
    camera.fov=camera.aspect<1?67:48;
    camInit=false;
  } else if (mode === 0) {
    // 追蹤：位於飛機後上方，平滑跟隨航向
    const hdgFwd = new THREE.Vector3(fwd.x, 0, fwd.z).normalize();
    // 鏡頭方向慢半拍跟上：轉彎時看得到飛機往旁邊偏、機身傾斜，而不是整個世界在轉
    if (!camInit || sim.resetCam) camFwd.copy(hdgFwd);
    camFwd.lerp(hdgFwd, Math.min(1, dt * (sim.casual ? 0.9 : 2.5) * Math.max(1, sim.timeScale))).normalize();
    // Leave both wing tips inside the frame even on tall, narrow phones.
    const fit = 23 * ac.mesh.scale.x / (Math.tan((camera.aspect<1 ? 80 : 65) * Math.PI / 360) * camera.aspect);
    const range = Math.max(orbit.dist * camScale,fit);
    const desired = ac.pos.clone().addScaledVector(camFwd, -range).add(new THREE.Vector3(0, range * .18 + 3 * camScale, 0));
    if (!camInit || sim.resetCam || smoothCam.distanceTo(desired) > 800) { smoothCam.copy(desired); camInit = true; sim.resetCam = false; }
    const ky = sim.casual && sim.timeScale <= 2 ? 1.6 : 4;          // 高度方向跟得慢一點，爬升／下降時飛機會在畫面上移動
    const kk = Math.min(1, dt * 4 * Math.max(1, sim.timeScale));
    const prevY = smoothCam.y;
    smoothCam.lerp(desired, kk);
    smoothCam.y = prevY + (desired.y - prevY) * Math.min(1, dt * ky * Math.max(1, sim.timeScale));
    camera.position.copy(smoothCam);
    camera.up.set(0, 1, 0);
    // 視線略往下，讓飛機位於畫面中上方、不被下方儀表遮住
    camera.lookAt(camTarget.copy(ac.pos).addScaledVector(camFwd, range * .85).add(new THREE.Vector3(0, -range * (!sim.casual ? 0.36 : camera.aspect < 1 ? -0.05 : 0.12), 0)));
    // 鏡頭只輕微跟著坡度傾斜，保留飛機本身的傾斜感
    if (sim.casual) { camRoll += (-ac.attitude().bank * 0.08 - camRoll) * Math.min(1, dt * 2); camera.rotateZ(camRoll); }
    // 直式手機：視線抬高，飛機在畫面下方、前方空間較多
  } else if (mode >= 5) {
    const side = mode === 5 ? -1 : 1;
    const portrait = camera.aspect < 1;
    const target = side === -1 && casual.tour?.target;
    // For steep island flybys, use a seat ahead of the nacelle. Use the
    // planned geometry so the seat stays fixed as the landmark passes by.
    const stop = target && casual.stops[casual.tour.index];
    const steep = stop ? THREE.MathUtils.smoothstep((stop.altitude-stop.height)/stop.range,.34,.61) : 0;
    const seat = new THREE.Vector3(side*2.28,1.84,(portrait ? -2.82 : -5.6) - 5.1*steep)
      .multiplyScalar(ac.mesh.scale.x).applyQuaternion(ac.quat);
    camera.position.copy(ac.mesh.position).add(seat);
    camera.up.copy(up);
    const look = target
      ? target.clone().sub(camera.position).normalize().applyAxisAngle(up,portrait ? .142 : .20)
      : new THREE.Vector3(13*side,-2.85,portrait ? 5.3 : 6.6).applyQuaternion(ac.quat);
    look.y += .12*steep;
    camera.lookAt(look.add(camera.position));
    camInit = false;
  } else if (mode === 4) {
    const portraitTour = camera.aspect < 1 && sim.casual && casual.tour;
    const seat = new THREE.Vector3(-2.23,portraitTour ? 1.86 : 1.55,portraitTour ? -3.3 : -5.8).multiplyScalar(ac.mesh.scale.x).applyQuaternion(ac.quat);
    camera.position.copy(ac.mesh.position).add(seat);
    camera.up.copy(up);
    if (sim.casual && casual.tour) {
      // Keep the landmark beside the wing as the aircraft passes the site.
      const toward = casual.tour.target.clone().sub(camera.position).normalize();
      toward.applyAxisAngle(up, portraitTour ? .15 : .23);
      camera.lookAt(toward.add(camera.position));
    } else {
      const through = new THREE.Vector3(-13,-3.15,7.4).applyQuaternion(ac.quat);
      camera.lookAt(through.add(camera.position));
    }
    camInit = false;
  } else if (mode === 1) {
    const ms = ac.mesh.scale.x;
    camera.position.copy(ac.pos.clone().add(new THREE.Vector3(0, 1.6 * ms + GEAR_H * (ms - 1), -17.5 * ms).applyQuaternion(ac.quat)));
    camera.quaternion.copy(ac.quat).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.08));
  } else if (mode === 2) {
    const scale=ac.mesh.scale.x;
    const heading=Math.atan2(-fwd.x,-fwd.z);
    const radius=orbit.radius * scale * 46 / Math.min(1,camera.aspect/1.56);
    const pitch=Math.max(orbit.pitch,Math.asin(THREE.MathUtils.clamp((3.6-ac.mesh.position.y)/radius,-1,1)));
    const off=new THREE.Vector3().setFromSphericalCoords(radius,Math.PI/2-pitch,heading+orbit.yaw);
    camera.position.copy(ac.mesh.position).add(off);
    camera.up.set(0,1,0);
    camera.lookAt(ac.mesh.position.x,ac.mesh.position.y+1.55*scale,ac.mesh.position.z);
    camera.fov=37;
    camInit=false;
  } else {
    // 地面觀察點：最近的跑道塔台，若太遠則放在前方
    let best = null, bd = Infinity;
    for (const r of runways) { const d = Math.hypot(r.cx - ac.pos.x, r.cz - ac.pos.z); if (d < bd) { bd = d; best = r; } }
    if (bd < 15000) camPos.set(best.cx - best.dirZ * 500, 75, best.cz + best.dirX * 500);
    else if (!camPos.userFly || camPos.distanceTo(ac.pos) > 4000) {
      camPos.copy(ac.pos).addScaledVector(fwd, 2500).add(new THREE.Vector3(150, -40, 0));
      camPos.userFly = true;
    }
    camera.position.copy(camPos);
    camera.position.y = Math.max(camera.position.y, terrainHeight(camera.position.x, camera.position.z) + 5);
    camera.up.set(0, 1, 0);
    camera.lookAt(ac.pos);
    camera.fov = THREE.MathUtils.clamp(65 * 300 / Math.max(300, camera.position.distanceTo(ac.pos)), 5, 65);
  }
  const baseFov = camera.aspect < 1 ? 80 : 65;   // 直式手機視野放寬
  // 速度越快視野越寬，增加衝刺感
  const spd = ac.vel.length();
  const wantFov = baseFov + Math.min(1, Math.max(0, (spd - 50) / 180)) * 7 + (sim.casual && casual.boostT > 0 ? 9 : 0);
  if (sim.started && !sim.cinema) {
    if (mode !== sim.lastCamera) {
      if (mode === 0 || mode === 1) camera.fov=wantFov;
      sim.lastCamera=mode;
    }
    if (touring) camera.fov = SCENIC_FOV;
    else if (mode >= 5) camera.fov = camera.aspect < 1 ? 86 : 58;
    else if (mode === 4) camera.fov = camera.aspect < 1 ? 79 : 67;
    else if (mode !== 3 && mode !== 2) camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 2);
  }
  // 起飛滾行與低空高速時輕微晃動
  if (!still.matches && !sim.cinema && mode !== 3 && mode !== 2 && sim.started && !sim.paused && sim.timeScale <= 4) {
    const agl = ac.pos.y - GEAR_H - 2;
    const k = (ac.onGround ? Math.min(1, spd / 70) * 0.12 : agl < 300 ? Math.min(1, spd / 150) * 0.05 : 0) + (sim.casual && casual.turbT > 0 ? 0.45 : 0);
    if (k > 0) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * k, (Math.random() - 0.5) * k, (Math.random() - 0.5) * k));
  }
  camera.updateProjectionMatrix();
  // 防止鏡頭鑽入地面
  camera.position.y = Math.max(camera.position.y, 1.5);
  sky.position.copy(camera.position);
  // 陰影跟著飛機，離開機場後停止更新。
  const focus = ac.pos;
  sun.position.copy(focus).addScaledVector(env.sunDir, 1000);
  sun.target.position.copy(focus);
  sun.target.updateMatrixWorld();
  // Keep the last runway shadow from being frozen onto the pavement.
  const low = ac.pos.y < 120;
  renderer.shadowMap.needsUpdate = low || !sim.high;
  sim.high = !low;
  if (renderer.shadowMap.needsUpdate) {
    // 把陰影相機對齊到貼圖像素格線，飛機移動時陰影邊緣不會抖動
    const texel = (SHADOW * 2) / sun.shadow.mapSize.x;
    const L = env.sunDir, upW = Math.abs(L.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const rX = new THREE.Vector3().crossVectors(upW, L).normalize(), rY = new THREE.Vector3().crossVectors(L, rX);
    const u = Math.round(focus.dot(rX) / texel) * texel, v = Math.round(focus.dot(rY) / texel) * texel, w = focus.dot(L);
    const snapped = rX.multiplyScalar(u).addScaledVector(rY, v).addScaledVector(L, w);
    sun.target.position.copy(snapped); sun.position.copy(snapped).addScaledVector(L, 1000);
    sun.target.updateMatrixWorld();
  }
}

let lastPreview = 0;
function frame(now = 0) {
  requestAnimationFrame(frame);
  if (!sim.started) {
    if (!document.querySelector('#menu.apron') || now - lastPreview < 1000/24 || document.querySelector('dialog[open]')) return;
    lastPreview = now;
  }
  const dt = Math.min(clock.getDelta(), 0.1);
  if (sim.started) adaptQuality(dt);
  if (sim.started && !sim.paused && !ac.crashed && !ac.landed) {
    readControls(dt);
    acc += dt * sim.timeScale;
    let n = 0;
    while (acc >= FIXED && n < 400) {
      if (sim.casual) {
        casual.step(FIXED);
        if (casual.stage === 'transit') { acc = 0; break; }
      }
      ap.update(ac, FIXED);
      const br = ac.brakes;
      if (ac.brakesHeld) ac.brakes = true;
      ac.step(FIXED);
      if (ac.brakesHeld) ac.brakes = br;
      acc -= FIXED; n++;
      if (ac.crashed || ac.landed) break;
    }
    // 慢的裝置追不上快轉時，丟掉積欠的時間，避免之後（例如轉到進場）一口氣補算造成瞬間衝向地面
    if (n >= 400 || acc > FIXED * 400) acc = 0;
    if (sim.timeScale > 4 && !casual.tour) {
      const agl = ac.pos.y - GEAR_H - terrainHeight(ac.pos.x, ac.pos.z);
      if (agl < 3000 * 0.3048 && casual.stage !== 'takeoff') { sim.timeScale = 4; if (!sim.casual) toast(tr('低高度：時間加速降為 x4', 'Low altitude: time slowed to x4')); }
    }
    if (!sim.casual && sim.plan.weather === 'dynamic') {
      // 專業模式沒有圓環，以離場距離觸發同一段陣雨。
      const origin = ap.route[0];
      const distance = Math.hypot(ac.pos.x - origin.x, ac.pos.z - origin.z);
      env.setWeather(distance > 7000 && distance < 24500 && ac.pos.y < 4000 ? 'rain' : 'clear');
    }
    if (ap.msg) { if (!sim.casual) toast(ap.msg); ap.msg = ''; }
  }
  if (ac.crashed || ac.landed) showResult();
  if (!sim.paused) taoyuan.update(Math.min(0.1, dt * (sim.started ? Math.min(sim.timeScale, 4) : 1)));
  if (!sim.paused) traffic.update(Math.min(1, dt * (sim.started ? sim.timeScale : 1)));
  env.update(clock.elapsedTime, sim.paused ? 0 : dt);
  if (sim.started && !sim.paused) eggs.update(dt * Math.min(sim.timeScale, 4), ac, env, casual.stage);
  if (sim.started && !sim.paused) winter.update(Math.min(.2, dt * Math.min(sim.timeScale, 4)), ac, casual);
  scenery.update(sim.paused ? 0 : dt * Math.min(sim.started ? sim.timeScale : 1, 8), env);
  if (!sim.started && !still.matches) boarding.update(dt, env.mode !== 'day');
  if (ac.touchdown && !sim.tdSmoke) { scenery.touchdown(ac); sim.tdSmoke = true; }
  if (!ac.touchdown) sim.tdSmoke = false;
  renderer.toneMappingExposure = env.exposure;
  ac.syncMesh(sim.paused || (!sim.started && still.matches) ? 0 : dt, env.mode);
  if (sim.casual && ac.taxiing && casual.stage!=='lineup') {
    ac.mesh.userData.landing.visible=false;
    ac.mesh.userData.strobe.visible=false;
  }
  if (!sim.started || (sim.casual && ['boarding','parked'].includes(casual.stage))) {
    ac.mesh.userData.landing.visible=false;
    ac.mesh.userData.strobe.visible=false;
    ac.mesh.userData.beacon.visible=false;
  }
  updateCamera(sim.paused ? 0 : dt);
  env.setView(camera.position);
  traffic.setView(camera.position);
  cockpit.update(dt, ac, ap, camera, sim.started && sim.viewMode === 1, env);
  cabin.update(sim.paused || still.matches ? 0 : dt, ac, env, sim.viewMode === 5 ? -1 : sim.viewMode === 6 ? 1 : 0);
  fx.updateRain(ac, camera, dt, sim.started && !sim.paused ? sim.timeScale : 0, env.rainLevel > .25 && sim.viewMode < 5);
  fx.updateSnow(ac, camera, sim.started && sim.paused ? 0 : dt, sim.started ? sim.timeScale : 1, env.snowLevel, env.mode === 'night');
  fx.updateTips(ac, camera, sim.started && !sim.paused ? dt * sim.timeScale : 0, sim.timeScale, env.weather === 'rain');
  terrain.update(camera.position, clock.elapsedTime);
  terrain.night.value = env.mode === 'night' ? 1 : env.mode === 'sunset' ? .32 : 0;
  const nextStop = sim.started && sim.casual && !sim.paused && (casual.tour || casual.stage === 'climb')
    ? casual.stops[(casual.tour?.index ?? -1) + 1] : null;
  sights.update(camera, env.mode, sim.paused || still.matches ? 0 : dt, terrain, sim.started && sim.casual ? casual.tour?.target : null, nextStop);
  fx.dim = sim.cinema || casual.tour || sim.camMode === 2 || sim.camMode >= 5 ? 0 : (env.mode === 'night' ? 0.35 : 1) * (sim.casual && casual.boostT > 0 ? 2.2 : 1);
  fx.update(ac, camera, dt, sim.started && !sim.paused ? dt * sim.timeScale : 0, sim.timeScale);
  if (sim.casual) {
    const showCourse = !sim.cinema && !casual.tour && !(sim.autoFly && sim.camMode > 1);
    if (casual.ring) casual.ring.mesh.visible = showCourse;
    for (const coin of casual.coins) coin.visible = showCourse;
    for (const capsule of eggs.capsules) if (!capsule.popped) capsule.mesh.visible = !sim.cinema && sim.camMode < 5;
  }
  renderer.render(scene, camera);
  if (!sim.started) return;
  if (sim.cinema && !sim.paused && casual.tour?.elapsed >= SHOT_SECONDS / 2 && !sim.photoStops.has(casual.tour.name)) takePhoto(true);
  const enginesOff=sim.casual && (casual.stage==='boarding' || casual.stage==='parked');
  sim.audio.update(ac.throttle, ac.vel.length(), sim.started && !sim.paused && !ac.crashed && !ac.landed && !enginesOff, env.weather === 'rain');
  if (sim.started && !sim.paused) sim.audio.pa.tick(dt);
  if (sim.casual) casual.drawHUD(hud, camera, drag, sim.paused ? 0 : dt);
  else { hud.draw(ac, ap, sim); updatePanel(); }
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
