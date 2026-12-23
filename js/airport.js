// 機場即時看板：翻牌看板、起降方向與 40 公里雷達。資料與地圖共用（flights.js）
import { say, FT, esc, fmt, TYPES, AIRPORTS, airlineOf, typeOf, label, predict, track, feed, parked, flow } from './flights.js?v=20261223151719';
const $ = (s) => document.querySelector(s);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const code = document.body.dataset.port;
const planes = new Map();
const HOME = say('/', '/en/');

const at = (c, kind) => [...planes.values()].filter((p) => !p.miss && p.where?.apt.code === c && p.where.kind === kind).sort((a, b) => (a.where.eta || 0) - (b.where.eta || 0) || a.where.dist - b.where.dist);

// ── 翻牌：只有改變的格子會翻 ──
const GLYPHS = 'ABCDEFGHKLMNPRSTUVX0123456789';
function flip(cells, text) {
  cells.forEach((cell, i) => {
    const next = text[i] || '\u00a0';
    if (cell.dataset.to === next) return;
    cell.dataset.to = next;
    if (calm) { cell.textContent = next; return; }
    let left = 3 + i;
    const step = () => {
      if (cell.dataset.to !== next) return;
      cell.textContent = left > 0 ? GLYPHS[Math.floor(Math.random() * GLYPHS.length)] : next;
      cell.classList.remove('turn'); void cell.offsetWidth; cell.classList.add('turn');
      if (left-- > 0) setTimeout(step, 70);
    };
    setTimeout(step, i * 30);
  });
}
function board(kind, value, nothing) {
  const list = at(code, kind);
  document.querySelectorAll(`#${kind} li`).forEach((li, i) => {
    const p = list[i], a = li.firstElementChild, [leaf, who, num] = a.children;
    flip([...leaf.children], p ? label(p).slice(0, 7) : '');
    li.classList.toggle('off', !p);
    if (p) a.href = `${HOME}live/#${encodeURIComponent(p.cs || 'hex-' + p.hex)}`; else a.removeAttribute('href');
    who.innerHTML = p ? `<span class="sr">${esc(label(p))}</span>${esc(airlineOf(p) || say('未提供', 'Not provided'))}<small>${esc(typeOf(p))}</small>` : i ? '' : nothing;
    num.textContent = p ? value(p) : '';
  });
}

// ── 雷達：北方朝上，半徑 40 公里 ──
const R = 278, K = R / 40, blips = new Map();
const apt = AIRPORTS.find((a) => a.code === code);
const place = (p) => {
  const [lon, lat] = predict(p, Date.now());
  return [(lon - apt.lon) * Math.cos(apt.lat * Math.PI / 180) * 111.32 * K, (apt.lat - lat) * 111.32 * K];
};
const NS = 'http://www.w3.org/2000/svg';
const marks = [...document.querySelectorAll('.mark, .other')].map((el) => { const b = el.getBBox(); return [b.x, b.y, b.x + b.width, b.y + b.height]; });
function sweep() {
  const spots = [];
  for (const [hex, el] of blips) if (!planes.has(hex)) { el.remove(); blips.delete(hex); }
  for (const p of planes.values()) {
    const [x, y] = place(p), inside = Math.hypot(x, y) < R - 6;
    let el = blips.get(p.hex);
    if (!inside) { el?.remove(); blips.delete(p.hex); continue; }
    if (!el) {
      el = document.createElementNS(NS, 'g');
      el.innerHTML = '<path d="M0-10l2 3v5l9 5v3l-9-3v5l3 3v2l-5-1.500-5 1.500v-2l3-3V3l-9 3V3l9-5v-5z"/><text></text>';
      $('#blips').append(el); blips.set(p.hex, el);
    }
    const mine = p.where?.apt.code === code ? p.where.kind : '';
    el.setAttribute('class', `plane ${parked(p) ? 'ground' : mine || 'pass'}`);
    el.style.transform = `translate(${(300 + x).toFixed(1)}px,${(300 + y).toFixed(1)}px)`;
    el.firstElementChild.setAttribute('transform', `rotate(${p.trk ?? 0})`);
    if (!parked(p)) spots.push({ x: 300 + x, y: 300 + y, text: el.lastElementChild, name: label(p), pass: !mine });
    else el.lastElementChild.textContent = '';
  }
  // 名稱依序試右、左、下、上，找不到空位就不寫。先排在這座機場起降的飛機
  const size = matchMedia('(max-width: 640px)').matches ? 1.22 : 1;
  const hits = (m, n) => m[0] < n[2] && m[2] > n[0] && m[1] < n[3] && m[3] > n[1];
  const icons = spots.map((s) => [s.x - 11, s.y - 11, s.x + 11, s.y + 11]), taken = [[262, 262, 338, 338], ...marks];
  spots.sort((m, n) => m.pass - n.pass || m.y - n.y);
  for (const s of spots) {
    const w = s.name.length * 11.6 * size, h = 10 * size, own = [s.x - 11, s.y - 11, s.x + 11, s.y + 11].join();
    const fit = [['start', 16, 6], ['end', -16, 6], ['middle', 0, 30 * size], ['middle', 0, -16]].map(([anchor, dx, dy]) => {
      const x0 = s.x + dx - (anchor === 'start' ? 0 : anchor === 'end' ? w : w / 2);
      return { anchor, dx, dy, box: [x0, s.y + dy - 6 - h, x0 + w, s.y + dy - 6 + h] };
    }).find(({ box }) => !taken.some((t) => hits(box, t)) && !icons.some((i) => i.join() !== own && hits(box, i))
      && [[0, 1], [0, 3], [2, 1], [2, 3]].every(([i, j]) => Math.hypot(box[i] - 300, box[j] - 300) < R + 4));
    s.text.textContent = fit ? s.name : '';
    if (fit) { taken.push(fit.box); s.text.setAttribute('x', fit.dx); s.text.setAttribute('y', fit.dy); s.text.setAttribute('text-anchor', fit.anchor); }
  }
}

// ── 更新畫面 ──
function render() {
  if (code) {
    board('in', (p) => say(`${p.where.eta} 分`, `${p.where.eta} min`), say('目前沒有飛機進場', 'No arrivals nearby'));
    board('out', (p) => say(`${fmt(p.alt * FT)} 公尺`, `${fmt(p.alt)} ft`), say('目前沒有剛起飛的飛機', 'No recent departures'));
    const ground = at(code, 'ground').filter((p) => p.cs || p.reg);
    $('#taxi').innerHTML = ground.length ? `<b>${say('地面上', 'On the ground')}</b>${ground.slice(0, 12).map((p) => `<span>${esc(label(p))}</span>`).join('')}${ground.length > 12 ? `<i>${say(`另有 ${ground.length - 12} 架`, `${ground.length - 12} more`)}</i>` : ''}` : '';
    const f = flow(code), el = $('#wind');
    el.classList.toggle('known', !!f);
    if (f) {
      el.querySelector('[data-end]').textContent = f.end;
      el.querySelector('[data-way]').textContent = say(`由${f.from}往${f.to}起降`, `Heading ${f.to}`);
      el.querySelector('[data-why]').textContent = say(`${f.end} 跑道方向，依 ${f.n} 架低空飛機推估`, `Runway ${f.end}, judged from ${f.n} aircraft`);
    } else {
      el.querySelector('[data-way]').textContent = say('暫時無法判斷', 'Not clear yet');
      el.querySelector('[data-why]').textContent = say('還沒有夠低的飛機可參考', 'No aircraft low enough yet');
    }
    document.querySelectorAll('.ends li').forEach((li) => li.classList.toggle('now', li.firstElementChild.textContent === f?.end));
    for (const a of document.querySelectorAll('[data-type]')) {
      const n = [...planes.values()].filter((p) => TYPES[p.type]?.[1] === a.dataset.type && p.where?.apt.code === code).length;
      a.classList.toggle('here', n > 0);
      a.lastElementChild.textContent = n ? say(`現在有 ${n} 架在這裡`, `${n} here right now`) : say('認識這款飛機', 'About this aircraft');
    }
    sweep();
  } else {
    for (const card of document.querySelectorAll('[data-card]')) {
      const c = card.dataset.card, f = flow(c);
      for (const kind of ['in', 'out', 'ground']) card.querySelector(`[data-${kind}]`).textContent = at(c, kind).length;
      card.querySelector('[data-way]').textContent = f ? say(`由${f.from}往${f.to}起降`, `Heading ${f.to}, runway ${f.end}`) : say('起降方向暫時無法判斷', 'Direction not clear yet');
    }
  }
}
feed({
  data(d) { track(planes, d); render(); },
  report(kind, text) { $('#status').dataset.kind = kind; $('#status span').textContent = text; },
  reset() { planes.clear(); },
  updated: (time) => say(`${time} 更新`, `Updated ${time}`),
});
if (code) setInterval(() => { if (!document.hidden) sweep(); }, 1000);
if (/[?&]debug/.test(location.search)) window.__port = { planes, flow, render };
