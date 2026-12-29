import assert from 'node:assert/strict';
import test from 'node:test';
import { CHAPTERS, GUIDES, itinerary, lightAt, rank } from '../js/journeys.js';

test('六條主線各有三站，支線只插入一站，十八個景點都有導覽', () => {
  const names = new Set();
  for (const [code, chapter] of Object.entries(CHAPTERS)) {
    const main = itinerary(code, false);
    const branch = itinerary(code, true);
    assert.equal(main.length, 3);
    assert.equal(branch.length, 4);
    for (const stop of branch) {
      assert.ok(GUIDES[stop.name]);
      names.add(stop.name);
    }
    assert.equal(branch.splice(chapter.at, 1)[0].name, chapter.stop.name);
    assert.deepEqual(branch, main);
    assert.deepEqual(itinerary(code, false), main);
  }
  assert.equal(names.size, 18);
});

test('支線依行程切換光線，降落時沿用最後一站的時段', () => {
  const times = {
    HND: ['day','day','sunset','night'],
    FUK: ['day','day','day','sunset'],
    CTS: ['day','day','sunset','night'],
    NRT: ['day', 'day', 'sunset', 'night'],
    KIX: ['day', 'day', 'sunset', 'night'],
    OKA: ['dawn', 'dawn', 'day', 'sunset'],
  };
  for (const [dest, expected] of Object.entries(times)) {
    const sim = { ap: { dest }, plan: { branch: true } };
    assert.deepEqual(itinerary(dest, true).map(stop => lightAt(sim, stop.name)), expected);
    assert.equal(lightAt(sim, 'land'), expected.at(-1));
  }
});

test('升級門檻與最高等級', () => {
  for (const [i, km] of [650, 1700, 3500, 6500, 12000].entries()) {
    assert.equal(rank(km-1).next, km);
    assert.equal(rank(km).level, i+2);
  }
  assert.equal(rank(25000).next, undefined);
});

test('免費標準塗裝可切回經典藍，不改變收藏數量或扭蛋池', async () => {
  let saved = null;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => saved, setItem: (_, value) => { saved = value; },
  } });
  const { progress, LIVERIES } = await import('../js/progress.js?new-pilot');
  assert.equal(progress.livery().id, 'company');
  assert.equal(LIVERIES.length, 8);
  assert.ok(!LIVERIES.some(livery => livery.id === 'company'));
  progress.select('classic');
  const { progress: restored } = await import('../js/progress.js?classic');
  assert.equal(restored.livery().id, 'classic');
  restored.select('company');
  assert.equal(restored.livery().id, 'company');
  assert.deepEqual(restored.data.owned, ['classic']);
  assert.equal(restored.data.coins, 300);
});

test('舊版每個城市只補登一次，重新載入不重複給里程或任務', async () => {
  let saved = JSON.stringify({ coins: 912, best: 6492, routes: ['OKA', 'OKA', 'unknown'] });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => saved, setItem: (_, value) => { saved = value; },
  } });
  const { progress } = await import('../js/progress.js?upgrade');
  assert.equal(progress.data.passport.km, 650);
  assert.equal(progress.data.passport.stamps.OKA.count, 1);
  assert.deepEqual(progress.arrive('KIX', false, ['low']).unlocked, [CHAPTERS.KIX, CHAPTERS.HND]);
  assert.deepEqual(progress.arrive('KIX', true, ['low', 'explore']).unlocked, [CHAPTERS.FUK, CHAPTERS.NRT]);
  const { progress: restored } = await import('../js/progress.js?reload');
  assert.deepEqual(restored.data, progress.data);
  const { coins, best, passport } = restored.data;
  assert.equal(coins, 912);
  assert.equal(best, 6492);
  assert.equal(passport.km, 4090);
  assert.equal(passport.stamps.KIX.count, 2);
  assert.deepEqual(passport.branches, ['KIX']);
  assert.deepEqual(passport.missions.KIX, ['low', 'explore']);
});
