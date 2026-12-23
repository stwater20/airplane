// 即時航班共用資料層：地圖（live.js）與機場看板（airport.js）共用。資料：adsb.lol（ODbL 1.0），經 worker/live-proxy.js 代理
export const EN = document.documentElement.lang === 'en';
export const say = (zh, en) => (EN ? en : zh);
export const LOCALE = say('zh-TW', 'en-US');
export const KT = 0.514444, FT = 0.3048;
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmt = (n) => Math.round(n).toLocaleString(LOCALE);
const API = '/api/live';
const DRIFT = 240;                 // 最多依航向往前推算幾秒，太久沒更新就停在原地

export const AIRLINES = {
  CAL: ['中華航空', 'China Airlines'], EVA: ['長榮航空', 'EVA Air'], SJX: ['星宇航空', 'STARLUX Airlines'], TTW: ['台灣虎航', 'Tigerair Taiwan'],
  MDA: ['華信航空', 'Mandarin Airlines'], UIA: ['立榮航空', 'UNI Air'], DAC: ['德安航空', 'Daily Air'],
  CPA: ['國泰航空', 'Cathay Pacific'], HKE: ['香港快運', 'HK Express'], CRK: ['香港航空', 'Hong Kong Airlines'], HGB: ['大灣區航空', 'Greater Bay Airlines'],
  AHK: ['華民航空', 'Air Hong Kong'], AMU: ['澳門航空', 'Air Macau'],
  JAL: ['日本航空', 'Japan Airlines'], ANA: ['全日空', 'All Nippon Airways'], APJ: ['樂桃航空', 'Peach'], JJP: ['捷星日本', 'Jetstar Japan'],
  SKY: ['天馬航空', 'Skymark'], TZP: ['ZIPAIR', 'ZIPAIR'], NCA: ['日本貨物航空', 'Nippon Cargo'],
  KAL: ['大韓航空', 'Korean Air'], AAR: ['韓亞航空', 'Asiana'], JNA: ['真航空', 'Jin Air'], TWB: ['德威航空', "T'way Air"], JJA: ['濟州航空', 'Jeju Air'],
  ABL: ['釜山航空', 'Air Busan'], ESR: ['易斯達航空', 'Eastar Jet'],
  SIA: ['新加坡航空', 'Singapore Airlines'], TGW: ['酷航', 'Scoot'], THA: ['泰國航空', 'Thai Airways'], TVJ: ['泰國越捷航空', 'Thai Vietjet'],
  AIQ: ['泰國亞洲航空', 'Thai AirAsia'], TLM: ['泰國獅子航空', 'Thai Lion Air'], VJC: ['越捷航空', 'VietJet Air'], HVN: ['越南航空', 'Vietnam Airlines'],
  PAL: ['菲律賓航空', 'Philippine Airlines'], CEB: ['宿霧太平洋航空', 'Cebu Pacific'], MAS: ['馬來西亞航空', 'Malaysia Airlines'], AXM: ['亞洲航空', 'AirAsia'],
  XAX: ['全亞洲航空', 'AirAsia X'], MXD: ['馬來西亞峇迪航空', 'Batik Air Malaysia'], GIA: ['印尼鷹航', 'Garuda Indonesia'],
  UAE: ['阿聯酋航空', 'Emirates'], QTR: ['卡達航空', 'Qatar Airways'], ETD: ['阿提哈德航空', 'Etihad'], THY: ['土耳其航空', 'Turkish Airlines'],
  UAL: ['聯合航空', 'United'], DAL: ['達美航空', 'Delta'], AAL: ['美國航空', 'American'], ACA: ['加拿大航空', 'Air Canada'], QFA: ['澳洲航空', 'Qantas'],
  KLM: ['荷蘭皇家航空', 'KLM'], AFR: ['法國航空', 'Air France'], DLH: ['漢莎航空', 'Lufthansa'], BAW: ['英國航空', 'British Airways'], FIN: ['芬蘭航空', 'Finnair'],
  CCA: ['中國國際航空', 'Air China'], CES: ['中國東方航空', 'China Eastern'], CSN: ['中國南方航空', 'China Southern'], CSH: ['上海航空', 'Shanghai Airlines'],
  CXA: ['廈門航空', 'XiamenAir'], CSZ: ['深圳航空', 'Shenzhen Airlines'], CHH: ['海南航空', 'Hainan Airlines'], CQH: ['春秋航空', 'Spring Airlines'],
  CSC: ['四川航空', 'Sichuan Airlines'], CDG: ['山東航空', 'Shandong Airlines'], DKH: ['吉祥航空', 'Juneyao Air'], CDC: ['長龍航空', 'Loong Air'], QDA: ['青島航空', 'Qingdao Airlines'],
  CSS: ['順豐航空', 'SF Airlines'], CYZ: ['中國郵政航空', 'China Postal Airlines'],
  FDX: ['聯邦快遞', 'FedEx'], UPS: ['UPS', 'UPS'], CLX: ['盧森堡貨運航空', 'Cargolux'], CKS: ['卡利塔航空', 'Kalitta Air'], GTI: ['亞特拉斯航空', 'Atlas Air'], PAC: ['博立貨運航空', 'Polar Air Cargo'],
};
export const HOME = new Set(['CAL', 'EVA', 'SJX', 'TTW', 'MDA', 'UIA', 'DAC']);
const AIRBUS = say('空中巴士 ', 'Airbus '), BOEING = say('波音 ', 'Boeing ');
// 機型代碼 → 名稱、機隊圖鑑頁、是否為廣體機
export const TYPES = {
  A319: [AIRBUS + 'A319'], A320: [AIRBUS + 'A320'], A321: [AIRBUS + 'A321'], A20N: [AIRBUS + 'A320neo', 'airbus-a320neo'], A21N: [AIRBUS + 'A321neo', 'airbus-a321neo'],
  A332: [AIRBUS + 'A330-200', '', 1], A333: [AIRBUS + 'A330-300', 'airbus-a330-300', 1], A338: [AIRBUS + 'A330-800', '', 1], A339: [AIRBUS + 'A330-900', 'airbus-a330-900', 1],
  A359: [AIRBUS + 'A350-900', 'airbus-a350-900', 1], A35K: [AIRBUS + 'A350-1000', 'airbus-a350-1000', 1], A388: [AIRBUS + 'A380', 'airbus-a380', 1],
  B733: [BOEING + '737-300'], B737: [BOEING + '737-700'], B738: [BOEING + '737-800', 'boeing-737-800'], B739: [BOEING + '737-900'], B38M: [BOEING + '737 MAX 8'], B39M: [BOEING + '737 MAX 9'],
  B744: [BOEING + '747-400', '', 1], B748: [BOEING + '747-8', 'boeing-747-8', 1], B752: [BOEING + '757-200'], B763: [BOEING + '767-300', '', 1],
  B772: [BOEING + '777-200', '', 1], B773: [BOEING + '777-300', '', 1], B77L: [BOEING + '777F／200LR', '', 1], B77W: [BOEING + '777-300ER', 'boeing-777-300er', 1],
  B788: [BOEING + '787-8', '', 1], B789: [BOEING + '787-9', 'boeing-787-9', 1], B78X: [BOEING + '787-10', '', 1], MD11: ['MD-11', '', 1],
  AT75: ['ATR 72-500'], AT76: ['ATR 72-600', 'atr-72-600'], DH8D: ['Dash 8-400'], DHC6: ['DHC-6 Twin Otter'], E190: ['Embraer E190'], E195: ['Embraer E195'],
  GLF6: [say('灣流 G650', 'Gulfstream G650'), 'gulfstream-g650'],
};
if (EN) TYPES.B77L[0] = 'Boeing 777F / 200LR';
export const PROPS = new Set(['AT72', 'AT75', 'AT76', 'DH8D', 'DHC6', 'C130', 'P3', 'E2']);
export const AIRPORTS = [
  ['TPE', '桃園', 'Taoyuan', 25.0777, 121.2328], ['TSA', '松山', 'Songshan', 25.0694, 121.5525], ['KHH', '高雄', 'Kaohsiung', 22.5771, 120.35],
  ['RMQ', '台中', 'Taichung', 24.2647, 120.6208], ['HUN', '花蓮', 'Hualien', 24.0231, 121.6178], ['TTT', '台東', 'Taitung', 22.755, 121.1017],
  ['TNN', '台南', 'Tainan', 22.9504, 120.2057], ['CYI', '嘉義', 'Chiayi', 23.4618, 120.3928], ['MZG', '澎湖', 'Penghu', 23.5687, 119.6282],
  ['KNH', '金門', 'Kinmen', 24.4279, 118.3594], ['LZN', '南竿', 'Nangan', 26.1598, 119.9582], ['XMN', '廈門', 'Xiamen', 24.544, 118.1278],
  ['FOC', '福州', 'Fuzhou', 25.9351, 119.6633], ['ISG', '石垣', 'Ishigaki', 24.3964, 124.245],
].map(([code, zh, en, lat, lon]) => ({ code, name: say(zh, en), lat, lon }));
// 松山與桃園只隔 17 浬，單看位置容易猜錯：松山只收這些航空公司，其中立榮、華信、德安不在桃園起降
const SONGSHAN = new Set(['UIA', 'MDA', 'DAC', 'CAL', 'EVA', 'JAL', 'ANA', 'CCA', 'CES', 'CSH', 'CSN', 'CXA', 'CSZ', 'CSC', 'CHH', 'TWB', 'ESR', '']);
const DOMESTIC = new Set(['UIA', 'MDA', 'DAC']);
export const BOARDS = ['TPE', 'TSA', 'KHH', 'RMQ'];
export const PAGES = { TPE: 'taoyuan', TSA: 'songshan', KHH: 'kaohsiung', RMQ: 'taichung' };   // 有看板頁的機場

export const airlineOf = (p) => AIRLINES[p.airline]?.[EN ? 1 : 0] || '';
export const typeOf = (p) => TYPES[p.type]?.[0] || p.type || '';
// 飛機不一定會廣播每個欄位：alt、gs、trk、vs 為 null 代表未提供，不可當成 0 顯示
export const parked = (p) => p.ground || (p.alt !== null && p.alt < 200 && p.gs < 60);
export const label = (p) => p.cs || p.reg || p.hex.toUpperCase();

export function gap(p, a) {               // 到機場的距離（浬），以及機頭偏離機場方向幾度
  const dx = (a.lon - p.lon) * Math.cos(p.lat * Math.PI / 180), dy = a.lat - p.lat;
  const off = p.trk === null ? 90 : Math.abs(((Math.atan2(dx, dy) * 180 / Math.PI - p.trk + 540) % 360) - 180);   // 航向不明時不判斷起降
  return { a, dist: Math.hypot(dx, dy) * 60, off };
}
// 由位置、航向與升降率推估：正在進場、剛起飛，或停在哪座機場
export function whereabouts(p) {
  if (p.alt === null) return null;
  const near = AIRPORTS.filter((a) => (a.code === 'TSA' ? SONGSHAN.has(p.airline) : a.code !== 'TPE' || !DOMESTIC.has(p.airline))).map((a) => gap(p, a)).sort((m, n) => m.dist - n.dist);
  if (near[0].dist < 5 && p.alt < 3000) p.base = near[0].a;      // 低空貼近跑道時最準，記下來供爬升後使用
  if (parked(p)) return near[0].dist < 4 ? { kind: 'ground', apt: near[0].a, dist: near[0].dist } : null;
  if (p.alt > 14000) return null;
  if (p.vs > 300) {
    const from = near.find((g) => g.a === p.base) || near.find((g) => g.dist < 45 && g.off > 90) || (near[0].dist < 6 ? near[0] : null);
    return from && { kind: 'out', apt: from.a, dist: from.dist };
  }
  if (p.vs < -250 || p.alt < 5000) {
    const to = near.filter((g) => g.dist < 50 && g.off < 75).sort((m, n) => m.dist + m.off / 4 - n.dist - n.off / 4)[0];
    return to && { kind: 'in', apt: to.a, dist: to.dist, off: to.off, eta: Math.max(1, Math.round(to.dist / Math.max(p.gs * .85, 110) * 60)) };
  }
  return null;
}
export function phaseOf(p) {
  if (p.emg) return say(`緊急應答機代碼 ${p.squawk}`, `Emergency code ${p.squawk}`);
  const w = p.where;
  if (w?.kind === 'ground') return say(`在${w.apt.name}機場地面`, `On the ground at ${w.apt.name}`);
  if (w?.kind === 'out') return say(`剛從${w.apt.name}起飛`, `Departing ${w.apt.name}`);
  if (w?.kind === 'in') return say(`往${w.apt.name}進場，約 ${w.eta} 分鐘`, `Approaching ${w.apt.name}, about ${w.eta} min`);
  if (parked(p)) return say('在地面', 'On the ground');
  if (p.vs > 500) return say('爬升中', 'Climbing');
  if (p.vs < -500) return say('下降中', 'Descending');
  if (p.vs === null || p.alt === null) return say('飛行中', 'In flight');
  return p.alt > 20000 ? say('巡航中', 'Cruising') : say('平飛', 'Level flight');
}

// 依速度與航向推算現在的位置
export function predict(p, now) {
  if (parked(p) || p.gs === null || p.trk === null) return [p.lon, p.lat];
  const d = p.gs * KT * Math.max(0, Math.min(DRIFT, (now - p.t) / 1000)), br = p.trk * Math.PI / 180;
  return [p.lon + d * Math.sin(br) / (111320 * Math.cos(p.lat * Math.PI / 180)), p.lat + d * Math.cos(br) / 111320];
}

// ── 起降方向：看低空飛機的航向和跑道哪一端一致。跑道：真方位、兩端編號與標高（呎）──
const FIELD = { TPE: [50, '05', '23', 106], TSA: [95, '10', '28', 18], KHH: [90, '09', '27', 31], RMQ: [0, '36', '18', 665] };
const WAYS = say(['北', '東北', '東', '東南', '南', '西南', '西', '西北'], ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest']);
export const compass = (deg) => WAYS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
const votes = Object.fromEntries(BOARDS.map((c) => [c, new Map()]));   // 最近 30 分鐘看到的方向
function vote(planes, now) {
  for (const p of planes.values()) {
    const w = p.where, f = w && FIELD[w.apt.code];
    if (!f || p.miss || w.kind === 'ground' || p.alt === null || p.alt - f[3] > 4000 || w.dist > 12 || p.trk === null) continue;
    const off = Math.abs(((p.trk - f[0] + 540) % 360) - 180);
    if (off < 25 || off > 155) votes[w.apt.code].set(p.hex, { end: off < 25 ? 0 : 1, at: now });
  }
  for (const v of Object.values(votes)) for (const [hex, one] of v) if (now - one.at > 30 * 60e3) v.delete(hex);
}
export function flow(code) {
  const [head, a, b] = FIELD[code], list = [...votes[code].values()].sort((m, n) => n.at - m.at).slice(0, 6), ones = list.filter((v) => v.end).length;
  if (!list.length || ones * 2 === list.length) return null;
  const end = ones * 2 > list.length ? 1 : 0, deg = head + end * 180;
  return { end: [a, b][end], deg, from: compass(deg + 180), to: compass(deg), n: end ? ones : list.length - ones };
}
// 還沒對正跑道的飛機，要先繞到跑道外約 8 浬再直線進場，抵達時間照這條路估
function detour(p) {
  const w = p.where, f = FIELD[w.apt.code] && flow(w.apt.code);
  if (w.kind !== 'in' || !f || p.trk === null) return;
  const r = f.deg * Math.PI / 180, fix = { lat: w.apt.lat - Math.cos(r) * 8 / 60, lon: w.apt.lon - Math.sin(r) * 8 / 60 / Math.cos(w.apt.lat * Math.PI / 180) };
  const lined = Math.abs(((p.trk - f.deg + 540) % 360) - 180) < 30 && w.off < 25;
  if (!lined) w.eta = Math.max(w.eta, Math.round((gap(p, fix).dist + 8) / Math.max(p.gs * .8, 130) * 60));
}

// 把一次回應併入 planes（hex → 飛機狀態）。keep 是正在看的飛機，訊號消失也先留著
export function track(planes, d, keep = null) {
  const seen = new Set();
  for (const a of d.ac) {
    if (typeof a.lat !== 'number') continue;
    seen.add(a.hex);
    const p = planes.get(a.hex) || { hex: a.hex, trk: null };
    planes.set(a.hex, p);
    const cs = (a.flight || '').trim(), ground = a.alt_baro === 'ground';
    Object.assign(p, {
      cs, reg: a.r || '', type: a.t || '', lat: a.lat, lon: a.lon, t: d.now - (a.seen_pos || 0) * 1000, gs: a.gs ?? null, trk: a.track ?? p.trk,
      alt: ground ? 0 : typeof (a.alt_baro ?? a.alt_geom) === 'number' ? Math.max(0, a.alt_baro ?? a.alt_geom) : null, ground, vs: a.baro_rate ?? a.geom_rate ?? null,
      squawk: a.squawk || '', emg: ['7500', '7600', '7700'].includes(a.squawk), airline: /^[A-Z]{3}\d/.test(cs) ? cs.slice(0, 3) : '', miss: 0,
      shape: a.category === 'A7' ? 'heli' : PROPS.has(a.t) ? 'prop' : 'jet', size: TYPES[a.t]?.[2] ? 1.2 : ['A1', 'B1', 'B4', 'A7'].includes(a.category) ? .75 : 1,
    });
    p.where = whereabouts(p);
  }
  vote(planes, d.now);
  for (const p of planes.values()) if (p.where) detour(p);
  // 連續兩次沒出現就移除（關掉應答機或飛出範圍）
  for (const [hex, p] of planes) if (!seen.has(hex) && ++p.miss >= 2 && hex !== keep) planes.delete(hex);
}

// 定時取資料。on.data(回應, 示範快照的時間或 null)、on.report(狀態, 文字)、on.reset()：從示範快照切回即時資料之前
export function feed(on) {
  let retry = 0, fresh = 0, demo = null;
  const status = (d) => {
    if (demo) return on.report('demo', say(`示範畫面，${demo.toLocaleDateString(LOCALE)} 的航班快照`, `Sample snapshot from ${demo.toLocaleDateString(LOCALE)}`));
    const at = new Date(d.now).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hour12: EN });
    return on.report(d.stale ? 'late' : 'ok', d.stale ? say(`資料延遲，停在 ${at}`, `Delayed. Last data at ${at}`) : on.updated(at));
  };
  async function poll() {
    clearTimeout(retry);
    let wait = 60;
    if (!document.hidden) {
      try {
        const r = await fetch(API, { cache: 'no-store' });
        if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) throw new Error(String(r.status));
        const d = await r.json();
        if (!d.ac?.length) throw new Error('empty');
        if (demo) { demo = null; Object.values(votes).forEach((v) => v.clear()); on.reset(); }
        fresh = d.now;
        on.data(d);
        status(d);
        wait = Math.min(120, Math.max(20, (d.now - Date.now()) / 1000 + (d.ttl || 90) + 4));   // 等代理快取更新後再問
      } catch {
        if (fresh) on.report('late', say('連線中斷，稍後自動重試', 'Connection lost. Retrying soon'));
        else if (!demo) await snapshot();
      }
    }
    retry = setTimeout(poll, wait * 1000);
  }
  // 代理失敗時，用一份標明日期的快照展示
  async function snapshot() {
    try {
      const d = await (await fetch('/live/demo.json')).json();
      demo = new Date(d.now);
      on.data({ ...d, now: Date.now() });
      status(d);
    } catch { on.report('late', say('暫時無法取得航班資料', 'Flight data is unavailable right now')); }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - fresh > 60000) poll(); });
  poll();
}
