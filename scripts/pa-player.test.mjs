import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as flush } from 'node:timers/promises';
import { PAPlayer } from '../js/pa-player.js';

const response = url => ({ ok:true, arrayBuffer:async () => url });
const buffer = url => ({ url, duration:4, length:192000, numberOfChannels:1 });

function setup(t) {
  const requests = [], sources = [], events = [];
  t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    requests.push({ url, signal });
    if (url === 'offline') throw Error('offline');
    if (url === 'missing') return { ok:false };
    return response(url);
  });
  const ctx = {
    currentTime:10,
    destination:{},
    async decodeAudioData(url) {
      if (url === 'invalid') throw Error('bad audio');
      return buffer(url);
    },
    createBufferSource() {
      const source = {
        connect(target) { this.target = target; },
        disconnect() { this.target = null; },
        start(time, offset) { this.offset = offset; },
        stop() { this.stopped = true; this.onended?.(); },
      };
      sources.push(source);
      return source;
    },
  };
  const player = new PAPlayer(() => ctx);
  t.after(() => player.cancel());
  const play = (url, group, target = player) => target.play({
    url, group,
    onStart:duration => events.push([url, duration]),
    onDone:reason => events.push([url, reason]),
  });
  return { player, ctx, requests, sources, events, play };
}

test('normal and briefing clips play in order, while busy crew calls use immediate captions', async t => {
  const { player, ctx, requests, sources, events, play } = setup(t);
  play('tower');
  play('brief', 'briefing');
  play('speed', 'crew');
  assert.equal(player.speaking, false);
  assert.deepEqual(events, [['speed', 0], ['speed', 'unavailable']]);
  await flush();
  assert.equal(player.speaking, true);
  assert.equal(sources[0].target, ctx.destination);
  assert.equal(sources.length, 1);
  sources[0].onended();
  await flush();
  assert.equal(sources[0].target, null);
  sources[1].onended();
  assert.equal(player.speaking, false);
  assert.deepEqual(requests.map(r => r.url), ['tower', 'brief']);
  assert.deepEqual(events.slice(2), [['tower', 4], ['tower', 'ended'], ['brief', 4], ['brief', 'ended']]);
});

test('GPWS and preview cancel current and queued lines without stale end events', async t => {
  const { play, sources, events } = setup(t);
  play('a');
  play('b');
  await flush();
  const late = sources[0].onended;
  play('height', 'gpws');
  await flush();
  assert.equal(sources[0].stopped, true);
  late();
  play('sample', 'preview');
  await flush();
  sources.at(-1).onended();
  assert.deepEqual(events, [
    ['a', 4], ['a', 'cancelled'], ['b', 'cancelled'],
    ['height', 4], ['height', 'cancelled'], ['sample', 4], ['sample', 'ended'],
  ]);
});

test('cancel aborts both active and preloaded downloads, ignoring late responses', async t => {
  const { player, play, requests, sources, events } = setup(t);
  const replies = [];
  globalThis.fetch.mock.mockImplementation((url, { signal }) => {
    requests.push({ url, signal });
    return new Promise(resolve => replies.push(() => resolve(response(url))));
  });
  play('active');
  const preload = player.preload(['background']);
  player.cancel();
  assert.deepEqual(requests.map(r => [r.url, r.signal.aborted]), [['active', true], ['background', true]]);
  for (const reply of replies) reply();
  await preload;
  await flush();
  assert.equal(sources.length, 0);
  assert.deepEqual(events, [['active', 'cancelled']]);
});

test('GPWS interrupts a stalled download and uses the in-flight preload for its own clip', async t => {
  const { player, play, requests, sources, events } = setup(t);
  globalThis.fetch.mock.mockImplementationOnce((url, { signal }) => {
    requests.push({ url, signal });
    return new Promise(() => {});
  });
  play('tower');
  const preload = player.preload(['500', '100']);
  play('500', 'gpws');
  await preload;
  await flush();
  play('100', 'gpws');
  await flush();
  assert.deepEqual(requests.map(r => [r.url, r.signal.aborted]), [['tower', true], ['500', false], ['100', false]]);
  assert.deepEqual(sources.map(s => s.buffer.url), ['500', '100']);
  assert.deepEqual(events, [['tower', 'cancelled'], ['500', 4], ['500', 'cancelled'], ['100', 4]]);
});

test('a late decoder cannot replace a retried clip', async t => {
  const { player, play, sources, events, requests, ctx } = setup(t);
  let finish;
  const slow = new Promise(resolve => { finish = resolve; });
  t.mock.method(ctx, 'decodeAudioData', () => slow, { times:1 });
  play('delayed');
  play('queued');
  await flush();
  player.cancel();
  assert.equal(requests[0].signal.aborted, true);
  play('delayed');
  await flush();
  finish(buffer('obsolete'));
  await flush();
  assert.equal(sources.length, 1);
  assert.equal(sources[0].buffer.url, 'delayed');
  player.cancel();
  player.cancel();
  assert.deepEqual(events, [
    ['delayed', 'cancelled'], ['queued', 'cancelled'], ['delayed', 4], ['delayed', 'cancelled'],
  ]);
});

test('pause during loading or playback preserves the audio offset and never repeats captions', async t => {
  const { player, ctx, sources, events, play } = setup(t);
  play('brief', 'briefing');
  player.pause();
  await flush();
  assert.deepEqual(events, []);
  player.resume();
  const late = sources[0].onended;
  ctx.currentTime += 1.25;
  player.pause();
  player.pause();
  assert.equal(player.speaking, false);
  assert.equal(sources[0].stopped, true);
  ctx.currentTime += 50;
  player.resume();
  player.resume();
  late();
  assert.equal(sources[1].offset, 1.25);
  ctx.currentTime += 0.25;
  player.pause();
  player.resume();
  assert.equal(sources[2].offset, 1.5);
  sources[2].onended();
  assert.deepEqual(events, [['brief', 4], ['brief', 'ended']]);
});

test('a preview on its own context leaves a paused briefing and its queue intact', async t => {
  const { player, ctx, play, events, sources } = setup(t);
  const previewCtx = { ...ctx, destination:{} };
  const preview = new PAPlayer(() => previewCtx);
  play('brief', 'briefing');
  play('tower');
  await flush();
  ctx.currentTime += 2;
  player.pause();
  play('sample', 'preview', preview);
  await flush();
  assert.equal(sources[1].target, previewCtx.destination);
  assert.equal(player.speaking, false);
  preview.cancel();
  player.resume();
  assert.equal(sources[2].target, ctx.destination);
  assert.equal(sources[2].offset, 2);
  sources[2].onended();
  await flush();
  sources[3].onended();
  assert.deepEqual(events, [
    ['brief', 4], ['sample', 4], ['sample', 'cancelled'],
    ['brief', 'ended'], ['tower', 4], ['tower', 'ended'],
  ]);
});

test('caption-only, unavailable context, download, decode and start errors release the queue', async t => {
  const { ctx, play, sources, events } = setup(t);
  const failures = [null, 'no-context', 'missing', 'offline', 'invalid', 'broken-source'];
  t.mock.method(ctx, 'createBufferSource', () => { throw Error('closed'); }, { times:1 });
  play(null);
  play('no-context', 'normal', new PAPlayer(() => null));
  for (const url of failures.slice(2)) play(url);
  play('valid');
  await flush();
  sources[0].onended();
  assert.deepEqual(events, [
    ...failures.flatMap(url => [[url, 0], [url, 'unavailable']]),
    ['valid', 4], ['valid', 'ended'],
  ]);
});

test('timeouts cover stalled fetch, decode and missing onended', async t => {
  t.mock.timers.enable({ apis:['setTimeout'] });
  const { ctx, play, requests, events, player } = setup(t);
  const never = () => new Promise(() => {});
  globalThis.fetch.mock.mockImplementationOnce((url, { signal }) => {
    requests.push({ url, signal });
    return never();
  });
  t.mock.method(ctx, 'decodeAudioData', never, { times:1 });
  play('network');
  play('decoder');
  play('interrupted');
  for (let i = 0; i < 3; i++) {
    await flush();
    t.mock.timers.tick(10000);
  }
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(player.speaking, false);
  assert.deepEqual(events, [
    ['network', 0], ['network', 'unavailable'], ['decoder', 0], ['decoder', 'unavailable'],
    ['interrupted', 4], ['interrupted', 'unavailable'],
  ]);
});

test('preload is bounded, shares pending work and reuses decoded buffers on the same context', async t => {
  const { player, play, ctx, requests, sources } = setup(t);
  const pending = player.preload([null, 'a', 'a', 'b', 'c', 'd', 'e', 'f', 'g']);
  play('a');
  await pending;
  await flush();
  sources[0].onended();
  const preview = new PAPlayer(() => ctx);
  play('b', 'preview', preview);
  await flush();
  sources[1].onended();
  assert.deepEqual(requests.map(r => r.url), ['a', 'b', 'c', 'd', 'e', 'f']);
});

test('decoded PCM cache evicts least recently used clips under memory pressure', async t => {
  const { player, ctx, requests } = setup(t);
  ctx.decodeAudioData = async url => ({ ...buffer(url), length:3 * 1024 * 1024 });
  for (const url of ['a', 'b', 'a', 'c', 'a', 'b']) await player.preload([url]);
  assert.deepEqual(requests.map(r => r.url), ['a', 'b', 'c', 'b']);
});

test('muting keeps the current caption, avoids new downloads and resumes on the next line', async t => {
  const { player, ctx, play, requests, sources, events } = setup(t);
  play('greeting');
  player.play({ url:'flight', captionSeconds:5, onStart:duration=>events.push(['flight',duration]) });
  play('destination');
  await flush();
  ctx.currentTime += 1.5;
  player.setMuted(true);
  assert.ok(sources[0].stopped);
  assert.equal(player.speaking, false);
  player.tick(2);
  assert.deepEqual(events, [['greeting',4]]);
  player.tick(0.5);
  assert.deepEqual(events, [['greeting',4],['greeting','unavailable'],['flight',0]]);
  player.setMuted(false);
  player.tick(5);
  await flush();
  assert.deepEqual(requests.map(r=>r.url),['greeting','destination']);
  assert.equal(player.speaking, true);
});

test('missing recordings use sequential caption timing through pause and skip', async t => {
  const { player, play, events } = setup(t);
  player.play({url:'missing',captionSeconds:4,
    onStart:d=>events.push(['missing',d]),onDone:reason=>events.push(['missing',reason])});
  play('valid');
  await flush();
  player.tick(3);
  player.pause();
  player.tick(10);
  player.resume();
  assert.deepEqual(events,[['missing',0]]);
  player.tick(1);
  await flush();
  assert.deepEqual(events,[['missing',0],['missing','unavailable'],['valid',4]]);
  player.cancel();
  player.play({url:null,captionSeconds:4,onDone:reason=>events.push(['text',reason])});
  player.cancel();
  player.tick(6);
  assert.deepEqual(events.slice(-2),[['valid','cancelled'],['text','cancelled']]);
});
