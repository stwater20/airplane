// 機隊圖鑑：翻牌看板、窗外換機、並排比較。沒有 JavaScript 時頁面仍可完整閱讀。
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const say = (zh, en) => (document.documentElement.lang === 'en' ? en : zh);
const GLYPHS = 'ABCDEFGHKLMNPRSTUVX0123456789';

// 翻牌：文字先拆成一格一格，進入畫面時才轉
function split(el) {
  const text = el.textContent;
  el.setAttribute('role', 'text');
  el.setAttribute('aria-label', text);
  el.replaceChildren(...[...text].map((ch) => {
    const cell = document.createElement('i');
    cell.setAttribute('aria-hidden', 'true');
    cell.textContent = ch === ' ' ? '\u00a0' : ch;
    if (ch === ' ') cell.className = 'gap';
    return cell;
  }));
}
function spin(el, delay) {
  [...el.children].forEach((cell, i) => {
    if (cell.className === 'gap') return;
    const final = cell.textContent;
    let left = 4 + i;
    const step = () => {
      cell.textContent = left > 0 ? GLYPHS[Math.floor(Math.random() * GLYPHS.length)] : final;
      cell.classList.remove('turn');
      void cell.offsetWidth;
      cell.classList.add('turn');
      if (left-- > 0) setTimeout(step, 70);
    };
    setTimeout(step, delay + i * 24);
  });
}
const flaps = [...document.querySelectorAll('.flap')];
flaps.forEach(split);
if (!calm && 'IntersectionObserver' in window) {
  const seen = new IntersectionObserver((entries) => {
    entries.filter((e) => e.isIntersecting).forEach((e, i) => {
      seen.unobserve(e.target);
      spin(e.target, i * 45);
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  flaps.forEach((el) => seen.observe(el));
}

// 動畫只在看得到時播放。起飛那段先停在跑道頭，滑到畫面中間才滾行
if (!calm && 'IntersectionObserver' in window) {
  const awake = new IntersectionObserver((entries) => {
    entries.forEach((e) => e.target.classList.toggle('rest', !e.isIntersecting));
  });
  document.querySelectorAll('.stand, .porthole, .radar').forEach((el) => awake.observe(el));
  const strip = document.querySelector('.takeoff');
  if (strip) {
    const again = strip.querySelector('[data-again]');
    const roll = () => {
      strip.classList.remove('ready', 'roll');
      void strip.offsetWidth;
      strip.classList.add('ready', 'roll');
    };
    strip.classList.add('ready');
    again.hidden = false;
    again.addEventListener('click', roll);
    const cue = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      cue.disconnect();
      strip.classList.add('roll');
    }, { threshold: 0.55 });
    cue.observe(strip);
  }
}

const clock = document.getElementById('clock');
if (clock) {
  const tick = () => {
    clock.textContent = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Taipei' }).format(new Date());
  };
  tick();
  setInterval(tick, 10000);
}

const source = document.getElementById('fleetData');
if (source) {
  const fleet = JSON.parse(source.textContent);
  const ids = Object.keys(fleet);
  const km = (v) => (v >= 1000 ? (Math.round(v / 10) * 10).toLocaleString('en-US') : String(v));

  const meters = (v) => v.toFixed(1) + say(' 公尺', ' m');

  // 窗外換一架
  const stand = document.querySelector('.lobby');
  const jet = stand.querySelector('.jet');
  // 換成複本，靠橋與防撞燈的動畫才會從頭播
  const renew = (selector, change) => {
    const old = stand.querySelector(selector);
    const copy = old.cloneNode();
    change(copy.style);
    old.replaceWith(copy);
  };
  const rows = new Map([...document.querySelectorAll('[data-plane-id]')].map((el) => [el.dataset.planeId, el]));
  const slot = (name) => document.querySelector(`[data-w="${name}"]`);
  let now = ids.find((id) => fleet[id].url === slot('url').getAttribute('href'));
  let turn = 0;
  function park(id) {
    if (id === now) return;
    now = id;
    const a = fleet[id];
    const mine = ++turn;
    slot('gate').textContent = a.gate;
    slot('full').textContent = a.full;
    slot('L').textContent = a.L.toFixed(1);
    slot('url').href = a.url;
    rows.forEach((el, key) => el.classList.toggle('on', key === id));
    jet.classList.add('away');
    const next = new Image();
    next.onload = () => setTimeout(() => {
      if (mine !== turn) return;
      stand.style.setProperty('--L', a.L);
      stand.style.setProperty('--H', a.H);
      stand.querySelector('.tarmac b').textContent = a.gate;
      renew('.jetty', (style) => {
        style.setProperty('--door', a.door);
        style.setProperty('--sill', a.sill);
        style.visibility = a.gate[0] === 'D' ? 'hidden' : '';
      });
      renew('.beacon', (style) => style.setProperty('--bz', a.bz));
      jet.src = a.img;
      jet.alt = say(`${a.full} 側面插圖，機長 ${a.L.toFixed(1)} 公尺，資安航空虛構塗裝`, `Side view illustration of the ${a.name}, ${a.L.toFixed(1)} m long, in a fictional SecTools Airlines livery`);
      jet.width = Math.round((a.L + 4) * 10);
      jet.height = Math.round((a.H + 3) * 10);
      jet.classList.remove('away', 'taxi');
      void jet.offsetWidth;
      if (!calm) jet.classList.add('taxi');
    }, calm ? 0 : 160);
    next.src = a.img;
  }
  document.querySelectorAll('[data-step]').forEach((btn) => btn.addEventListener('click', () => {
    park(ids[(ids.indexOf(now) + Number(btn.dataset.step) + ids.length) % ids.length]);
  }));

  // 並排比較
  const picks = Object.fromEntries([...document.querySelectorAll('[data-pick]')].map((el) => [el.dataset.pick, el]));
  const cells = [...document.querySelectorAll('.versus tr')].map((tr) => [tr.cells[0], tr.cells[2]]);
  function compare() {
    ['a', 'b'].forEach((key, col) => {
      const a = fleet[picks[key].value];
      const lane = document.querySelector(`[data-lane="${key}"]`);
      const img = lane.querySelector('img');
      lane.style.setProperty('--L', a.L);
      lane.style.setProperty('--H', a.H);
      img.src = a.img;
      img.alt = say(`${a.full} 側面插圖`, `Side view illustration of the ${a.name}`);
      lane.querySelector('b').textContent = a.name;
      lane.querySelector('span').textContent = meters(a.L);
      [meters(a.L), meters(a.span), meters(a.H), a.seats + say(' 席', ''), km(a.range) + say(' 公里', ' km'), a.mtow + say(' 公噸', ' t')]
        .forEach((text, i) => { cells[i][col].textContent = text; });
    });
  }
  Object.values(picks).forEach((el) => el.addEventListener('change', compare));
  compare();   // 瀏覽器可能記住上次的選項
}
