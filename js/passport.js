import { t, chapterText, guideText, missionText, stopName, ranks } from './terminal-text.js?v=20261230125216';
import { DESTS } from './geo.js?v=20261230125216';
import { progress } from './progress.js?v=20261230125216';
import { CHAPTERS, GUIDES, missionsFor, itinerary, rank } from './journeys.js?v=20261230125216';
import { readPhotos } from './album.js?v=20261230125216';

const $ = id => document.getElementById(id);
const CHECK = '<svg class="tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const RING = '<svg class="tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="7"/></svg>';
const book = progress.data.passport;
const tasksById = Object.fromEntries(missionsFor().map(([key, task]) => [key, missionText(key, task)]));
const seals = {
  HND:'M14 34Q24 24 25 4Q26 24 36 34M19 23H31M21 13H29M25 1V9M18 34Q25 25 32 34M3 34H47',
  FUK:'M18 34L20 8L29 5L32 34M25 7V34M20 15H30M5 30H16M34 30H46M2 35H48M7 23Q11 17 15 23M37 17Q40 12 44 17',
  CTS:'M1 30L16 10L29 30M21 20L31 9L47 30M5 34H45M11 17L16 20L20 15M39 2V12M34 7H44M35 3L43 11M43 3L35 11',
  NRT:'M4 33L25 9 46 33M15 21L22 19 25 22 29 18 35 21M10 30H40M38 6a5 5 0 1 0 .01 0',
  KIX:'M2 21Q7 21 12 8Q25 29 38 8Q43 21 48 21M12 6V29M38 6V29M2 23H48M17 15V23M25 19V23M33 15V23M4 32Q10 28 16 32T28 32T40 32T49 32',
  OKA:'M3 26Q9 22 15 26T27 26T39 26T49 26M5 32Q11 28 17 32T29 32T41 32M15 21a10 10 0 0 1 20 0M25 4V7M11 8L14 11M39 8L36 11M5 19H10M40 19H45',
};

function seal(code) {
  const stamp = book.stamps[code];
  return `<div class="stamp ${code} ${stamp ? 'inked' : ''}"><div>
    <b>${code}</b><svg viewBox="0 0 50 38" aria-hidden="true"><path d="${seals[code]}"/></svg>
    <strong>${t(DESTS[code].zh,DESTS[code].city)}</strong></div>
    <small>${stamp ? (stamp.date || t('舊版首航','First visit')) : t('尚未抵達','Unvisited')}</small>
    <small>${stamp ? t('累計 '+stamp.count+' 次',stamp.count+' visits') : ''}</small></div>`;
}

export function showItinerary(dest, branch, pro, choose) {
  const chapter = chapterText(dest, CHAPTERS[dest]);
  $('journeyTitle').textContent = chapter.title;
  $('routeIntro').textContent = chapter.story;
  $('journeyChoices').replaceChildren();
  for (const extra of [false,true]) {
    const lock = extra && book.km < chapter.km;
    const btn = document.createElement('button');
    btn.disabled = lock || pro;
    btn.setAttribute('aria-pressed', String(!pro && branch === extra));
    const stops = itinerary(dest,extra).map(s=>stopName(s.name)).join(' → ');
    const status = lock ? t('還差 ', '') + (chapter.km-book.km).toLocaleString() + t(' km',' km left') : extra ? t('支線','Detour') : t('主線','Main');
    btn.innerHTML = `<b>${extra ? chapter.extra : t('經典航線','Classic route')}</b><em>${status}</em><small>${stops}</small>`;
    btn.onclick = () => { choose(extra); $('journey').close(); };
    $('journeyChoices').append(btn);
  }
  $('journeyNote').textContent = pro ? t('專業模式沿完整航路飛行。改選自動觀光或輕鬆飛行即可選擇支線。','Professional flights follow the full route. Switch to a different mode to select a detour.') : t('選擇上方航線後即可出發。今日挑戰固定使用主線。','Choose an itinerary above. Daily flights follow the classic route.');
  $('missionBrief').innerHTML = Object.values(tasksById).map(m=>`<div class="task"><b>${m.title}</b><em>+${m.points}</em><small>${m.hint}</small></div>`).join('');
}

function renderPassport() {
  const r = rank(book.km);
  $('pilotRank').textContent = 'Lv.'+r.level+'　'+t(r.name,ranks[r.level-1]);
  $('mileage').textContent = book.km.toLocaleString();
  $('rankBar').value = r.next ? (book.km-r.from)/(r.next-r.from) : 1;
  $('rankNext').textContent = r.next ? t('再飛 ','')+(r.next-book.km).toLocaleString()+t(' km 升級',' km to next rank') : t('已達最高等級','Top rank');
  $('stamps').innerHTML = Object.keys(CHAPTERS).map(seal).join('');
  $('stampCount').textContent = Object.keys(book.stamps).length+' / '+Object.keys(CHAPTERS).length;
  $('branchList').innerHTML = Object.keys(CHAPTERS).sort((a,b)=>CHAPTERS[a].km-CHAPTERS[b].km).map(code=>{
    const c=chapterText(code, CHAPTERS[code]), done=book.branches.includes(code);
    const label=done ? t('已完成','Completed') : book.km>=c.km ? t('已解鎖','Available') : c.km.toLocaleString()+t(' km 解鎖',' km');
    const tasks=book.missions[code] || [];
    return `<div><b>${code}　${c.extra}</b><span>${label}</span>
      <small>${Object.entries(tasksById).map(([id,m])=>(tasks.includes(id) ? CHECK : RING) + m.title).map(item=>`<span>${item}</span>`).join('')}</small></div>`;
  }).join('');
  $('saveStatus').textContent = progress.stored ? t('里程與圖鑑保存在此瀏覽器。清除網站資料會移除收藏。','Mileage and photos are saved in this browser. Clearing site data removes them.') : t('此瀏覽器無法儲存進度，本次資料僅保留到離開頁面。','Browser storage unavailable. Progress will be lost when you leave.');
}

export async function openPassport() {
  renderPassport();
  const grid = $('gallery');
  grid.replaceChildren();
  $('photoCount').textContent = t('讀取中','Loading…');
  try {
    const photos = new Map((await readPhotos()).map(entry=>[entry.name,entry]));
    $('photoCount').textContent = photos.size+' / '+Object.keys(GUIDES).length;
    for (const [name,guide] of Object.entries(GUIDES)) {
      const photo = photos.get(name);
      const tile = document.createElement(photo ? 'button' : 'div');
      if (photo) {
        const thumb = new Image();
        thumb.alt = stopName(name);
        thumb.src = photo.url;
        tile.append(thumb);
        tile.onclick = () => {
          $('printTitle').textContent = stopName(name);
          $('printPhoto').src = photo.url;
          $('printPhoto').alt = stopName(name);
          $('printGuide').textContent = photo.date + '　' + guideText(name,guide);
          $('printDownload').href = photo.url;
          $('printDownload').download = 'SecTools-'+stopName(name)+'.jpg';
          $('print').showModal();
        };
      } else {
        const blank = document.createElement('i');
        blank.innerHTML = '<svg class="glyph" aria-hidden="true"><use href="assets/airline.svg#camera"/></svg>';
        tile.append(blank);
      }
      const caption = document.createElement('small');
      caption.textContent = stopName(name);
      tile.append(caption);
      grid.append(tile);
    }
  } catch {
    $('photoCount').textContent = t('無法開啟相簿，請在結算頁直接下載照片。','Album unavailable. Download photos after landing.');
  }
}

export function arrivalReport(sim, completed) {
  const panel=$('arrival');
  const { ac, ap, casualGame:game, plan }=sim;
  panel.replaceChildren();
  if (ac.crashed || !ac.landed || ac.landed.rw.airport !== ap.dest) return;
  if (sim.jumped) {
    panel.textContent=t('本趟使用跳關，不累計里程與紀念章。','You skipped a stage, so this flight earns no miles or stamps.');
    return;
  }
  const {distance, rank:r, promoted, unlocked} = progress.arrive(ap.dest,plan.branch,completed);
  const message = [];
  if (promoted) message.push(t('升級為','Promoted to ')+t(r.name,ranks[r.level-1]));
  for (const chapter of unlocked) {
    const code = Object.keys(CHAPTERS).find(key => CHAPTERS[key] === chapter);
    message.push(t('解鎖「'+chapter.extra+'」','Unlocked '+chapterText(code,chapter).extra));
  };
  const tasks = sim.casual ? missionsFor(plan).map(([id,m])=>{
    const label = completed.includes(id) ? '+'+m.points : id==='weather' && !game.rainTask ? t('無雨','No rain') : '—';
    return `<span>${missionText(id,m).title}<b>${label}</b></span>`;
  }).join('') : '';
  panel.innerHTML=`<div class="arrivalLine"><b>${ap.dest}${t('　入境紀念章',' arrival stamp')}</b><strong>+${distance.toLocaleString()} km</strong></div>
    <small>Lv.${r.level}　${t(r.name,ranks[r.level-1])}　·　${t('累計 '+book.km.toLocaleString()+' km',book.km.toLocaleString()+' km in total')}</small>
    ${message.length ? '<p class="unlocks">'+message.map(line=>`<span>${line}</span>`).join('')+'</p>':''}
    <div class="missionScores">${tasks}</div>`;
  if (!progress.stored) panel.append(t('本機儲存空間無法使用。','Browser storage is unavailable.'));
}
