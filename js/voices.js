// The browser voice list isn't ordered by quality. On macOS its first
// English entries can be Albert, Bad News and Bahh. Never index this list.
const characters = /\b(?:grand(?:ma|pa|mother|father)|senior|elderly|old man|old lady|albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|fred|good news|hysterical|jester|junior|kathy|organ|princess|ralph|superstar|trinoids|whisper|wobble|zarvox|novelty)\b|爺爺|奶奶|爷爷|老年/i;
const natural = /\b(?:natural|neural|enhanced|premium|online|google|siri)\b|增強|優質|高品質/i;
const preferred = {
  captain: ['guy','andrew','ryan','brian','evan','nathan','oliver','alex','daniel','male','mark','david'],
  cabin: ['ava','jenny','aria','allison','samantha','emma','zoe','susan','zira','female','karen'],
  tower: ['aria','emma','serena','karen','tessa','moira','female','samantha','zira','allison'],
  gpws: ['evan','andrew','guy','oliver','nathan','samantha','mark','daniel'],
};
const groups = { pilot:'captain', crew:'captain', gate:'cabin', atc:'tower' };
// Small offsets preserve intelligibility on engines that already add inflection.
const profiles = {
  tower:[1.10,1.04], atc:[1.10,1.04], captain:[1,1.07], pilot:[1.06,1.07],
  crew:[1.04,1.08], cabin:[1,1.04], gate:[1.02,1.04], gpws:[1.03,1],
};
const key = role => 'st123.speaker.' + role;
const identifier = v => (v.voiceURI || v.name) + '|' + v.lang;
const choices = {};
for (const role of Object.keys(preferred)) {
  try { if (typeof window !== 'undefined') choices[role] = window.localStorage.getItem(key(role)); } catch { /* private browsing */ }
}

export function usableVoices(voices) {
  return voices.filter(v => /^en([-_]|$)/i.test(v.lang) && !characters.test(v.name));
}

export function selectVoice(available, who, override) {
  const role = groups[who] || who;
  const names = preferred[role] || preferred.captain;
  const chosen = override ?? choices[role];
  const voices = usableVoices(available);
  const manual = chosen && voices.find(v => identifier(v) === chosen);
  if (manual) return manual;
  const score = v => {
    const words = v.name.toLowerCase().split(/[^a-z]+/);
    const index = names.findIndex(n => words.includes(n));
    return (index < 0 ? 0 : 40-index) + (natural.test(v.name) ? 18 : 0)
      + (v.default ? 3 : 0) + (/^en[-_]us$/i.test(v.lang) ? 2 : 0);
  };
  return voices.sort((a,b) => score(b)-score(a) || identifier(a).localeCompare(identifier(b)))[0] || null;
}

function deviceVoices() {
  try { return window.speechSynthesis?.getVoices() || []; }
  catch { return []; }
}

export function announcement(who, text) {
  const voice = selectVoice(deviceVoices(),who);
  if (!voice || !window.SpeechSynthesisUtterance) return null;
  const line = new SpeechSynthesisUtterance(text.replace(/\bILS\b/g,'I L S').replace(/SecTools/g,'Sec Tools'));
  line.voice = voice;
  line.lang = voice.lang;
  [line.rate,line.pitch] = profiles[who] || profiles.captain;
  return line;
}

// Previews use the same profile and text as the in-flight announcements.
// Creating or opening the controls never starts audio or interrupts a flight.
export function setupVoicePanel(tr) {
  const synth = window.speechSynthesis;
  const section = document.createElement('details');
  section.id = 'voicePanel';
  const title = document.createElement('summary');
  title.textContent = tr('廣播聲音與試聽','Voices and previews');
  section.append(title);
  const rows = [
    ['captain',tr('機長與機師','Flight crew'),'Cabin crew, please be seated for takeoff.'],
    ['cabin',tr('空服與地勤','Cabin crew'),'Welcome aboard. Please find your seat.'],
    ['tower',tr('塔台與航管','Air traffic control'),'SecTools one two three, wind calm, cleared for takeoff.'],
    ['gpws',tr('高度提示','Altitude calls'),'One thousand. Five hundred.'],
  ];
  const message = document.createElement('p');
  message.setAttribute('role','status');
  const fields = [];
  let current;
  function stop() {
    if (!current) return;
    current = null;
    synth.cancel();
    for (const {btn} of fields) btn.setAttribute('aria-pressed','false');
  }
  const unavailable = tr('裝置沒有可用的英文語音，飛行時將顯示字幕。','No compatible English voice on this device. Captions stay on.');
  for (const [role,name,sample] of rows) {
    const row = document.createElement('div');
    const label = document.createElement('label');
    label.textContent = name;
    const select = document.createElement('select');
    select.id = 'voice-'+role;
    label.htmlFor = select.id;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('aria-label',tr('試聽','Preview ') + name);
    btn.setAttribute('aria-pressed','false');
    btn.textContent = tr('試聽','Play');
    fields.push({role,select,btn});
    select.onchange = () => {
      stop();
      choices[role] = select.value;
      try {
        if (select.value) localStorage.setItem(key(role),select.value);
        else localStorage.removeItem(key(role));
      } catch { /* keep the choice for the current flight */ }
      message.textContent = '';
    };
    btn.onclick = () => {
      const line = announcement(role,sample);
      if (!line) { message.textContent = unavailable; return; }
      const playing = current && btn.getAttribute('aria-pressed') === 'true';
      stop();
      if (playing) return;
      synth.cancel();
      synth.resume();
      current = line;
      btn.setAttribute('aria-pressed','true');
      message.textContent = '';
      line.onend = line.onerror = e => {
        if (line !== current) return;
        current = null;
        btn.setAttribute('aria-pressed','false');
        if (e.error) message.textContent = tr('這個聲音無法播放，請換一個試試。','This voice could not play. Try another.');
      };
      synth.speak(line);
    };
    row.append(label,select,btn);
    section.append(row);
  }
  section.append(message);
  document.getElementById('taskReport').before(section);
  function refresh() {
    if (!section.open) return;
    const voices = usableVoices(deviceVoices());
    for (const {role,select,btn} of fields) {
      const best = selectVoice(voices,role,'');
      const auto = tr('自動','Auto') + (best ? ' · '+best.name : '');
      select.replaceChildren(new Option(auto,''));
      for (const v of voices) select.add(new Option(v.name+' · '+v.lang,identifier(v)));
      if (voices.some(v => identifier(v) === choices[role])) select.value = choices[role];
      btn.disabled = select.disabled = !best;
    }
    message.textContent = voices.length ? '' : unavailable;
  }
  synth?.addEventListener?.('voiceschanged',refresh);
  section.ontoggle = () => section.open ? refresh() : stop();
  return { stop, section };
}
