// 台灣上空即時航班。資料：adsb.lol（ODbL 1.0），經 Cloudflare Worker 代理（worker/live-proxy.js）
/* global maplibregl */
const EN = document.documentElement.lang === 'en';
const say = (zh, en) => (EN ? en : zh);
const LOCALE = say('zh-TW', 'en-US');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = matchMedia('(max-width: 760px)');

const API = '/api/live';
const DRIFT = 240;                 // 最多依航向往前推算幾秒，太久沒更新就停在原地
const KT = 0.514444, FT = 0.3048;
const TAIWAN = [120.95, 23.75];

const AIRLINES = {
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
const HOME = new Set(['CAL', 'EVA', 'SJX', 'TTW', 'MDA', 'UIA', 'DAC']);
const AIRBUS = say('空中巴士 ', 'Airbus '), BOEING = say('波音 ', 'Boeing ');
// 機型代碼 → 名稱、機隊圖鑑頁、是否為廣體機
const TYPES = {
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
const PROPS = new Set(['AT72', 'AT75', 'AT76', 'DH8D', 'DHC6', 'C130', 'P3', 'E2']);
const AIRPORTS = [
  ['TPE', '桃園', 'Taoyuan', 25.0777, 121.2328], ['TSA', '松山', 'Songshan', 25.0694, 121.5525], ['KHH', '高雄', 'Kaohsiung', 22.5771, 120.35],
  ['RMQ', '台中', 'Taichung', 24.2647, 120.6208], ['HUN', '花蓮', 'Hualien', 24.0231, 121.6178], ['TTT', '台東', 'Taitung', 22.755, 121.1017],
  ['TNN', '台南', 'Tainan', 22.9504, 120.2057], ['CYI', '嘉義', 'Chiayi', 23.4618, 120.3928], ['MZG', '澎湖', 'Penghu', 23.5687, 119.6282],
  ['KNH', '金門', 'Kinmen', 24.4279, 118.3594], ['LZN', '南竿', 'Nangan', 26.1598, 119.9582], ['XMN', '廈門', 'Xiamen', 24.544, 118.1278],
  ['FOC', '福州', 'Fuzhou', 25.9351, 119.6633], ['ISG', '石垣', 'Ishigaki', 24.3964, 124.245],
].map(([code, zh, en, lat, lon]) => ({ code, name: say(zh, en), lat, lon }));
// 松山與桃園只隔 17 浬，單看位置容易猜錯：松山只收這些航空公司，其中立榮、華信、德安不在桃園起降
const SONGSHAN = new Set(['UIA', 'MDA', 'DAC', 'CAL', 'EVA', 'JAL', 'ANA', 'CCA', 'CES', 'CSH', 'CSN', 'CXA', 'CSZ', 'CSC', 'CHH', 'TWB', 'ESR', '']);
const DOMESTIC = new Set(['UIA', 'MDA', 'DAC']);
const BOARDS = ['TPE', 'TSA', 'KHH', 'RMQ'];

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (name) => `<svg class="glyph" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const fmt = (n) => Math.round(n).toLocaleString(LOCALE);
const empty = () => ({ type: 'FeatureCollection', features: [] });
const planes = new Map();          // hex → 飛機狀態
let selected = null, follow = false, only = '', board = 'TPE', demo = false, fresh = 0, query = '';

// ── 資料 ──
const airlineOf = (p) => AIRLINES[p.airline]?.[EN ? 1 : 0] || '';
const typeOf = (p) => TYPES[p.type]?.[0] || p.type || '';
// 飛機不一定會廣播每個欄位：alt、gs、trk、vs 為 null 代表未提供，不可當成 0 顯示
const parked = (p) => p.ground || (p.alt !== null && p.alt < 200 && p.gs < 60);
const label = (p) => p.cs || p.reg || p.hex.toUpperCase();

function gap(p, a) {               // 到機場的距離（浬），以及機頭偏離機場方向幾度
  const dx = (a.lon - p.lon) * Math.cos(p.lat * Math.PI / 180), dy = a.lat - p.lat;
  const off = p.trk === null ? 90 : Math.abs(((Math.atan2(dx, dy) * 180 / Math.PI - p.trk + 540) % 360) - 180);   // 航向不明時不判斷起降
  return { a, dist: Math.hypot(dx, dy) * 60, off };
}
// 由位置、航向與升降率推估：正在進場、剛起飛，或停在哪座機場
function whereabouts(p) {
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
    return to && { kind: 'in', apt: to.a, dist: to.dist, eta: Math.max(1, Math.round(to.dist / Math.max(p.gs * .85, 110) * 60)) };
  }
  return null;
}
function phaseOf(p) {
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

let retry = 0;
async function poll() {
  clearTimeout(retry);
  let wait = 60;
  if (!document.hidden) {
    try {
      const r = await fetch(API, { cache: 'no-store' });
      if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) throw new Error(String(r.status));
      const d = await r.json();
      if (!d.ac?.length) throw new Error('empty');
      if (demo) { demo = false; unselect(); planes.clear(); }   // 從示範快照切回即時資料
      fresh = d.now;
      ingest(d);
      wait = Math.min(120, Math.max(20, (d.now - Date.now()) / 1000 + (d.ttl || 90) + 4));   // 等代理快取更新後再問
    } catch {
      if (fresh) report('late', say('連線中斷，稍後自動重試', 'Connection lost. Retrying soon'));
      else if (!planes.size) await snapshot();
    }
  }
  retry = setTimeout(poll, wait * 1000);
}
// 代理尚未啟用或失敗時，用一份標明時間的快照展示
async function snapshot() {
  try {
    const d = await (await fetch('/live/demo.json')).json();
    demo = new Date(d.now);
    ingest({ ...d, now: Date.now() });
  } catch { report('late', say('暫時無法取得航班資料', 'Flight data is unavailable right now')); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - fresh > 60000) poll(); });

function ingest(d) {
  const seen = new Set();
  for (const a of d.ac) {
    if (typeof a.lat !== 'number') continue;
    seen.add(a.hex);
    const p = planes.get(a.hex) || { hex: a.hex, trail: [], trk: null };
    planes.set(a.hex, p);
    const cs = (a.flight || '').trim(), ground = a.alt_baro === 'ground';
    Object.assign(p, {
      cs, reg: a.r || '', type: a.t || '', lat: a.lat, lon: a.lon, t: d.now - (a.seen_pos || 0) * 1000, gs: a.gs ?? null, trk: a.track ?? p.trk,
      alt: ground ? 0 : typeof (a.alt_baro ?? a.alt_geom) === 'number' ? Math.max(0, a.alt_baro ?? a.alt_geom) : null, ground, vs: a.baro_rate ?? a.geom_rate ?? null,
      squawk: a.squawk || '', emg: ['7500', '7600', '7700'].includes(a.squawk), airline: /^[A-Z]{3}\d/.test(cs) ? cs.slice(0, 3) : '', miss: 0,
      shape: a.category === 'A7' ? 'heli' : PROPS.has(a.t) ? 'prop' : 'jet', size: TYPES[a.t]?.[2] ? 1.2 : ['A1', 'B1', 'B4', 'A7'].includes(a.category) ? .75 : 1,
    });
    p.where = whereabouts(p);
    const last = p.trail.at(-1);
    if (!last || Math.abs(last[0] - a.lon) + Math.abs(last[1] - a.lat) > .002) p.trail.push([a.lon, a.lat]);
    if (p.trail.length > 400) p.trail.shift();
  }
  // 連續兩次沒出現就移除（關掉應答機或飛出範圍）
  for (const [hex, p] of planes) if (!seen.has(hex) && ++p.miss >= 2 && hex !== selected) planes.delete(hex);
  if (demo) report('demo', say(`示範畫面，${demo.toLocaleDateString(LOCALE)} 的航班快照`, `Sample snapshot from ${demo.toLocaleDateString(LOCALE)}`));
  else {
    const at = new Date(d.now).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hour12: EN });
    report(d.stale ? 'late' : 'ok', d.stale ? say(`資料延遲，停在 ${at}`, `Delayed. Last data at ${at}`) : say(`${at} 更新，共 ${planes.size} 架`, `Updated ${at}, ${planes.size} aircraft`));
  }
  renderAll();
  if (selected) freshen(); else fromHash();
}
function report(kind, text) { $('#status').dataset.kind = kind; $('#status span').textContent = text; }

// 依速度與航向推算現在的位置
function predict(p, now) {
  if (parked(p) || p.gs === null || p.trk === null) return [p.lon, p.lat];
  const d = p.gs * KT * Math.max(0, Math.min(DRIFT, (now - p.t) / 1000)), br = p.trk * Math.PI / 180;
  return [p.lon + d * Math.sin(br) / (111320 * Math.cos(p.lat * Math.PI / 180)), p.lat + d * Math.cos(br) / 111320];
}

// ── 面板 ──
function paint(el, html) {         // 重畫清單時保留鍵盤焦點
  const old = el.contains(document.activeElement) ? document.activeElement : null;
  el.innerHTML = html;
  if (old?.dataset.hex) el.querySelector(`[data-hex="${CSS.escape(old.dataset.hex)}"]`)?.focus();
  else if (old?.dataset.air !== undefined) el.querySelector(`[data-air="${CSS.escape(old.dataset.air)}"]`)?.focus();
  else if (old?.dataset.apt) el.querySelector(`[data-apt="${CSS.escape(old.dataset.apt)}"]`)?.focus();
}
const none = (text) => `<p class="none">${text}</p>`;
const row = (p, value) => `<button class="row" data-hex="${esc(p.hex)}"${p.hex === selected ? ' aria-current="true"' : ''}><b>${esc(label(p))}</b><span>${esc(airlineOf(p) || typeOf(p) || p.reg)}</span><em>${value}</em></button>`;

function renderAll() { renderStats(); renderBoard(); renderRank(); renderAirlines(); renderFound(); }
function renderStats() {
  const all = [...planes.values()], air = all.filter((p) => !parked(p));
  $('#sAir').textContent = air.length;
  $('#sLow').textContent = air.filter((p) => p.alt !== null && p.alt < 10000).length;
  $('#sHome').textContent = air.filter((p) => HOME.has(p.airline)).length;
  $('#sGround').textContent = all.length - air.length;
}
const cells = (text, n) => `<span class="cells" aria-hidden="true">${[...text.padEnd(n).slice(0, n)].map((c) => `<i>${c === ' ' ? '&nbsp;' : esc(c)}</i>`).join('')}</span><span class="sr">${esc(text)}</span>`;
function renderBoard() {
  const here = [...planes.values()].filter((p) => p.where?.apt.code === board);
  const list = (kind) => here.filter((p) => p.where.kind === kind).sort((a, b) => a.where.dist - b.where.dist).slice(0, 8);
  const line = (p, note) => `<button data-hex="${esc(p.hex)}"${p.hex === selected ? ' aria-current="true"' : ''}>${cells(label(p), 7)}<span>${esc(airlineOf(p) || typeOf(p))}</span><em>${note}</em></button>`;
  const part = (title, rows) => `<h3>${title}</h3>${rows.length ? rows.join('') : none(say('目前沒有航班', 'No flights right now'))}`;
  paint($('#t-board'), `<div class="apts" role="group" aria-label="${say('選擇機場', 'Choose an airport')}">${BOARDS.map((c) => `<button data-apt="${c}" aria-pressed="${c === board}"><b>${c}</b>${AIRPORTS.find((a) => a.code === c).name}</button>`).join('')}</div>
    <div class="board">${part(say('進場中', 'Arriving'), list('in').map((p) => line(p, say(`約 ${p.where.eta} 分`, `~${p.where.eta} min`))))}
    ${part(say('剛起飛', 'Departing'), list('out').map((p) => line(p, say(`${fmt(p.alt * FT)} 公尺`, `${fmt(p.alt)} ft`))))}
    ${part(say('停機坪與滑行道', 'On the ground'), list('ground').map((p) => line(p, esc(p.type))))}</div>
    <p class="note">${say('起降狀態由位置、航向與升降率推估，並非機場公告的航班時刻。', 'Status is estimated from position, heading and vertical speed. It is not the airport’s published schedule.')}</p>`);
}
function renderRank() {
  const air = [...planes.values()].filter((p) => !parked(p));
  const top = (title, key, value, keep = () => true) => {
    const list = air.filter(keep).sort((a, b) => key(b) - key(a)).slice(0, 5);
    return `<h3>${title}</h3>${list.length ? list.map((p) => row(p, value(p))).join('') : none(say('目前沒有', 'None right now'))}`;
  };
  paint($('#t-rank'), top(say('飛得最高', 'Highest'), (p) => p.alt, (p) => say(`${fmt(p.alt * FT)} 公尺`, `${fmt(p.alt)} ft`), (p) => p.alt !== null)
    + top(say('飛得最快', 'Fastest'), (p) => p.gs, (p) => `${fmt(p.gs * 1.852)} km/h`, (p) => p.gs !== null)
    + top(say('爬升最快', 'Fastest climb'), (p) => p.vs, (p) => say(`每分 ${fmt(p.vs * FT)} 公尺`, `${fmt(p.vs)} ft/min`), (p) => p.vs > 300)
    + top(say('下降最快', 'Fastest descent'), (p) => -p.vs, (p) => say(`每分 ${fmt(-p.vs * FT)} 公尺`, `${fmt(-p.vs)} ft/min`), (p) => p.vs < -300)
    + `<p class="note">${say('速度是相對地面的速度，順著高空強風飛時會更快。', 'Speeds are measured over the ground, so a strong tailwind makes a flight faster.')}</p>`);
}
function renderAirlines() {
  const count = new Map();
  for (const p of planes.values()) if (p.airline) count.set(p.airline, (count.get(p.airline) || 0) + 1);
  const list = [...count].sort((a, b) => b[1] - a[1]), rest = planes.size - list.reduce((n, [, c]) => n + c, 0);
  paint($('#t-air'), `<p class="note">${say('選一家航空公司，地圖只會凸顯它的飛機。', 'Choose an airline to highlight its aircraft on the map.')}</p>`
    + (only ? `<button class="wide" data-air="">${icon('close')}${say('顯示全部', 'Show all')}</button>` : '')
    + list.map(([code, n]) => `<button class="row" data-air="${esc(code)}" aria-pressed="${code === only}"><b>${esc(code)}</b><span>${esc(AIRLINES[code]?.[EN ? 1 : 0] || say('其他航空公司', 'Other operator'))}</span><i class="meter" style="--n:${n / list[0][1]}"></i><em>${n}</em></button>`).join('')
    + (rest ? `<p class="note">${say(`另有 ${rest} 架沒有航空公司代碼，例如私人或公務飛機。`, `${rest} more have no airline code, such as private or government aircraft.`)}</p>` : ''));
}
function matches(q) {
  const flat = (s) => s.toUpperCase().replace(/[\s-]/g, '');
  const k = flat(q);
  return k ? [...planes.values()].filter((p) => [p.cs, p.reg, airlineOf(p), p.hex].some((s) => flat(s).includes(k))).sort((a, b) => (flat(b.cs) === k) - (flat(a.cs) === k)).slice(0, 6) : [];
}
function renderFound() {
  const list = matches(query);
  $('#found').hidden = !query;
  if (query) paint($('#found'), list.length ? list.map((p) => row(p, esc(typeOf(p)))).join('') : none(say('這個範圍內找不到，可能還沒起飛或已飛出地圖。', 'Not found in this area. It may not have departed, or it has left the map.')));
}

// ── 航班卡 ──
const compass = (d) => say(['北', '東北', '東', '東南', '南', '西南', '西', '西北'], ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'])[Math.round((((d % 360) + 360) % 360) / 45) % 8];
function select(hex) {
  const p = planes.get(hex);
  if (!p) return;
  selected = hex; follow = true;
  history.replaceState(null, '', '#' + encodeURIComponent(p.cs || 'hex-' + hex));
  const slug = TYPES[p.type]?.[1];
  $('#card').innerHTML = `<header><div><small>${esc(airlineOf(p) || say('未提供航空公司', 'Operator not provided'))}</small><h2>${esc(label(p))}</h2><p data-v="phase"></p></div>
      <button class="close" data-close aria-label="${say('關閉', 'Close')}">${icon('close')}</button></header>
    <dl>${[['alt', say('高度', 'Altitude')], ['gs', say('對地速度', 'Ground speed')], ['trk', say('航向', 'Heading')], ['vs', say('垂直速度', 'Vertical speed')]].map(([k, name]) => `<div><dt>${name}</dt><dd><b data-v="${k}"></b><small data-v="${k}2"></small></dd></div>`).join('')}</dl>
    ${slug ? `<a class="model" href="${say('/', '/en/')}fleet/${slug}/"><img src="/assets/fleet/${slug}-side.svg" alt="" width="112" height="44"><span>${esc(typeOf(p))}<small>${say('認識這款飛機', 'About this aircraft')}</small></span>${icon('next')}</a>`
      : typeOf(p) ? `<p class="model"><span>${esc(typeOf(p))}</span></p>` : ''}
    <div class="acts"><button data-follow aria-pressed="true">${icon('aim')}<span></span></button><button data-share>${icon('share')}${say('分享', 'Share')}</button></div>`;
  $('#card').hidden = false;
  document.body.classList.add('picked');
  $('#panel').classList.remove('open');
  $('#grab').setAttribute('aria-expanded', 'false');
  freshen(); renderAll();
  map?.easeTo({ center: predict(p, Date.now()), zoom: Math.max(map.getZoom(), 7.6), padding: room(), duration: calm ? 0 : 900 });
}
function freshen() {
  const p = planes.get(selected);
  if (!p) return;
  const put = (k, v) => { const el = $(`#card [data-v=${k}]`); if (el.textContent !== v) el.textContent = v; };
  const signed = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v));
  put('phase', p.miss ? say('訊號中斷，停在最後位置', 'Signal lost. Showing last position') : phaseOf(p));
  $('#card header').classList.toggle('alert', p.emg);
  const cell = (k, main, sub) => { const ok = p[k] !== null; put(k, ok ? main() : '—'); put(k + '2', ok ? sub() : say('未提供', 'Not reported')); };
  cell('alt', () => say(`${fmt(p.alt * FT)} 公尺`, `${fmt(p.alt)} ft`), () => say(`${fmt(p.alt)} 呎`, `${fmt(p.alt * FT)} m`));
  cell('gs', () => `${fmt(p.gs * 1.852)} km/h`, () => say(`${fmt(p.gs)} 節`, `${fmt(p.gs)} kt`));
  cell('trk', () => `${String(Math.round(p.trk) % 360).padStart(3, '0')}°`, () => say(`往${compass(p.trk)}`, compass(p.trk)));
  cell('vs', () => say(`${signed(p.vs * FT)} 公尺`, `${signed(p.vs)} ft`), () => say('每分鐘', 'per minute'));
  $('#card [data-follow]').setAttribute('aria-pressed', follow);
  $('#card [data-follow] span').textContent = follow ? say('跟隨中', 'Following') : say('跟著它', 'Follow');
}
function unselect() {
  if (!selected) return;
  selected = null; follow = false;
  $('#card').hidden = true;
  document.body.classList.remove('picked');
  history.replaceState(null, '', location.pathname);
  renderAll(); frame();
}
async function share(button) {
  const p = planes.get(selected);
  const data = { title: document.title, text: say(`${label(p)} 正在台灣附近的空中飛行`, `${label(p)} is flying near Taiwan`), url: location.href };
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share(data);
    else { await navigator.clipboard.writeText(data.url); button.lastChild.textContent = say('已複製連結', 'Link copied'); }
  } catch { /* 使用者取消分享 */ }
}
function fromHash() {
  const h = decodeURIComponent(location.hash.slice(1)).toUpperCase();
  if (!h) return;
  const p = h.startsWith('HEX-') ? planes.get(h.slice(4).toLowerCase()) : [...planes.values()].find((x) => x.cs === h);
  if (p) select(p.hex);
}
addEventListener('hashchange', fromHash);

// ── 操作 ──
const openPanel = (on) => { $('#panel').classList.toggle('open', on); $('#grab').setAttribute('aria-expanded', on); if (narrow.matches) frame(); };
document.addEventListener('click', (e) => {
  const t = e.target.closest('button');
  if (!t) return;
  const d = t.dataset;
  if (d.hex) select(d.hex);
  else if (d.apt) {
    board = d.apt; renderBoard();
    const a = AIRPORTS.find((x) => x.code === board);
    unselect(); map?.easeTo({ center: [a.lon, a.lat], zoom: 8.6, padding: room(), duration: calm ? 0 : 900 });
  } else if (d.air !== undefined) { only = d.air === only ? '' : d.air; renderAirlines(); } else if (d.close !== undefined) unselect();
  else if (d.follow !== undefined) { follow = !follow; freshen(); } else if (d.share !== undefined) share(t);
  else if (d.tab) {
    document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', b === t));
    document.querySelectorAll('[role=tabpanel]').forEach((s) => { s.hidden = s.id !== 't-' + d.tab; });
    $('.scroll').scrollTop = 0; openPanel(true);
  }
});
$('.tabs').addEventListener('keydown', (e) => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!step) return;
  const all = [...document.querySelectorAll('[data-tab]')], next = all[(all.indexOf(document.activeElement) + step + all.length) % all.length];
  next.focus(); next.click();
});
$('#random').addEventListener('click', () => {
  const air = [...planes.values()].filter((p) => !parked(p) && !p.miss && p.cs && p.gs !== null && p.trk !== null);
  if (air.length) select(air[Math.floor(Math.random() * air.length)].hex);
});
$('#q').addEventListener('input', (e) => { query = e.target.value.trim(); renderFound(); if (query) openPanel(true); });
$('#search').addEventListener('submit', (e) => { e.preventDefault(); const p = matches(query)[0]; if (p) { $('#q').blur(); select(p.hex); } });
addEventListener('keydown', (e) => { if (e.key === 'Escape') unselect(); });
// 手機抽屜：點或上下滑標題列
let downAt = null, swiped = false;
$('#grab').addEventListener('click', () => { if (!swiped) openPanel(!$('#panel').classList.contains('open')); swiped = false; });
$('#grab').addEventListener('pointerdown', (e) => { downAt = e.clientY; swiped = false; });
addEventListener('pointerup', (e) => {
  if (downAt !== null && Math.abs(e.clientY - downAt) > 24) { swiped = true; openPanel(e.clientY < downAt); setTimeout(() => { swiped = false; }, 60); }
  downAt = null;
});

// ── 地圖 ──
let map = null;
// 面板遮住的範圍不算，讓選取的飛機落在看得到的地圖中央
const room = () => (narrow.matches
  ? { left: 0, right: 0, top: 0, bottom: selected ? $('#card').offsetHeight : $('#panel').classList.contains('open') ? $('#panel').offsetHeight : 130 }
  : { left: $('#panel').offsetWidth + 32, right: selected ? $('#card').offsetWidth + 32 : 0, top: 0, bottom: 0 });
const frame = () => map?.easeTo({ padding: room(), duration: calm ? 0 : 340 });
const INK = '#0b4540', CREAM = '#fffdf5', ACCENT = '#d9571f';
// 把底圖換成航空公司的米色與薄荷綠，並收掉用不到的道路與鐵道細節
function recolor(style) {
  const drop = /^(building|railway|tunnel|road_|highway-(name|shield)|highway_(path|minor)|aeroway|airport|boundary_3|waterway_line|landcover_(ice|glacier))/;
  const tint = { background: '#f7f1e0', water: '#c5dfd7', waterway: '#c5dfd7', park: '#e6ead5', landcover_wood: '#e2e8d1', landuse_residential: '#f0e8d4' };
  style.layers = style.layers.filter((l) => !drop.test(l.id));
  for (const l of style.layers) {
    if (tint[l.id]) l.paint = l.type === 'background' ? { 'background-color': tint[l.id] } : l.type === 'line' ? { 'line-color': tint[l.id], 'line-width': 1 } : { 'fill-color': tint[l.id] };
    else if (l.id.startsWith('highway')) l.paint = { ...l.paint, 'line-color': '#eadfc8' };
    else if (l.type === 'symbol') {
      l.paint = { ...l.paint, 'text-color': /water/.test(l.id) ? '#5f918a' : '#66807a', 'text-halo-color': '#fffaed', 'text-halo-width': 1.2 };
      if (l.layout?.['text-field']) l.layout['text-field'] = ['coalesce', ...(EN ? ['name:en', 'name:latin'] : ['name:zh-Hant', 'name:zh']).map((k) => ['get', k]), ['get', 'name']];
    }
  }
  return style;
}
function stamp(kind) {             // 機頭朝上的單色圖示，顏色由地圖依高度決定
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.translate(32, 32); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineCap = 'round';
  const poly = (...pts) => { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); [...pts].reverse().forEach(([x, y]) => g.lineTo(-x, y)); g.fill(); };
  if (kind === 'heli') {
    g.beginPath(); g.ellipse(0, -3, 6, 10, 0, 0, 7); g.fill(); g.fillRect(-1.5, 4, 3, 20); g.fillRect(-6, 20, 12, 3);
    g.lineWidth = 3; g.beginPath(); g.moveTo(-19, -22); g.lineTo(19, 16); g.moveTo(19, -22); g.lineTo(-19, 16); g.stroke();
  } else {
    poly([0, -27], [2.6, -24.5], [3.6, -19], [3.6, 12], [1.4, 24], [0, 24]);
    if (kind === 'prop') { poly([0, -9], [27, -7], [27, -3], [0, -1]); poly([0, 18], [10, 19], [10, 22.5], [0, 23]); g.fillRect(8, -14, 4, 11); g.fillRect(-12, -14, 4, 11); }
    else { poly([0, -9], [27, 8], [27, 11.5], [0, 4]); poly([0, 15], [10.5, 22], [10.5, 25], [0, 22]); g.fillRect(9, -6, 4, 8); g.fillRect(-13, -6, 4, 8); }
  }
  return { width: 64, height: 64, data: g.getImageData(0, 0, 64, 64).data };
}
function reach() {                 // 資料涵蓋範圍：半徑 250 浬
  const ring = [];
  for (let i = 0; i <= 120; i++) { const a = i / 60 * Math.PI; ring.push([121 + 250 / 60 * Math.sin(a) / Math.cos((23.7 + 250 / 60 * Math.cos(a) / 2) * Math.PI / 180), 23.7 + 250 / 60 * Math.cos(a)]); }
  return { type: 'Feature', geometry: { type: 'LineString', coordinates: ring } };
}
function dressMap() {
  for (const k of ['jet', 'prop', 'heli']) map.addImage(k, stamp(k), { sdf: true, pixelRatio: 2 });
  const text = { 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-anchor': 'top' };
  map.addSource('reach', { type: 'geojson', data: reach() });
  map.addLayer({ id: 'reach', type: 'line', source: 'reach', paint: { 'line-color': '#2d7a6e', 'line-opacity': .35, 'line-width': 1.2, 'line-dasharray': [4, 5] } });
  map.addSource('airports', { type: 'geojson', data: { type: 'FeatureCollection', features: AIRPORTS.map((a) => ({ type: 'Feature', properties: { label: `${a.name} ${a.code}` }, geometry: { type: 'Point', coordinates: [a.lon, a.lat] } })) } });
  map.addLayer({ id: 'apt', type: 'circle', source: 'airports', paint: { 'circle-radius': 4, 'circle-color': CREAM, 'circle-stroke-color': INK, 'circle-stroke-width': 1.6 } });
  map.addLayer({ id: 'apt-l', type: 'symbol', source: 'airports', minzoom: 6.2, layout: { ...text, 'text-field': ['get', 'label'], 'text-offset': [0, .7] }, paint: { 'text-color': INK, 'text-halo-color': '#fffaed', 'text-halo-width': 1.5 } });
  map.addSource('trail', { type: 'geojson', data: empty() });
  map.addLayer({ id: 'trail', type: 'line', source: 'trail', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ACCENT, 'line-width': 2.5, 'line-opacity': .8 } });
  map.addSource('planes', { type: 'geojson', data: empty() });
  map.addLayer({ id: 'ring', type: 'circle', source: 'planes', filter: ['==', ['get', 'sel'], 1], paint: { 'circle-radius': 21, 'circle-color': '#fe925b2e', 'circle-stroke-color': ACCENT, 'circle-stroke-width': 1.8 } });
  map.addLayer({ id: 'planes', type: 'symbol', source: 'planes',
    layout: { 'icon-image': ['get', 'shape'], 'icon-size': ['interpolate', ['linear'], ['zoom'], 5, ['*', .62, ['get', 'size']], 9, ['*', .95, ['get', 'size']], 12, ['*', 1.25, ['get', 'size']]], 'icon-rotate': ['get', 'trk'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'symbol-sort-key': ['get', 'alt'] },
    paint: { 'icon-color': ['case', ['==', ['get', 'emg'], 1], '#b3261e', ['==', ['get', 'sel'], 1], ACCENT, ['interpolate', ['linear'], ['get', 'alt'], 0, '#58a394', 14000, '#1f7d6f', 40000, '#063b37']],
      'icon-halo-color': '#fffdf5', 'icon-halo-width': 1.4, 'icon-opacity': ['case', ['==', ['get', 'dim'], 1], .18, 1] } });
  map.addLayer({ id: 'planes-l', type: 'symbol', source: 'planes', minzoom: 7.2, layout: { ...text, 'text-field': ['get', 'cs'], 'text-offset': [0, 1.35], 'text-optional': true }, paint: { 'text-color': INK, 'text-halo-color': CREAM, 'text-halo-width': 1.6, 'text-opacity': ['case', ['==', ['get', 'dim'], 1], 0, 1] } });
  // 手指比滑鼠粗，點擊範圍放寬
  map.on('click', (e) => {
    const r = narrow.matches ? 18 : 9, hit = map.queryRenderedFeatures([[e.point.x - r, e.point.y - r], [e.point.x + r, e.point.y + r]], { layers: ['planes'] });
    const near = hit.map((f) => { const q = map.project(planes.get(f.properties.hex).pos); return [Math.hypot(q.x - e.point.x, q.y - e.point.y), f.properties.hex]; }).sort((a, b) => a[0] - b[0])[0];
    if (near) select(near[1]); else if (narrow.matches) { openPanel(false); unselect(); }
  });
  map.on('mousemove', 'planes', () => { map.getCanvas().style.cursor = 'pointer'; });
  map.on('mouseleave', 'planes', () => { map.getCanvas().style.cursor = ''; });
  map.on('dragstart', () => { if (follow) { follow = false; freshen(); } });
  requestAnimationFrame(tick);
}
let drawn = 0, told = 0;
function tick(ts) {
  requestAnimationFrame(tick);
  if (ts - drawn < 100) return;    // 每秒 10 次已足夠平順
  drawn = ts;
  const now = Date.now(), features = [];
  for (const p of planes.values()) {
    p.pos = predict(p, now);
    features.push({ type: 'Feature', properties: { hex: p.hex, cs: label(p), trk: p.trk ?? 0, alt: p.alt ?? 0, shape: p.shape, size: p.size, emg: +p.emg, sel: +(p.hex === selected), dim: +(!!only && p.airline !== only) }, geometry: { type: 'Point', coordinates: p.pos } });
  }
  map.getSource('planes').setData({ type: 'FeatureCollection', features });
  const s = planes.get(selected);
  map.getSource('trail').setData(s ? { type: 'Feature', geometry: { type: 'LineString', coordinates: [...s.trail, s.pos] } } : empty());
  if (s && follow && !map.isEasing() && !map.isZooming()) map.setCenter(s.pos);
  if (s && ts - told > 1000) { told = ts; freshen(); }
}
async function start() {
  poll();
  try {
    const style = recolor(await (await fetch('https://tiles.openfreemap.org/styles/positron')).json());
    map = new maplibregl.Map({
      container: 'map', style, center: TAIWAN, zoom: narrow.matches ? 5.7 : 6.5, minZoom: 4.5, maxZoom: 13, dragRotate: false, pitchWithRotate: false,
      localIdeographFontFamily: '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif', attributionControl: false,
    });
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.AttributionControl({ compact: narrow.matches, customAttribution: say('航班資料 © <a href="https://www.adsb.lol/" rel="noopener">adsb.lol</a> 貢獻者（ODbL）', 'Flight data © <a href="https://www.adsb.lol/" rel="noopener">adsb.lol</a> contributors (ODbL)') }), 'bottom-right');
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
    map.jumpTo({ padding: room() });
    narrow.addEventListener('change', frame);
    map.on('load', dressMap);
    if (/[?&]debug/.test(location.search)) window.__live = { map, planes, select };
  } catch {
    $('#map').innerHTML = `<p class="none">${say('這個瀏覽器無法顯示地圖，仍可從清單查看航班。', 'This browser cannot show the map. You can still browse the flight lists.')}</p>`;
  }
}
start();
