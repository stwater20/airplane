"""機隊圖鑑：中文 /fleet/、英文 /en/fleet/，各有索引頁與 14 個機型頁，加上共用插圖。由 build_pages.py 呼叫。"""
import html as H
import json
import math
import os
import re

import fleet_en as EN
from fleet_data import CHECKED, CITIES, CONCOURSES, FAR, FLEET, MID, NEAR, TPE
from fleet_draw import PAD, U, Side, bridge, ground_crew, horizon, marshaller, plan, side_line
from fleet_geo import GEO
from fleet_photos import LICENSES, PHOTOS

CSS_V = 3
MONTHS = 'January February March April May June July August September October November December'.split()


def english(text):
    """架數表格的短字串：'158 至 161 席'、'2026 年 12 月'。"""
    text = re.sub(r'(\d{4}) 年 (\d+) 月', lambda m: f'{MONTHS[int(m[2]) - 1]} {m[1]}', text)
    return text.replace(' 至 ', ' to ').replace('席', 'seats')


def localized(en):
    """尺寸與數字共用，文字依語言替換。a['t'](中文, 英文) 取對應語言。"""
    fleet = []
    for src in FLEET:
        a = {**src, **{k: v for k, v in GEO[src['geo']].items() if k != 'geo'}, 'shape': GEO[src['geo']], 'en': en, 'home': '/en/' if en else '/'}
        a['t'] = lambda zh, eng, en=en: eng if en else zh
        if en:
            e = EN.AIRCRAFT[src['geo']]
            assert len(e['spots']) == len(src['spots']) and len(e['story']) == len(src['story']), src['geo']
            a.update({k: v for k, v in e.items() if k not in ('spots', 'confuse')}, confuse=(src['confuse'][0], e['confuse']))
            a['maker'] = e.get('maker', src['maker_en'])
            a['spots'] = [(*q[:3], *w) for q, w in zip(src['spots'], e['spots'])]
            a['taiwan'] = [(EN.AIRLINES[n], c, english(s), english(d)) for n, c, s, d in src['taiwan']]
        a['full'] = a['name'] if a['geo'] in ('concorde', 'atr72') else f'{a["maker"]} {a["name"]}'
        a['the'] = a['name'] if a['geo'] == 'concorde' else f'the {a["name"]}'
        a['url'] = f'{a["home"]}fleet/{a["slug"]}/'
        a['img'] = f'/assets/fleet/{a["slug"]}.svg'
        fleet.append(a)
    return fleet


FLEETS = {False: localized(False), True: localized(True)}


def find(geo, en): return next(a for a in FLEETS[en] if a['geo'] == geo)
def cap(text): return text[0].upper() + text[1:]
def km(v): return f'{round(v / 10) * 10:,}' if v >= 1000 else f'{round(v):,}'
def m1(v): return f'{v:.1f}'
def meters(a, v): return a['t'](f'{m1(v)} 公尺', f'{m1(v)} m')
def feet(v): return f'{round(v * 3.28084):,} ft'


def great_circle(p, q):
    a, b, c, d = map(math.radians, (*p, *q))
    dist = 6371 * math.acos(min(1, math.sin(a) * math.sin(c) + math.cos(a) * math.cos(c) * math.cos(d - b)))
    brg = math.atan2(math.sin(d - b) * math.cos(c), math.cos(a) * math.sin(c) - math.sin(a) * math.cos(c) * math.cos(d - b))
    return dist, brg


# ───── 元件 ─────
def crop(a, x, z, span, ratio=1.32):
    """把側視圖某一塊放大成客艙窗，回傳 background 的行內樣式。"""
    L, top = a['length'], a['height'] + PAD
    iw = (L + 2 * PAD) / span
    ih = iw * (top + 1) / (L + 2 * PAD)
    left, up = (L + PAD - x) / (L + 2 * PAD) * iw - .5, (top - z) / (top + 1) * ih - ratio / 2
    px = left / (iw - 1) * 100
    py = up / (ih - ratio) * 100 if abs(ih - ratio) > 1e-6 else 50
    ground = (z / span + ratio / 2) / ratio * 100         # 地面線在窗裡的高度
    return (f"background-image:url({a['img']}),linear-gradient(#c5e2d6,#e4eedd {ground:.1f}%,#a9c4b7 {ground:.1f}%,#c3d3c5);"
            f"background-size:{iw * 100:.1f}% auto,100% 100%;background-position:{px:.2f}% {py:.2f}%,0 0")


def apron(a, stand=True):
    g = a['shape']['geo']
    door = g['doors'][0]
    jetty = '' if a['gate'][0] == 'D' else f'<img class="jetty" src="/assets/fleet/bridge.svg" alt="" style="--door:{door[0]};--sill:{door[1] - .55:.2f}">'
    return (f'<div class="apron" aria-hidden="true"><i class="air"></i><i class="cloud"></i><img class="departure" src="/assets/fleet/airbus-a320neo-air.svg" alt=""><i class="far"></i><i class="tarmac">'
            f'{"<b>" + a["gate"] + "</b>" if stand else ""}</i></div>{jetty}')


def life(a):
    """停機坪上會動的東西：防撞燈、行李拖車、引導員。純裝飾。"""
    return (f'<i class="beacon" style="--bz:{beacon(a)}" aria-hidden="true"></i>'
            '<img class="crew" src="/assets/fleet/ground.svg" alt=""><img class="wands" src="/assets/fleet/marshaller.svg" alt="">')


def beacon(a):
    g = a['shape']['geo']
    return round(g['c'] + g['d'] / 2 + .1, 2)


def jet(a, cls='jet', loading='eager', alt=None):
    alt = alt if alt is not None else a['t'](f'{a["full"]} 側面插圖，機長 {m1(a["length"])} 公尺，資安航空虛構塗裝', f'Side view illustration of {a["the"]}, {m1(a["length"])} m long, in a fictional SecTools Airlines livery')
    return f'<img class="{cls}" src="{a["img"]}" width="{round((a["length"] + 4) * U)}" height="{round((a["height"] + 3) * U)}" alt="{H.escape(alt)}" loading="{loading}">'


def size(a): return f'--L:{a["length"]};--H:{a["height"]}'


def city(a, code): return (EN.CITIES[code] if a['en'] else CITIES[code][0], *CITIES[code][1:])


def radar(a):
    """以桃園為中心的雷達圖：方位與距離都是真的（等距方位投影），圓圈是航程。"""
    scale, step = (2600, 500) if a['cities'] is NEAR else (9000, 2000) if a['cities'] is MID else (19400, 5000)
    R, C = 278, 300
    k = R / scale
    label = a['t'](f'以桃園為中心，{a["full"]} 約 {km(a["range_km"])} 公里航程可到達的城市', f'Cities within the {km(a["range_km"])} km range of {a["the"]}, centered on Taipei Taoyuan')
    o = [f'<svg class="radar" viewBox="0 0 600 600" role="img" aria-label="{label}">',
         f'<circle cx="{C}" cy="{C}" r="{R}" class="scope"/>']
    for deg in range(0, 360, 30):
        t = math.radians(deg)
        o.append(f'<path class="spoke" d="M{C + 14 * math.sin(t):.1f} {C - 14 * math.cos(t):.1f}L{C + R * math.sin(t):.1f} {C - R * math.cos(t):.1f}"/>')
    for d in range(step, scale, step):
        o.append(f'<circle cx="{C}" cy="{C}" r="{d * k:.1f}" class="ring"/>')
    r = min(a['range_km'], scale) * k
    o.append(f'<circle cx="{C}" cy="{C}" r="{r:.1f}" class="reach"/>')
    o.append(f'<path class="sweep" d="M{C} {C}L{C} {C - R}A{R} {R} 0 0 1 {C + R * math.sin(.62):.1f} {C - R * math.cos(.62):.1f}Z"/>')
    boxes = [(C - 34, C - 12, C + 34, C + 34)]
    pts = []
    for code in a['cities']:
        name, lat, lon = city(a, code)
        dist, brg = great_circle(TPE, (lat, lon))
        pts.append((C + dist * k * math.sin(brg), C - dist * k * math.cos(brg), name, dist <= a['range_km']))
    dots = [(x - 6, y - 6, x + 6, y + 6) for x, y, *_ in pts]
    for i, (x, y, name, ok) in enumerate(pts):
        w, best = (11.6 if a['en'] else 21) * len(name), None
        for anchor, dx, dy in (('start', 11, 7), ('end', -11, 7), ('middle', 0, -13), ('middle', 0, 28)):
            x0 = x + dx - (0 if anchor == 'start' else w if anchor == 'end' else w / 2)
            box = (x0, y + dy - 18, x0 + w, y + dy + 4)
            hit = sum(max(0, min(box[2], b[2]) - max(box[0], b[0])) * max(0, min(box[3], b[3]) - max(box[1], b[1])) for b in boxes + dots[:i] + dots[i + 1:])
            out = sum(math.hypot(px - C, py - C) > R + 8 for px in (box[0], box[2]) for py in (box[1], box[3])) * 60
            if best is None or hit + out < best[0]:
                best = (hit + out, anchor, dx, dy, box)
        boxes.append(best[4])
        cls = 'blip' if ok else 'blip no'
        o.append(f'<g class="{cls}"><circle cx="{x:.1f}" cy="{y:.1f}" r="5.5"/><text x="{x + best[2]:.1f}" y="{y + best[3]:.1f}" text-anchor="{best[1]}">{name}</text></g>')
    o.append(f'<g class="home"><circle cx="{C}" cy="{C}" r="7"/><text x="{C}" y="{C + 29}" text-anchor="middle">{a["t"]("桃園", "Taipei")}</text></g></svg>')
    return ''.join(o)


def reach_rows(a):
    rows = ''
    for code in a['cities']:
        name, lat, lon = city(a, code)
        dist, _ = great_circle(TPE, (lat, lon))
        ratio = dist / a['range_km']
        cls, label = ('ok', a['t']('可直飛', 'In range')) if ratio <= .95 else ('edge', a['t']('剛好到得了', 'Just in range')) if ratio <= 1 else ('no', a['t']('飛不到', 'Too far'))
        mins = round((dist / a['speed'] * 60 + 30) / 5) * 5
        time = a['t'](f'{mins // 60} 小時 {mins % 60:02d} 分', f'{mins // 60} h {mins % 60:02d} min') if mins >= 60 else a['t'](f'{mins} 分', f'{mins} min')
        rows += (f'<tr class="{cls}"><td><b class="flap">{code}</b></td><th scope="row">{name}</th><td class="num">{km(dist)} km</td>'
                 f'<td class="num time">{time if ratio <= 1 else ""}</td><td><span class="state">{label}</span></td></tr>')
    return rows


def ruler(first, second, ids=('', '')):
    """兩架同比例並排，機鼻對齊右側停止線。"""
    def lane(a, i):
        return (f'<div class="lane" style="{size(a)}"{ids[i]}>{jet(a, "jet", "lazy")}'
                f'<p><b>{a["name"]}</b><span>{meters(a, a["length"])}</span></p></div>')
    return f'<div class="ruler">{lane(first, 0)}{lane(second, 1)}</div>'


def sign(t, letter, title, en, note, attrs=''):
    """航廈指標是雙語的：大字用頁面語言，小字用另一種。"""
    big, small = t(title, en), t(en, title)
    return f'<h3 class="sign"{attrs}><b>{letter}</b><span>{big}<small lang="{t("en", "zh-Hant")}">{small}</small></span><em>{note}</em></h3>'


def photo(a):
    """真機照片。授權規定要標作者、出處、授權與修改。"""
    q = PHOTOS.get(a['geo'])
    if not q:
        return ''
    t = a['t']
    name, link = LICENSES[q['license']]
    return f"""<figure class="photo">
  <img src="/assets/fleet/photo/{a['slug']}.jpg" width="{q['size'][0]}" height="{q['size'][1]}" alt="{H.escape(t(q['zh'], q['en']))}" loading="lazy">
  <figcaption><b>{t(q['zh'], q['en'])}</b><small>{t('攝影：', 'Photo: ')}<a href="{H.escape(q['source'])}" rel="noopener">{H.escape(q['author'])}</a>{t('，', ', ')}<a rel="license noopener" href="{link}">{name}</a>{t('，已裁切並縮小', ', cropped and resized')}</small></figcaption>
</figure>"""


def photo_ld(site, a):
    q = PHOTOS[a['geo']]
    return {'@type': 'ImageObject', 'contentUrl': f'{site}/assets/fleet/photo/{a["slug"]}.jpg', 'caption': a['t'](q['zh'], q['en']), 'width': q['size'][0], 'height': q['size'][1],
            'creator': {'@type': 'Person', 'name': q['author']}, 'creditText': f'{q["author"]} / Wikimedia Commons', 'license': LICENSES[q['license']][1], 'acquireLicensePage': q['source'],
            **({} if q['license'] == 'cc0' else {'copyrightNotice': q['author']})}


def takeoff(icon, a):
    """起飛動畫：滾到這裡播一次，也可以重播。沒有動畫時停在爬升的畫面。"""
    t = a['t']
    base = a['img'][:-4]
    pic = lambda kind, alt='': f'<img class="{"gear" if kind == "gear" else "craft"}" src="{base}-{kind}.svg" alt="{alt}" loading="lazy">'
    return f"""<section class="takeoff" style="{size(a)};--main:{a['shape']['geo']['main'][0][0]}">
  <i class="air"></i><i class="cloud"></i><i class="cloud near"></i>
  <div class="earth"><i class="far"></i><i class="runway"></i><i class="shade"></i></div>
  <div class="climb">{pic('gear')}{pic('air', H.escape(t(f'{a["full"]} 起飛爬升的插圖', f'Illustration of {a["the"]} climbing after takeoff')))}</div>
  <h2>{t(f'{a["name"]} 起飛', f'{a["name"]} takeoff')}</h2>
  <button type="button" data-again hidden>{icon('replay')}{t('再飛一次', 'Fly again')}</button>
</section>"""


# 特寫窗裡的小動畫：(機型, 第幾個特寫) → 種類
LIVE = {('787-9', 2): 'dim', ('atr72', 0): 'prop', ('concorde', 0): 'droop', ('a320neo', 0): 'flow', ('a330-300', 0): 'flow', ('a330-900', 1): 'flow',
        ('a350-900', 1): 'flow', ('787-9', 1): 'flow', ('747-8', 2): 'flow', ('a380', 1): 'flow'}


def porthole(a, n, attrs=''):
    x, z, w = a['spots'][n][:3]
    kind, inner, style = LIVE.get((a['geo'], n), ''), '', crop(a, x, z, w)
    at = lambda px, pz: (50 - (px - x) / w * 100, 50 - (pz - z) / (w * 1.32) * 100)      # 公尺座標 → 窗內百分比
    if kind == 'flow':
        inner = '<svg viewBox="0 0 100 132" preserveAspectRatio="none">' + ''.join(f'<path pathLength="100" d="M104 {y}C76 {y - 1} 60 {y - lift} 40 {y - lift}S12 {y - 3} -4 {y - 1}"/>' for y, lift in ((38, 3), (55, 6), (72, 6), (90, 2))) + '</svg>'
    elif kind == 'prop':
        e = a['shape']['geo']['engines'][0]
        px, py = at(e['x'], e['z'])
        style = style.replace(a['img'], a['img'][:-4] + '-air.svg')
        inner = f'<u style="left:{px:.1f}%;top:{py:.1f}%;height:{e["prop"] / (w * 1.32) * 100:.1f}%"><i></i><i></i><i></i></u>'
    elif kind == 'droop':
        hinge = 7.3
        hx, hy = at(hinge, 5.0)
        image = style.split(',linear')[0] + ';' + ';'.join(q.split(',')[0] for q in style.split(';')[1:])
        sky = 'background-image:' + style.split(';')[0].split('),', 1)[1]
        inner = f'<u style="{image};clip-path:inset(0 {100 - hx:.1f}% 0 0)"></u><u class="beak" style="{image};clip-path:inset(0 0 0 {hx - 1.6:.1f}%);transform-origin:{hx:.1f}% {hy:.1f}%"></u>'
        style = sky
    return f'<i class="porthole{" " + kind if kind else ""}" style="{style}"{attrs}>{inner}</i>'


# ───── 版型 ─────
def shell(env, en, path, title, desc, body, lds, image, foot='', extra='', attrs='class="manual fleet"'):
    """path 是中文版路徑，英文版自動加上 /en。"""
    site = env['SITE']
    t = lambda zh, eng: eng if en else zh
    url, home = t('', '/en') + path, t('/', '/en/')
    ld = ''.join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>\n' for x in lds)
    y, m, d = CHECKED.split('-')
    foot = foot or t(f"""<p>由 <a href="https://sectools.tw/tools">sectools.tw</a> 製作與維護・<a href="/">飛向日本</a>・<a href="https://gacha-sho.sectools.tw/">資安航空扭蛋</a></p>
  <p>規格整理自 Wikipedia 各機型條目與製造商公開資料，{CHECKED.replace('-', '/')} 查閱。實際座位與航程依航空公司配置、載重和天氣而異。</p>
  <p>插圖由本站依公開尺寸繪製，細節經過簡化，塗裝為虛構的資安航空。照片取自 Wikimedia Commons，作者與授權標示在照片下方。本站與各飛機製造商、航空公司無關，亦未獲其背書。</p>""",
             f"""<p>Made and maintained by <a href="https://sectools.tw/tools">sectools.tw</a> · <a href="/en/">Fly to Japan</a> · <a href="https://gacha-sho.sectools.tw/">Airlines Gacha</a></p>
  <p>Specifications come from Wikipedia’s aircraft articles and data published by manufacturers, checked on {MONTHS[int(m) - 1]} {int(d)}, {y}. Actual seating and range vary with airline layout, payload and weather.</p>
  <p>We drew the artwork to published dimensions, with simplified details. The SecTools Airlines livery is fictional. Photos are from Wikimedia Commons, with the author and license shown below each one. This site is not affiliated with or endorsed by any aircraft manufacturer or airline.</p>""")
    out = f"""<!doctype html>
<html lang="{t('zh-Hant', 'en')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta name="author" content="sectools.tw">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="{site}{url}">
<link rel="alternate" hreflang="zh-Hant" href="{site}{path}">
<link rel="alternate" hreflang="en" href="{site}/en{path}">
<link rel="alternate" hreflang="x-default" href="{site}{path}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="{t('sectools.tw', 'SecTools Airlines')}">
<meta property="og:locale" content="{t('zh_TW', 'en_US')}">
<meta property="og:locale:alternate" content="{t('en_US', 'zh_TW')}">
<meta property="og:url" content="{site}{url}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="{site}{image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#c6e2d4">
<link rel="icon" href="/assets/mark.svg?v=2" type="image/svg+xml">
<link rel="stylesheet" href="/assets/terminal.css?v=5">
<link rel="stylesheet" href="/assets/fleet.css?v={env['TODAY']}-{CSS_V}">
<script defer src="/js/navigation.js?v=2"></script>
<script defer src="/js/fleet.js?v={env['TODAY']}-{CSS_V}"></script>
{extra}{ld}</head>
<body {attrs}>
{body}
<footer>
  {foot}
</footer>
</body>
</html>
"""
    d = os.path.join(env['ROOT'], url.strip('/'))
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, 'index.html'), 'w', encoding='utf-8') as f:
        f.write(out)
    return site + url


def crumbs(site, *items):
    return {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': site + u} for i, (n, u) in enumerate(items)]}


def ticket(icon, t, title, text, label, play=''):
    return f"""<section class="boarding">
  <div class="stubby"><span>BOARDING PASS</span><p><strong>TPE</strong>{icon("aircraft", "jetmark")}<strong>NRT</strong></p><small>{t('虛構航班｜僅供遊戲模擬', 'Fictional flight · Simulation only')}</small></div>
  <div class="seat">
    <h2>{title}</h2>
    <p>{text}{t('免費、免下載，手機直接玩。', ' It is free, with nothing to download, and works on your phone.')}</p>
    <a class="go" href="{t('/', '/en/')}{'?plane=' + play if play else ''}">{label}{icon("forward")}</a>
  </div>
</section>"""


# ───── 機型頁 ─────
def detail(env, i, en):
    icon, site, fleet = env['icon'], env['SITE'], FLEETS[en]
    a = fleet[i]
    t, name, the = a['t'], a['name'], a['the']
    prev, nxt = fleet[i - 1], fleet[(i + 1) % len(fleet)]
    other = find(a['confuse'][0], en)
    letter, group_zh, group_en, _ = next(c for c in CONCOURSES if c[0] == a['gate'][0])
    figures = [(t('機長', 'Length'), m1(a['length']), t('公尺', 'm')), (t('翼展', 'Wingspan'), m1(a['span']), t('公尺', 'm')), (t('機高', 'Height'), m1(a['height']), t('公尺', 'm')),
               (t('座位', 'Seats'), a['seats'], t('席', '')), (t('航程', 'Range'), km(a['range_km']), t('公里', 'km')),
               (t('巡航', 'Cruise'), km(a['speed']) if a['speed'] >= 1000 else a['speed'], t('公里/時', 'km/h'))]
    fig = ''.join(f'<div><dt>{n}</dt><dd>{v}{f"<small>{u}</small>" if u else ""}</dd></div>' for n, v, u in figures)
    spots = ''.join('<li>' + porthole(a, n, f' role="img" aria-label="{H.escape(t(f"{name} {q[3]}特寫", f"{name} close-up: {q[3]}"))}"') + f'<h3>{q[3]}</h3><p>{q[4]}</p></li>' for n, q in enumerate(a['spots']))
    story = ''.join(f'<h3>{h}</h3><p>{d}</p>' for h, d in a['story'])
    tw = ''
    if a['taiwan']:
        heads = ''.join(f'<th scope="col">{h}</th>' for h in t(('航空公司', '現役', '客艙', '資料時間'), ('Airline', 'In service', 'Cabin', 'As of')))
        tw = f'<table class="ops"><thead><tr>{heads}</tr></thead><tbody>' + ''.join(
            f'<tr><th scope="row">{n}</th><td><b>{c}</b>{t(" 架", "")}</td><td>{s}</td><td>{d}</td></tr>' for n, c, s, d in a['taiwan']) + '</tbody></table>'
    note = f'<p>{a["taiwan_note"]}</p>' if a['taiwan_note'] else ''
    tw_title = t('台灣誰在飛', 'Who flies it in Taiwan') if a['taiwan'] else t('在哪裡看得到', 'Where to see one')
    mile = lambda v: f'{round(v * .621371 / 10) * 10:,}'
    mach_zh, mach_en = (f'（約 {a["mach"]:g} 馬赫）', f', Mach {a["mach"]:g}') if a['mach'] else ('', '')
    dims = lambda v: t(meters(a, v), f'{m1(v)} m ({feet(v)})')
    spec = [(t('製造商', 'Manufacturer'), t(f'{a["maker"]}（{a["maker_en"]}）', a['maker_en'])),
            (t('座位', 'Seats'), t(f'{a["seats"]} 席，{a["seats_note"]}', f'{a["seats"]} ({a["seats_note"]})')),
            (t('機長', 'Length'), dims(a['length'])), (t('翼展', 'Wingspan'), dims(a['span'])), (t('機高', 'Height'), dims(a['height'])),
            (t('最大起飛重量', 'Max takeoff weight'), t(f'{a["mtow"]} 公噸', f'{a["mtow"]} tonnes ({round(a["mtow"] * 2.20462):,},000 lb)')),
            (t('航程', 'Range'), t(f'約 {km(a["range_km"])} 公里', f'About {km(a["range_km"])} km ({mile(a["range_km"])} mi)')),
            (t('巡航時速', 'Cruise speed'), t(f'{a["speed"]:,} 公里{mach_zh}', f'{a["speed"]:,} km/h ({round(a["speed"] * .621371):,} mph{mach_en})')),
            (t('最高飛行高度', 'Service ceiling'), t(f'約 {a["ceiling"]:,} 公尺', f'About {a["ceiling"]:,} m ({round(a["ceiling"] * 3.28084 / 1000):,},000 ft)')),
            (t('引擎', 'Engines'), a['engines']), (t('首次飛行', 'First flight'), a['first']), (t('開始服役', 'Entered service'), a['service']), (t('產量', 'Built'), a['built'])]
    specs = ''.join(f'<tr><th scope="row">{k}</th><td>{v}</td></tr>' for k, v in spec)
    diff = a['length'] - other['length']
    longer = a if diff > 0 else other
    gap = t(f'長度只差 {abs(diff):.1f} 公尺', f'Their lengths differ by only {abs(diff):.1f} m') if abs(diff) < 3 else t(f'{longer["name"]} 長了 {abs(diff):.1f} 公尺', f'{cap(longer["the"])} is {abs(diff):.1f} m longer')
    maker = '' if a['geo'] in ('concorde', 'atr72') else f'<small>{a["maker"]}</small>'
    h1 = f'<h1{" class=zh" if a["geo"] == "concorde" and not en else ""}>{maker}{name}</h1>'
    if a.get('play'):
        boarding = ticket(icon, t, t('這架可以讓你開', 'You can fly this one'), t(f'{name} 已經停在桃園的登機門。從桃園起飛，幾分鐘就到東京、大阪或沖繩。', f'{cap(the)} is waiting at its gate in Taoyuan. Take off and reach Tokyo, Osaka or Okinawa in minutes.'),
                          t(f'駕駛 {name}', f'Fly {the}'), a['play'])
    else:
        boarding = ticket(icon, t, t('想親手開飛機嗎', 'Want to fly one yourself?'), t(f'{name} 還沒進遊戲機庫。先開 A320、777 或商務噴射機，從桃園飛往日本。', f'{cap(the)} is not in the game yet. Start with an A320, a 777 or a business jet and fly from Taipei to Japan.'), t('開始飛行', 'Start flight'))
    compare_title = t('放在一起比', 'Side by side') if a['geo'] == 'concorde' else t(f'和 {other["name"]} 怎麼分', f'{name} or {other["name"]}?')
    index_url = a['home'] + 'fleet/'
    body = f"""<div class="stand" style="{size(a)}">
{apron(a)}
{env['masthead'](a['url'])}
<nav class="gateSign" aria-label="{t('登機門', 'Gates')}">
  <a href="{prev['url']}" aria-label="{t('上一個登機門', 'Previous gate')} {prev['gate']} {prev['name']}">{icon("chevron", "glyph back")}<b>{prev['gate']}</b></a>
  <span><b>{a['gate']}</b><i>{t('登機門', 'Gate')}<small lang="{t('en', 'zh-Hant')}">{t('Gate', '登機門')}</small></i></span>
  <a href="{nxt['url']}" aria-label="{t('下一個登機門', 'Next gate')} {nxt['gate']} {nxt['name']}"><b>{nxt['gate']}</b>{icon("chevron")}</a>
</nav>
<header class="arrival">
  <p class="trail"><a href="{index_url}">{t('機隊圖鑑', 'Fleet guide')}</a><a href="{index_url}#{letter}">{t(group_zh, group_en)}</a></p>
  {h1}
  <p>{a['tagline']}</p>
</header>
{jet(a)}
{life(a)}
</div>
<dl class="figures">{fig}</dl>
<main>
<section class="spot">
  <h2>{t(f'一眼認出 {name}', f'How to spot {the}')}</h2>
  <ol>{spots}</ol>
</section>
{photo(a)}
<section class="story"><h2>{t(f'{name} 的故事', f'The {name} story')}</h2><div>{story}</div></section>
<section class="blueprint" aria-label="{t(f'{name} 尺寸圖', f'{name} dimensions')}">
  <img src="/assets/fleet/{a['slug']}-top.svg" alt="{t(f'{a["full"]} 俯視尺寸圖：機長 {m1(a["length"])} 公尺，翼展 {m1(a["span"])} 公尺', f'Top view of {the}: {m1(a["length"])} m long, {m1(a["span"])} m wingspan')}" loading="lazy">
  <div><h2>{t(f'{name} 有多大', f'How big is {the}?')}</h2>
  <p>{scale_line(a)}</p>
  <img src="/assets/fleet/{a['slug']}-side.svg" alt="{t(f'{a["full"]} 側視尺寸圖：機高 {m1(a["height"])} 公尺', f'Side view of {the}: {m1(a["height"])} m tall')}" loading="lazy"></div>
</section>
<section class="apart">
  <h2>{compare_title}</h2>
  <p>{a['confuse'][1]}</p>
  {ruler(a, other)}
  <p class="aside">{t('兩架用同一個比例畫，', 'Both are drawn to the same scale. ')}{gap}{t('。', '. ')}<a href="{other['url']}">{t(f'看 {other["name"]} 的介紹', f'Read about {other["the"]}')}</a></p>
</section>
<section class="range">
  <div><h2>{t('從桃園飛得到哪裡', 'How far it flies from Taipei')}</h2>
  <p>{t(f'{name} 的航程約 {km(a["range_km"])} 公里。雷達上的方位和距離都是真的，亮起來的圓就是它的腳程。', f'{cap(the)} has a range of about {km(a["range_km"])} km. The directions and distances on the radar are real, and the bright circle shows how far it can go.')}</p>
  <table><thead><tr><th scope="col">{t('代碼', 'Code')}</th><th scope="col">{t('城市', 'City')}</th><th scope="col">{t('距離', 'Distance')}</th><th scope="col" class="time">{t('估計時間', 'Est. time')}</th><th scope="col">{t('狀態', 'Status')}</th></tr></thead><tbody>{reach_rows(a)}</tbody></table>
  <p class="aside">{t('以直線距離對比公開航程，沒有計入風、載重、備降油量和航路限制，不代表有航空公司飛這條線。', 'Straight-line distance compared with the published range. Wind, payload, reserve fuel and airway limits are not included, and airlines may not fly these routes.')}</p></div>
  {radar(a)}
</section>
<section class="local"><h2>{tw_title}</h2><div>{tw}{note}</div></section>
<section class="local"><h2>{t('完整規格', 'Full specifications')}</h2><table class="spec"><tbody>{specs}</tbody></table></section>
{takeoff(icon, a)}
{boarding}
</main>
<nav class="onward" aria-label="{t('其他機型', 'Other aircraft')}">
  <a href="{prev['url']}">{icon("chevron", "glyph back")}<b>{prev['gate']}</b><span>{prev['name']}</span></a>
  <a class="all" href="{index_url}">{t('全部登機門', 'All gates')}</a>
  <a href="{nxt['url']}"><span>{nxt['name']}</span><b>{nxt['gate']}</b>{icon("chevron")}</a>
</nav>"""
    headline = t(f'{a["full"]} 介紹：尺寸、座位、航程與辨認方法', f'{a["full"]}: size, range and how to spot it')
    title = headline + t('｜資安航空機隊圖鑑', ' | SecTools Airlines')
    image = f'/assets/fleet/og/{t("", "en/")}{a["slug"]}.jpg'
    org = {'@type': 'Organization', 'name': 'sectools.tw', 'url': 'https://sectools.tw/'}
    lds = [crumbs(site, (t('飛向日本', 'Fly to Japan'), a['home']), (t('機隊圖鑑', 'Fleet guide'), index_url), (a['full'], a['url'])),
           {'@context': 'https://schema.org', '@type': 'Article', 'headline': headline, 'description': a['desc'],
            'image': [site + image] + ([photo_ld(site, a)] if a['geo'] in PHOTOS else []), 'inLanguage': t('zh-Hant', 'en'), 'datePublished': '2026-12-22', 'dateModified': env['TODAY'], 'mainEntityOfPage': site + a['url'],
            'about': {'@type': 'Thing', 'name': 'Concorde' if a['geo'] == 'concorde' else name if a['geo'] == 'atr72' else f'{a["maker_en"]} {name}'},
            'author': org, 'publisher': org}]
    return shell(env, en, f'/fleet/{a["slug"]}/', title, a['desc'], body, lds, image)


def scale_line(a):
    """用熟悉的東西換算：12 公尺大客車與樓層。"""
    buses, floors = a['length'] / 12, round(a['height'] / 3)
    return a['t'](f'從機鼻到機尾 {m1(a["length"])} 公尺，大約是 {buses:.1f} 台 12 公尺的大客車頭尾相接。尾翼頂端離地 {m1(a["height"])} 公尺，差不多 {floors} 層樓高。',
                  f'It measures {m1(a["length"])} m from nose to tail, about {buses:.1f} twelve-meter buses parked end to end. The top of the tail is {m1(a["height"])} m above the ground, roughly as high as a {floors}-story building.')


# ───── 索引頁 ─────
CLUES = [('a380', 0, '四具引擎，兩層窗戶', '上層窗戶一路排到機尾'), ('747-8', 0, '前段隆起一塊', '駕駛艙在二樓'),
         ('a350-900', 0, '戴著黑眼罩', 'A350，或是 A330neo'), ('787-9', 0, '引擎尾端有鋸齒', '又沒有豎起來的小翼'),
         ('777-300er', 1, '每側六顆主輪', '翼尖平平削尖'), ('737-800', 0, '引擎底部是扁的', '尾翼前還有背鰭'),
         ('a320neo', 0, '小飛機，翼尖往上翹', '引擎又圓又大'), ('atr72', 0, '有螺旋槳', '機翼在窗戶上面')]


def index(env, en):
    icon, site, fleet = env['icon'], env['SITE'], FLEETS[en]
    t = lambda zh, eng: eng if en else zh
    first = find('a350-900', en)
    seen = t({'a380': '國外航空', '747-8': '國外航空', 'g650': '私人飛機', 'concorde': '博物館'},
             {'a380': 'Airlines abroad', '747-8': 'Airlines abroad', 'g650': 'Private owners', 'concorde': 'Museums'})
    short = lambda n: n if en else '虎航' if n == '台灣虎航' else n.replace('中華航空', '華航').replace('航空', '')
    board = ''
    for letter, title, title_en, note in CONCOURSES:
        rows = ''
        for a in fleet:
            if a['gate'][0] != letter:
                continue
            who = t('・', ' · ').join(short(n) for n, *_ in a['taiwan']) or seen[a['geo']]
            rows += (f'<li><a href="{a["url"]}" data-plane-id="{a["geo"]}"><b class="flap stop">{a["gate"]}</b>'
                     f'<span class="type"><b class="flap" lang="en">{a.get("latin", a["name"]).upper().replace("NEO", "neo")}</b><small>{t("協和號", "Supersonic") if a["geo"] == "concorde" else a["maker"]}</small></span>'
                     f'<span class="num">{m1(a["length"])}<small>{t("公尺", "m")}</small></span><span class="num seats">{a["seats"]}{t("<small>席</small>", "")}</span>'
                     f'<span class="num">{km(a["range_km"])}<small>{t("公里", "km")}</small></span><span class="who">{who}{icon("yoke") + "<i>" + t("可駕駛", "Flyable") + "</i>" if a.get("play") else ""}</span>{icon("chevron")}</a></li>')
        board += sign(t, letter, title, title_en, t(note, EN.CONCOURSES[letter][1]), f' id="{letter}"') + f'<ol>{rows}</ol>'
    clues = ''
    for geo, n, *text in CLUES:
        a = find(geo, en)
        h, d = EN.CLUES[geo] if en else text
        clues += f'<li><a href="{a["url"]}">{porthole(a, n)}<h3>{h}</h3><p>{d}</p><strong>{icon("forward")}{a["name"]}</strong></a></li>'
    data = {a['geo']: dict(gate=a['gate'], name=a['name'], full=a['full'], url=a['url'], img=a['img'], L=a['length'], H=a['height'], span=a['span'], bz=beacon(a),
                           seats=a['seats'], range=a['range_km'], speed=a['speed'], mtow=a['mtow'], door=a['shape']['geo']['doors'][0][0], sill=round(a['shape']['geo']['doors'][0][1] - .55, 2)) for a in fleet}
    pick = lambda k, label, sel: f'<label>{label}<select data-pick="{k}">' + ''.join(f'<option value="{a["geo"]}"{" selected" if a["geo"] == sel else ""}>{a["name"]}</option>' for a in fleet) + '</select></label>'
    x, y = find('a321neo', en), find('777-300er', en)
    rows = [(t('機長', 'Length'), lambda q: meters(q, q['length'])), (t('翼展', 'Wingspan'), lambda q: meters(q, q['span'])), (t('機高', 'Height'), lambda q: meters(q, q['height'])),
            (t('座位', 'Seats'), lambda q: q['seats'] + t(' 席', '')), (t('航程', 'Range'), lambda q: km(q['range_km']) + t(' 公里', ' km')), (t('最大起飛重量', 'Max takeoff weight'), lambda q: str(q['mtow']) + t(' 公噸', ' t'))]
    table = ''.join(f'<tr><td>{fn(x)}</td><th scope="row">{n}</th><td>{fn(y)}</td></tr>' for n, fn in rows)
    ids = (' data-lane="a"', ' data-lane="b"')
    heading = t('機隊圖鑑', 'Fleet guide')
    title = t('飛機機型圖鑑：14 種客機怎麼分辨，尺寸、座位、航程比一比｜資安航空', 'Airliner spotting guide: 14 aircraft compared to scale | SecTools Airlines')
    desc = t('從桃園機場認識 14 種客機：A320neo、A321neo、737、A330、A350、787、777、747、A380、ATR 72、G650 與協和號。同比例插圖、辨認方法、航程雷達，還有台灣哪家航空公司在飛。',
             'Tell 14 aircraft apart, from the A320neo, 737 and A350 to the 787, 777, 747, A380 and Concorde. To-scale artwork, spotting tips, range maps and photos.')
    body = f"""<div class="stand lobby" style="{size(first)}">
{apron(first)}
{env['masthead'](t('/fleet/', '/en/fleet/'))}
<header class="arrival">
  <div class="eyebrow"><i></i>TPE　／　GATES A1–D3</div>
  <h1 class="zh">{heading}</h1>
  <p>{t('14 種飛機停在窗外，走近一架，看懂它。', 'Fourteen aircraft are parked outside. Walk up to one and get to know it.')}</p>
</header>
{jet(first)}
{life(first)}
<i class="mullions" aria-hidden="true"></i>
</div>
<section class="desk" aria-label="{t('窗外這一架', 'The aircraft outside')}">
  <b class="tile" data-w="gate">{first['gate']}</b>
  <p aria-live="polite"><strong data-w="full">{first['full']}</strong><small>{t('機長 ', '')}<span data-w="L">{m1(first['length'])}</span>{t(' 公尺。窗外每架飛機都是同一個比例。', ' m long. Every aircraft outside is drawn to the same scale.')}</small></p>
  <button type="button" data-step="-1" aria-label="{t('上一架', 'Previous aircraft')}">{icon("chevron", "glyph back")}</button>
  <button type="button" data-step="1" aria-label="{t('下一架', 'Next aircraft')}">{icon("chevron")}</button>
  <a class="go" data-w="url" href="{first['url']}">{t('走近看', 'Take a closer look')}{icon("forward")}</a>
</section>
<section class="board">
  <header><h2>{icon("depart")}{t('停靠中', 'At the gate')}</h2><p>{t('桃園時間', 'Taipei time')} <time id="clock">--:--</time></p></header>
  <p class="cols" aria-hidden="true"><span>{t('登機門', 'Gate')}</span><span>{t('機型', 'Aircraft')}</span><span>{t('機長', 'Length')}</span><span class="seats">{t('座位', 'Seats')}</span><span>{t('航程', 'Range')}</span><span class="who">{t('在哪裡看得到', 'Where to see it')}</span></p>
  {board}
</section>
<main>
<section class="spot clues">
  <h2>{t('坐在候機室，怎麼認飛機', 'Plane spotting from the departure lounge')}</h2>
  <p>{t('先數引擎，再看翼尖，最後看機鼻和輪子。八個線索，桃園常見的客機大多分得出來。', 'Count the engines first, then look at the wingtips, nose and wheels. These eight clues cover most of the airliners you will see at Taoyuan.')}</p>
  <ol>{clues}</ol>
</section>
<section class="apart" id="compare">
  <h2>{t('把兩架停在一起', 'Park two side by side')}</h2>
  <p>{t('選兩架飛機，用同一把尺量。直線之間相隔 10 公尺。', 'Pick two aircraft and measure them with the same ruler. The lines are 10 m apart.')}</p>
  <div class="picks">{pick('a', t('第一架', 'First'), 'a321neo')}{pick('b', t('第二架', 'Second'), '777-300er')}</div>
  {ruler(x, y, ids)}
  <table class="versus"><caption class="sr">{t('兩架飛機的規格對照', 'Specifications of the two aircraft')}</caption><tbody>{table}</tbody></table>
</section>
{ticket(icon, t, t('想親手開飛機嗎', 'Want to fly one yourself?'), t('遊戲裡有 A320、777 和商務噴射機可以開，從桃園飛往東京、大阪或沖繩。', 'Our game has an A320, a 777 and a business jet. Fly from Taipei to Tokyo, Osaka or Okinawa.'), t('開始飛行', 'Start flight'))}
</main>
<script type="application/json" id="fleetData">{json.dumps(data, ensure_ascii=False)}</script>"""
    url = t('/fleet/', '/en/fleet/')
    lds = [crumbs(site, (t('飛向日本', 'Fly to Japan'), t('/', '/en/')), (heading, url)),
           {'@context': 'https://schema.org', '@type': 'CollectionPage', 'name': heading, 'description': desc, 'url': site + url, 'inLanguage': t('zh-Hant', 'en'), 'dateModified': env['TODAY'],
            'publisher': {'@type': 'Organization', 'name': 'sectools.tw', 'url': 'https://sectools.tw/'},
            'mainEntity': {'@type': 'ItemList', 'numberOfItems': len(fleet), 'itemListElement': [
                {'@type': 'ListItem', 'position': n + 1, 'name': a['full'], 'url': site + a['url']} for n, a in enumerate(fleet)]}}]
    return shell(env, en, '/fleet/', title, desc, body, lds, f'/assets/fleet/og/{t("", "en/")}fleet.jpg')


def build(env):
    d = os.path.join(env['ROOT'], 'assets', 'fleet')
    os.makedirs(d, exist_ok=True)
    def write(name, text):
        with open(os.path.join(d, name), 'w', encoding='utf-8') as f:
            f.write(text)
    for a in FLEETS[False]:
        side = Side(a['shape'])
        write(a['slug'] + '.svg', side.svg())
        write(a['slug'] + '-air.svg', side.svg(air=True))
        write(a['slug'] + '-gear.svg', side.gear_svg())
        write(a['slug'] + '-top.svg', plan(a['shape']))
        write(a['slug'] + '-side.svg', side_line(a['shape']))
    write('horizon.svg', horizon())
    write('bridge.svg', bridge())
    write('ground.svg', ground_crew())
    write('marshaller.svg', marshaller())
    return [url for en in (False, True) for url in [index(env, en)] + [detail(env, i, en) for i in range(len(FLEET))]]
