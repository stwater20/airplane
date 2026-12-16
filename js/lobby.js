import { CHAPTERS } from './journeys.js?v=20261216175047';
import { openPassport, showItinerary } from './passport.js?v=20261216175047';
import { DESTS } from './geo.js?v=20261216175047';
import { progress, LIVERIES, GACHA_COST, ACHIEVEMENTS, todaySeed, todayKey } from './progress.js?v=20261216175047';
import { GameAudio } from './audio.js?v=20261216175047';

const $ = (id) => document.getElementById(id);
const menu = $('menu');
const data = progress.data;
export const audio = new GameAudio();
let mode = 'casual';
let preview;
const updatePreview = () => preview?.(data.plane, data.tod, data.weather);
data.branches ||= {};
const hasBranch = () => mode !== 'pro' && !!data.branches[data.dest] && data.passport.km >= CHAPTERS[data.dest].km;

document.querySelectorAll('#passport [data-page]').forEach(btn => btn.onclick = () => {
  for (const tab of document.querySelectorAll('#passport [data-page]')) {
    tab.setAttribute('aria-pressed', String(tab === btn));
    $(tab.dataset.page).hidden = tab !== btn;
  }
});

function choose(key, value) {
  const buttons = [...document.querySelectorAll(`[data-${key}]`)];
  const selected = buttons.find((b) => b.dataset[key] === value && !b.classList.contains('hidden')) || buttons[0];
  buttons.forEach(b => {
    b.setAttribute('aria-pressed', String(b === selected));
    b.classList.toggle('on', b === selected);
  });
  if (key === 'mode') mode = selected.dataset.mode;
  else data[key] = selected.dataset[key];
  if (key === 'dest' || key === 'mode') {
    const dest = DESTS[data.dest];
    $('chapterLabel').textContent = hasBranch() ? CHAPTERS[data.dest].extra : '航線任務';
    $('arrivalCode').textContent = dest.code;
    $('arrivalName').textContent = dest.zh;
    $('destInfo').textContent = dest.timeZh;
    $('flightDistance').textContent = dest.km.toLocaleString() + ' km';
  }
  if (key === 'plane') {
    $('aircraftLabel').textContent = { narrow:'A320', wide:'B777', biz:'商務噴射機', paper:'紙飛機' }[data.plane];
    updatePreview();
  }
  if (key === 'mode') {
    $('modeLabel').textContent = selected.querySelector('b').textContent;
    $('startBtn').querySelector('span').textContent = { casual:'開始飛行', auto:'開始自動觀光', cinema:'開始療癒飛行', pro:'開始專業模式' }[mode];
  }
  if (key === 'tod' || key === 'weather' || key === 'mode') {
    updatePreview();
    const label = (k) => document.querySelector(`[data-${k}][aria-pressed=true]`)?.textContent;
    const time = mode === 'pro' && data.tod === 'story' ? '白天' : label('tod');
    $('conditions').textContent = time + '・' + label('weather');
  }
}

const panel = menu.querySelector('.homePanel');
if (matchMedia('(pointer:fine) and (prefers-reduced-motion:no-preference)').matches) {
  panel.addEventListener('pointermove', event => {
    const box = panel.getBoundingClientRect();
    panel.style.setProperty('--glint', Math.round(100 * (event.clientX - box.left) / box.width) + '%');
  });
}

const showPaper = () => document.querySelector('[data-plane="paper"]').classList.remove('hidden');
if (data.secret?.includes('paper')) showPaper();
let taps = 0, last = 0;
document.querySelector('.brandPill').onclick = () => {
  const now = performance.now();
  taps = now - last < 600 ? taps + 1 : 1;
  last = now;
  if (taps === 7) {
    data.secret = [...new Set([...(data.secret || []), 'paper'])];
    showPaper(); choose('plane', 'paper'); progress.save(); achieve('paper');
    toast('隱藏機型解鎖！紙飛機已就緒');
  }
};

for (const key of ['dest', 'plane', 'mode', 'tod', 'weather', 'ctrl', 'intro']) {
  choose(key, key === 'intro' ? data.intro ?? (data.flights ? 'runway' : 'gate') : data[key]);
  document.querySelectorAll(`[data-${key}]`).forEach((b) => b.onclick = () => {
    choose(key, b.dataset[key]); progress.save();
    if (key === 'mode') b.closest('dialog').close();
  });
}

function dailyPlan() {
  const seed = todaySeed();
  return { dest: Object.keys(DESTS)[seed % 3], plane: 'narrow', mode: 'casual', seed,
    tod: ['day', 'dawn', 'night'][Math.floor(seed / 3) % 3], weather: seed % 4 === 0 ? 'rain' : 'clear' };
}

document.querySelectorAll('[data-open]').forEach((b) => b.onclick = () => {
  const box = $(b.dataset.open);
  if (box.id === 'passport') {
    $('passport').querySelector('[data-page=logBook]').click();
    openPassport();
  } else if (box.id === 'journey') {
    showItinerary(data.dest, hasBranch(), mode === 'pro', extra => {
      data.branches[data.dest] = extra;
      choose('dest',data.dest);
      progress.save();
    });
  } else if (box.id === 'challenge') {
    const plan = dailyPlan();
    const light = {day:'白天', dawn:'日出', night:'夜晚'}[plan.tod];
    $('dailyRoute').textContent = `桃園 → ${DESTS[plan.dest].zh} · ${light} · ${plan.weather === 'rain' ? '雨天' : '晴天'}`;
    const best = data.daily?.date === todayKey() ? data.daily.best : 0;
    $('dailyInfo').textContent = '今天最佳 ' + best.toLocaleString() + ' 分';
  } else if (box.id === 'hangar') {
    refreshCoins();
    $('spinOut').replaceChildren();
    $('spinOut').className = '';
  }
  box.showModal(); box.scrollTop = 0;
});
document.querySelectorAll('.dismiss, #hangarClose').forEach((b) => b.onclick = () => b.closest('dialog').close());
document.querySelectorAll('dialog:not(#loading)').forEach((box) => box.addEventListener('click', (e) => {
  if (e.target !== box) return;
  const r = box.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) box.close();
}));

$('preferences').addEventListener('toggle', () => {
  if ($('preferences').open) $('preferences').scrollIntoView({ block:'nearest' });
});
$('distanceSummary').textContent = data.passport.km.toLocaleString() + ' km';
$('dailySummary').textContent = data.daily?.date === todayKey() ? '最佳 ' + data.daily.best.toLocaleString() : '每日指定航線';

// 首頁與遊戲共用同一個 3D 場景。模組下載期間選單仍可使用。
const sceneReady = import('./main.js?v=20261216175047').then(game => {
  preview = game.previewStand;
  updatePreview();
  return game;
}).catch(error => {
  console.error(error);
  return null;
});

async function launch(daily) {
  const plan = daily ? dailyPlan() : { dest:data.dest, plane:data.plane, mode, tod:data.tod, weather:data.weather, branch:hasBranch() };
  $('challenge').close();
  const loading = $('loading');
  loading.showModal();
  try {
    audio.init();
    if (plan.mode !== 'pro' && window.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance(''));
    const game = await sceneReady;
    if (!game) throw new Error('3D 場景未就緒');
    game.startGame(plan);
    loading.close();
    menu.classList.add('hidden');
  } catch (err) {
    console.error(err);
    audio.suspend();
    $('loadTitle').textContent = '無法啟動飛行';
    $('loadInfo').textContent = '請確認網路連線，並使用支援 WebGL 的瀏覽器再試一次。';
    $('retry').classList.remove('hidden');
  }
}
$('loading').oncancel = (event) => event.preventDefault();
$('retry').onclick = () => location.reload();
$('startBtn').onclick = () => launch(false);
$('dailyBtn').onclick = () => launch(true);
addEventListener('keydown', (e) => {
  if (menu.classList.contains('hidden') || document.querySelector('dialog[open]') || e.target !== document.body) return;
  if (!e.repeat && ['Enter', 'Space'].includes(e.code)) { e.preventDefault(); launch(false); }
});

export function achieve(id) {
  const a = progress.unlock(id);
  if (a) { setTimeout(() => toast(`成就解鎖 · ${a.name}`), 400); audio.chime(); }
}

let toastTimer;
export function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
}

// ───── 機庫：塗裝與資安航空扭蛋 ─────
const RARITY_COL = { N: '#8e8e93', R: '#0a84ff', SR: '#bf5af2', SSR: '#ffd60a' };
export function refreshCoins() {
  document.querySelectorAll('.coinBal').forEach((e) => { e.textContent = progress.data.coins.toLocaleString(); });
  document.querySelectorAll('.bestVal').forEach((e) => { e.textContent = progress.data.best.toLocaleString(); });
  $('companyLivery').setAttribute('aria-pressed', String(data.livery === 'company'));
  const grid = document.getElementById('livGrid');
  grid.innerHTML = LIVERIES.map((l) => {
    const own = progress.data.owned.includes(l.id), sel = progress.data.livery === l.id;
    return `<button class="liv ${own ? '' : 'locked'} ${sel ? 'sel' : ''}" data-liv="${l.id}" ${own ? '' : 'disabled'}>
      <i style="background:#${l.color.toString(16).padStart(6, '0')}"></i><span>${own ? l.name : '？？？'}</span><em style="color:${RARITY_COL[l.rarity]}">${l.rarity}</em></button>`;
  }).join('');
  document.getElementById('ownCount').textContent = `${progress.data.owned.length}/${LIVERIES.length}`;
  document.getElementById('achCount').textContent = `${progress.data.ach.length}/${ACHIEVEMENTS.length}`;
  document.getElementById('achList').innerHTML = ACHIEVEMENTS.map((a) => {
    const got = progress.data.ach.includes(a.id);
    const badge = got ? (a.secret ? 'trophy' : 'earned') : (a.secret ? 'secret' : 'locked');
    return `<div class="${got ? '' : 'lock'}"><svg class="glyph" role="img" aria-label="${got ? '已解鎖' : '未解鎖'}"><use href="assets/airline.svg#${badge}"/></svg><span>${got || !a.secret ? a.name : '隱藏成就'}<small>${got || !a.secret ? a.desc : '自己去找找看吧'}</small></span></div>`;
  }).join('');
  const spin = document.getElementById('spinBtn');
  spin.disabled = progress.data.coins < GACHA_COST;
  spin.textContent = progress.data.coins < GACHA_COST ? `金幣不足（需要 ${GACHA_COST}）` : `轉一次扭蛋（${GACHA_COST} 金幣）`;
}
$('companyLivery').onclick = () => {
  progress.select('company'); refreshCoins(); updatePreview();
};
document.getElementById('livGrid').addEventListener('click', (e) => {
  const b = e.target.closest('[data-liv]');
  if (!b) return;
  progress.select(b.dataset.liv); refreshCoins(); updatePreview();
});
document.getElementById('spinBtn').addEventListener('click', () => {
  audio.init();
  const r = progress.spin();
  if (!r) return;
  const out = document.getElementById('spinOut');
  out.className = 'capsule shake';
  out.innerHTML = '<div class="ball"></div>';
  setTimeout(() => {
    out.className = 'capsule open';
    out.innerHTML = `<div class="prize" style="--c:#${r.got.color.toString(16).padStart(6, '0')}"><i></i><b>${r.got.name}</b>
      <em style="color:${RARITY_COL[r.got.rarity]}">${r.got.rarity}</em><small>${r.dup ? '已擁有，退還 100 金幣' : '新塗裝已套用！'}</small></div>`;
    audio.chime(); updatePreview();
    if (progress.data.owned.length >= 4) achieve('collector');
    if (r.got.id === 'gold') achieve('ssr');
    refreshCoins();
  }, 1100);
});
refreshCoins();
