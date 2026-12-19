// 台灣上空即時航班地圖
// 資料：adsb.lol（ODbL 1.0），透過 Cloudflare Worker 代理（見 worker/live-proxy.js）
/* global maplibregl */

// 代理網址：預設同網域 /api/live（Cloudflare 路由到 Worker）；本機測試可用 ?api=網址 覆寫
const API = new URLSearchParams(location.search).get('api') || '/api/live';
const POLL = 30;                  // 秒；Worker 端另有快取，不會每次都打到 adsb.lol
const MAX_EXTRAP = 240;           // 最多往前推算幾秒，太久沒資料就停在原地
const KT = 0.514444, FT = 0.3048;

const AIRLINES = {
  CAL: '中華航空', EVA: '長榮航空', SJX: '星宇航空', TTW: '台灣虎航', MDA: '華信航空', UIA: '立榮航空', DAK: '德安航空',
  CPA: '國泰航空', HKE: '香港快運', CRK: '香港航空', JAL: '日本航空', ANA: '全日空', APJ: '樂桃航空', JJP: '捷星日本', SKY: '天馬航空',
  KAL: '大韓航空', AAR: '韓亞航空', JNA: '真航空', TWB: '德威航空', JJA: '濟州航空', SIA: '新加坡航空', TGW: '酷航', THA: '泰國航空',
  VJC: '越捷航空', HVN: '越南航空', PAL: '菲律賓航空', CEB: '宿霧太平洋', MAS: '馬來西亞航空', AXM: '亞洲航空', UAE: '阿聯酋航空',
  QTR: '卡達航空', UAL: '聯合航空', DAL: '達美航空', AAL: '美國航空', FDX: 'FedEx', UPS: 'UPS', CCA: '中國國際航空', CES: '中國東方航空',
  CSN: '中國南方航空', CXA: '廈門航空', CSZ: '深圳航空', CHH: '海南航空', CQH: '春秋航空', CSC: '四川航空', KLM: '荷蘭皇家航空',
  AFR: '法國航空', DLH: '漢莎航空', BAW: '英國航空', THY: '土耳其航空', FIN: '芬蘭航空', ACA: '加拿大航空', QFA: '澳洲航空',
  TGT: '泰國獅航', GIA: '印尼嘉魯達', CKS: '卡利塔航空', ABW: '空橋航空', CLX: '盧森堡貨運', AHK: '華民航空',
};
const TW_AIRLINES = new Set(['CAL', 'EVA', 'SJX', 'TTW', 'MDA', 'UIA', 'DAK']);
const TYPES = {
  A20N: 'Airbus A320neo', A21N: 'Airbus A321neo', A320: 'Airbus A320', A321: 'Airbus A321', A319: 'Airbus A319', A332: 'Airbus A330-200',
  A333: 'Airbus A330-300', A339: 'Airbus A330-900', A359: 'Airbus A350-900', A35K: 'Airbus A350-1000', A388: 'Airbus A380',
  B738: 'Boeing 737-800', B739: 'Boeing 737-900', B38M: 'Boeing 737 MAX 8', B39M: 'Boeing 737 MAX 9', B744: 'Boeing 747-400',
  B748: 'Boeing 747-8', B763: 'Boeing 767-300', B772: 'Boeing 777-200', B77W: 'Boeing 777-300ER', B77L: 'Boeing 777-200LR', B77F: 'Boeing 777F',
  B788: 'Boeing 787-8', B789: 'Boeing 787-9', B78X: 'Boeing 787-10', AT76: 'ATR 72-600', AT75: 'ATR 72-500', E190: 'Embraer E190',
  E195: 'Embraer E195', DH8D: 'Dash 8-400', MD11: 'MD-11',
};
const AIRPORTS = [
  ['TPE', '桃園', 25.0777, 121.2328], ['TSA', '松山', 25.0694, 121.5525], ['RMQ', '台中', 24.2647, 120.6208], ['KHH', '高雄', 22.5771, 120.3500],
  ['TNN', '台南', 22.9504, 120.2057], ['CYI', '嘉義', 23.4618, 120.3928], ['HUN', '花蓮', 24.0231, 121.6178], ['TTT', '台東', 22.7550, 121.1017],
  ['MZG', '澎湖', 23.5687, 119.6282], ['KNH', '金門', 24.4279, 118.3594], ['LZN', '馬祖南竿', 26.1598, 119.9582], ['XMN', '廈門', 24.5440, 118.1278],
  ['FOC', '福州', 25.9351, 119.6633], ['ISG', '石垣', 24.3964, 124.2450],
];

// 線條圖示（不用 emoji，各平台顯示一致）
const SV = (d, fill) => `<svg viewBox="0 0 24 24" fill="${fill ? 'currentColor' : 'none'}" stroke="${fill ? 'none' : 'currentColor'}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  plane: SV('<path d="M12 2.5c.8 0 1.4.7 1.4 1.6v5.2l7.1 4.3v1.9l-7.1-2.1v4.4l2.1 1.6v1.5L12 20.2l-3.5.7v-1.5l2.1-1.6v-4.4l-7.1 2.1v-1.9l7.1-4.3V4.1c0-.9.6-1.6 1.4-1.6z"/>', true),
  takeoff: SV('<path d="M3 20h18"/><path d="M4.5 14.5l3.2 1.6 12.1-5.3c1-.5 1.4-1.6.9-2.4-.5-.8-1.6-1-2.6-.6l-3.7 1.6-6-3.3-1.9.8 3.9 4.1-3.5 1.5-2.1-1.3-1.4.6z"/>'),
  land: SV('<path d="M3 20h18"/><path d="M5 9.5l2.4-.6 2.2 2.6 4.1 1.2-1.8-5.6 2-.5 3.6 6.4 3 .9c1 .3 1.6 1.2 1.3 2-.3.9-1.3 1.3-2.3 1L5.6 13.2z"/>'),
  shuffle: SV('<path d="M16 4h4v4"/><path d="M4 20L20 4"/><path d="M20 16v4h-4"/><path d="M14.5 14.5L20 20"/><path d="M4 4l5 5"/>'),
  gift: SV('<rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8h14v-8"/><path d="M12 8v12"/><path d="M12 8c-1.5-3-5-3.5-5-1.2C7 8 9 8 12 8zM12 8c1.5-3 5-3.5 5-1.2C17 8 15 8 12 8z"/>'),
  train: SV('<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14"/><circle cx="9" cy="14" r=".6" fill="currentColor"/><circle cx="15" cy="14" r=".6" fill="currentColor"/><path d="M8 21l2-4M16 21l-2-4"/>'),
  high: SV('<path d="M3 19l6-9 4 5 3-3.5L21 19z"/>'),
  fast: SV('<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>'),
  climb: SV('<path d="M4 17l6-6 4 4 6-6"/><path d="M15 9h5v5"/>'),
  descend: SV('<path d="M4 7l6 6 4-4 6 6"/><path d="M15 15h5v-5"/>'),
  low: SV('<path d="M3 19h18"/><path d="M6 14.5c2-1.5 4-1.5 6 0s4 1.5 6 0"/>'),
  pin: SV('<path d="M12 21s6.5-5.6 6.5-11.2a6.5 6.5 0 0 0-13 0C5.5 15.4 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.3"/>'),
  share: SV('<path d="M5 12v6.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V12"/><path d="M12 15V3.5"/><path d="M7.5 8L12 3.5 16.5 8"/>'),
  close: SV('<path d="M6 6l12 12M18 6L6 18"/>'),
};
const ic = (n) => `<i class="ico">${ICONS[n] || ''}</i>`;
document.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = ICONS[el.dataset.icon] || ''; });
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const planes = new Map();          // hex → 飛機狀態
let selected = null, follow = false, filterAirline = null, demo = false, lastOk = 0;

// ───── 地圖 ─────
const DARK = matchMedia('(prefers-color-scheme: dark)').matches;
const map = new maplibregl.Map({
  container: 'map',
  style: `https://tiles.openfreemap.org/styles/${DARK ? 'dark' : 'positron'}`,
  center: [120.9, 23.75], zoom: innerWidth < 720 ? 5.9 : 6.6, minZoom: 4, maxZoom: 14,
  attributionControl: { compact: true, customAttribution: '航班資料 © <a href="https://www.adsb.lol/" target="_blank" rel="noopener">adsb.lol</a> 貢獻者（ODbL）' },
});
map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
map.dragRotate.disable(); map.touchZoomRotate.disableRotation();

function planeIcon() {
  const s = 64, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  g.translate(s / 2, s / 2); g.fillStyle = '#fff';
  g.beginPath();
  // 機身、機翼、尾翼（機頭朝上）
  g.moveTo(0, -27); g.bezierCurveTo(3, -25, 3.5, -20, 3.5, -14); g.lineTo(3.5, -6); g.lineTo(26, 6); g.lineTo(26, 10); g.lineTo(3.5, 4);
  g.lineTo(3, 17); g.lineTo(11, 23); g.lineTo(11, 26); g.lineTo(0, 23); g.lineTo(-11, 26); g.lineTo(-11, 23); g.lineTo(-3, 17);
  g.lineTo(-3.5, 4); g.lineTo(-26, 10); g.lineTo(-26, 6); g.lineTo(-3.5, -6); g.lineTo(-3.5, -14); g.bezierCurveTo(-3.5, -20, -3, -25, 0, -27);
  g.fill();
  return { width: s, height: s, data: g.getImageData(0, 0, s, s).data };
}

// 單一色系依高度漸層：淺色地圖上越高越深，深色地圖上越高越亮
const ALT_COLOR = DARK
  ? ['interpolate', ['linear'], ['get', 'alt'], 0, '#3f5f8a', 12000, '#6f9fdc', 28000, '#b9d6ff', 40000, '#ffffff']
  : ['interpolate', ['linear'], ['get', 'alt'], 0, '#9fc3ea', 12000, '#4f86c6', 28000, '#1f4f99', 40000, '#0c2554'];
const ACCENT = DARK ? '#ffb020' : '#e8590c';   // 選取中的飛機與航跡：唯一的強調色
const INK = DARK ? '#0e1116' : '#ffffff';
map.on('load', () => {
  map.addImage('plane', planeIcon(), { sdf: true, pixelRatio: 2 });
  map.addSource('airports', { type: 'geojson', data: { type: 'FeatureCollection', features: AIRPORTS.map(([code, name, lat, lon]) => ({ type: 'Feature', properties: { label: `${name} ${code}` }, geometry: { type: 'Point', coordinates: [lon, lat] } })) } });
  map.addLayer({ id: 'apt', type: 'circle', source: 'airports', paint: { 'circle-radius': 3.5, 'circle-color': INK, 'circle-stroke-color': DARK ? '#9aa3ae' : '#5b6470', 'circle-stroke-width': 1.5 } });
  map.addLayer({ id: 'apt-l', type: 'symbol', source: 'airports', minzoom: 6, layout: { 'text-field': ['get', 'label'], 'text-size': 11, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-font': ['Noto Sans Regular'] }, paint: { 'text-color': DARK ? '#9aa3ae' : '#5b6470', 'text-halo-color': INK, 'text-halo-width': 1.4 } });
  map.addSource('trail', { type: 'geojson', data: empty() });
  map.addLayer({ id: 'trail', type: 'line', source: 'trail', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ACCENT, 'line-width': 2.5, 'line-opacity': 0.85 } });
  map.addSource('planes', { type: 'geojson', data: empty() });
  map.addLayer({ id: 'sel', type: 'circle', source: 'planes', filter: ['==', ['get', 'sel'], 1], paint: { 'circle-radius': 16, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': ACCENT, 'circle-stroke-width': 2 } });
  map.addLayer({
    id: 'planes', type: 'symbol', source: 'planes',
    layout: { 'icon-image': 'plane', 'icon-size': ['interpolate', ['linear'], ['zoom'], 5, 0.55, 9, 0.85, 12, 1.1], 'icon-rotate': ['get', 'trk'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true,
      'symbol-sort-key': ['get', 'alt'] },
    paint: { 'icon-color': ['case', ['==', ['get', 'emg'], 1], '#d92d20', ['==', ['get', 'sel'], 1], ACCENT, ['==', ['get', 'dim'], 1], DARK ? '#4a525c' : '#c4c9d0', ALT_COLOR],
      'icon-halo-color': DARK ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.9)', 'icon-halo-width': 1,
      'icon-opacity': ['case', ['==', ['get', 'dim'], 1], 0.45, 1] },
  });
  map.addLayer({ id: 'planes-l', type: 'symbol', source: 'planes', minzoom: 7.5, layout: { 'text-field': ['get', 'cs'], 'text-size': 11, 'text-offset': [0, 1.5], 'text-anchor': 'top', 'text-font': ['Noto Sans Regular'], 'text-optional': true },
    paint: { 'text-color': DARK ? '#eef1f5' : '#1d2733', 'text-halo-color': INK, 'text-halo-width': 1.4 } });
  for (const id of ['planes', 'sel']) {
    map.on('click', id, (e) => { const f = e.features?.[0]; if (f) select(f.properties.hex, true); });
    map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', id, () => { map.getCanvas().style.cursor = ''; });
  }
  map.on('dragstart', () => { if (follow) { follow = false; renderCard(); } });
  poll();
  requestAnimationFrame(tick);
});
const empty = () => ({ type: 'FeatureCollection', features: [] });

// ───── 資料 ─────
async function fetchData() {
  try {
    const r = await fetch(API, { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    if (!(r.headers.get('content-type') || '').includes('json')) throw new Error('not json');
    const d = await r.json();
    if (d.error && !d.ac?.length) throw new Error(d.error);
    demo = false; lastOk = Date.now();
    return d;
  } catch (e) {
    // 代理還沒架好（或暫時失敗）：用示範快照，讓頁面仍然可以看
    if (!lastOk) {
      const d = await (await fetch('./demo.json')).json();
      demo = true;
      d.now = Date.now();   // 示範資料：以載入時間為基準推算移動
      return d;
    }
    setStatus('err', '連線中斷，稍後自動重試…');
    return null;
  }
}

async function poll() {
  if (!document.hidden && !(demo && planes.size)) {
    const d = await fetchData();
    if (d) ingest(d);
  }
  setTimeout(poll, POLL * 1000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && !demo) fetchData().then((d) => d && ingest(d)); });

function ingest(d) {
  const now = d.now || Date.now(), skew = Date.now() - now;
  const seen = new Set();
  for (const a of d.ac || []) {
    if (typeof a.lat !== 'number') continue;
    seen.add(a.hex);
    const cs = (a.flight || '').trim();
    const t = now - (a.seen_pos || 0) * 1000 + skew;          // 這筆位置對應的本機時間
    let p = planes.get(a.hex);
    if (!p) { p = { hex: a.hex, trail: [] }; planes.set(a.hex, p); }
    const ground = a.alt_baro === 'ground';
    Object.assign(p, {
      cs, reg: a.r || '', type: a.t || '', lat: a.lat, lon: a.lon, t, gs: a.gs || 0, trk: a.track ?? p.trk ?? 0,
      alt: ground ? 0 : (typeof a.alt_baro === 'number' ? a.alt_baro : a.alt_geom || 0), ground,
      vs: a.baro_rate ?? a.geom_rate ?? 0, squawk: a.squawk || '', emg: (a.emergency && a.emergency !== 'none') || ['7500', '7600', '7700'].includes(a.squawk),
      airline: /^[A-Z]{3}\d/.test(cs) ? cs.slice(0, 3) : '', miss: 0,
    });
    const last = p.trail[p.trail.length - 1];
    if (!last || Math.abs(last[0] - a.lon) + Math.abs(last[1] - a.lat) > 0.002) { p.trail.push([a.lon, a.lat]); if (p.trail.length > 400) p.trail.shift(); }
  }
  // 連續兩次沒出現就移除（降落滑行後關掉應答機、飛出範圍）
  for (const [hex, p] of planes) if (!seen.has(hex) && ++p.miss >= 2 && hex !== selected) planes.delete(hex);
  setStatus(demo ? 'demo' : 'ok', demo ? '示範資料（即時連線尚未啟用）' : `即時・${planes.size} 架・${new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })} 更新`);
  renderStats(); renderRank(); renderAirlines();
  if (!selected) fromHash();
}

// 依速度與航向往前推算目前位置
function predict(p, nowMs) {
  const dt = Math.max(0, Math.min(MAX_EXTRAP, (nowMs - p.t) / 1000));
  const d = p.gs * KT * dt, br = p.trk * Math.PI / 180;
  const dLat = (d * Math.cos(br)) / 111320, dLon = (d * Math.sin(br)) / (111320 * Math.cos(p.lat * Math.PI / 180));
  return [p.lon + dLon, p.lat + dLat];
}

// ───── 每幀更新位置 ─────
let lastDraw = 0;
function tick(ts) {
  requestAnimationFrame(tick);
  if (ts - lastDraw < 100 || !map.getSource('planes')) return;   // 每秒 10 次就夠順
  lastDraw = ts;
  const now = Date.now(), features = [];
  for (const p of planes.values()) {
    p.pos = predict(p, now);
    const dim = filterAirline && p.airline !== filterAirline ? 1 : 0;
    features.push({ type: 'Feature', properties: { hex: p.hex, cs: p.cs || p.reg || p.hex, trk: p.trk, alt: p.alt, emg: p.emg ? 1 : 0, sel: p.hex === selected ? 1 : 0, dim }, geometry: { type: 'Point', coordinates: p.pos } });
  }
  map.getSource('planes').setData({ type: 'FeatureCollection', features });
  const s = selected && planes.get(selected);
  map.getSource('trail').setData(s && s.trail.length ? { type: 'Feature', geometry: { type: 'LineString', coordinates: [...s.trail, s.pos] } } : empty());
  if (s && follow) map.easeTo({ center: s.pos, duration: 120, easing: (x) => x });
  if (s && ts - (tick.cardT || 0) > 1000) { tick.cardT = ts; renderCard(); }
}

// ───── 面板 ─────
const fmt = (n) => Math.round(n).toLocaleString('zh-TW');
const nameOf = (p) => AIRLINES[p.airline] || (p.reg?.startsWith('B-') && p.reg.length === 7 ? '台灣註冊' : '');
function phaseOf(p) {
  if (p.emg) return ['緊急代碼 ' + p.squawk, 'emg'];
  if (p.ground || (p.alt < 200 && p.gs < 60)) return ['地面', ''];
  const apt = nearestAirport(p);
  if (p.alt < 12000 && apt && apt.dist < 60) {
    if (p.vs > 400) return [`剛從${apt.name}起飛`, ''];
    if (p.vs < -400) return [`準備降落${apt.name}`, ''];
  }
  if (p.vs > 500) return ['爬升中', ''];
  if (p.vs < -500) return ['下降中', ''];
  return [p.alt > 20000 ? '巡航中' : '平飛', ''];
}
function nearestAirport(p) {
  let best = null;
  for (const [code, name, lat, lon] of AIRPORTS) {
    const dx = (lon - p.lon) * Math.cos(p.lat * Math.PI / 180), dy = lat - p.lat;
    const dist = Math.hypot(dx, dy) * 60;   // 浬
    if (!best || dist < best.dist) best = { code, name, dist };
  }
  return best;
}

function renderStats() {
  let air = 0, low = 0, tw = 0, gnd = 0;
  for (const p of planes.values()) {
    if (p.ground || (p.alt < 200 && p.gs < 60)) gnd++; else { air++; if (p.alt < 10000) low++; }
    if (TW_AIRLINES.has(p.airline)) tw++;
  }
  $('#sAir').textContent = air; $('#sLow').textContent = low; $('#sTw').textContent = tw; $('#sGnd').textContent = gnd;
}

function rowHTML(p, val, frac) {
  return `<button class="row${p.hex === selected ? ' on' : ''}" data-hex="${esc(p.hex)}"><span class="cs">${esc(p.cs || p.reg || p.hex)}</span>
    <span class="sub">${esc(nameOf(p) || TYPES[p.type] || p.type)}</span>${frac != null ? `<span class="bar" style="width:${Math.round(10 + frac * 50)}px"></span>` : ''}<span class="v">${val}</span></button>`;
}
function renderRank() {
  const list = [...planes.values()].filter((p) => !p.ground);
  const sec = (title, arr, val, max) => `<h3>${title}</h3>` + (arr.length ? arr.map((p) => rowHTML(p, val(p), max ? Math.abs(max(p)) / Math.abs(max(arr[0]) || 1) : null)).join('') : '<p class="note">目前沒有</p>');
  const top = (f, n = 5) => [...list].sort(f).slice(0, n);
  $('#t-rank').innerHTML =
    sec(ic('high') + '飛最高', top((a, b) => b.alt - a.alt), (p) => `${fmt(p.alt)} 呎`, (p) => p.alt) +
    sec(ic('fast') + '飛最快（對地速度）', top((a, b) => b.gs - a.gs), (p) => `${fmt(p.gs * 1.852)} km/h`, (p) => p.gs) +
    sec(ic('climb') + '爬升最快', top((a, b) => b.vs - a.vs).filter((p) => p.vs > 300), (p) => `+${fmt(p.vs)} 呎/分`, (p) => p.vs) +
    sec(ic('descend') + '下降最快', top((a, b) => a.vs - b.vs).filter((p) => p.vs < -300), (p) => `${fmt(p.vs)} 呎/分`, (p) => p.vs) +
    sec(ic('low') + '飛最低（空中）', top((a, b) => a.alt - b.alt).filter((p) => p.alt > 0), (p) => `${fmt(p.alt)} 呎`, null) +
    '<p class="note">速度是對地速度，含高空風的影響；順風時可以超過 1,000 km/h。</p>';
}
function renderAirlines() {
  const count = new Map();
  for (const p of planes.values()) { const k = p.airline || '—'; count.set(k, (count.get(k) || 0) + 1); }
  const arr = [...count.entries()].sort((a, b) => b[1] - a[1]);
  const max = arr[0]?.[1] || 1;
  $('#t-air').innerHTML = (filterAirline ? `<button class="big" data-air="">${ic('close')}顯示全部（目前只看 ${esc(AIRLINES[filterAirline] || filterAirline)}）</button>` : '<p class="note">點航空公司，地圖上只會凸顯它的飛機。</p>') +
    arr.map(([k, n]) => `<button class="row${k === filterAirline ? ' on' : ''}" data-air="${k === '—' ? '' : esc(k)}"${k === '—' ? ' disabled' : ''}><span class="cs">${esc(k)}</span><span class="sub">${esc(k === '—' ? '私人／未知／軍機' : AIRLINES[k] || '')}</span><span class="bar" style="width:${Math.round(8 + (n / max) * 60)}px"></span><span class="v">${n}</span></button>`).join('');
}

function select(hex, fly) {
  const p = planes.get(hex);
  if (!p) return;
  selected = hex; follow = true;
  history.replaceState(null, '', '#' + encodeURIComponent(p.cs || 'hex-' + hex));
  if (fly) map.easeTo({ center: p.pos || predict(p, Date.now()), zoom: Math.max(map.getZoom(), 8), duration: 900 });
  renderCard(); renderRank();
  if (innerWidth < 720) $('#panel').classList.remove('open');
}
function unselect() {
  selected = null; follow = false; $('#card').classList.remove('show');
  history.replaceState(null, '', location.pathname + location.search);
  renderRank();
}

function renderCard() {
  const p = selected && planes.get(selected);
  if (!p) { $('#card').classList.remove('show'); return; }
  const [ph, cls] = phaseOf(p);
  const m = p.alt * FT, airline = nameOf(p);
  // 往日本方向（東北）飛的航班：邀請自己飛同一條航線
  const toJapan = p.trk > 20 && p.trk < 95 && p.lon > 119.5 && !p.ground;
  $('#card').innerHTML = `
    <div class="hd"><div><b>${esc(p.cs || p.reg || p.hex)}</b><small>${esc([airline, TYPES[p.type] || p.type, p.reg].filter(Boolean).join('・') || '未知航空器')}</small></div>
      <button class="x" data-close aria-label="關閉">${ic('close')}</button></div>
    <span class="phase ${cls}">${esc(ph)}</span>
    <div class="grid">
      <div><small>高度</small><span>${fmt(p.alt)}</span><em>呎・${fmt(m)} 公尺</em></div>
      <div><small>對地速度</small><span>${fmt(p.gs * 1.852)}</span><em>km/h・${fmt(p.gs)} 節</em></div>
      <div><small>航向</small><span>${String(Math.round(p.trk)).padStart(3, '0')}°</span><em>${compass(p.trk)}</em></div>
      <div><small>垂直速度</small><span>${p.vs > 0 ? '+' : ''}${fmt(p.vs)}</span><em>呎/分</em></div>
    </div>
    <div class="acts">
      <button class="pill ${follow ? 'on' : ''}" data-follow>${ic('pin')}${follow ? '跟隨中' : '跟著它'}</button>
      <button class="pill" data-share>${ic('share')}分享</button>
    </div>
    <a class="promo" href="/">${toJapan ? `<span class="ic">${ic('takeoff')}</span><span><b>往日本的方向！自己飛一趟</b><small>桃園飛東京、大阪、沖繩，約 4 分鐘一趟</small></span>` : `<span class="ic">${ic('takeoff')}</span><span><b>自己開一班飛機</b><small>3D 飛行小遊戲，手機直拿就能玩</small></span>`}</a>`;
  $('#card').classList.add('show');
}
const compass = (d) => ['北', '東北', '東', '東南', '南', '西南', '西', '西北'][Math.round(((d % 360) + 360) % 360 / 45) % 8] + '方';

// ───── 互動 ─────
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-hex],[data-air],[data-close],[data-follow],[data-share],[data-tab]');
  if (!t) return;
  if (t.dataset.hex) select(t.dataset.hex, true);
  else if (t.dataset.air !== undefined) { filterAirline = t.dataset.air || null; renderAirlines(); }
  else if (t.hasAttribute('data-close')) unselect();
  else if (t.hasAttribute('data-follow')) { follow = !follow; renderCard(); }
  else if (t.hasAttribute('data-share')) share();
  else if (t.dataset.tab) {
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b === t));
    document.querySelectorAll('.tab').forEach((s) => s.classList.toggle('on', s.id === 't-' + t.dataset.tab));
    $('#panel').classList.add('open');
  }
});
$('#grab').addEventListener('click', () => $('#panel').classList.toggle('open'));
// 手機：抽屜打開時先藏起航班卡，避免疊在一起
new MutationObserver(() => document.body.classList.toggle('sheet', $('#panel').classList.contains('open'))).observe($('#panel'), { attributes: true, attributeFilter: ['class'] });
$('#randomBtn').addEventListener('click', () => {
  const air = [...planes.values()].filter((p) => !p.ground && p.cs);
  if (air.length) select(air[Math.floor(Math.random() * air.length)].hex, true);
});
$('#q').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const q = e.target.value.trim().toUpperCase().replace(/\s+/g, '');
  if (!q) return;
  const p = [...planes.values()].find((x) => x.cs === q || x.reg.replace('-', '') === q.replace('-', '') || x.hex.toUpperCase() === q)
    || [...planes.values()].find((x) => x.cs.startsWith(q) || x.reg.toUpperCase().includes(q));
  if (p) { select(p.hex, true); e.target.blur(); } else setStatus(demo ? 'demo' : 'ok', `找不到「${q}」，可能不在台灣附近或沒有開啟 ADS-B`);
});
async function share() {
  const p = planes.get(selected); if (!p) return;
  const url = location.origin + location.pathname + '#' + encodeURIComponent(p.cs || 'hex-' + p.hex);
  const text = `${p.cs || p.reg} 正在台灣上空 ${fmt(p.alt)} 呎飛行`;
  try { if (navigator.share) await navigator.share({ title: '台灣上空即時航班', text, url }); else { await navigator.clipboard.writeText(url); setStatus('ok', '已複製連結'); } } catch { /* 使用者取消 */ }
}
function fromHash() {
  const h = decodeURIComponent(location.hash.slice(1)).toUpperCase();
  if (!h) return;
  const p = h.startsWith('HEX-') ? planes.get(h.slice(4).toLowerCase()) : [...planes.values()].find((x) => x.cs === h);
  if (p) select(p.hex, true);
}
addEventListener('hashchange', fromHash);
addEventListener('keydown', (e) => { if (e.key === 'Escape') unselect(); });

function setStatus(kind, text) {
  $('#status').className = 'gl ' + (kind === 'ok' ? '' : kind);
  $('#stText').textContent = text;
}
