"""機隊圖鑑：/fleet/ 索引頁、14 個機型頁與插圖。由 build_pages.py 呼叫。"""
import html as H
import json
import math
import os

from fleet_data import CHECKED, CITIES, CONCOURSES, FAR, FLEET, MID, NEAR, TPE
from fleet_draw import PAD, U, Side, bridge, ground_crew, horizon, plan, side_line
from fleet_geo import GEO

CSS_V = 1
BY_GEO = {a['geo']: a for a in FLEET}
for a in FLEET:
    a.update({k: v for k, v in GEO[a['geo']].items() if k != 'geo'}, shape=GEO[a['geo']])
    a['full'] = a['name'] if a['geo'] in ('concorde', 'atr72') else f'{a["maker"]} {a["name"]}'
    a['url'] = f'/fleet/{a["slug"]}/'
    a['img'] = f'/assets/fleet/{a["slug"]}.svg'


def km(v): return f'{round(v / 10) * 10:,}' if v >= 1000 else f'{round(v):,}'
def m1(v): return f'{v:.1f}'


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
    door = a['shape']['geo']['doors'][0]
    jetty = '' if a['gate'][0] == 'D' else f'<img class="jetty" src="/assets/fleet/bridge.svg" alt="" style="--door:{door[0]};--sill:{door[1] - .55:.2f}">'
    return (f'<div class="apron" aria-hidden="true"><i class="air"></i><i class="cloud"></i><i class="far"></i><i class="tarmac">'
            f'{"<b>" + a["gate"] + "</b>" if stand else ""}</i></div>{jetty}')


def jet(a, cls='jet', loading='eager', alt=None):
    alt = alt if alt is not None else f'{a["full"]} 側面插圖，機長 {m1(a["length"])} 公尺，資安航空虛構塗裝'
    return f'<img class="{cls}" src="{a["img"]}" width="{round((a["length"] + 4) * U)}" height="{round((a["height"] + 3) * U)}" alt="{H.escape(alt)}" loading="{loading}">'


def size(a): return f'--L:{a["length"]};--H:{a["height"]}'


def radar(a):
    """以桃園為中心的雷達圖：方位與距離都是真的（等距方位投影），圓圈是航程。"""
    scale, step = (2600, 500) if a['cities'] is NEAR else (9000, 2000) if a['cities'] is MID else (19400, 5000)
    R, C = 278, 300
    k = R / scale
    o = [f'<svg class="radar" viewBox="0 0 600 600" role="img" aria-label="以桃園為中心，{a["full"]} 約 {km(a["range_km"])} 公里航程可到達的城市">',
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
        name, lat, lon = CITIES[code]
        dist, brg = great_circle(TPE, (lat, lon))
        pts.append((C + dist * k * math.sin(brg), C - dist * k * math.cos(brg), name, dist <= a['range_km']))
    dots = [(x - 6, y - 6, x + 6, y + 6) for x, y, *_ in pts]
    for i, (x, y, name, ok) in enumerate(pts):
        w, best = 21 * len(name), None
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
    o.append(f'<g class="home"><circle cx="{C}" cy="{C}" r="7"/><text x="{C}" y="{C + 29}" text-anchor="middle">桃園</text></g></svg>')
    return ''.join(o)


def reach_rows(a):
    rows = ''
    for code in a['cities']:
        name, lat, lon = CITIES[code]
        dist, _ = great_circle(TPE, (lat, lon))
        ratio = dist / a['range_km']
        cls, label = ('ok', '可直飛') if ratio <= .95 else ('edge', '剛好到得了') if ratio <= 1 else ('no', '飛不到')
        mins = round((dist / a['speed'] * 60 + 30) / 5) * 5
        time = f'{mins // 60} 小時 {mins % 60:02d} 分' if mins >= 60 else f'{mins} 分'
        rows += (f'<tr class="{cls}"><td><b class="flap">{code}</b></td><th scope="row">{name}</th><td class="num">{km(dist)} km</td>'
                 f'<td class="num time">{time if ratio <= 1 else ""}</td><td><span class="state">{label}</span></td></tr>')
    return rows


def ruler(first, second, ids=('', '')):
    """兩架同比例並排，機鼻對齊右側停止線。"""
    def lane(a, i):
        return (f'<div class="lane" style="{size(a)}"{ids[i]}>{jet(a, "jet", "lazy")}'
                f'<p><b>{a["name"]}</b><span>{m1(a["length"])} 公尺</span></p></div>')
    return f'<div class="ruler">{lane(first, 0)}{lane(second, 1)}</div>'


def sign(letter, title, en, note, tag='div', attrs=''):
    return f'<{tag} class="sign"{attrs}><b>{letter}</b><span>{title}<small lang="en">{en}</small></span><em>{note}</em></{tag}>'


# ───── 版型 ─────
def shell(env, path, title, desc, body, lds, image):
    site, icon = env['SITE'], env['icon']
    ld = ''.join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>\n' for x in lds)
    out = f"""<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta name="author" content="sectools.tw">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="{site}{path}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="sectools.tw">
<meta property="og:locale" content="zh_TW">
<meta property="og:url" content="{site}{path}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="{site}{image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#c6e2d4">
<link rel="icon" href="/assets/mark.svg?v=2" type="image/svg+xml">
<link rel="stylesheet" href="/assets/terminal.css?v=2">
<link rel="stylesheet" href="/assets/fleet.css?v={env['TODAY']}-{CSS_V}">
<script defer src="/js/navigation.js?v=2"></script>
<script defer src="/js/fleet.js?v={env['TODAY']}-{CSS_V}"></script>
{ld}</head>
<body class="manual fleet">
{body}
<footer>
  <p>由 <a href="https://sectools.tw/tools">sectools.tw</a> 製作與維護・<a href="/">飛向日本</a>・<a href="https://gacha-sho.sectools.tw/">資安航空扭蛋</a></p>
  <p>規格整理自 Wikipedia 各機型條目與製造商公開資料，{CHECKED.replace('-', '/')} 查閱。實際座位與航程依航空公司配置、載重和天氣而異。</p>
  <p>插圖由本站依公開尺寸繪製，細節經過簡化，塗裝為虛構的資安航空。本站與各飛機製造商、航空公司無關，亦未獲其背書。</p>
</footer>
</body>
</html>
"""
    d = os.path.join(env['ROOT'], path.strip('/'))
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, 'index.html'), 'w', encoding='utf-8') as f:
        f.write(out)
    return site + path


def crumbs(site, *items):
    return {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': site + u} for i, (n, u) in enumerate(items)]}


def ticket(icon, title, text, label, play=''):
    return f"""<section class="boarding">
  <div class="stubby"><span>BOARDING PASS</span><p><strong>TPE</strong>{icon("aircraft", "jetmark")}<strong>NRT</strong></p><small>虛構航班｜僅供遊戲模擬</small></div>
  <div class="seat">
    <h2>{title}</h2>
    <p>{text}免費、免下載，手機直接玩。</p>
    <a class="go" href="/{'?plane=' + play if play else ''}">{label}{icon("forward")}</a>
  </div>
</section>"""


# ───── 機型頁 ─────
def detail(env, i):
    icon, site = env['icon'], env['SITE']
    a = FLEET[i]
    prev, nxt = FLEET[i - 1], FLEET[(i + 1) % len(FLEET)]
    other = BY_GEO[a['confuse'][0]]
    group = next(c for c in CONCOURSES if c[0] == a['gate'][0])
    figures = [('機長', m1(a['length']), '公尺'), ('翼展', m1(a['span']), '公尺'), ('機高', m1(a['height']), '公尺'),
               ('座位', a['seats'], '席'), ('航程', km(a['range_km']), '公里'), ('巡航', km(a['speed']) if a['speed'] >= 1000 else a['speed'], '公里/時')]
    fig = ''.join(f'<div><dt>{n}</dt><dd>{v}<small>{u}</small></dd></div>' for n, v, u in figures)
    spots = ''.join(f'<li><i class="porthole" role="img" aria-label="{a["name"]} {H.escape(t)}特寫" style="{crop(a, x, z, w)}"></i><h3>{t}</h3><p>{d}</p></li>' for x, z, w, t, d in a['spots'])
    story = ''.join(f'<h3>{t}</h3><p>{d}</p>' for t, d in a['story'])
    if a['taiwan']:
        tw = '<table class="ops"><thead><tr><th scope="col">航空公司</th><th scope="col">現役</th><th scope="col">客艙</th><th scope="col">資料時間</th></tr></thead><tbody>' + ''.join(
            f'<tr><th scope="row">{n}</th><td><b>{c}</b> 架</td><td>{s}</td><td>{d}</td></tr>' for n, c, s, d in a['taiwan']) + '</tbody></table>'
    else:
        tw = ''
    note = f'<p>{a["taiwan_note"]}</p>' if a['taiwan_note'] else ''
    tw_title = '台灣誰在飛' if a['taiwan'] else '在哪裡看得到'
    mach = f'{a["speed"]:,} 公里（約 {a["mach"]:g} 馬赫）' if a['mach'] else f'{a["speed"]} 公里'
    spec = [('製造商', f'{a["maker"]}（{a["maker_en"]}）'), ('座位', f'{a["seats"]} 席，{a["seats_note"]}'), ('機長', f'{m1(a["length"])} 公尺'), ('翼展', f'{m1(a["span"])} 公尺'),
            ('機高', f'{m1(a["height"])} 公尺'), ('最大起飛重量', a['mtow']), ('航程', f'約 {km(a["range_km"])} 公里'), ('巡航時速', mach),
            ('最高飛行高度', a['ceiling']), ('引擎', a['engines']), ('首次飛行', a['first']), ('開始服役', a['service']), ('產量', a['built'])]
    specs = ''.join(f'<tr><th scope="row">{k}</th><td>{v}</td></tr>' for k, v in spec)
    diff = a['length'] - other['length']
    maker = '' if a['geo'] in ('concorde', 'atr72') else f'<small>{a["maker"]}</small>'
    h1 = f'<h1{" class=zh" if a["geo"] == "concorde" else ""}>{maker}{a["name"]}</h1>'
    if a.get('play'):
        boarding = ticket(icon, '這架可以讓你開', f'{a["name"]} 已經停在桃園的登機門。從桃園起飛，幾分鐘就到東京、大阪或沖繩。', f'駕駛 {a["name"]}', a['play'])
    else:
        boarding = ticket(icon, '想親手開飛機嗎', f'{a["name"]} 還沒進遊戲機庫。先開 A320、777 或商務噴射機，從桃園飛往日本。', '開始飛行')
    compare_title = '放在一起比' if a['geo'] == 'concorde' else f'和 {other["name"]} 怎麼分'
    body = f"""<div class="stand" style="{size(a)}">
{apron(a)}
{env['masthead'](a['url'])}
<nav class="gateSign" aria-label="登機門">
  <a href="{prev['url']}" aria-label="上一個登機門 {prev['gate']} {prev['name']}">{icon("chevron", "glyph back")}<b>{prev['gate']}</b></a>
  <span><b>{a['gate']}</b><i>登機門<small lang="en">Gate</small></i></span>
  <a href="{nxt['url']}" aria-label="下一個登機門 {nxt['gate']} {nxt['name']}"><b>{nxt['gate']}</b>{icon("chevron")}</a>
</nav>
<header class="arrival">
  <p class="trail"><a href="/fleet/">機隊圖鑑</a><a href="/fleet/#{group[0]}">{group[1]}</a></p>
  {h1}
  <p>{a['tagline']}</p>
</header>
{jet(a)}
</div>
<dl class="figures">{fig}</dl>
<main>
<section class="spot">
  <h2>一眼認出 {a['name']}</h2>
  <ol>{spots}</ol>
</section>
<section class="story"><h2>{a['name']} 的故事</h2><div>{story}</div></section>
<section class="blueprint" aria-label="{a['name']} 尺寸圖">
  <img src="/assets/fleet/{a['slug']}-top.svg" alt="{a['full']} 俯視尺寸圖：機長 {m1(a['length'])} 公尺，翼展 {m1(a['span'])} 公尺" loading="lazy">
  <div><h2>{a['name']} 有多大</h2>
  <p>{scale_line(a)}</p>
  <img src="/assets/fleet/{a['slug']}-side.svg" alt="{a['full']} 側視尺寸圖：機高 {m1(a['height'])} 公尺" loading="lazy"></div>
</section>
<section class="apart">
  <h2>{compare_title}</h2>
  <p>{a['confuse'][1]}</p>
  {ruler(a, other)}
  <p class="aside">兩架用同一個比例畫，{f'長度只差 {abs(diff):.1f} 公尺' if abs(diff) < 3 else f'{a["name"] if diff > 0 else other["name"]} 長了 {abs(diff):.1f} 公尺'}。<a href="{other['url']}">看 {other['name']} 的介紹</a></p>
</section>
<section class="range">
  <div><h2>從桃園飛得到哪裡</h2>
  <p>{a['name']} 的航程約 {km(a['range_km'])} 公里。雷達上的方位和距離都是真的，亮起來的圓就是它的腳程。</p>
  <table><thead><tr><th scope="col">代碼</th><th scope="col">城市</th><th scope="col">距離</th><th scope="col" class="time">估計時間</th><th scope="col">狀態</th></tr></thead><tbody>{reach_rows(a)}</tbody></table>
  <p class="aside">以直線距離對比公開航程，沒有計入風、載重、備降油量和航路限制，不代表有航空公司飛這條線。</p></div>
  {radar(a)}
</section>
<section class="local"><h2>{tw_title}</h2><div>{tw}{note}</div></section>
<section class="local"><h2>完整規格</h2><table class="spec"><tbody>{specs}</tbody></table></section>
{boarding}
</main>
<nav class="onward" aria-label="其他機型">
  <a href="{prev['url']}">{icon("chevron", "glyph back")}<b>{prev['gate']}</b><span>{prev['name']}</span></a>
  <a class="all" href="/fleet/">全部登機門</a>
  <a href="{nxt['url']}"><span>{nxt['name']}</span><b>{nxt['gate']}</b>{icon("chevron")}</a>
</nav>"""
    title = f'{a["full"]} 介紹：尺寸、座位、航程與辨認方法｜資安航空機隊圖鑑'
    image = f'/assets/fleet/og/{a["slug"]}.jpg'
    lds = [crumbs(site, ('飛向日本', '/'), ('機隊圖鑑', '/fleet/'), (a['full'], a['url'])),
           {'@context': 'https://schema.org', '@type': 'Article', 'headline': f'{a["full"]} 介紹：尺寸、座位、航程與辨認方法', 'description': a['desc'],
            'image': [site + image], 'inLanguage': 'zh-Hant', 'datePublished': '2026-12-22', 'dateModified': env['TODAY'], 'mainEntityOfPage': site + a['url'],
            'about': {'@type': 'Thing', 'name': f'{a["maker_en"]} {a.get("latin", a["name"])}' if a['geo'] != 'atr72' else a['name']},
            'author': {'@type': 'Organization', 'name': 'sectools.tw', 'url': 'https://sectools.tw/'},
            'publisher': {'@type': 'Organization', 'name': 'sectools.tw', 'url': 'https://sectools.tw/'}}]
    return shell(env, a['url'], title, a['desc'], body, lds, image)


def scale_line(a):
    """用熟悉的東西換算：台北捷運高運量一節車廂 23.5 公尺太冷門，改用 12 公尺大客車與樓層。"""
    buses, floors = a['length'] / 12, round(a['height'] / 3)
    return (f'從機鼻到機尾 {m1(a["length"])} 公尺，大約是 {buses:.1f} 台 12 公尺的大客車頭尾相接。'
            f'尾翼頂端離地 {m1(a["height"])} 公尺，差不多 {floors} 層樓高。')


# ───── 索引頁 ─────
CLUES = [('a380', 0, '四具引擎，兩層窗戶', '上層窗戶一路排到機尾', None), ('747-8', 0, '前段隆起一塊', '駕駛艙在二樓', None),
         ('a350-900', 0, '戴著黑眼罩', 'A350，或是 A330neo', None), ('787-9', 0, '引擎尾端有鋸齒', '又沒有豎起來的小翼', None),
         ('777-300er', 1, '每側六顆主輪', '翼尖平平削尖', None), ('737-800', 0, '引擎底部是扁的', '尾翼前還有背鰭', None),
         ('a320neo', 0, '小飛機，翼尖往上翹', '引擎又圓又大', None), ('atr72', 0, '有螺旋槳', '機翼在窗戶上面', None)]


def index(env):
    icon, site = env['icon'], env['SITE']
    first = BY_GEO['a350-900']
    seen = {'a380': '國外航空', '747-8': '國外航空', 'g650': '私人飛機', 'concorde': '博物館'}
    board = ''
    for letter, title, en, note in CONCOURSES:
        rows = ''
        for a in FLEET:
            if a['gate'][0] != letter:
                continue
            who = '・'.join(n.replace('中華航空', '華航').replace('航空', '') if n != '台灣虎航' else '虎航' for n, *_ in a['taiwan']) or seen[a['geo']]
            rows += (f'<li><a href="{a["url"]}" data-plane-id="{a["geo"]}"><b class="flap stop">{a["gate"]}</b>'
                     f'<span class="type"><b class="flap" lang="en">{a.get("latin", a["name"]).upper().replace("NEO", "neo")}</b><small>{a["maker"] if a["geo"] != "concorde" else "協和號"}</small></span>'
                     f'<span class="num">{m1(a["length"])}<small>公尺</small></span><span class="num seats">{a["seats"]}<small>席</small></span>'
                     f'<span class="num">{km(a["range_km"])}<small>公里</small></span><span class="who">{who}{icon("yoke") + "<i>可駕駛</i>" if a.get("play") else ""}</span>{icon("chevron")}</a></li>')
        board += sign(letter, title, en, note, 'h3', f' id="{letter}"') + f'<ol>{rows}</ol>'
    clues = ''
    for geo, n, t, d, _ in CLUES:
        a = BY_GEO[geo]
        x, z, w = a['spots'][n][:3]
        clues += f'<li><a href="{a["url"]}"><i class="porthole" style="{crop(a, x, z, w)}"></i><h3>{t}</h3><p>{d}</p><strong>{icon("forward")}{a["name"]}</strong></a></li>'
    data = {a['geo']: dict(gate=a['gate'], name=a['name'], full=a['full'], url=a['url'], img=a['img'], L=a['length'], H=a['height'], span=a['span'],
                           seats=a['seats'], range=a['range_km'], speed=a['speed'], mtow=a['mtow'], door=a['shape']['geo']['doors'][0][0], sill=round(a['shape']['geo']['doors'][0][1] - .55, 2)) for a in FLEET}
    pick = lambda k, sel: f'<label>{"第一架" if k == "a" else "第二架"}<select data-pick="{k}">' + ''.join(f'<option value="{a["geo"]}"{" selected" if a["geo"] == sel else ""}>{a["name"]}</option>' for a in FLEET) + '</select></label>'
    x, y = BY_GEO['a321neo'], BY_GEO['777-300er']
    rows = [('機長', lambda q: f'{m1(q["length"])} 公尺'), ('翼展', lambda q: f'{m1(q["span"])} 公尺'), ('機高', lambda q: f'{m1(q["height"])} 公尺'), ('座位', lambda q: f'{q["seats"]} 席'),
            ('航程', lambda q: f'{km(q["range_km"])} 公里'), ('最大起飛重量', lambda q: q['mtow'])]
    table = ''.join(f'<tr><td>{fn(x)}</td><th scope="row">{n}</th><td>{fn(y)}</td></tr>' for n, fn in rows)
    ids = (' data-lane="a"', ' data-lane="b"')
    title = '飛機機型圖鑑：14 種客機怎麼分辨，尺寸、座位、航程比一比｜資安航空'
    desc = '從桃園機場認識 14 種客機：A320neo、A321neo、737、A330、A350、787、777、747、A380、ATR 72、G650 與協和號。同比例插圖、辨認方法、航程雷達，還有台灣哪家航空公司在飛。'
    body = f"""<div class="stand lobby" style="{size(first)}">
{apron(first)}
{env['masthead']('/fleet/')}
<header class="arrival">
  <div class="eyebrow"><i></i>TPE　／　GATES A1–D3</div>
  <h1 class="zh">機隊圖鑑</h1>
  <p>14 種飛機停在窗外，走近一架，看懂它。</p>
</header>
{jet(first)}
<img class="crew" src="/assets/fleet/ground.svg" alt="">
<i class="mullions" aria-hidden="true"></i>
</div>
<section class="desk" aria-label="窗外這一架">
  <b class="tile" data-w="gate">{first['gate']}</b>
  <p aria-live="polite"><strong data-w="full">{first['full']}</strong><small>機長 <span data-w="L">{m1(first['length'])}</span> 公尺。窗外每架飛機都是同一個比例。</small></p>
  <button type="button" data-step="-1" aria-label="上一架">{icon("chevron", "glyph back")}</button>
  <button type="button" data-step="1" aria-label="下一架">{icon("chevron")}</button>
  <a class="go" data-w="url" href="{first['url']}">走近看{icon("forward")}</a>
</section>
<section class="board">
  <header><h2>{icon("depart")}停靠中</h2><p>桃園時間 <time id="clock">--:--</time></p></header>
  <p class="cols" aria-hidden="true"><span>登機門</span><span>機型</span><span>機長</span><span class="seats">座位</span><span>航程</span><span class="who">在哪裡看得到</span></p>
  {board}
</section>
<main>
<section class="spot clues">
  <h2>坐在候機室，怎麼認飛機</h2>
  <p>先數引擎，再看翼尖，最後看機鼻和輪子。八個線索，桃園常見的客機大多分得出來。</p>
  <ol>{clues}</ol>
</section>
<section class="apart" id="compare">
  <h2>把兩架停在一起</h2>
  <p>選兩架飛機，用同一把尺量。直線之間相隔 10 公尺。</p>
  <div class="picks">{pick('a', 'a321neo')}{pick('b', '777-300er')}</div>
  {ruler(x, y, ids)}
  <table class="versus"><caption class="sr">兩架飛機的規格對照</caption><tbody>{table}</tbody></table>
</section>
{ticket(icon, '想親手開飛機嗎', '遊戲裡有 A320、777 和商務噴射機可以開，從桃園飛往東京、大阪或沖繩。', '開始飛行')}
</main>
<script type="application/json" id="fleetData">{json.dumps(data, ensure_ascii=False)}</script>"""
    lds = [crumbs(site, ('飛向日本', '/'), ('機隊圖鑑', '/fleet/')),
           {'@context': 'https://schema.org', '@type': 'CollectionPage', 'name': '機隊圖鑑', 'description': desc, 'url': site + '/fleet/', 'inLanguage': 'zh-Hant', 'dateModified': env['TODAY'],
            'publisher': {'@type': 'Organization', 'name': 'sectools.tw', 'url': 'https://sectools.tw/'},
            'mainEntity': {'@type': 'ItemList', 'numberOfItems': len(FLEET), 'itemListElement': [
                {'@type': 'ListItem', 'position': n + 1, 'name': a['full'], 'url': site + a['url']} for n, a in enumerate(FLEET)]}}]
    return shell(env, '/fleet/', title, desc, body, lds, '/assets/fleet/og/fleet.jpg')


def build(env):
    d = os.path.join(env['ROOT'], 'assets', 'fleet')
    os.makedirs(d, exist_ok=True)
    def write(name, text):
        with open(os.path.join(d, name), 'w', encoding='utf-8') as f:
            f.write(text)
    for a in FLEET:
        write(a['slug'] + '.svg', Side(a['shape']).svg())
        write(a['slug'] + '-top.svg', plan(a['shape']))
        write(a['slug'] + '-side.svg', side_line(a['shape']))
    write('horizon.svg', horizon())
    write('bridge.svg', bridge())
    write('ground.svg', ground_crew())
    return [index(env)] + [detail(env, i) for i in range(len(FLEET))]
