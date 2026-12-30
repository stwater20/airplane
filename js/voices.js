import { PAPlayer } from './pa-player.js?v=20261230234456';
import { ORIGINS, DESTS } from './geo.js?v=20261230234456';

// Keep the caption beside the recording it describes. A flight selects whole
// lines by its runway and airport, never synthesized text or stitched names.
export const BRIEFING = ['hello','welcome','time','belt','oxygen','exits','seats','ready'];
export const CALLOUTS = [1000,500,100,50,30,10];

export function flightVoices(origin, dest) {
  const from = ORIGINS[origin];
  const to = DESTS[dest];
  const city = dest === 'CTS' ? 'Sapporo' : to.city;
  const approach = to.approach.replace(' Approach','');
  const arrival = dest === 'HND' ? 'Haneda' : approach;
  const clips = {};
  function add(id, who, text, zh, file=id) {
    clips[id] = { who, text, zh, url:'assets/voices/'+file+'.mp3' };
  }

  add('gate','gate','Flight one two three is now boarding. Please have your passport and boarding pass ready.',
    '資安航空虛構航班 ST 123 飛往'+to.zh+'，現在開始登機，請準備好護照和登機證。');
  add('seat','cabin','Welcome aboard! Please find your seat and place your carry-on bags in the overhead bins.',
    '歡迎登機，請找到您的座位，並將隨身行李放入上方置物櫃。');
  add('hello','captain',"Hello everyone, this is Captain Lin. It's great to have you on board.",
    '大家好，我是林機長。很高興今天能和各位一起飛行。');
  add('welcome','cabin','Thank you for joining us on SecTools Airlines, flight one two three.',
    '歡迎搭乘資安航空虛構航班 ST 123。');
  add('time','cabin','Our flight to '+city+' today will take '+to.time+'.',
    '今天飛往'+to.zh+'，飛行時間'+to.timeZh+'。','welcome-'+dest);
  add('belt','cabin','To fasten your seat belt, slide the metal tip into the buckle and pull the strap tight. To release it, lift the buckle.',
    '繫安全帶時，請將金屬扣片插入扣環，拉緊帶子。解開時，掀起扣環即可。');
  add('oxygen','cabin','If the cabin loses pressure, oxygen masks will drop down. Pull a mask towards you, cover your nose and mouth, and breathe normally. Secure your own mask before helping others.',
    '機艙失壓時氧氣面罩會自動落下。請拉近面罩，罩住口鼻，正常呼吸。先戴好自己的面罩再協助他人。');
  add('exits','cabin','Please take a moment to locate your nearest exit. Your life vest is under your seat.',
    '請留意離您最近的出口。救生衣在座椅下方。');
  add('seats','cabin','Please fasten your seat belt, bring your seat back upright, fold away your tray table and open your window shade. Thank you.',
    '請繫好安全帶、豎直椅背、收起餐桌，並打開遮陽板。謝謝您的配合。');
  add('ready','captain','Cabin crew, please be seated for takeoff.','空服員請就座，準備起飛。');
  add('climb','captain',"We've just left Taipei. If you're by a window, take a look at the view.",
    '我們剛飛離台北。坐在窗邊的旅客，別忘了看看窗外的風景。');
  add('view','cabin','If you look out the window on your left, you can see Taipei 101.',
    '請往左邊的窗外看，台北 101 就在那裡。');
  add('turb','captain',"We've got a little turbulence ahead. Please stay seated with your seat belt fastened.",
    '前方有些亂流，請留在座位上並繫好安全帶。');
  add('des','captain',"We've started our descent"+(dest==='CTS' ? '' : ' into '+arrival)+'.',
    '我們已開始下降，準備降落在'+to.zh+'。','des-'+dest);
  add('prepare','captain','Cabin crew, prepare for landing.','空服員請準備降落。');
  add('prep','cabin','As we prepare to land, please return to your seat, fasten your seat belt and put your tray table away.',
    '即將降落，請回到座位、繫好安全帶並收起餐桌。');
  add('fuji','captain','On a clear day, you can see Mount Fuji out the left windows.',
    '天氣晴朗時，從左側窗戶可以看見富士山。');
  add('ccl','captain','Cabin crew, please take your seats for landing.','空服員請就座，準備降落。');
  add('arrival','cabin','Welcome to Japan! Please stay seated until the seat belt sign goes off. Thank you for flying with us, and enjoy your stay.',
    '歡迎抵達'+to.fullZh+'！請留在座位上直到安全帶指示燈熄滅。謝謝您的搭乘，祝您旅途愉快。');

  const call = 'SecTools one two three';
  const sign = '資安航空 123';
  add('taxi','tower',call+', '+from.tower+' Ground. Taxi via November to runway '+from.rwy+'.',
    sign+'，'+from.zh+'地面，經 N 滑行道滑行至 '+from.rwyId+' 跑道。','taxi-'+origin);
  add('taxirb','pilot','Taxi via November, runway '+from.rwy+', '+call+'.',
    '經 N 滑行道前往 '+from.rwyId+' 跑道，'+sign+'。','taxirb-'+origin);
  add('clr','tower',call+', '+from.tower+' Tower. Runway '+from.rwy+', cleared for takeoff.',
    sign+'，'+from.zh+'塔台，'+from.rwyId+' 跑道，可以起飛。','clr-'+origin);
  add('clrrb','pilot','Cleared for takeoff, '+from.rwy+', '+call+'.',
    from.rwyId+' 跑道可以起飛，'+sign+'。','clrrb-'+origin);
  add('80','crew','Eighty knots.','時速 80 節。');
  add('v1','crew','V one.','到達 V1，繼續起飛。');
  add('vr','crew','Rotate.','抬機頭。');
  add('pos','crew','Positive rate. Gear up.','穩定爬升，收起落架。');
  add('dep','atc',call+', Taipei Departure. Climb and maintain flight level three five zero.',
    sign+'，台北離場台，爬升並保持飛航空層 350。');
  add('deprb','pilot','Climbing to flight level three five zero, '+call+'.',
    '爬升至飛航空層 350，'+sign+'。');
  add('app','atc',call+', '+to.approach+'. Cleared ILS runway '+to.rwy+'.',
    sign+'，'+to.zh+'近場台，可以進行 '+to.rwyId+' 跑道 ILS 進場。','app-'+dest);
  add('apprb','pilot','Cleared ILS '+to.rwy+', '+call+'.',
    '可以進行 '+to.rwyId+' 跑道 ILS 進場，'+sign+'。','apprb-'+to.rwyId);
  add('land','tower',call+', runway '+to.rwy+', cleared to land.',
    sign+'，'+to.rwyId+' 跑道，可以落地。','land-'+to.rwyId);
  add('landrb','pilot','Cleared to land, '+to.rwy+', '+call+'.',
    to.rwyId+' 跑道可以落地，'+sign+'。','landrb-'+to.rwyId);
  add('gnd','tower',call+', next left. Contact Ground on one two one decimal eight five.',
    sign+'，下一個出口左轉，聯絡地面席 121.85。');
  add('gndrb','pilot','Next left, Ground one two one decimal eight five. Thank you.',
    '下一個出口左轉，聯絡地面席 121.85，謝謝。');
  add('min','gpws','Minimums.','決定高度。');
  const heights = ['One thousand','Five hundred','One hundred','Fifty','Thirty','Ten'];
  CALLOUTS.forEach((feet,i)=>add('ra'+feet,'gpws',heights[i]+'.',feet.toLocaleString()+' 呎'));
  return clips;
}

export function setupVoicePanel(tr, getClips) {
  // The simulator audio context is suspended in Pause. A preview must leave
  // the original recording and its playback position intact.
  let ctx, selected = null;
  const player = new PAPlayer(() => ctx);
  const section = document.createElement('details');
  section.id = 'voicePanel';
  const title = document.createElement('summary');
  title.textContent = tr('廣播聲音與試聽','Voices and previews');
  section.append(title);
  const rows = [
    ['captain','hello',tr('機長・林岳','Captain Lin'),tr('機長問候','Welcome aboard')],
    ['cabin','time',tr('空服員・小晴','Cabin crew · Xiaoqing'),tr('目的地與飛行時間','Destination and flight time')],
    ['tower','clr',tr('機場塔台','Tower'),tr('起飛許可','Takeoff clearance')],
    ['gpws','ra500',tr('高度提示','Altitude calls'),tr('進場高度','Radio altitude')],
  ];
  const note = document.createElement('p');
  note.setAttribute('role','status');
  const error = tr('無法播放這段試聽。飛行時仍會顯示字幕。','Preview unavailable. In-flight captions stay on.');
  function stop() {
    player.cancel();
    selected = null;
    note.textContent = '';
  }
  for (const [role, id, name, description] of rows) {
    const row = document.createElement('div');
    const label = document.createElement('strong');
    label.textContent = name;
    const sub = document.createElement('small');
    sub.textContent = description;
    const btn = document.createElement('button');
    btn.id = 'voice-'+role;
    btn.type = 'button';
    const state = active => {
      btn.setAttribute('aria-pressed',String(active));
      btn.textContent = active ? tr('停止','Stop') : tr('試聽','Play');
      btn.setAttribute('aria-label',btn.textContent+' '+name);
    };
    state(false);
    btn.onclick = () => {
      const again = selected === btn;
      stop();
      if (again) return;
      const clip = getClips()[id];
      try {
        ctx ||= new (window.AudioContext || window.webkitAudioContext)();
        ctx.resume().catch(()=>{ if (selected === btn) { stop(); note.textContent = error; } });
      } catch { note.textContent = error; return; }
      selected = btn;
      state(true);
      player.play({url:clip.url,group:'preview',onStart:()=>{ note.textContent = tr(clip.zh,clip.text); },
        onDone:reason=>{
          state(false);
          selected = null;
          if (reason === 'unavailable') note.textContent = error;
        }});
    };
    row.append(label,sub,btn);
    section.append(row);
  }
  section.append(note);
  document.getElementById('taskReport').before(section);
  section.ontoggle = () => { if (!section.open) stop(); };
  return { section,stop };
}
