import { courseArt, intercept, aimCue } from './markers.js?v=20261230111635';
// 輕鬆模式：自動起飛／巡航／降落，玩家只需拖曳讓飛機穿過金色圓環
import { en, guideText, missionText, stopName, t as tr } from './terminal-text.js?v=20261230111635';
import * as THREE from 'three';
import { RUNWAY_Y, terrainHeight } from './world.js?v=20261230111635';
import { GUIDES, MISSIONS, itinerary, lightAt } from './journeys.js?v=20261230111635';
import { DESTS, ORIGINS } from './geo.js?v=20261230111635';
import { SHOT_SECONDS, flyPast } from './tour.js?v=20261230111635';
import { GEAR_H, PLANE_TYPES } from './aircraft.js?v=20261230111635';

const D2R = Math.PI / 180, KT = 0.514444, FT = 0.3048;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const RINGS = { climb: 8, approach: 8 };   // 手機一局約 4 分鐘
const HIT_R = 85;
// 隨機偏移（左右隨機），讓玩家必須操控才能穿過
const offset = (min, max, rnd = Math.random) => (rnd() < 0.5 ? -1 : 1) * (min + rnd() * (max - min));
// 可重現的亂數（今日挑戰：每天所有人圓環位置相同）
export function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const STAGE_TEXT = {
  boarding: tr('乘客登機中', 'Boarding'),
  taxi: tr('滑行到跑道', 'Taxiing to runway'),
  transit: '…',
  briefing: tr('安全示範中…', 'Safety briefing'),
  takeoff: tr('起飛中…準備！', 'Taking off. Get ready!'),
  climb: tr('穿過金色圓環！', 'Fly through the gold rings'),
  cruise: tr('巡航觀景', 'Sightseeing'),
  approach: tr('跟著圓環對準跑道', 'Follow the rings to the runway'),
  done: tr('降落成功！減速中…', 'Touchdown! Slowing down'),
};

// 英文語音廣播（瀏覽器內建語音）
const CALLOUTS = [1000, 500, 100, 50, 30, 10];
const CALLOUT_TEXT = { 1000: 'One thousand', 500: 'Five hundred', 100: 'One hundred', 50: 'Fifty', 40: 'Forty', 30: 'Thirty', 20: 'Twenty', 10: 'Ten' };

const CS = 'SecTools one two three';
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
// 盡量挑性別合適的英文語音（各裝置可用語音不同）
const FEMALE = /samantha|karen|victoria|zira|susan|moira|tessa|serena|allison|ava|female|google us english/i;
const MALE = /daniel|alex|fred|david|tom|aaron|mark|male|google uk english male/i;
function pickVoice(who, idx) {
  const v = speechSynthesis.getVoices().filter((x) => x.lang.startsWith('en'));
  if (!v.length) return null;
  const want = (who === 'cabin' || who === 'gate') ? FEMALE : (who === 'captain' || who === 'pilot') ? MALE : null;
  const m = want && v.find((x) => want.test(x.name));
  return m || v[idx % v.length];
}

// 起飛前的空服員安全示範（英文＋中文字幕）
const BRIEFING = [
  ['captain', 'This flight experience is made and maintained by sectools dot T W.', '本遊戲由 sectools.tw 製作與維護。'],
  ['cabin', 'Ladies and gentlemen, welcome aboard SecTools Airlines flight one two three to {CITY}. Our flight time today will be {TIME}.',
    '各位旅客您好，歡迎搭乘資安航空虛構航班 ST 123 前往{ZH}，今天的飛行時間{TIMEZH}。'],
  ['cabin', 'Please take a moment to review the safety features of this aircraft. To fasten your seatbelt, insert the metal tip into the buckle and pull the strap tight. To release, lift the buckle.',
    '請注意本機的安全須知。繫上安全帶時，將金屬扣片插入扣環並拉緊；解開時，掀起扣環即可。'],
  ['cabin', 'In the unlikely event of a loss of cabin pressure, oxygen masks will drop from above. Pull the mask toward you, place it over your nose and mouth, and breathe normally. Secure your own mask before helping others.',
    '若機艙失壓，氧氣面罩會自動落下。請將面罩拉向自己，罩住口鼻並正常呼吸。請先戴好自己的面罩再協助他人。'],
  ['cabin', 'This aircraft has eight emergency exits. Please locate the exit nearest you. Your life vest is under your seat.',
    '本機共有八個緊急出口，請留意離您最近的出口。救生衣位於您的座椅下方。'],
  ['cabin', 'Please make sure your seatbelt is fastened, your seat back is upright, your tray table is stowed, and your window shade is open. Thank you.',
    '請確認安全帶已繫好、椅背豎直、餐桌收妥、遮陽板打開。謝謝您的合作。'],
  ['captain', 'Cabin crew, please be seated for takeoff.', '空服員請就座，準備起飛。'],
];

const VOICE = {
  tower: { voice: 0, rate: 1.15, pitch: 0.85 }, atc: { voice: 0, rate: 1.15, pitch: 0.85 },
  pilot: { voice: 2, rate: 1.1, pitch: 1.05 }, crew: { voice: 2, rate: 1.05, pitch: 1.05 },
  captain: { voice: 1, rate: 0.95, pitch: 1 }, cabin: { voice: 3, rate: 0.95, pitch: 1.1 },
  gpws: { voice: 0, rate: 1.0, pitch: 0.7 },
  gate: { voice: 3, rate: 1.0, pitch: 1.05 },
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
    this.boardT = 0;
    this.sim.ac.rollRateMax = PLANE_TYPES[this.sim.ac.type]?.roll || 0.5;
    this.brief = BRIEFING.slice();
    this.briefBusy = false;
    this.belt = true; this.subZh = '';
    this.score = 0; this.hits = 0; this.total = 0; this.spawned = 0;
    this.burst = 0;
    this.flash = 0; this.flashText = '';
    this.said = new Set(); this.subtitle = ''; this.subT = 0;
    if (window.speechSynthesis) speechSynthesis.cancel();
  }

  // 只講一次的廣播。who：tower / atc / pilot / crew / captain / cabin / gpws；zh：中文字幕；onDone：講完時呼叫
  get origin() { return ORIGINS[this.sim.plan.origin]; }
  get D() { return DESTS[this.sim.ap.dest] || DESTS.NRT; }

  // 把廣播裡的 {CITY}、{TOWER} 等換成目前目的地
  fill(t) {
    const D = this.D;
    const map = { ORIGIN:this.origin.zh, DEP:this.origin.tower, RUNWAY:this.origin.rwy, RUNWAYID:this.origin.rwyId, FULL: D.full, FULLZH: D.fullZh, SHORT: D.tower.replace(' Tower', ''), TOWER: D.tower, APP: D.approach, RWY: D.rwy, RWYID: D.rwyId, CITY: D.city, TIME: D.time, TIMEZH: D.timeZh, ZH: D.zh };
    return (t || '').replace(/\{(\w+)\}/g, (m, k) => map[k] ?? m);
  }

  say(id, text, who = 'captain', zh = '', onDone = null) {
    if (this.said.has(id)) return;
    this.said.add(id);
    text = this.fill(text); zh = en ? '' : this.fill(zh);   // 英文版只顯示英文字幕
    const dur = Math.max(4, text.length / 13);
    const show = () => { this.subtitle = text; this.subZh = zh; this.speaker = who; this.subT = dur + 1; };
    let doneCalled = false;
    const done = () => { if (!doneCalled) { doneCalled = true; onDone?.(); } };
    // 部分裝置無英文語音，甚至不會觸發 onstart，不能因此停在安全示範。
    if (onDone) setTimeout(done, (dur + 7) * 1000);
    if (this.sim.cinema) { done(); return; }
    if (!this.sim.voice || !window.speechSynthesis) { show(); if (onDone) setTimeout(done, dur * 1000); return; }
    // 副機師的短呼叫若語音正忙就只顯示字幕，避免延遲到時機之後才唸
    if (who === 'crew' && (speechSynthesis.speaking || speechSynthesis.pending)) { show(); done(); return; }
    const u = new SpeechSynthesisUtterance(text.replace(/ILS/g, 'I L S'));
    u.lang = 'en-US';
    const style = VOICE[who] || VOICE.captain;
    const voice = pickVoice(who, style.voice);
    if (voice) u.voice = voice;
    u.rate = style.rate; u.pitch = style.pitch;
    u.onstart = show;
    u.onend = done; u.onerror = done;
    speechSynthesis.speak(u);
  }

  setBelt(on) {
    if (this.belt === on) return;
    this.belt = on;
    this.sim.audio?.chime();
  }

  // 登機完成：淡出、滑行到跑道（直接切換），開始安全示範
  endBoarding() {
    if (this.stage !== 'boarding') return;
    const rw = this.sim.boarding.rw;
    const ac = this.ac;
    // 滑行路線：停機位 → 斜向滑行道 → 對正起飛點
    const F = new THREE.Vector3(rw.dirX, 0, rw.dirZ), Rt = new THREE.Vector3(-rw.dirZ, 0, rw.dirX);
    const at = (s, lat) => new THREE.Vector3(rw.cx, 0, rw.cz).addScaledVector(F, s * rw.halfLen).addScaledVector(Rt, lat);
    this.taxi = { pts: [ac.pos.clone().setY(0), at(-0.475, 330), at(-0.468, 230), at(-0.461, 120), at(-0.455, 40), at(-0.451, 6), at(-0.45, 0)], d: 0 };
    if (rw.lineUp > .45) {
      // Follow the parallel taxiway to the threshold of the shorter runway.
      this.taxi.pts.splice(3,4,at(-.5,180),at(.05-rw.lineUp,180),at(-rw.lineUp,140),at(-rw.lineUp,20),at(-rw.lineUp,0));
    }
    this.taxi.len = this.taxi.pts.slice(1).reduce((a, p, i) => a + p.distanceTo(this.taxi.pts[i]), 0);
    this.sim.boarding?.stop?.();
    this.setStage('taxi', tr(`登機完成，滑行到跑道 ${this.origin.rwyId}`, `Boarding complete. Taxiing to runway ${this.origin.rwyId}`));
    this.say('taxi', `${CS}, {DEP} Ground, taxi to holding point runway {RUNWAY} via taxiway November.`, 'tower', '資安航空 123，{ORIGIN}地面，經 N 滑行道滑行至 {RUNWAYID} 跑道等待點。');
    this.say('taxirb', `Taxi to holding point runway {RUNWAY} via November, ${CS}.`, 'pilot', '經 N 滑行道滑行至 {RUNWAYID} 跑道等待點，資安航空 123。');
  }

  // 滑行（沿折線前進，機頭看著前方）
  stepTaxi(dt) {
    const T = this.taxi, ac = this.ac;
    this.sim.timeScale = 3;
    T.d += 13 * dt;
    if (T.d >= T.len) { this.finishTaxi(); return; }
    const pointAt = (d) => {
      let k = 0, rem = Math.min(d, T.len - 0.01);
      while (k < T.pts.length - 2 && rem > T.pts[k].distanceTo(T.pts[k + 1])) { rem -= T.pts[k].distanceTo(T.pts[k + 1]); k++; }
      const a = T.pts[k], b = T.pts[k + 1];
      return a.clone().lerp(b, rem / a.distanceTo(b));
    };
    const p = pointAt(T.d), ahead = pointAt(T.d + 30);
    const dir = ahead.clone().sub(p).setY(0).normalize();
    const yaw = Math.atan2(dir.x, -dir.z);
    ac.pos.set(p.x, RUNWAY_Y + GEAR_H, p.z);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -yaw);
    ac.quat.slerp(q, Math.min(1, dt * 3));
    ac.vel.copy(dir).multiplyScalar(13);
    ac.onGround = true; ac.throttle = 0.12; ac.brakes = false;
    ac.taxiing = true;
  }

  finishTaxi() {
    const rw = this.sim.boarding.rw;
    this.sim.ac.taxiing = false;
    this.sim.ac.placeOnRunway(rw, -1);
    this.sim.timeScale = 1; this.sim.briefT = 0;
    this.taxi = null;
    this.setStage('briefing', tr(`對正跑道 ${this.origin.rwyId}，空服員安全示範`, `Lined up on runway ${this.origin.rwyId} for the safety briefing`));
  }

  // 跳過安全示範
  skipBriefing() {
    if (this.stage === 'boarding') {
      if (window.speechSynthesis) speechSynthesis.cancel();
      this.endBoarding(); return;
    }
    if (this.stage === 'taxi') { if (window.speechSynthesis) speechSynthesis.cancel(); this.finishTaxi(); return; }
    if (this.stage !== 'briefing') return;
    if (window.speechSynthesis) speechSynthesis.cancel();
    this.brief = []; this.briefBusy = false;
    this.startTakeoff();
  }

  startTakeoff() {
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
  }

  step(dt) {
    const { ac, ap } = this;
    ap.guide = null;
    const att = ac.attitude();
    const agl = ac.pos.y - GEAR_H - RUNWAY_Y;
    const ias = ac.ias / KT;
    if (ac.touchdown) {
      if (this.stage !== 'done') {
        this.setStage('done');
        this.say('gnd', `${CS}, welcome to {SHORT}. Vacate at the next taxiway and contact Ground on one two one decimal eight five.`, 'tower', '資安航空 123，歡迎來到{ZH}。請由下一條滑行道脫離跑道，聯絡地面席 121.85。');
        this.say('gndrb', `Next taxiway, Ground one two one decimal eight five, ${CS}. Thank you.`, 'pilot', '由下一條滑行道脫離，聯絡地面席 121.85，資安航空 123，謝謝。');
        const tokyo = new Date().toLocaleTimeString('en-US', { timeZone: 'Asia/Tokyo', hour: 'numeric', minute: '2-digit' });
        this.say('wel', `Ladies and gentlemen, welcome to {FULL}. The local time is ${tokyo}. Please remain seated with your seatbelt fastened until the captain turns off the seatbelt sign. Thank you for flying SecTools Airlines.`, 'cabin',
          `各位旅客，歡迎來到{FULLZH}，當地時間 ${new Date().toLocaleTimeString('zh-TW', { timeZone: 'Asia/Tokyo', hour: 'numeric', minute: '2-digit' })}。在安全帶指示燈熄滅前請留在座位上，感謝您搭乘資安航空。`);
      }
      return;
    }

    if (this.stage === 'boarding') {
      const b = this.sim.boarding;
      if (!b) { this.endBoarding(); return; }
      ac.brakes = true; ac.throttle = 0;
      this.sim.timeScale = 1;
      if (this.boardT === 0) {
        b.start(ac);
        this.say('gate', 'Good afternoon, ladies and gentlemen. SecTools Airlines flight one two three to {CITY} is now boarding. Please have your boarding pass and passport ready.', 'gate',
          '各位旅客午安，資安航空虛構航班 ST 123 飛往{ZH}，現在開始登機，請準備好登機證與護照。');
        this.say('seat', 'Welcome aboard. Please find your seat and place your carry-on bags in the overhead bins.', 'cabin', '歡迎登機，請找到您的座位，並將隨身行李放入上方置物櫃。');
      }
      this.boardT += dt;
      b.update(dt, this.sim.env?.mode !== 'day');
      const dur = 16;
      this.boarded = Math.min(b.total, Math.round(b.total * this.boardT / dur));
      if (this.boardT > dur + 1) this.endBoarding();
      return;
    }

    if (this.stage === 'taxi') { if (this.taxi) this.stepTaxi(dt); return; }
    if (this.stage === 'transit') return;

    if (this.stage === 'briefing') {
      ac.brakes = true; ac.throttle = 0;
      this.sim.timeScale = 1;
      if (!this.briefBusy) {
        const line = this.brief.shift();
        if (!line) { this.startTakeoff(); return; }
        this.briefBusy = true;
        const [who, text, zh] = line;
        this.say('brief' + this.brief.length, text, who, zh, () => { this.briefBusy = false; });
      }
      return;
    }

    if (this.stage === 'takeoff') {
      this.say('clr', `${CS}, {DEP} Tower, runway {RUNWAY}, wind calm, cleared for takeoff.`, 'tower', '資安航空 123，{ORIGIN}塔台，{RUNWAYID} 跑道，靜風，可以起飛。');
      this.say('clrrb', `Cleared for takeoff, runway {RUNWAY}, ${CS}.`, 'pilot', '{RUNWAYID} 跑道可以起飛，資安航空 123。');
      if (this.sim.timeScale < 3) this.sim.timeScale = 3;   // 縮短起飛時間
      if (ias > 80) this.say('80', 'Eighty knots.', 'crew', '時速 80 節。');
      if (ias > 135) this.say('v1', 'V one.', 'crew', '到達 V1，繼續起飛。');
      if (ias > 145) this.say('vr', 'Rotate.', 'crew', '抬機頭。');
      if (!ac.onGround && ac.vel.y > 2) this.say('pos', 'Positive rate. Gear up.', 'crew', '穩定爬升，收起落架。');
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
        this.say('dep', `${CS}, Taipei Departure, radar contact. Climb and maintain flight level three five zero.`, 'atc', '資安航空 123，台北離場台，雷達識別，爬升並保持飛航空層 350。');
        this.say('deprb', `Climb and maintain flight level three five zero, ${CS}.`, 'pilot', '爬升並保持飛航空層 350，資安航空 123。');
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
      if (il.dist < 9 * 1852) if (ap.dest === 'NRT') this.say('fuji', 'Ladies and gentlemen, on a clear day you can see Mount Fuji out the left windows.', 'captain', '天氣晴朗時，從左側窗外可以看到富士山。');
      if (il.dist < 7.5 * 1852) this.say('ccl', 'Cabin crew, please take your seats for landing.', 'captain', '空服員請就座，準備降落。');
      if (il.dist < 6 * 1852) {
        this.say('land', `${CS}, {TOWER}, runway {RWY}, wind three four zero at eight knots, cleared to land.`, 'tower', '資安航空 123，{ZH}塔台，{RWYID} 跑道，風向 340 度、風速 8 節，可以落地。');
        this.say('landrb', `Cleared to land, runway {RWY}, ${CS}.`, 'pilot', '{RWYID} 跑道可以落地，資安航空 123。');
      }
      const raFt = agl / FT;
      for (const c of CALLOUTS) if (raFt < c && this.prevRa >= c) this.say('ra' + c, CALLOUT_TEXT[c], 'gpws', `${c.toLocaleString()} 呎`);
      if (raFt < 220 && this.prevRa >= 220) this.say('min', 'Minimums.', 'gpws', '決定高度');
      this.prevRa = raFt;
      this.rings();
      this.updateCoins(dt);
    }
  }

  startTour(index) {
    window.speechSynthesis?.cancel();
    this.subT = this.boostT = this.turbT = 0;
    this.setBelt(false);
    this.sim.camMode = 0;
    this.tour = flyPast(this.sim, index, this.stops[index]);
    this.setStage('cruise');
    if (this.sim.plan?.weather === 'dynamic') this.sim.env.setWeather('clear');
    if (this.sim.plan?.tod === 'story') this.sim.env.setTime(lightAt(this.sim, this.tour.name));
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
    if (window.speechSynthesis) speechSynthesis.cancel();
    if (this.ring) { this.scene.remove(this.ring.mesh); this.ring = null; }
    for (const c of this.coins) this.scene.remove(c);
    this.coins = []; this.turbT = this.boostT = this.subT = 0;
    this.ap.guide = null;
    this.ap.prevIas = null;
    this.doubleRing = false; this.combo = 0;
    this.sim.resetCam = true;
    this.setBelt(true);
    this.sim.boarding?.stop();
    this.sim.camMode = 0;
    if (this.sim.plan?.tod === 'story') this.sim.env.setTime(lightAt(this.sim,'depart'));
    if (this.sim.plan?.weather === 'dynamic') this.sim.env.setWeather('clear');
    if (stage === 'cruise') { this.startTour(0); return; }
    if (stage === 'approach') { this.toApproach(); return; }
    const rw = this.sim.boarding.rw;
    if (stage === 'takeoff') {
      ac.placeOnRunway(rw, -1);
      Object.assign(ap, { ap: false, athr: false, lat: 'HDG', vert: 'ALT', appArmed: false, wp: 1 });
      this.sim.timeScale = 1; this.sim.resetCam = true;
      this.setStage('takeoff', tr('跳到起飛', 'Skipped to takeoff'));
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
    this.sim.camMode = 0;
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
    if (window.speechSynthesis) speechSynthesis.cancel();
    this.setBelt(true);
    this.prevRa = 99999; ap.prevIas = null; ap.guide = null;
    this.setStage('approach', tr(`${this.D.zh} · ${this.D.rwyId} 跑道進場`, `${this.D.city} · Approach to runway ${this.D.rwyId}`));
    this.say('app', `${CS}, {APP}. Cleared ILS runway {RWY} approach.`, 'atc', '資安航空 123，{ZH}近場台，可以進行 {RWYID} 跑道 ILS 進場。');
    this.say('apprb', `Cleared ILS {RWY}, ${CS}.`, 'pilot', '可以進行 {RWYID} 跑道 ILS 進場，資安航空 123。');
    this.say('des', 'Ladies and gentlemen, this is your captain. We have started our approach into {CITY}. Cabin crew, prepare for landing.', 'captain',
      '各位旅客，我是機長，我們已開始進場{ZH}。空服員請準備降落。');
    if (!this.sim.autoFly) this.say('prep', 'Ladies and gentlemen, please return to your seat and fasten your seatbelt. Make sure your seat back is upright, your tray table is stowed, and your window shade is open. Thank you.', 'cabin',
      '各位旅客，請回到座位繫好安全帶，豎直椅背、收好餐桌並打開遮陽板，謝謝。');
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
    this.say('turbx' + id, 'Ladies and gentlemen, we are passing through some turbulence. Please remain seated with your seatbelt fastened.', 'captain',
      '各位旅客，我們正通過亂流區，請留在座位上並繫好安全帶。');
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
    setText('hPts', this.score.toLocaleString());
    setText('hRings', `${this.combo > 1 ? `×${this.mult} · ` : ''}${tr('穿環', 'Rings')} ${this.hits}/${RINGS.climb + RINGS.approach}  ·  ${this.coinWord} ${this.coinsGot}`);
    setText('hKmh', String(kmh));
    setText('hAlt', `${tr('高度', 'Alt')} ${alt.toLocaleString()} ${tr('公尺', 'm')}${this.sim.timeScale > 1 ? ` · ${this.sim.timeScale}×` : ''}`);
    const stageLabel = this.tour ? STAGE_TEXT.cruise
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
      setText('shootLabel', taken ? tr('已收進相簿', 'Saved') : this.sim.camMode !== 0 ? tr('回到地標視角', 'Landmark view') : `${tr('拍照', 'Photo')} ${perfect ? '+300' : '+100'}`);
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
    const room = !$('toast').classList.contains('show') && !(this.guideLine?.remaining>0);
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
      guide.querySelector('p').textContent = line.text;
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

    if (W >= 990 && !short && !quiet && !this.tour && this.sim.started && !$('kbHelp').classList.contains('show')) hud.map(g, ac, ap, 1, true);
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
