import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { readPlan, flightLink } from '../js/flight-link.js';
import { AIRPORTS, DESTS, ORIGINS, flightRoute, toWorld } from '../js/geo.js';
import { CHAPTERS, itinerary } from '../js/journeys.js';

const site = 'https://airplane.sectools.tw';
const local = path => new URL('..' + path, import.meta.url);
const page = path => readFileSync(local(path + 'index.html'), 'utf8');
const routes = { tokyo:'NRT', osaka:'KIX', okinawa:'OKA', haneda:'HND', fukuoka:'FUK', sapporo:'CTS' };

test('分享行程只帶入公開設定，不轉傳其他參數與存檔', () => {
  const choices = { origin:'TSA', dest:'KIX', plane:'wide', mode:'cinema', tod:'night', weather:'rain', intro:'runway', branch:'0' };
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
      const departures = [...html.matchAll(/<a class="routeButton" href="([^"]+)"/g)]
        .map(([,href]) => new URL(href.replaceAll('&amp;', '&'), site));
      assert.equal(departures.length,2);
      for (const origin of Object.keys(ORIGINS)) {
        const link = departures.find(url => url.searchParams.get('origin') === origin);
        assert.equal(link.pathname, lang);
        assert.deepEqual(readPlan(link.searchParams), { origin, dest:code, tod:'story', weather:'clear', mode:'auto' });
      }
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
    for (const slug of ['', 'route/', 'about/', 'thanks/', ...Object.keys(routes).map(key => 'route/' + key + '/')]) {
      assert.ok(pages.has(site + lang + slug), lang + slug);
    }
  }
});

test('兩座出發機場與六個日本目的地，航路首尾對應各自的跑道', () => {
  assert.deepEqual(Object.keys(ORIGINS).sort(), ['TPE','TSA']);
  assert.deepEqual(readPlan(new URLSearchParams('origin=KHH&dest=HKG')), {});
  for (const origin of Object.keys(ORIGINS)) for (const dest of Object.keys(DESTS)) {
    const legs = flightRoute(dest,origin);
    assert.equal(legs[0].name,origin);
    assert.equal(legs.at(-1).name,dest);
    const start = AIRPORTS[origin].runways.find(r => r.id.startsWith(ORIGINS[origin].rwyId));
    const end = AIRPORTS[dest].runways.find(r => r.ils === DESTS[dest].rwyId);
    for (const [stop, runway] of [[legs[0],start],[legs.at(-1),end]]) {
      assert.equal(stop.lon, runway.lon);
      assert.equal(stop.lat, runway.lat);
    }
    const points = legs.map(p => toWorld(p.lon,p.lat));
    for (let i=1;i<points.length;i++) {
      assert.ok(Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z) > 6000);
    }
    if (['HND','FUK','CTS'].includes(dest)) {
      const a=points.at(-2), b=points.at(-1);
      const heading=Math.atan2(b.x-a.x,a.z-b.z)*180/Math.PI;
      assert.ok(Math.abs(((heading-end.heading+540)%360)-180)<.01);
    }
  }
});

test('每座模擬機場都有地形，圖磚索引與資料長度一致', () => {
  const tiles=JSON.parse(readFileSync(local('/tiles/index.json')));
  assert.equal(tiles.dem9.length * 33 * 33 * 2,readFileSync(local('/tiles/dem9.bin')).length);
  assert.deepEqual(tiles.levels['9'],tiles.dem9);
  for(const key of tiles.levels['11']) {
    assert.ok(existsSync(local('/tiles/dem/11/'+key.replace(',','_')+'.bin')),key);
  }
  for(const [code,airport] of Object.entries(AIRPORTS)) {
    const {lon,lat}=airport.runways[0];
    const x=Math.floor((lon+180)/360*512);
    const y=Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*256);
    assert.ok(tiles.dem9.includes([x,y].join(',')),code);
    assert.ok(tiles.img8.includes([x>>1,y>>1].join(',')),code);
  }
});

test('中英文機上讀物的切換、影片、對照圖與航班連結一致', () => {
  for (const prefix of ['/', '/en/']) {
    const other = prefix === '/' ? '/en/' : '/';
    const home = page(prefix);
    const about = page(prefix+'about/');
    const letter = page(prefix+'thanks/');
    for (const [slug, html] of [['about/',about], ['thanks/',letter]]) {
      assert.ok(home.includes('href="'+prefix+slug+'"'));
      assert.ok(html.includes('href="'+other+slug+'"'));
      assert.match(html,/虛構航空公司|flights are fictional/);
    }
    assert.equal((about.match(/class="compare"/g)||[]).length,3);
    assert.ok(about.includes('src="/assets/logbook/flight.mp4"'));
    for (const [, name] of about.matchAll(/src="\/assets\/logbook\/(\w+)-before.webp"/g)) {
      assert.ok(about.includes('src="/assets/logbook/'+name+'.webp"'));
    }
    const plans = [...(about+letter).matchAll(/href="([^"]+\?origin=[^"]+)"/g)].map(([,href]) => {
      const url = new URL(href.replaceAll('&amp;','&'), site);
      assert.equal(url.pathname,prefix);
      return readPlan(url.searchParams);
    });
    assert.deepEqual(plans.map(p=>[p.origin,p.dest,p.mode]), [
      ['TSA','NRT','casual'], ['TSA','KIX','auto'], ['TSA','HND','pro'],
      ['TPE','OKA','cinema'], ['TSA','KIX','cinema'],
    ]);
  }
});
