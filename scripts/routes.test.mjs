import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { readPlan, flightLink } from '../js/flight-link.js';
import { DESTS } from '../js/geo.js';
import { CHAPTERS, itinerary } from '../js/journeys.js';

const site = 'https://airplane.sectools.tw';
const local = path => new URL('..' + path, import.meta.url);
const page = path => readFileSync(local(path + 'index.html'), 'utf8');
const routes = { tokyo:'NRT', osaka:'KIX', okinawa:'OKA' };

test('分享行程只帶入公開設定，不轉傳其他參數與存檔', () => {
  const choices = { dest:'KIX', plane:'wide', mode:'cinema', tod:'night', weather:'rain', intro:'runway', branch:'0' };
  const link = new URL(flightLink(site + '/en/?event=winter&old=1#saved', {
    ...choices, secret:['paper'], passport:{ km:4700 }, flights:120,
  }));
  assert.equal(link.pathname, '/en/');
  assert.equal(link.hash, '');
  assert.deepEqual(Object.fromEntries(link.searchParams), choices);
  assert.deepEqual(readPlan(link.searchParams, false), choices);
});

test('無效選項與隱藏機型不會繞過遊戲限制', () => {
  const read = (query, unlocked = false) => readPlan(new URLSearchParams(query), unlocked);
  assert.deepEqual(read('dest=constructor&plane=paper&km=9999&branch=1&mode=hack'), { plane:'narrow' });
  assert.deepEqual(read('plane=paper&mode=pro&dest=NRT&branch=1', true), { plane:'paper', mode:'pro', dest:'NRT' });
  assert.deepEqual(read('dest=OKA&branch=1&weather=invalid'), { dest:'OKA', branch:'1' });
});

test('中英文攻略與遊戲景點順序、支線位置、里程及起飛參數一致', () => {
  assert.deepEqual(Object.values(routes).sort(), Object.keys(DESTS).sort());
  for (const [slug, code] of Object.entries(routes)) {
    const stops = itinerary(code, true);
    for (const lang of ['/', '/en/']) {
      const path = lang + 'route/' + slug + '/';
      const html = page(path);
      assert.ok(page(lang).includes('href="' + path + '"'), path);
      assert.ok(page(lang + 'route/').includes('href="' + path + '"'), path);
      const list = html.match(/<ol class="stops">([\s\S]*?)<\/ol>/)[1];
      const names = Array.from(list.matchAll(/<h3>([^<]+)<\/h3>/g), m => m[1]);
      assert.equal(names.length, stops.length);
      if (lang === '/') assert.deepEqual(names, stops.map(s => s.name));
      const classes = Array.from(list.matchAll(/<li class="([^"]+)">/g), m => m[1]);
      assert.equal(classes.indexOf('extra'), CHAPTERS[code].at);
      assert.ok(html.includes(DESTS[code].km.toLocaleString('en-US') + ' km'));
      assert.ok(html.match(/<p class="detour">(.+?)<\/p>/)[1].includes(CHAPTERS[code].km.toLocaleString('en-US') + ' km'));
      const href = html.match(/<a class="routeButton" href="([^"]+)"/)[1];
      const link = new URL(href.replaceAll('&amp;', '&'), site);
      assert.equal(link.pathname, lang);
      assert.deepEqual(readPlan(link.searchParams), { dest:code, tod:'story', weather:'clear', mode:'auto' });
    }
  }
});

test('首頁、航線總覽及各篇攻略均可找到對應的語言版本', () => {
  for (const slug of ['', 'route/', ...Object.keys(routes).map(key => 'route/' + key + '/')]) {
    for (const lang of ['/', '/en/']) {
      const html = page(lang + slug);
      for (const [locale, prefix] of [['zh-Hant','/'], ['en','/en/'], ['x-default','/']]) {
        assert.ok(html.includes('hreflang="' + locale + '" href="' + site + prefix + slug + '"'), lang + slug);
      }
      assert.match(html, /虛構航班|fictional flight/i);
    }
  }
});

test('網站地圖的網址、分享圖片、站內連結與結構化資料可解析', () => {
  const xml = readFileSync(local('/sitemap.xml'), 'utf8');
  const pages = new Set();
  for (const [, entry] of xml.matchAll(/<url>([\s\S]+?)<\/url>/g)) {
    const url = entry.match(/<loc>([^<]+)<\/loc>/)[1];
    const { origin, pathname } = new URL(url);
    assert.equal(origin, site);
    assert.ok(!pages.has(url), url);
    pages.add(url);
    const html = page(pathname);
    assert.ok(html.includes('rel="canonical" href="' + url + '"'), url);
    assert.match(html, /<title>[^<]+<\/title>/);
    assert.match(html, /<meta name="description" content="[^"]+"/);
    const image = html.match(/<meta property="og:image" content="([^"]+)"/)[1];
    assert.ok(entry.includes('<image:loc>' + image + '</image:loc>'), url);
    assert.ok(existsSync(local(new URL(image).pathname)), image);
    const data = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/g)];
    assert.ok(data.length, url);
    for (const [, json] of data) assert.ok(JSON.parse(json)['@context'], url);
    const base = new URL(html.match(/<base href="([^"]+)"/)?.[1] || url, url);
    for (const [, target] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const link = new URL(target, base);
      if (link.origin !== site) continue;
      const path = link.pathname;
      assert.ok(existsSync(local(path.endsWith('/') ? path + 'index.html' : path)), url + ' → ' + path);
    }
  }
  for (const lang of ['/', '/en/']) {
    for (const slug of ['', 'route/', ...Object.keys(routes).map(key => 'route/' + key + '/')]) {
      assert.ok(pages.has(site + lang + slug), lang + slug);
    }
  }
});
