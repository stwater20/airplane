import { readPlan, flightLink, postcard } from './flight-link.js?v=20261230125216';
import { t, chapterText, badgeText, paintName } from './terminal-text.js?v=20261230125216';
import { CHAPTERS } from './journeys.js?v=20261230125216';
import { openPassport, showItinerary } from './passport.js?v=20261230125216';
import { ORIGINS, DESTS } from './geo.js?v=20261230125216';
import { progress, inSeason, LIVERIES, GACHA_COST, ACHIEVEMENTS, todaySeed, todayKey } from './progress.js?v=20261230125216';
import { GameAudio } from './audio.js?v=20261230125216';

const $ = (id) => document.getElementById(id);
const menu = $('menu');
const data = progress.data;
const query = new URLSearchParams(location.search);
const initial = readPlan(query, data.secret?.includes('paper'));
const snowfall = document.createElement('i');
snowfall.className = 'snowfall';
export const audio = new GameAudio();
let mode = 'casual';
let game;
const updatePreview = () => {
  if (menu.classList.contains('apron')) game?.previewStand(data.plane, data.tod, data.weather, data.origin);
};
data.branches ||= {};
if (initial.branch !== undefined && data.passport.km >= CHAPTERS[initial.dest].km) {
  data.branches[initial.dest] = initial.branch === '1';
}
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
  if (key === 'origin') {
    const airport = ORIGINS[data.origin];
    $('originCode').textContent = data.origin;
    $('originName').textContent = t(airport.name, airport.city);
    $('changeOrigin').setAttribute('aria-label', t('變更出發機場，目前為', 'Change departure, currently ') + $('originName').textContent);
    updatePreview();
  }
  if (key === 'dest' || key === 'mode') {
    const dest = DESTS[data.dest];
    if (menu.dataset.city !== dest.code) {
      menu.dataset.city = dest.code;
      if (!menu.classList.contains('apron') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        for (const layer of menu.querySelectorAll('.mount, .coast, .landmark, .sunrise')) {
          layer.animate?.([{ opacity:0, translate:'0 12px' }, { opacity:1, translate:'0 0' }],
            { duration:640, easing:'cubic-bezier(.18,.7,.25,1)' });
        }
      }
    }
    $('chapterLabel').textContent = mode === 'pro' ? t('完整航路', 'Full route') :
      hasBranch() ? chapterText(data.dest, CHAPTERS[data.dest]).extra : t('經典航線', 'Classic route');
    $('arrivalCode').textContent = dest.code;
    $('arrivalName').textContent = t(dest.zh, dest.city);
    const minutes = mode === 'casual' ? 5 : 4;
    $('destInfo').textContent = mode === 'pro' ? t('可加速飛行', 'Time warp available') :
      t(`遊戲約 ${minutes} 分鐘`, `~${minutes} min of play`);
    $('flightDistance').textContent = dest.km.toLocaleString() + ' km';
  }
  if (key === 'plane') {
    $('aircraftLabel').textContent = selected.querySelector('b').textContent;
    updatePreview();
  }
  if (key === 'mode') {
    $('modeLabel').textContent = selected.querySelector('b').textContent;
    $('startBtn').querySelector('span').textContent = t(
      { casual:'開始飛行', auto:'開始自動觀光', cinema:'開始療癒飛行', pro:'開始專業模式' }[mode],
      { casual:'Start flight', auto:'Start sightseeing', cinema:'Start cinematic flight', pro:'Start professional flight' }[mode]);
  }
  if (key === 'tod' || key === 'weather' || key === 'mode') {
    updatePreview();
    menu.dataset.sky = data.tod;
    menu.dataset.forecast = data.weather;
    if (data.weather === 'snow' || (inSeason() && data.weather === 'dynamic')) {
      menu.querySelector('.panorama').append(snowfall);
    } else snowfall.remove();
    const label = (k) => document.querySelector(`[data-${k}][aria-pressed=true]`)?.textContent;
    const time = mode === 'pro' && data.tod === 'story' ? t('白天','Day') : label('tod');
    $('conditions').textContent = time + t('・',' · ') + label('weather');
  }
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
    toast(t('隱藏機型解鎖！紙飛機已就緒','Paper plane unlocked!'));
  }
};

for (const key of ['origin', 'dest', 'plane', 'mode', 'tod', 'weather', 'ctrl', 'intro']) {
  const fallback = key === 'intro' ? data.intro ?? (data.flights ? 'runway' : 'gate') : data[key];
  choose(key, initial[key] ?? fallback);
  document.querySelectorAll(`[data-${key}]`).forEach((b) => b.onclick = () => {
    choose(key, b.dataset[key]); progress.save();
    if (key === 'mode' || key === 'plane' || key === 'origin') b.closest('dialog').close();
  });
}

function planLink(base) {
  const settings = { ...data, mode };
  if (mode !== 'pro') settings.branch = hasBranch() ? '1' : '0';
  return flightLink(base, settings);
}

// Preserve the current flight on language changes while keeping the static locale links canonical.
const localeLink = menu.querySelector('.locale');
localeLink.addEventListener('click', () => {
  localeLink.href = planLink(localeLink.href);
});

function preparePostcard() {
  $('shareArt').src = menu.querySelector('[data-dest].on img').src;
  $('shareCity').textContent = $('originName').textContent + ' → ' + $('arrivalName').textContent;
  $('shareDetails').textContent = ['aircraftLabel','modeLabel','conditions','flightDistance']
    .map(id => $(id).textContent).join('  /  ');
  $('planUrl').value = planLink(location.href);
  $('shareStatus').textContent = '';
}

$('planUrl').onclick = event => event.target.select();
$('copyPlan').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('planUrl').value);
    $('shareStatus').textContent = t('已複製行程連結。', 'Flight link copied.');
  } catch {
    $('planUrl').focus();
    $('planUrl').select();
    $('shareStatus').textContent = t('請複製已選取的連結。', 'Copy the selected link.');
  }
};
$('saveCard').onclick = async () => {
  try {
    await postcard($('shareArt'), $('shareCity').textContent, $('shareDetails').textContent,
      $('sharePlan').querySelector('small').textContent, data.origin, data.dest);
    $('shareStatus').textContent = t('明信片已送出下載。', 'Postcard download started.');
  } catch {
    $('shareStatus').textContent = t('圖片無法下載，請稍後再試。', 'Could not save the image. Please try again.');
  }
};
function scrollToSection(section, focus) {
  const behavior = matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth';
  section.scrollIntoView({behavior, block:'start'});
  focus.focus({preventScroll:true});
}
$('seeRoutes').onclick = () => scrollToSection($('scenicRoutes'), $('toGate'));
$('toGate').onclick = () => scrollToSection(menu.querySelector('.gate'), menu.querySelector('.destCard.on'));

function dailyPlan() {
  const seed = todaySeed();
  const airports = Object.keys(DESTS);
  return { origin: Math.floor(seed / airports.length) % 2 ? 'TSA' : 'TPE', dest: airports[seed % airports.length], plane: 'narrow', mode: 'casual', seed,
    tod: ['day', 'dawn', 'night'][Math.floor(seed / 3) % 3], weather: seed % 4 === 0 ? 'rain' : inSeason() && seed % 4 === 2 ? 'snow' : 'clear' };
}

document.querySelectorAll('[data-open]').forEach((b) => b.onclick = () => {
  const box = $(b.dataset.open);
  if (box.id === 'sharePlan') {
    preparePostcard();
  } else if (box.id === 'passport') {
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
    const light = {day:t('白天','Day'), dawn:t('日出','Dawn'), night:t('夜晚','Night')}[plan.tod];
    $('dailyRoute').textContent = `${t(ORIGINS[plan.origin].zh, plan.origin)} → ${t(DESTS[plan.dest].zh, DESTS[plan.dest].city)} · ${light} · ${{ rain:t('雨天','Rain'), snow:t('下雪','Snow'), clear:t('晴天','Clear') }[plan.weather]}`;
    const best = data.daily?.date === todayKey() ? data.daily.best : 0;
    $('dailyInfo').textContent = t('今天最佳 ', "Today's best · ") + best.toLocaleString();
  } else if (box.id === 'winter') {
    $('winterNote').textContent = mode === 'pro' ? t('這班飛機以輕鬆飛行出發，機型沿用首頁的選擇。','This flight uses casual mode with the aircraft you selected.') : t('沿用首頁選擇的機型與飛行模式。','Uses the aircraft and flight mode you selected.');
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

$('distanceSummary').textContent = data.passport.km.toLocaleString() + ' km';
$('dailySummary').textContent = data.daily?.date === todayKey() ? t('最佳 ','Best ') + data.daily.best.toLocaleString() : t('每日指定航線','New each day');

// 開啟停機坪或起飛時才載入 Three.js。兩個入口共用同一個場景。
async function loadScene() {
  game ??= await import('./main.js?v=20261230125216');
  return game;
}
const previewBtn = $('previewBtn');
previewBtn.onclick = async () => {
  previewBtn.disabled = true;
  const caption = previewBtn.querySelector('span');
  try {
    if (!game) {
      caption.textContent = t('載入中…','Loading…');
      await loadScene();
    }
    const active = menu.classList.toggle('apron');
    previewBtn.setAttribute('aria-pressed', String(active));
    caption.textContent = active ? t('回到插畫','Illustration') : t('3D 停機坪','3D preview');
    updatePreview();
  } catch (error) {
    console.error(error);
    caption.textContent = t('3D 停機坪','3D preview');
    toast(t('請確認網路連線和 WebGL 支援。', 'Check your connection and WebGL support.'));
  } finally {
    previewBtn.disabled = false;
  }
};

// 聖誕夜航固定飛東京主線，光線依航程由夕陽走到夜晚。
const winterPlan = () => ({ origin:'TPE', dest:'NRT', plane:data.plane, mode:mode === 'pro' ? 'casual' : mode, tod:'story', weather:'snow', branch:false, event:'winter' });
if (inSeason() || query.get('event') === 'winter') {
  $('winterBtn').hidden = false;
  if (query.get('event') === 'winter') $('winterBtn').click();
}

async function launch(kind) {
  const plan = kind === 'daily' ? dailyPlan() : kind === 'winter' ? winterPlan() : { origin:data.origin, dest:data.dest, plane:data.plane, mode, tod:data.tod, weather:data.weather, branch:hasBranch() };
  $('challenge').close(); $('winter').close();
  const loading = $('loading');
  loading.showModal();
  try {
    audio.init();
    if (plan.mode !== 'pro' && window.speechSynthesis && window.SpeechSynthesisUtterance) {
      // Request the catalogue within the launch gesture, before the 3D scene loads.
      try {
        speechSynthesis.getVoices();
        speechSynthesis.speak(new SpeechSynthesisUtterance(''));
      } catch { /* captions work without speech */ }
    }
    await loadScene();
    game.startGame(plan);
    loading.close();
    menu.classList.add('hidden');
  } catch (err) {
    console.error(err);
    audio.suspend();
    $('loadTitle').textContent = t('無法啟動飛行','Unable to start your flight');
    $('loadInfo').textContent = t('請確認網路連線，並使用支援 WebGL 的瀏覽器再試一次。','Check your connection and use a browser with WebGL support.');
    $('retry').classList.remove('hidden');
  }
}
$('loading').oncancel = (event) => event.preventDefault();
$('retry').onclick = () => location.reload();
$('startBtn').onclick = () => launch();
$('dailyBtn').onclick = () => launch('daily');
$('winterStart').onclick = () => launch('winter');
addEventListener('keydown', (e) => {
  if (menu.classList.contains('hidden') || document.querySelector('dialog[open]') || e.target !== document.body) return;
  if (!e.repeat && ['Enter', 'Space'].includes(e.code)) { e.preventDefault(); launch(); }
});

export function achieve(id) {
  const a = progress.unlock(id);
  if (a) { setTimeout(() => toast(t('成就解鎖 · ','Unlocked · ') + badgeText(a).name), 400); audio.chime(); }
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
  $('winterLivery').hidden = !data.winter;
  $('winterLivery').setAttribute('aria-pressed', String(data.livery === 'winter'));
  const grid = document.getElementById('livGrid');
  grid.innerHTML = LIVERIES.map((l) => {
    const own = progress.data.owned.includes(l.id), sel = progress.data.livery === l.id;
    return `<button class="liv ${own ? '' : 'locked'} ${sel ? 'sel' : ''}" data-liv="${l.id}" ${own ? '' : 'disabled'}>
      <i style="background:#${l.color.toString(16).padStart(6, '0')}"></i><span>${own ? paintName(l) : t('未收集','Locked')}</span><em style="color:${RARITY_COL[l.rarity]}">${l.rarity}</em></button>`;
  }).join('');
  document.getElementById('ownCount').textContent = `${progress.data.owned.length}/${LIVERIES.length}`;
  document.getElementById('achCount').textContent = `${progress.data.ach.length}/${ACHIEVEMENTS.length}`;
  document.getElementById('achList').innerHTML = ACHIEVEMENTS.map(badgeText).map((a) => {
    const got = progress.data.ach.includes(a.id);
    const badge = got ? (a.secret ? 'trophy' : 'earned') : (a.secret ? 'secret' : 'locked');
    return `<div class="${got ? '' : 'lock'}"><svg class="glyph" role="img" aria-label="${got ? t('已解鎖','Unlocked') : t('未解鎖','Locked')}"><use href="assets/airline.svg#${badge}"/></svg><span>${got || !a.secret ? a.name : t('隱藏成就','Secret')}<small>${got || !a.secret ? a.desc : t('自己去找找看吧','Explore to unlock')}</small></span></div>`;
  }).join('');
  const spin = document.getElementById('spinBtn');
  spin.disabled = progress.data.coins < GACHA_COST;
  spin.textContent = progress.data.coins < GACHA_COST ? t(`金幣不足（需要 ${GACHA_COST}）`, `Requires ${GACHA_COST} coins`) : t(`轉一次扭蛋（${GACHA_COST} 金幣）`,`Draw a livery · ${GACHA_COST} coins`);
}
for (const id of ['company', 'winter']) $(id + 'Livery').onclick = () => {
  progress.select(id); refreshCoins(); updatePreview();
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
    out.innerHTML = `<div class="prize" style="--c:#${r.got.color.toString(16).padStart(6, '0')}"><i></i><b>${paintName(r.got)}</b>
      <em style="color:${RARITY_COL[r.got.rarity]}">${r.got.rarity}</em><small>${r.dup ? t('已擁有，退還 100 金幣','Duplicate · 100 coins returned') : t('新塗裝已套用！','New livery applied!')}</small></div>`;
    audio.chime(); updatePreview();
    if (progress.data.owned.length >= 4) achieve('collector');
    if (r.got.id === 'gold') achieve('ssr');
    refreshCoins();
  }, 1100);
});
refreshCoins();
