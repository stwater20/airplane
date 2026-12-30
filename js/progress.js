// 玩家進度：金幣、最佳分數、塗裝收藏（存在本機瀏覽器，失敗時以記憶體運作）
import { DESTS } from './geo.js?v=20261230132949';
import { CHAPTERS, rank } from './journeys.js?v=20261230132949';
const KEY = 'sectools-airlines-v1';

// 標準塗裝不進入扭蛋池，保留既有八款的收藏紀錄、機率與成就門檻。
const COMPANY = { id:'company', color:0x00675e };
export const LIVERIES = [
  { id: 'classic', name: '經典藍', color: 0x1b4f9c, rarity: 'N' },
  { id: 'sunset', name: '夕陽橘', color: 0xff7a1a, rarity: 'N' },
  { id: 'sakura', name: '櫻花粉', color: 0xff8fb8, rarity: 'N' },
  { id: 'matcha', name: '抹茶綠', color: 0x4c8c4a, rarity: 'N' },
  { id: 'boba', name: '珍奶棕', color: 0x8b5a2b, rarity: 'R' },
  { id: 'midnight', name: '午夜黑', color: 0x1c1f26, rarity: 'R' },
  { id: 'hacker', name: '駭客綠', color: 0x00e05a, rarity: 'SR' },
  { id: 'gold', name: '黃金傳說', color: 0xd4a017, rarity: 'SSR' },
];
// 冬季限定塗裝：完成聖誕夜航取得，不進扭蛋池，也不計入八款收藏。
export const WINTER = { id:'winter', name:'聖誕紅', color:0x9b2a2e };
// 冬季航班的首頁入口在每年 12/1 到 1/10 開放（台灣時間）。
export const inSeason = () => { const [, m, d] = todayKey().split('-').map(Number); return m === 12 || m === 1 && d <= 10; };
const WEIGHT = { N: 10, R: 5, SR: 2, SSR: 1 };
export const GACHA_COST = 300;

export const ACHIEVEMENTS = [
  { id: 'first', name: '首航成功', desc: '完成第一次飛行' },
  { id: 'butter', name: '奶油落地', desc: '以小於 150 fpm 的下降率接地' },
  { id: 'combo10', name: '連擊大師', desc: '單次飛行達成 10 連擊' },
  { id: 'allrings', name: '一環不漏', desc: '穿過所有圓環' },
  { id: 'perfect5', name: '神準機師', desc: '單次飛行 5 個 PERFECT' },
  { id: 'night', name: '夜航員', desc: '在夜晚完成一次飛行' },
  { id: 'dawn', name: '迎接日出', desc: '在日出時段完成一次飛行' },
  { id: 'daily', name: '每日飛行員', desc: '完成一次今日挑戰' },
  { id: 'collector', name: '塗裝收藏家', desc: '收集 4 款塗裝' },
  { id: 'ssr', name: '黃金傳說', desc: '轉到 SSR 黃金塗裝' },
  { id: 'photo', name: '空中攝影師', desc: '在飛行中拍一張照片' },
  { id: 'veteran', name: '資深機長', desc: '累積完成 10 次飛行' },
  { id: 'comfort', name: '五星服務', desc: '乘客滿意度 95% 以上完成飛行' },
  { id: 'kix', name: '關西達人', desc: '降落大阪關西機場' },
  { id: 'oka', name: '沖繩假期', desc: '降落沖繩那霸機場' },
  { id: 'allroutes', name: '環遊資安航線', desc: '飛抵任三個目的地' },
  { id:'japan', name:'日本全制霸', desc:'親自駕駛飛抵六座日本機場' },
  { id: 'rain', name: '雨中飛行', desc: '在雨天完成一次飛行' },
  { id: 'snow', name: '初雪', desc: '在下雪天完成一次飛行' },
  { id: 'sleigh', name: '雪橇快遞', desc: '在聖誕夜航追上雪橇' },
  { id: 'tp101', name: '台北 101 觀光', desc: '低空飛近台北 101', secret: true },
  { id: 'skytree', name: '晴空塔巡禮', desc: '低空飛近東京晴空塔', secret: true },
  { id: 'capsule', name: '扭蛋獵人', desc: '撞破空中的巨型資安航空扭蛋', secret: true },
  { id: 'ufo', name: '第三類接觸', desc: '在夜空中遇見 UFO', secret: true },
  { id: 'paper', name: '紙飛機大師', desc: '解鎖隱藏機型：紙飛機', secret: true },
  { id: 'rainbow', name: '飛行表演', desc: '輸入秘技，拉出彩虹煙霧', secret: true },
];
export const todayKey = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);   // 以台灣時間換日
export const todaySeed = () => Number(todayKey().replace(/-/g, ''));

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (d && typeof d.coins === 'number') return { owned: ['classic'], livery: 'classic', best: 0, flights: 0, ach: [], daily: null, ...d };
  } catch { /* 隱私模式等情況 */ }
  return { coins: 300, best: 0, flights: 0, owned: ['classic'], livery: COMPANY.id, ach: [], daily: null };   // 新玩家見面禮：可先轉一次扭蛋
}

// 舊版只記錄曾抵達的目的地。保留各城市的章，里程只補登可確認的首航。
const data = load();
if (!data.passport) {
  const stamps = {};
  let km = 0;
  for (const code of new Set(data.routes || [])) {
    if (!Object.hasOwn(DESTS, code)) continue;
    stamps[code] = { count:1, date:null };
    km += DESTS[code].km;
  }
  data.passport = { km, stamps, missions:{}, branches:[] };
}

export const progress = {
  data,
  stored:true,
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); this.stored = true; }
    catch { this.stored = false; }
  },
  arrive(dest, branch, missions) {
    const book = this.data.passport;
    const before = book.km;
    const distance = DESTS[dest].km;
    book.km += distance;
    const stamp = book.stamps[dest] ||= { count:0 };
    stamp.date = todayKey();
    stamp.count++;
    if (branch && !book.branches.includes(dest)) book.branches.push(dest);
    const earned = book.missions[dest] ||= [];
    for (const id of missions) if (!earned.includes(id)) earned.push(id);
    this.save();
    const unlocked = Object.values(CHAPTERS).filter(c => c.km > before && c.km <= book.km).sort((a,b) => a.km - b.km);
    return { distance, rank:rank(book.km), promoted:rank(before).level < rank(book.km).level, unlocked };
  },
  addCoins(n) { this.data.coins += n; this.save(); },
  livery() { return [...LIVERIES, WINTER].find((l) => l.id === this.data.livery) || COMPANY; },
  // 第一次完成聖誕夜航時送出限定塗裝並直接套用
  giveWinter() {
    if (this.data.winter) return false;
    this.data.winter = true; this.data.livery = WINTER.id; this.save();
    return true;
  },
  select(id) { if (id === COMPANY.id || id === WINTER.id && this.data.winter || this.data.owned.includes(id)) { this.data.livery = id; this.save(); } },
  // 轉扭蛋：依稀有度權重抽一個塗裝；重複時退還部分金幣
  spin() {
    if (this.data.coins < GACHA_COST) return null;
    this.data.coins -= GACHA_COST;
    const pool = LIVERIES.flatMap((l) => Array(WEIGHT[l.rarity]).fill(l));
    const got = pool[Math.floor(Math.random() * pool.length)];
    const dup = this.data.owned.includes(got.id);
    if (dup) this.data.coins += 100;
    else { this.data.owned.push(got.id); this.data.livery = got.id; }
    this.save();
    return { got, dup };
  },
  // 解鎖成就：回傳成就物件（新解鎖）或 null
  unlock(id) {
    if (this.data.ach.includes(id)) return null;
    this.data.ach.push(id); this.save();
    return ACHIEVEMENTS.find((a) => a.id === id) || null;
  },
  dailyBest(score) {
    const k = todayKey();
    if (!this.data.daily || this.data.daily.date !== k) this.data.daily = { date: k, best: 0 };
    const isBest = score > this.data.daily.best;
    if (isBest) this.data.daily.best = score;
    this.save();
    return isBest;
  },
  finishFlight(score, coins) {
    this.data.flights++;
    const isBest = score > this.data.best;
    if (isBest) this.data.best = score;
    this.data.coins += coins;
    this.save();
    return isBest;
  },
};
