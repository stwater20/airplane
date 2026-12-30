import { t as tr } from './terminal-text.js?v=20261230125216';

// Keep the camera key a one-step cycle. The adjacent disclosure makes
// distant views directly reachable without cycling through every shot.
const icon = body => '<svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">'+body+'</svg>';
const plane = '<path d="M2 19l12-2.7L15 7q1-4 2 0l1 9.3L30 19v1l-12-.5-1 4.5 4 1.7H11l4-1.7-1-4.5L2 20Z"/>';
const wing = '<path d="M3 25 22 13l3-6 2 1-1 8L13 26M8 25l14-9m-5 6-1-2M3 26h10"/>';
const glass = '<rect x="6" y="2" width="20" height="28" rx="9"/><rect x="9.5" y="5.5" width="13" height="21" rx="6"/><path d="M10 16q6-2 12 1M11 19l6 2"/>';
const icons = [
  icon(plane+'<path d="M6 25v2m20-2v2M10 9h-3m15 0h3"/>'),
  icon('<path d="M2 20 6 8q10-2 20 0l4 12-6-2H8Zm6-2 3-11m13 11L21 7M5 24h3m16 0h3"/><rect x="12" y="21" width="8" height="6" rx="1.5"/>'),
  icon('<path d="M7 11c-7 3-7 8 0 11 6 2 15 1 20-2 6-4 1-8-4-9l-9-1 3-3m-3 3 3 3"/><path d="M10 18l6-3 6 3m-6-3v-3m0 3v4"/>'),
  icon('<path d="M14 28v-9l-4-2-3-8h18l-3 8-4 2v9M8 12h16m-14 5h12M5 9h22M13 6h6m-3 0V2M9 28h14M13 12l1 5m5-5-1 5"/>'),
  icon(wing+'<path d="M3 12h6m-4-3h8m10 16h5"/>'),
  icon(glass), icon('<g transform="translate(32 0) scale(-1 1)">'+glass+'</g>'),
];
const titles = [tr('跟拍','Chase'),tr('駕駛艙','Cockpit'),tr('環繞','Orbit'),tr('塔台','Tower'),tr('機翼','Wing'),
  tr('左側靠窗','Left window'),tr('右側靠窗','Right window')];
const heading = tr('選擇視角','Choose view');

export function viewControls(sim, game, order, select) {
  const cam = document.querySelector('#cbar [data-c="cam"]');
  const trigger = document.createElement('button');
  trigger.id = 'viewList';
  trigger.title = heading;
  trigger.setAttribute('aria-label',heading);
  trigger.setAttribute('aria-expanded','false');
  trigger.setAttribute('aria-controls','viewPanel');
  trigger.innerHTML = '<span>'+tr('視角','Views')+'</span>'+icon('<path d="m8 19 8-8 8 8" stroke-width="3"/>');
  cam.after(trigger);
  const panel = document.createElement('section');
  panel.hidden = true;
  panel.id = 'viewPanel';
  panel.setAttribute('aria-label',heading);
  const item = id => '<button data-camera="'+id+'">'+icons[id]+'<span>'+titles[id]+'</span></button>';
  panel.innerHTML = '<header>'+heading+'<small>'+tr('按 C 輪換','Cycle with C')+'</small></header>'
    + '<div>'+[0,4,2,1,3].map(item).join('')+'</div><div class="window-pair">'+item(5)+item(6)+'</div><p></p>';
  document.getElementById('cbar').after(panel);
  const seat = document.createElement('div');
  seat.id = 'seatSwitch';
  seat.setAttribute('role','group');
  seat.setAttribute('aria-label',tr('靠窗座位','Window seat'));
  seat.innerHTML = '<button data-camera="5">'+icons[5]+tr('左窗','Left')+'</button>'
    +'<button data-camera="6">'+icons[6]+tr('右窗','Right')+'</button>'
    +'<button id="seatHide" aria-label="'+tr('隱藏介面，輕觸畫面恢復','Hide controls. Tap to restore')+'">'
    +icon('<path d="M5 12V5h7m8 0h7v7m0 8v7h-7m-8 0H5v-7"/>')+'</button>';
  panel.after(seat);
  const options = [...panel.querySelectorAll('button'),...seat.querySelectorAll('[data-camera]')];
  function sync() {
    const available = order();
    const boarding = game.stage === 'boarding';
    for (const btn of options) {
      const value = Number(btn.dataset.camera);
      btn.disabled = boarding || !available.includes(value);
      btn.setAttribute('aria-pressed',String(value === sim.camMode));
    }
    const note = panel.querySelector('p');
    note.textContent = boarding ? tr('登機結束後就能切換視角。','Views open after boarding.')
      : available.includes(5) ? tr('左窗朝向沿途地標，可拍照集點。','Choose the left window for landmark photos.')
      : tr('開啟自動飛行或抵達地標，即可環繞和選座。','Orbit and window seats open on autopilot or during flybys.');
    panel.querySelector('small').hidden = matchMedia('(pointer: coarse)').matches;
  }
  function close() {
    if (panel.hidden) return;
    if (panel.contains(document.activeElement)) trigger.focus({preventScroll:true});
    panel.hidden = true;
    trigger.setAttribute('aria-expanded','false');
  }
  trigger.addEventListener('click', () => {
    if (!panel.hidden) return close();
    document.getElementById('jumpSheet').classList.add('hidden');
    sync();
    panel.hidden = false;
    trigger.setAttribute('aria-expanded','true');
    panel.querySelector('[aria-pressed="true"]:enabled')?.focus({preventScroll:true});
  });
  document.addEventListener('pointerdown',e => {
    if (!panel.hidden && !panel.contains(e.target) && !trigger.contains(e.target)) close();
  });
  document.addEventListener('focusin', e => {
    if (!panel.contains(e.target) && trigger !== e.target) close();
  });
  for (const btn of options) btn.addEventListener('click', () => {
    const id = Number(btn.dataset.camera);
    if (order().includes(id)) select(id);
    close();
  });
  const hide = document.getElementById('seatHide');
  hide.title = hide.getAttribute('aria-label');
  hide.addEventListener('click', () => {
    document.body.classList.add('seat-clean');
    document.getElementById('jumpSheet').classList.add('hidden');
  });
  return { close, sync, panel };
}
