import { departurePaths, arrivalPath, groundPosition, advanceGround } from './surface.js?v=20261230234456';
import { BRIEFING, CALLOUTS, flightVoices } from './voices.js?v=20261230234456';
import { courseArt, intercept, aimCue } from './markers.js?v=20261230234456';
// 輕鬆模式：自動起飛／巡航／降落，玩家只需拖曳讓飛機穿過金色圓環
import { en, guideText, missionText, stopName, t as tr } from './terminal-text.js?v=20261230234456';
import * as THREE from 'three';
import { RUNWAY_Y, terrainHeight } from './world.js?v=20261230234456';
import { GUIDES, MISSIONS, itinerary, lightAt } from './journeys.js?v=20261230234456';
import { DESTS, ORIGINS } from './geo.js?v=20261230234456';
import { SHOT_SECONDS, flyPast } from './tour.js?v=20261230234456';
import { GEAR_H, PLANE_TYPES } from './aircraft.js?v=20261230234456';

const D2R = Math.PI / 180, KT = 0.514444, FT = 0.3048;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const RINGS = { climb: 8, approach: 8 };   // 手機一局約 4 分鐘
const HIT_R = 85;
// 隨機偏移（左右隨機），讓玩家必須操控才能穿過
const offset = (min, max, rnd = Math.random) => (rnd() < 0.5 ? -1 : 1) * (min + rnd() * (max - min));
// 可重現的亂數（今日挑戰：每天所有人圓環位置相同）
export function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const GROUND_STAGES = new Set(['boarding','pushback','taxi','briefing','lineup','rollout','arriving','parked']);
const STAGE_TEXT = {
  boarding: tr('乘客登機中', 'Boarding'),
  pushback: tr('後推・啟動引擎', 'Pushback · Engine start'),
  taxi: tr('滑行・客艙安全示範', 'Taxi · Cabin briefing'),
  lineup: tr('進入跑道・對正中', 'Lining up'),
  transit: '…',
  briefing: tr('跑道外等候・安全示範', 'Holding short · Briefing'),
  takeoff: tr('起飛中…準備！', 'Taking off. Get ready!'),
  climb: tr('穿過金色圓環！', 'Fly through the gold rings'),
  cruise: tr('巡航觀景', 'Sightseeing'),
  approach: tr('跟著圓環對準跑道', 'Follow the rings to the runway'),
  rollout: tr('接地・自動煞車', 'Touchdown · Autobrake'),
  arriving: tr('滑回停機位 S2','Taxi to stand S2'),
  parked: tr('抵達 S2・已停妥', 'Parked at S2'),
};

// 英文廣播的字幕角色與顏色
const SPEAKER = {
  tower: [tr('塔台 TOWER', 'Tower'), '#7fd4ff'],
  atc: [tr('管制 ATC', 'Air traffic control'), '#7fd4ff'],
  pilot: [tr('機師', 'Pilot'), '#ffc83d'],
  crew: [tr('副機師', 'First officer'), '#b8f5c8'],
  captain: [tr('機長廣播', 'Captain'), '#ffffff'],
  cabin: [tr('空服員', 'Cabin crew'), '#ffb3d1'],
  gpws: [tr('自動語音', 'Aircraft'), '#ffb52e'],
  gate: [tr('登機門廣播', 'Gate'), '#a0e0ff'],
};

export class Casual {
  constructor(scene, sim, toast) {
    this.scene = scene; this.sim = sim; this.toast = toast;
    Object.assign(this, courseArt());
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    this.coins = [];
    this.reset();
  }

  reset() {
    if (this.ring) this.scene.remove(this.ring.mesh);
    for (const c of this.coins || []) this.scene.remove(c);
    this.coins = [];
    this.tour = null;
    this.stops = itinerary(this.sim.ap.dest, this.sim.plan?.branch);
    this.completed = new Set();
    this.lowHits = 0;
    this.rainTask = this.rainHit = this.rainSteady = false;
    this.guideLine = null;
    this.ap.guide = null;
    this.gust = this.daily ? seeded(this.daily + 1) : Math.random;
    this.rnd = this.daily ? seeded(this.daily) : Math.random;
    this.comfort = 100; this.turbT = 0; this.turbDone = {}; this.steadyOK = false;
    this.doubleRing = false;
    this.combo = 0; this.mult = 1; this.perfects = 0; this.coinsGot = 0; this.boostT = 0; this.bestCombo = 0;
    this.ring = null;
    this.stage = 'boarding';
    this.paths=this.taxi=null;
    this.noExit=false;
    this.boardT = 0;
    this.sim.ac.rollRateMax = PLANE_TYPES[this.sim.ac.type]?.roll || 0.5;
    this.clips = flightVoices(this.sim.plan?.origin || 'TPE',this.sim.ap.dest || 'NRT');
    this.brief = BRIEFING.slice();
    this.briefBusy = false;
    this.belt = true; this.subZh = '';
    this.score = 0; this.hits = 0; this.total = 0; this.spawned = 0;
    this.burst = 0;
    this.flash = 0; this.flashText = '';
    this.said = new Set(); this.subtitle = ''; this.subT = 0;
    this.sim.audio.pa.cancel();
  }

  get origin() { return ORIGINS[this.sim.plan.origin]; }
  get D() { return DESTS[this.sim.ap.dest] || DESTS.NRT; }

  // The briefing advances on the end of the actual clip. A missing recording
  // uses the same caption and an in-game timer that respects Pause and Skip.
  warmVoices(...ids) {
    if (this.sim.voice && !this.sim.cinema) this.sim.audio.pa.preload(ids.map(id=>this.clips[id].url));
  }

  say(id, once = id) {
    if (this.said.has(once)) return;
    this.said.add(once);
    const briefing = BRIEFING.includes(id) && (this.stage === 'taxi' || this.stage === 'briefing');
    if (this.sim.cinema) { this.briefBusy = false; return; }
    const { who, text, zh, url } = this.clips[id];
    const group = briefing ? 'briefing' : who === 'crew' || who === 'gpws' ? who : 'normal';
    const captionSeconds = Math.max(2.3, text.length / 15);
    const show = duration => {
      this.subtitle = text;
      this.subZh = en ? '' : zh;
      if (id === 'arrival') {
        const time = new Date().toLocaleTimeString('en-GB', {timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit'});
        if (en) this.subtitle += ' · ' + time + ' JST';
        else this.subZh += ' · 日本時間 ' + time;
      }
      this.speaker = who;
      this.subT = (duration || captionSeconds) + .36;
    };
    this.sim.audio.pa.play({
      url, group, onStart:show,
      captionSeconds:group === 'crew' || group === 'gpws' ? 0 : captionSeconds,
      onDone:() => { if (briefing) this.briefBusy = false; }
    });
  }

  setBelt(on) {
    if (this.belt === on) return;
    this.belt = on;
    this.sim.audio?.chime();
  }

  endBoarding() {
    if (this.stage !== 'boarding') return;
    const { boarding }=this.sim;
    boarding.stop();
    this.paths=departurePaths(boarding.rw);
    this.taxi=this.paths.push;
    this.ac.taxiing=true;
    this.ac.flaps=this.ac.flapPos=0;
    this.setStage('pushback');
    this.warmVoices('hello','welcome','time','taxi','taxirb');
  }

  beginTaxi() {
    this.sim.boarding.stop();
    this.taxi=this.paths.taxi;
    this.ac.flaps=2;
    this.setStage('taxi');
    this.say('taxi');
    this.say('taxirb');
    this.warmVoices(...BRIEFING);
  }

  // The cabin demonstration runs while taxiing. Hold short of the runway
  // until the final cabin call, with an explicit skip for returning players.
  briefingStep() {
    if (this.briefBusy) return;
    const line=this.brief.shift();
    if (line) {
      this.briefBusy=true;
      this.say(line);
    } else if (this.stage === 'briefing') this.lineUp();
  }

  lineUp() {
    this.taxi=this.paths.line;
    this.setStage('lineup');
    this.warmVoices('clr','clrrb','80','v1','vr','pos');
    this.say('clr');
    this.say('clrrb');
  }

  stepGround(dt) {
    const { ac,sim,stage,taxi }=this;
    const arriving=stage==='arriving';
    const push=stage==='pushback';
    if (stage==='taxi' && dt>0) this.briefingStep();
    const rw=arriving ? ac.touchdown.rw : sim.boarding.rw;
    const left=taxi.length-taxi.distance;
    sim.timeScale=push ? 2 : stage==='lineup' ? 2 : arriving && left<55 ? 1.6 : left>290 ? 4 : 3;
    const limit=push ? 2.45 : stage==='lineup' ? 7 : left<45 ? 4 : 11.5;
    const p=advanceGround(taxi,dt,limit);
    this.placeGround(rw,p);
    if (push) {
      ac.throttle=.095*Math.min(1,taxi.distance/40);
      sim.boarding.pushback(ac,dt,sim.env.mode!=='day');
    }
    if (arriving && p.x < -60 && ac.flaps !== 0) {
      ac.flaps=0;
      ac.spoilers=false;
      this.say('arrival');
    }
    if (taxi.distance < taxi.length) return;
    if (push) this.beginTaxi();
    else if (stage==='taxi') {
      sim.timeScale=1;
      sim.briefT=0;
      this.setStage('briefing');
    } else if (stage==='lineup') {
      ac.taxiing=false;
      ac.brakes=false;
      this.startTakeoff();
    } else if (arriving) this.park();
  }

  placeGround(rw,p) {
    const {ac,taxi}=this;
    const yaw=rw.heading*D2R+p.yaw;
    ac.pos.set(rw.cx+rw.dirX*p.s-rw.dirZ*p.x, RUNWAY_Y+GEAR_H, rw.cz+rw.dirZ*p.s+rw.dirX*p.x);
    ac.pos.y-=.12*clamp((Math.abs(p.x)-30)/20,0,1)+.28*clamp((p.x-196)/30,0,1);
    ac.quat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP,-yaw);
    ac.omega.set(0,0,0);
    const v=taxi.reverse ? -taxi.speed : taxi.speed;
    ac.vel.set(Math.sin(yaw)*v,0,-Math.cos(yaw)*v);
    ac.ias=ac.tas=taxi.speed;
    ac.onGround=ac.taxiing=true;
    ac.throttle=taxi.speed ? .12 : .04;
    ac.brakes=!taxi.speed;
  }

  rollout() {
    const { ac,sim }=this;
    if (this.stage!=='rollout') {
      this.setStage('rollout');
      sim.timeScale=1;
      this.turbT=this.boostT=0;
      this.doubleRing=false;
    }
    if (ac.vel.length()>11 || this.noExit) return;
    const rw=ac.touchdown.rw;
    const dx=ac.pos.x-rw.cx, dz=ac.pos.z-rw.cz;
    this.taxi=arrivalPath(rw,dx*rw.dirX+dz*rw.dirZ,dz*rw.dirX-dx*rw.dirZ,ac.vel.length());
    if (!this.taxi || rw.airport!==this.ap.dest) { this.noExit=true; return; }
    ac.taxiing=true;
    ac.brakes=false;
    this.setStage('arriving');
    this.say('gnd');
    this.say('gndrb');
  }

  park() {
    const {ac,sim}=this;
    this.taxi.distance=this.taxi.length;
    this.taxi.speed=0;
    this.placeGround(ac.touchdown.rw, groundPosition(this.taxi));
    ac.flaps=ac.flapPos=0;
    ac.spoilers=false;
    ac.throttle=0;
    sim.timeScale=1;
    this.setStage('parked');
    this.say('arrival');
    this.setBelt(false);
    this.parkTime=0;
  }

  skipBriefing() {
    if (!['boarding','pushback','taxi','briefing','lineup','arriving'].includes(this.stage)) return;
    this.sim.audio.pa.cancel();
    this.subT=0;
    if (this.stage==='boarding') { this.endBoarding(); return; }
    if (this.stage==='arriving') { this.park(); return; }
    if (this.stage==='briefing') {
      this.brief.length=0;
      this.briefBusy=false;
      this.lineUp();
      return;
    }
    this.taxi.distance=this.taxi.length;
    this.taxi.speed=0;
    this.stepGround(0);
  }

  startTakeoff() {
    this.warmVoices('clr','clrrb','80','v1','vr','pos');
    this.setStage('takeoff');
  }

  get ac() { return this.sim.ac; }
  get ap() { return this.sim.ap; }

  get coinWord() { return this.sim.plan?.event ? tr('禮物', 'Gifts') : tr('金幣', 'Coins'); }

  explain(text, captain = false, duration = 8) {
    this.guideLine = { text, captain, remaining:duration };
  }

  complete(id) {
    if (this.completed.has(id)) return;
    this.completed.add(id);
    const { title, points } = missionText(id, MISSIONS[id]);
    this.toast(tr(`${title}完成，結算加 ${points} 分`, `${title} complete: +${points} at landing`));
  }

  setStage(s, msg) {
    if (s !== 'cruise') this.tour = null;
    this.stage = s; this.spawned = 0;
    this.guideLine = null;
    if (s === 'takeoff') {
      this.explain(this.sim.plan?.event ? tr('歡迎搭乘聖誕夜航。桃園難得下雪，跑道兩旁的樹都點了燈。起飛後跟著禮物飛，前方好像還有人在趕路。',
        'Welcome aboard the Christmas flight. It is a rare snowy evening in Taoyuan. After takeoff, follow the gifts. Someone else seems to be out there tonight.')
        : tr(`歡迎搭乘飛往${this.D.zh}的班機。今天有 ${this.stops.length} 處風景值得拍照，記得留意快門旁的金色刻度。`,
        `Welcome aboard our flight to ${this.D.city}. We have ${this.stops.length} photo stops today. Watch for the gold mark next to the shutter.`), true);
    }
    if (s === 'climb' && this.sim.plan?.weather === 'dynamic') this.sim.env.setWeather('clear');
    if (msg) this.toast(msg);
    document.body.dataset.stage = s;
    document.body.classList.toggle("ground-ops", GROUND_STAGES.has(s));
  }

  step(dt) {
    const { ac, ap } = this;
    ap.guide = null;
    const att = ac.attitude();
    const agl = ac.pos.y - GEAR_H - RUNWAY_Y;
    const ias = ac.ias / KT;
    if (this.stage==='parked') {
      this.parkTime+=dt;
      if (this.parkTime>2.4) ac.landed={...ac.touchdown,time:ac.t};
      return;
    }
    if (this.stage==='pushback' || this.stage==='taxi' || this.stage==='lineup' || this.stage==='arriving') {
      this.stepGround(dt);
      return;
    }
    if (ac.touchdown) { this.rollout(); return; }

    if (this.stage === 'boarding') {
      const b = this.sim.boarding;
      if (!b) { this.endBoarding(); return; }
      ac.brakes = true; ac.throttle = 0;
      this.sim.timeScale = 1;
      if (this.boardT === 0) {
        b.start(ac);
        this.warmVoices('gate','seat','taxi','taxirb');
        this.say('gate');
        this.say('seat');
      }
      this.boardT += dt;
      b.update(dt, this.sim.env?.mode !== 'day', this.boardT);
      const dur = 16;
      this.boarded = Math.min(b.total, Math.round(b.total * this.boardT / dur));
      if (this.boardT > dur + 1) this.endBoarding();
      return;
    }

    if (this.stage === 'transit') return;
    if (this.stage === 'briefing') { this.briefingStep(); return; }

    if (this.stage === 'takeoff') {
      this.say('clr');
      this.say('clrrb');
      // Allow the tower readback to finish before 80 knots and leave room
      // between V1 and Rotate. Keep the same flight model and speed thresholds.
      this.sim.timeScale = this.sim.cinema || ias > 145 ? 3 : ias < 80 ? 1.6 : 1.9;
      if (ias > 80) this.say('80');
      if (ias > 135) this.say('v1');
      if (ias > 145) this.say('vr');
      if (!ac.onGround && ac.vel.y > 2) this.say('pos');
      ac.brakes = false; ac.spoilers = false;
      ac.throttle = Math.min(1, ac.throttle + dt * 0.4);
      ac.input.roll = clamp(-att.bank * 2, -1, 1); ac.input.yaw = 0;
      if (ac.onGround) ac.input.pitch = ias > 145 ? clamp((9 * D2R - att.pitch) * 5, 0, 1) : 0;
      else if (agl < 15) ac.input.pitch = clamp((9 * D2R - att.pitch) * 5, -0.5, 1);
      else ac.input.pitch = 0;
      if (!ac.onGround && agl > 12 && ac.vel.y > 1 && ac.gearDown) ac.gearDown = false;
      if (agl > 35) {
        Object.assign(ap, { ap: true, athr: true, lat: 'NAV', vert: 'ALT', alt: 9000, spd: 250 });
        this.sim.timeScale = 1;
        this.say('dep');
        this.say('deprb');
        this.say('hello');
        this.say('climb');
        this.setStage('climb', this.sim.autoFly ? tr('自動穿環中，操控方向即可接手', 'On autopilot. Steer to take over') : this.sim.plan?.event ? tr('跟著禮物飛，對準圓環中心！', 'Follow the gifts and aim for the center') : tr('沿著金幣飛，對準圓環中心！', 'Follow the coins and aim for the center'));
      }
      return;
    }

    if (['climb', 'cruise', 'approach'].includes(this.stage)) this.passengers(dt, att);

    if (this.stage === 'climb') {
      this.sim.timeScale = this.sim.autoFly ? 2 : 1;
      ap.assistGain = clamp((agl - 20) / 50, 0, 1);
      // 地形保護：前方 20 秒內的山比飛機低不到 400m 時，忽略玩家輸入並拉高
      const ahead = ac.pos.clone().addScaledVector(ac.vel, 20);
      const th = terrainHeight(ahead.x, ahead.z);
      // 只有前方真的有山（高於 80m）而且飛機離山頂不到 350m 時才介入；平地、海面不影響操控
      if (th > 80 && th > ac.pos.y - 350) { ap.assistGain = 0; ap.alt = Math.max(ap.alt, Math.ceil((th + 800) / FT / 1000) * 1000); }
      if (ias > 185 && ac.flaps > 1) ac.flaps = 1;
      if (ias > 210) ac.flaps = 0;
      this.rings();
      this.updateCoins(dt);
      if (this.spawned === 3 && this.sim.plan?.weather === 'dynamic' && this.sim.env.weather !== 'rain') this.sim.env.setWeather('rain');
      if (this.spawned === 3 && this.sim.env.weather === 'rain' && !this.rainTask) {
        this.rainTask = true;
        this.explain(tr('前方有陣雨。第 4 環前先對正，亂流時輕推方向，穿過藍環就能完成任務。', 'Shower ahead. Line up early for ring 4, steer gently in the turbulence, and fly through the blue ring to complete the mission.'), true);
      }
      if (this.spawned === 4) this.startTurbulence('climb', 7);
      if (this.spawned === 6 && this.sim.plan?.weather === 'dynamic' && this.sim.env.weather === 'rain') this.sim.env.setWeather('clear');
      if (!this.ring && this.spawned >= RINGS.climb) {
        this.fadeTo(() => this.startTour(0));
      }
    } else if (this.stage === 'cruise') {
      const shot = this.tour;
      shot.elapsed += dt / this.sim.timeScale;
      if (shot.elapsed >= SHOT_SECONDS) {
        const next = shot.index + 1;
        this.fadeTo(() => next < this.stops.length ? this.startTour(next) : this.toApproach());
      }
    } else if (this.stage === 'approach') {
      ap.assistGain = clamp((agl - 120) / 180, 0, 1);   // 120m 以下交給自動駕駛對正跑道
      this.sim.timeScale = agl > 120 ? (this.sim.autoFly ? 2.5 : 1.6) : 1;   // 進場稍微加快，短五邊恢復正常速度
      const il = ap.ilsData(ac);
      if (il.dist < 7 * 1852) ac.flaps = 4;
      if (this.spawned === 2) this.startTurbulence('app', 5);
      if (il.dist < 9 * 1852 && ap.dest === 'NRT') this.say('fuji');
      if (il.dist < 7.5 * 1852) this.say('ccl');
      if (il.dist < 6 * 1852) {
        this.say('land');
        this.say('landrb');
      }
      const raFt = agl / FT;
      if (raFt < 1750 && this.prevRa >= 1750) this.warmVoices('ra1000','ra500','min','ra100','ra50','ra30');
      if (raFt < 450 && this.prevRa >= 450) this.warmVoices('ra10','gnd','gndrb','arrival');
      for (const c of CALLOUTS) if (raFt < c && this.prevRa >= c) this.say('ra' + c);
      if (raFt < 220 && this.prevRa >= 220) this.say('min');
      this.prevRa = raFt;
      this.rings();
      this.updateCoins(dt);
    }
  }

  startTour(index) {
    this.sim.audio.pa.cancel();
    this.subT = this.boostT = this.turbT = 0;
    this.setBelt(false);
    if (!this.sim.autoFly || this.sim.camMode < 5) this.sim.camMode = 0;
    this.ac.taxiing=false;
    this.tour = flyPast(this.sim, index, this.stops[index]);
    this.setStage('cruise');
    if (this.sim.plan?.weather === 'dynamic') this.sim.env.setWeather('clear');
    if (this.sim.plan?.tod === 'story') this.sim.env.setTime(lightAt(this.sim, this.tour.name));
    if (this.tour.name === '台北 101') this.say('view');
    this.explain(guideText(this.tour.name, GUIDES[this.tour.name]), false, 10);
  }

  // 淡出 → 執行 → 淡入；淡出期間暫停邏輯，避免重複觸發
  fadeTo(fn) {
    if (this.stage === 'transit') return;
    this.stage = 'transit';
    this.guideLine = null;
    this.ap.guide = null;
    if (this.sim.fade) this.sim.fade(fn); else fn();
  }

  // 跳到指定階段：takeoff / climb / cruise / approach
  jumpTo(stage) {
    const { ac, ap } = this;
    ac.taxiing = false; this.taxi = null;
    this.noExit=false; ac.touchdown=null; ac.landed=null; ac.brakes=false; ac.spoilers=false;
    this.said.clear();
    this.sim.audio.pa.cancel();
    if (this.ring) { this.scene.remove(this.ring.mesh); this.ring = null; }
    for (const c of this.coins) this.scene.remove(c);
    this.coins = []; this.turbT = this.boostT = this.subT = 0;
    this.ap.guide = null;
    this.ap.prevIas = null;
    this.doubleRing = false; this.combo = 0;
    this.sim.resetCam = true;
    this.setBelt(true);
    this.sim.boarding?.stop();
    if (!this.sim.autoFly || this.sim.camMode < 5) this.sim.camMode = 0;
    if (this.sim.plan?.tod === 'story') this.sim.env.setTime(lightAt(this.sim,'depart'));
    if (this.sim.plan?.weather === 'dynamic') this.sim.env.setWeather('clear');
    if (stage === 'cruise') { this.startTour(0); return; }
    if (stage === 'approach') { this.toApproach(); return; }
    const rw = this.sim.boarding.rw;
    if (stage === 'takeoff') {
      ac.placeOnRunway(rw, -1);
      Object.assign(ap, { ap: false, athr: false, lat: 'HDG', vert: 'ALT', appArmed: false, wp: 1 });
      this.sim.timeScale = 1; this.sim.resetCam = true;
      this.startTakeoff();
      this.toast(tr('跳到起飛', 'Skipped to takeoff'));
      return;
    }
    const R = ap.route;
    const i = 0;
    const a = R[i], b = R[i + 1];
    const n = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize();
    const p = new THREE.Vector3(a.x, 0, a.z).addScaledVector(n, 6000);
    const alt = 700, spd = 150;
    const hdg = Math.atan2(n.x, -n.z);
    ac.onGround = false; ac.touchdown = null; ac.landed = null; ac.crashed = false;
    ac.pos.set(p.x, alt + GEAR_H, p.z);
    ac.quat.setFromEuler(new THREE.Euler(0.03, -hdg, 0, 'YXZ'));
    ac.vel.copy(n).multiplyScalar(spd); ac.omega.set(0, 0, 0);
    Object.assign(ac, { throttle: 0.7, flaps: 0, flapPos: 0, gearDown: false, gearPos: 0, brakes: false, spoilers: false });
    Object.assign(ap, { ap: true, athr: true, lat: 'NAV', vert: 'ALT', appArmed: false, wp: i + 1, alt: 9000, spd: 250 });
    this.sim.resetCam = true;
    this.sim.timeScale = 1;
    this.setStage('climb', tr('爬升中，穿過金色圓環！', 'Climbing. Fly through the gold rings'));
  }

  // 傳送到目的地 ILS 跑道五邊 8 浬處
  toApproach() {
    const { ac, ap } = this;
    if (!this.sim.autoFly || this.sim.camMode < 5) this.sim.camMode = 0;
    if (this.ring) { this.scene.remove(this.ring.mesh); this.ring = null; }
    for (const c of this.coins) this.scene.remove(c);
    this.coins = [];
    if (this.sim.plan?.tod === 'story') this.sim.env.setTime(lightAt(this.sim,'land'));
    const r = ap.ilsRunway();
    const d = 8 * 1852;
    const thrX = r.cx - r.dirX * r.halfLen, thrZ = r.cz - r.dirZ * r.halfLen;
    // 落地柔和程度：一點隨機（當天風況）＋乘客滿意度越高越容易奶油落地
    ac.groundEffect = 0.44 + this.rnd() * 0.09 + 0.05 * (this.comfort / 100);
    ac.onGround = false; ac.touchdown = null; ac.landed = null; ac.crashed = false;
    ac.pos.set(thrX - r.dirX * d, RUNWAY_Y + 15 + d * Math.tan(3 * D2R) + GEAR_H, thrZ - r.dirZ * d);
    ac.quat.setFromEuler(new THREE.Euler(0.04, -r.heading * D2R, 0, 'YXZ'));
    ac.vel.set(r.dirX, 0, r.dirZ).multiplyScalar(80);
    ac.vel.y = -80 * Math.tan(3 * D2R);
    ac.omega.set(0, 0, 0);
    Object.assign(ac, { throttle: 0.35, flaps: 3, flapPos: 3, gearDown: true, gearPos: 1, spoilers: false, brakes: false });
    Object.assign(ap, { ap: true, athr: true, lat: 'LOC', vert: 'GS', appArmed: true, spd: 150, wp: ap.route.length - 1 });
    this.sim.timeScale = 1;
    this.sim.resetCam = true;
    this.sim.audio.pa.cancel();
    this.subT = 0;
    this.setBelt(true);
    this.prevRa = 99999; ap.prevIas = null; ap.guide = null;
    this.setStage('approach', tr(`${this.D.zh} · ${this.D.rwyId} 跑道進場`, `${this.D.city} · Approach to runway ${this.D.rwyId}`));
    this.warmVoices('app','apprb','des','prepare','prep','ccl');
    this.say('app');
    this.say('apprb');
    this.say('des');
    this.say('prepare');
    this.say('prep');
  }

  rings() {
    if (!this.ring && this.spawned < RINGS[this.stage]) this.spawn();
    const r = this.ring;
    if (!r) return;
    const rel = this.ac.pos.clone().sub(r.c);
    const s = rel.dot(r.n);
    if (r.prevS < 0 && s >= 0) {
      const off = rel.addScaledVector(r.n, -s).length();
      this.resolve(off < HIT_R, off);
    } else if (rel.length() > 6000) this.resolve(false);
    else {
      r.prevS = s;
      if (this.sim.autoFly && this.ap.assistGain > 0) this.ap.guide = r;
    }
  }

  // 乘客滿意度（參考 Airline Commander）：大 G 值、大坡度、劇烈滾轉會讓乘客不舒服；平穩飛行慢慢恢復
  passengers(dt, att) {
    const ac = this.ac;
    if (this.stage === 'cruise') dt = Math.min(dt, 1 / 60);   // 快轉時不要放大扣分
    const g = Math.abs(ac.gLoad - 1), bank = Math.abs(att.bank), rr = Math.abs(ac.omega.z);
    let hurt = (Math.max(0, g - 0.3) * 30 + Math.max(0, bank - 0.55) * 25 + Math.max(0, rr - 0.3) * 18) * (this.comfortK || 1);
    // 亂流：飛機顛簸，玩家若在亂流中大動作操控會更不舒服
    if (this.turbT > 0) {
      this.turbT -= dt;
      ac.omega.x += (this.gust() - 0.5) * 0.9 * dt * 60 * 0.004;
      ac.omega.z += (this.gust() - 0.5) * 1.4 * dt * 60 * 0.004;
      ac.vel.y += (this.gust() - 0.5) * 3.2 * dt * 60 * 0.05;
      const busy = Math.abs(this.ap.assist.x) + Math.abs(this.ap.assist.y);
      if (busy > 0.6) { hurt += 6; this.steadyOK = false; }
      if (this.turbT <= 0) {
        if (this.stage !== 'approach') this.setBelt(false);
        if (this.stage === 'climb' && this.rainTask) {
          this.rainSteady = this.steadyOK;
          if (this.rainSteady && this.rainHit) this.complete('weather');
        }
        if (this.steadyOK) { this.score += 200; this.flashText = tr('穩住了！+200', 'Steady! +200'); this.flashCol = '#30d158'; this.flash = 1; }
      }
    }
    this.comfort = Math.max(0, Math.min(100, this.comfort - hurt * dt + (hurt < 0.1 ? 0.6 * dt : 0)));
  }

  startTurbulence(id, sec) {
    if (this.turbDone[id]) return;
    this.turbDone[id] = true;
    this.turbT = sec; this.steadyOK = true;
    this.setBelt(true);
    this.say('turb','turbx'+id);
    this.toast(tr('遇到亂流，保持平穩可加分', 'Turbulence. Stay steady for bonus points'));
  }

  // 金幣：每幀檢查是否吃到、旋轉動畫
  updateCoins(dt) {
    if (this.boostT > 0) this.boostT = Math.max(0, this.boostT - dt);
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.rotation.y += dt * (c.userData.spin || 4);
      if (c.position.distanceTo(this.ac.pos) < 32) {
        this.scene.remove(c); this.coins.splice(i, 1);
        this.coinsGot++; this.score += 10 * (this.boostT > 0 ? 2 : 1);
        this.sim.audio?.coin();
      }
    }
  }

  spawn() {
    const { ac, ap } = this;
    let c, n;
    if (this.stage === 'climb') {
      const w = ap.route[ap.wp];
      const brg = Math.atan2(w.x - ac.pos.x, -(w.z - ac.pos.z));
      n = new THREE.Vector3(Math.sin(brg), 0, -Math.cos(brg));
      const D = 1600, V = Math.max(60, ac.vel.length());
      const side = new THREE.Vector3(-n.z, 0, n.x);
      c = ac.pos.clone().addScaledVector(n, D).addScaledVector(side, offset(70, 150, this.rnd));
      c.y = Math.max(250, Math.min(ac.pos.y + ac.vel.y * D / V, ap.alt * FT + GEAR_H) + offset(0, 45, this.rnd));
    } else {
      const il = ap.ilsData(this.ac);
      const r = il.r;
      const d = il.dist - 1500;
      if (d < 600) { this.spawned = RINGS.approach; return; }
      n = new THREE.Vector3(r.dirX, 0, r.dirZ);
      const side = new THREE.Vector3(-n.z, 0, n.x);
      const k = clamp((d - 1500) / 8000, 0, 1);
      c = new THREE.Vector3(r.cx - r.dirX * (r.halfLen + d), 0, r.cz - r.dirZ * (r.halfLen + d));
      c.addScaledVector(side, offset(60, 140, this.rnd) * k);
      c.y = RUNWAY_Y + 15 + d * Math.tan(3 * D2R) + GEAR_H + offset(0, 35, this.rnd) * k;
    }
    const boost = this.total % 4 === 3;          // 每四個一個藍色加速環
    const mesh = new THREE.Mesh(this.ringGeo, boost ? this.boostMat : this.ringMat);
    mesh.position.copy(c);
    mesh.lookAt(c.clone().add(n));
    this.scene.add(mesh);
    this.ring = { c, n, mesh, boost, prevS: this.ac.pos.clone().sub(c).dot(n) };
    // 金幣軌跡：從前方一路引導到圓環中心
    const start = ac.pos.clone().lerp(c, 0.35);
    for (let k = 0; k < 7; k++) {
      const f = (k + 1) / 8;
      const coin = this.sim.plan?.event ? this.sim.winter.gift(k) : new THREE.Mesh(this.coinGeo, this.coinMat);
      coin.position.copy(start).lerp(c, f);
      coin.rotation.y = Math.atan2(n.x, n.z) + (this.sim.plan?.event ? 0 : k*.41);
      this.scene.add(coin);
      this.coins.push(coin);
    }
    this.spawned++; this.total++;
    if (this.stage === 'approach' && this.spawned === 6) {
      this.explain(tr('進入低空飛越區。最後 3 環，穿過其中 2 環時讓機翼保持在 10° 以內。', 'Low pass section. Three rings left. Keep your bank within 10° through two of them.'), true);
    }
  }

  // 命中：連擊倍率（最高 ×5）、PERFECT（穿過中心）、加速環
  resolve(hit, off = 999) {
    const wasBoost = this.ring.boost;
    this.scene.remove(this.ring.mesh);
    this.ring = null;
    for (const c of this.coins) this.scene.remove(c);
    this.coins = [];
    if (hit) {
      this.hits++; this.combo++;
      if (!this.reducedMotion.matches) this.burst=.47;
      if (this.stage === 'climb' && this.spawned === 4 && this.rainTask) {
        this.rainHit = true;
        if (this.rainSteady) this.complete('weather');
      }
      if (this.stage === 'approach' && this.spawned >= 6 && Math.abs(this.ac.attitude().bank) <= 10 * D2R) {
        if (++this.lowHits === 2) this.complete('low');
      }
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.mult = Math.min(5, this.combo);
      const perfect = off < 30;
      if (perfect) this.perfects++;
      let pts = 100 * this.mult + (perfect ? 100 : 0);
      if (this.doubleRing) pts *= 2;
      if (wasBoost && this.spawned === RINGS[this.stage]) pts += 300;
      this.score += pts;
      if (wasBoost) { this.boostT = 5; this.sim.audio?.boost(); }
      this.flashText = `${perfect ? 'PERFECT ' : ''}+${pts}${this.mult > 1 ? `  ×${this.mult}` : ''}`;
      this.flashCol = perfect ? '#64d2ff' : '#ffd60a';
      try { if (!this.sim.cinema) navigator.vibrate?.(perfect ? [30, 40, 30] : 40); } catch { /* 不支援 */ }
      this.sim.audio?.ding(this.mult);
    } else {
      this.combo = 0; this.mult = 1;
      this.flashText = tr('錯過', 'Missed');
      this.flashCol = '#ff6b6b';
    }
    this.doubleRing = hit && wasBoost && this.spawned < RINGS[this.stage];
    this.flash = 1;
  }

  stars(vs) {
    const ratio = this.total ? this.hits / this.total : 0;
    return 1 + (ratio >= 0.5 ? 1 : 0) + (ratio >= 0.8 && vs > -350 ? 1 : 0);
  }

  landingBonus(vs) {
    if (vs > -200) return [500, tr('奶油般完美的落地！', 'Smooth as butter!')];
    if (vs > -400) return [300, tr('漂亮的落地', 'Nice landing')];
    return [100, tr('有點重，但安全落地', 'A bit firm, but safely down')];
  }

  drawHUD(hud, camera, stick, dt) {
    const g = hud.g, W = hud.w, H = hud.h;
    const { ac, ap } = this;
    g.setTransform(hud.dpr, 0, 0, hud.dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const small = W < 600, short = H < 500;
    const font = (px, w = 'bold') => `${w} ${px}px ui-rounded, -apple-system, "PingFang TC", "Noto Sans TC", sans-serif`;

    const instrumentView = this.sim.camMode === 0 || this.sim.camMode === 1;
    const quiet = this.sim.autoFly && !instrumentView;
    // 圓環指示
    if (this.ring && !this.tour && !quiet) {
      const p = this.ring.c.clone().project(camera);
      const behind = p.z > 1;
      let x = (p.x + 1) / 2 * W, y = (1 - p.y) / 2 * H;
      if (behind) { x = W - x; y = H - y; }
      const m = 40;
      const dist = camera.position.distanceTo(this.ring.c);
      if (!behind && x > m && x < W - m && y > m && y < H - m) {
        const rad = Math.max(16, 60 / (dist * Math.tan(camera.fov * D2R / 2)) * H / 2);
        const prediction = instrumentView && !this.sim.autoFly && dist>175 ? intercept(ac,this.ring) : null;
        if (prediction) prediction.onTarget = prediction.offset < HIT_R;
        const accent = prediction?.onTarget ? '#94ffe1' : this.ring.boost ? '#75eaff' : '#ffdf60';
        g.save();
        g.strokeStyle = accent; g.lineWidth = 2;
        g.shadowColor = '#3a2f00'; g.shadowBlur = 3;
        if (dist > 240) {
          const d = Math.round(this.ac.pos.distanceTo(this.ring.c));
          const text = (this.doubleRing ? '×2   ' : '') + d + ' m';
          g.font = font(13); g.textAlign = 'center';
          const width = g.measureText(text).width + 20;
          const baseline = y - rad - 24;
          g.beginPath(); g.roundRect(x - width / 2, baseline - 16, width, 24, 8);
          g.fillStyle = 'rgba(6,41,46,.88)'; g.fill();
          g.fillStyle = accent; g.fillText(text, x, baseline);
        }
        g.restore();
        aimCue(g,camera,x,y,rad,W,H,prediction,accent);
      } else {
        const cx = W / 2, cy = H / 2;
        const ang = Math.atan2(y - cy, x - cx);
        const ex = cx + Math.cos(ang) * (W / 2 - m), ey = cy + Math.sin(ang) * (H / 2 - m);
        g.save(); g.translate(clamp(ex, m, W - m), clamp(ey, m + 60, H - m)); g.rotate(ang);
        g.beginPath(); g.moveTo(11,0); g.lineTo(-6,-9); g.lineTo(-2,0); g.lineTo(-6,9); g.closePath();
        g.strokeStyle='#11383eaa'; g.lineWidth=3; g.stroke();
        g.fillStyle=this.ring.boost ? '#75eaff' : '#ffda59'; g.fill();
        g.restore();
      }
    }

    // 上方資訊（HTML 玻璃面板）
    const alt = Math.max(0, Math.round(ac.pos.y - GEAR_H - RUNWAY_Y));   // 公尺
    const kmh = Math.round(Math.hypot(ac.vel.x, ac.vel.y, ac.vel.z) * 3.6);
    const ground=GROUND_STAGES.has(this.stage);
    if (ground) {
      setText('hPts', 'ST 123');
      setText('hRings', this.sim.plan.origin+' → '+ap.dest);
    } else {
      setText('hPts', this.score.toLocaleString());
      setText('hRings', `${this.combo > 1 ? `×${this.mult} · ` : ''}${tr('穿環', 'Rings')} ${this.hits}/${RINGS.climb + RINGS.approach}  ·  ${this.coinWord} ${this.coinsGot}`);
    }
    setText('hKmh', String(kmh));
    if (ground) {
      const detail=this.stage==='boarding' ? tr('停機位 A5','Stand A5')
        : this.stage==='pushback' ? tr('拖車連接','Tug attached')
        : this.stage==='taxi' ? 'N · '+Math.ceil(this.taxi.length-this.taxi.distance)+' m'
        : this.stage==='arriving' ? 'S2 · '+Math.ceil(this.taxi.length-this.taxi.distance)+' m'
        : this.stage==='briefing' || this.stage==='parked' ? tr('停機煞車','Park brake')
        : 'RWY '+(this.stage==='rollout'?this.D.rwyId:this.origin.rwyId);
      setText('hAlt',detail);
    } else setText('hAlt', `${tr('高度', 'Alt')} ${alt.toLocaleString()} ${tr('公尺', 'm')}${this.sim.timeScale > 1 ? ` · ${this.sim.timeScale}×` : ''}`);
    const stageLabel = this.stage === 'briefing' ? tr('跑道 '+this.origin.rwyId+' 外等候','Holding short · '+this.origin.rwyId)
      : this.stage === 'lineup' ? tr('對正跑道 '+this.origin.rwyId,'Line up · '+this.origin.rwyId)
      : this.stage === 'arriving' && this.taxi.length-this.taxi.distance<48 ? tr('靠站中','Parking')
      : this.tour ? STAGE_TEXT.cruise
      : this.stage === 'approach' && this.ring && this.spawned >= 6 ? `${tr('低空', 'Low pass')} ${Math.min(2,this.lowHits)}/2 · ${tr('坡度', 'Bank')} ${Math.ceil(Math.abs(ac.attitude().bank)/D2R)}°`
      : this.rainTask && this.stage === 'climb' && this.spawned === 4 ? tr('穿越雨幕 · 穩住藍環', 'Rain · Hold for the blue ring')
      : this.sim.autoFly && this.ring ? `${tr('自動穿環', 'Autopilot')} · ${this.spawned}/8`
      : this.turbT > 0 ? tr('亂流中，保持平穩', 'Turbulence. Stay steady')
      : this.doubleRing ? tr('下一個圓環分數加倍', 'Next ring scores double')
      : this.ring?.boost ? (this.spawned === RINGS[this.stage] ? tr('藍環加碼 300 分', 'Blue ring: +300') : tr('穿過藍環，下一環雙倍', 'Blue ring doubles the next'))
      : this.stage === 'approach' && !this.ring ? tr('自動降落中', 'Landing on autopilot')
      : this.stage === 'boarding' ? `${tr('登機中', 'Boarding')} ${this.boarded || 0} / ${this.sim.boarding?.total || 180}` : (STAGE_TEXT[this.stage] || '');
    if (this.tour) {
      const { index, name, elapsed } = this.tour;
      const taken = this.sim.photoStops.has(name);
      const perfect = Math.abs(elapsed - SHOT_SECONDS / 2) <= 2;
      setText('stopIndex', `${STAGE_TEXT.cruise}   ${index + 1} / ${this.stops.length}`);
      setText('stopName', stopName(name));
      setText('shootLabel', taken ? tr('已收進相簿', 'Saved') : this.sim.camMode === 6 ? tr('切到左窗', 'Left window') : this.sim.camMode !== 0 && this.sim.camMode !== 5 ? tr('回到地標視角', 'Landmark view') : `${tr('拍照', 'Photo')} ${perfect ? '+300' : '+100'}`);
      $('capture').disabled = taken;
      $('postcard').classList.toggle('golden', perfect && !taken);
      $('windowBar').style.transform = `translateX(${Math.min(1, elapsed / SHOT_SECONDS) * 100}%)`;
    }
    if (setText('hStage', stageLabel)) {
      const el = $('hStage'); el.classList.add('pop'); setTimeout(() => el.classList.remove('pop'), 350);
    }
    $('hBelt').classList.toggle('on', this.belt);
    const cf = Math.round(this.comfort);
    if (setText('hComfort', `${tr('滿意度', 'Comfort')} ${cf}%`)) {
      $('hComfortWrap').classList.toggle('warn', cf >= 50 && cf < 80);
      $('hComfortWrap').classList.toggle('bad', cf < 50);
    }
    $('hComfortWrap').classList.toggle('turb', this.turbT > 0);
    g.textAlign = 'center';

    // 命中提示
    if (this.burst > 0) {
      this.burst=Math.max(0,this.burst-dt);
      if (instrumentView && !this.tour) {
        const t=1-this.burst/.47;
        g.save();
        g.translate(W/2,H*.48); g.lineCap='round';
        g.globalAlpha=(1-t)**2;
        for (let i=0;i<24;i++) {
          g.rotate(Math.PI/12);
          const size=Math.min(W,H)*(.17+.38*t+.06*(i%3));
          g.strokeStyle=i%2 ? this.flashCol : '#fff7cc';
          g.lineWidth=1+i%3; g.beginPath(); g.moveTo(size,0);
          g.lineTo(size+11+17*t,0); g.stroke();
        }
        g.restore();
      }
    }
    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash-dt*1.2);
      g.save(); g.shadowColor = '#031e40'; g.shadowBlur = 6;
      g.globalAlpha = quiet ? 0 : this.flash;
      g.font = font(small ? 34 : 44);
      g.fillStyle = this.flashCol || '#ffd60a';
      g.fillText(this.flashText, W / 2, H * 0.35 - (1 - this.flash) * 40);
      g.restore();
    }

    // 操作提示
    const room = this.sim.camMode !== 1 && !$('toast').classList.contains('show') && !(this.guideLine?.remaining>0);
    if (room && !short && (this.stage === 'climb' || this.stage === 'approach') && !this.sim.autoFly && !stick.active && this.total <= 1 && this.sim.ctrl !== 'buttons') {
      g.save(); g.font = font(15); g.fillStyle = '#fff'; g.shadowColor = '#123336'; g.shadowBlur=5;
      g.fillText(small ? tr('拖曳，讓白色準星對準圓環', 'Drag to line up the marker') : tr('拖曳讓白色準星進入圓環，變綠表示已對準', 'Steer the white marker into the ring. Green means on course.'), W / 2, H - (small ? 278 : 120) - safeBottom());
      g.restore();
    }

    const line = this.guideLine;
    if (line) line.remaining -= dt;
    const guide = $('storyGuide');
    guide.classList.toggle('show', !!line && line.remaining > 0);
    if (line && guide.current !== line) {
      guide.current = line;
      guide.querySelector('i').classList.toggle('attendant', !line.captain);
      guide.querySelector('b').textContent = line.captain ? tr('機長・林岳', 'Captain Lin') : tr('空服員・小晴', 'Xiaoqing, cabin crew');
    }
    if (line) {
      const caption = this.tour && this.subT > 0 ? (this.subZh || this.subtitle) : line.text;
      const body = guide.querySelector('p');
      if (body.textContent !== caption) body.textContent = caption;
    }
    // 廣播字幕（標示說話者＋中文翻譯）
    if (this.subT > 0) this.subT -= dt;
    const showSub = this.subT > 0 && !!this.subtitle && !this.tour;
    // 字幕放在上方資訊列（含安全帶圖示）下方，依實際高度自動調整，避免擋住
    this.layoutT = (this.layoutT || 0) - dt;
    if (this.layoutT <= 0) {
      this.layoutT = 0.5;
      const b = $('chud').getBoundingClientRect().bottom;
      if (b > 0) $('hSub').style.top = `${Math.round(b + 8)}px`;
    }
    $('hSub').classList.toggle('show', showSub);
    if (showSub) {
      $('hSub').dataset.speaker = this.speaker;
      const [name, col] = SPEAKER[this.speaker] || SPEAKER.captain;
      if (setText('hWho', name)) $('hWho').style.color = col;
      setText('hEn', this.subtitle);
      setText('hZh', this.subZh || '');
    }

    // 航程進度
    {
      const r0 = ap.route[0], r1 = ap.route[ap.route.length - 1];
      const total = Math.hypot(r1.x - r0.x, r1.z - r0.z);
      const left = Math.min(total, Math.hypot(r1.x - ac.pos.x, r1.z - ac.pos.z));
      const f = (clamp(1 - left / total, 0, 1) * 100).toFixed(1) + '%';
      $('hFill').style.width = f; $('hPlane').style.left = f;
      setText('hLeft', `${this.D.code} ${Math.round(left / 1000)} km`);
    }

    // 搖桿位置提示（未觸控時）
    if (room && !short && !this.sim.autoFly && !stick.active && (this.stage === 'climb' || this.stage === 'approach') && W < 600 && this.sim.ctrl !== 'buttons') {
      const gx = W / 2, gy = H - 215 - safeBottom();
      g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 2;
      g.beginPath(); g.arc(gx, gy, 46, 0, Math.PI * 2); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.15)'; g.beginPath(); g.arc(gx, gy, 18, 0, Math.PI * 2); g.fill();
    }

    // 虛擬搖桿
    const R = this.sim.stickR || 60;
    if (stick.active) {
      g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 2;
      g.beginPath(); g.arc(stick.ox, stick.oy, R, 0, Math.PI * 2); g.stroke();
      const dx = clamp(stick.x - stick.ox, -R, R), dy = clamp(stick.y - stick.oy, -R, R);
      g.fillStyle = 'rgba(79,227,255,0.55)';
      g.beginPath(); g.arc(stick.ox + dx, stick.oy + dy, 26, 0, Math.PI * 2); g.fill();
    }

    if (!ground && this.sim.camMode !== 1 && W >= 990 && !short && !quiet && !this.tour && this.sim.started && !$('kbHelp').classList.contains('show')) hud.map(g, ac, ap, 1, true);
  }
}

function wrap(g, text, maxW) {
  const out = []; let line = '';
  for (const w of text.split(' ')) {
    const t = line ? line + ' ' + w : w;
    if (g.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  return out;
}

// 讀取瀏覽器安全區域（瀏海、Home 指示條）
const probe = document.createElement('div');
probe.style.cssText = 'position:fixed;top:0;left:0;height:0;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);visibility:hidden;pointer-events:none';
document.body.appendChild(probe);
function safeTop() { return parseFloat(getComputedStyle(probe).paddingTop) || 0; }
function safeBottom() { return parseFloat(getComputedStyle(probe).paddingBottom) || 0; }

function wrapCJK(g, text, maxW) {
  const out = []; let line = '';
  for (const ch of text) {
    if (g.measureText(line + ch).width > maxW && line) { out.push(line); line = ch; } else line += ch;
  }
  if (line) out.push(line);
  return out;
}

const $ = (id) => document.getElementById(id);
// 只在內容改變時更新 DOM，回傳是否有變
function setText(id, t) {
  const el = $(id);
  if (!el || el.textContent === t) return false;
  el.textContent = t;
  return true;
}
