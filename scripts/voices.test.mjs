import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { flightVoices, BRIEFING, CALLOUTS } from '../js/voices.js';
import { ORIGINS, DESTS } from '../js/geo.js';

const game = new URL('../js/', import.meta.url);
const assets = new URL('../assets/voices/', import.meta.url);
const script = readFileSync(new URL('casual.js', game),'utf8');

test('all routes have complete, local English recordings and Chinese captions', () => {
  const files = new Set();
  const cues = [
    ...BRIEFING, ...CALLOUTS.map(n => 'ra'+n),
    ...Array.from(script.matchAll(/this\.say\('([\w]+)'(?!\s*\+)/g), match => match[1])
  ];
  for (const [origin, from] of Object.entries(ORIGINS)) {
    for (const [dest, to] of Object.entries(DESTS)) {
      const clips = flightVoices(origin,dest);
      assert.deepEqual(new Set(Object.keys(clips)), new Set(cues));
      for (const {who,text,zh,url} of Object.values(clips)) {
        assert.ok(who);
        assert.match(text, /[A-Za-z]/);
        assert.match(zh, /\p{Script=Han}/u);
        assert.doesNotMatch(text+zh, /undefined|null|[{}]/);
        assert.match(url, /^assets\/voices\/[\w-]+\.mp3$/);
        files.add(url.split('/').pop());
      }
      assert.equal(clips.time.url, 'assets/voices/welcome-'+dest+'.mp3');
      assert.ok(clips.time.text.includes(to.time));
      assert.ok(clips.time.zh.includes(to.timeZh));
      assert.ok(clips.time.zh.includes(to.zh));
      assert.ok(clips.clr.text.includes(from.tower));
      assert.ok(clips.app.text.includes(to.approach));
      for (const id of ['taxi','taxirb','clr','clrrb']) {
        assert.ok(clips[id].text.includes(from.rwy));
        assert.ok(clips[id].zh.includes(from.rwyId));
        assert.equal(clips[id].url, 'assets/voices/'+id+'-'+origin+'.mp3');
      }
      for (const id of ['app','apprb','land','landrb']) {
        assert.ok(clips[id].text.includes(to.rwy));
        assert.ok(clips[id].zh.includes(to.rwyId));
        assert.equal(clips[id].url, 'assets/voices/'+id+'-'+(id==='app'?dest:to.rwyId)+'.mp3');
      }
    }
  }
  assert.deepEqual([...files].sort(),readdirSync(assets).filter(file=>file.endsWith('.mp3')).sort());
  for (const file of files) {
    const data = readFileSync(new URL(file,assets));
    assert.ok(data.length > 2000 && (data.toString('ascii',0,3) === 'ID3' || data[0] === 255),file);
  }
});

test('no runtime script calls the device speech synthesizer', () => {
  for (const file of readdirSync(game).filter(f => f.endsWith('.js'))) {
    assert.doesNotMatch(readFileSync(new URL(file,game),'utf8'), /speechSynthesis/i, file);
  }
});
