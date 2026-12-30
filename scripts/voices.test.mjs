import test from 'node:test';
import assert from 'node:assert/strict';
import { usableVoices, selectVoice, announcement } from '../js/voices.js';

const voice = (name,lang='en-US') => ({ name,lang,voiceURI:name });
const mac = [voice('Albert'),voice('Bahh'),voice('Bad News'),voice('Grandma (英文（英國）)','en-GB'),
  voice('Grandpa'),voice('Samantha'),voice('Daniel','en-GB'),voice('Karen','en-AU')];

test('macOS character voices stay out of announcements and previews', () => {
  assert.deepEqual(usableVoices(mac).map(v=>v.name),['Samantha','Daniel','Karen']);
  for (const [role,expected] of Object.entries({captain:'Daniel',pilot:'Daniel',crew:'Daniel',gate:'Samantha',cabin:'Samantha',atc:'Karen',tower:'Karen',gpws:'Samantha'})) {
    assert.equal(selectVoice(mac,role).name,expected);
    assert.equal(selectVoice([...mac].reverse(),role).name,expected);
  }
});

test('rank natural voices higher, and never match male inside female', () => {
  const names = ['Google UK English Female','Google UK English Male','Microsoft Mark','Microsoft Aria Online (Natural)'].map(n=>voice(n));
  assert.equal(selectVoice(names,'pilot').name,'Google UK English Male');
  assert.equal(selectVoice(names,'tower').name,'Microsoft Aria Online (Natural)');
});

test('manual preference follows the assigned role and recovers if uninstalled', () => {
  assert.equal(selectVoice(mac,'atc','Daniel|en-GB').name,'Daniel');
  assert.equal(selectVoice(mac,'atc','Missing|en-AU').name,'Karen');
  assert.equal(selectVoice(mac,'atc','Grandpa|en-US').name,'Karen');
});

test('an unknown English engine works, unavailable or unsafe voices mean captions', () => {
  const english = voice('local-1','en_US');
  const blocked = [voice('Samantha','zh-TW'),voice('Zarvox'),voice('Grandpa')];
  assert.equal(selectVoice([english,...blocked],'tower'),english);
  assert.equal(selectVoice(blocked,'tower'),null);
  assert.equal(selectVoice([],'pilot'),null);
});

test('broadcast uses the selected accent, normal pitch and spoken abbreviations', () => {
  globalThis.window = globalThis;
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text=text; } };
  globalThis.speechSynthesis = {getVoices:()=>mac};
  try {
    const u = announcement('tower','SecTools, cleared ILS approach.');
    assert.equal(u.text,'Sec Tools, cleared I L S approach.');
    assert.equal(u.lang,'en-AU');
    for (const role of ['captain','tower','crew','pilot','atc','gate','gpws','cabin']) {
      const line = announcement(role,'Test');
      assert.ok(line.pitch >= 1 && line.pitch <= 1.1);
    }
    globalThis.speechSynthesis.getVoices = ()=>{ throw Error('unavailable'); };
    assert.equal(announcement('crew','Test'),null);
  } finally {
    delete globalThis.speechSynthesis;
    delete globalThis.SpeechSynthesisUtterance;
    delete globalThis.window;
  }
});
