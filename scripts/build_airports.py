"""機場即時起降看板：產生 /airport/ 與四座機場頁（中英文）。由 build_pages.py 呼叫。

跑道長度、標高與年份為公開資料；head 是跑道 A 端的真方位（用來判斷起降方向與畫雷達圖）。
"""
import json, math, os

PORTS = [
    dict(code='TPE', icao='RCTP', slug='taoyuan', lat=25.0777, lon=121.2328, zh='桃園機場', en='Taoyuan Airport', full_zh='臺灣桃園國際機場', full_en='Taiwan Taoyuan International Airport',
         runways=[('05L/23R', 3660), ('05R/23L', 3800)], head=50, ends=('05', '23'), elev=32, opened=1979, site='https://www.taoyuan-airport.com/',
         types=['airbus-a350-900', 'boeing-777-300er', 'airbus-a321neo', 'airbus-a330-900'],
         story_zh=[('兩條平行的跑道', '北跑道 05L/23R 長 3,660 公尺，南跑道 05R/23L 長 3,800 公尺。兩條方向相同，所以看板上常常一邊有飛機進場，另一邊也有飛機剛起飛。'),
                   ('1979 年接手國際線', '機場在 1979 年 2 月 26 日啟用，接手原本由松山機場負責的國際航班。遊戲裡的資安航空 ST 123 也從這裡出發。')],
         story_en=[('Two parallel runways', 'The north runway, 05L/23R, is 3,660 m long. The south runway, 05R/23L, is 3,800 m. They point the same way, so the board often shows arrivals and departures at the same time.'),
                   ('Taking over in 1979', 'The airport opened on February 26, 1979 and took over international flights from Songshan. In our game, SecTools Airlines flight ST 123 departs from here.')]),
    dict(code='TSA', icao='RCSS', slug='songshan', lat=25.0694, lon=121.5525, zh='松山機場', en='Songshan Airport', full_zh='臺北松山機場', full_en='Taipei Songshan Airport',
         runways=[('10/28', 2605)], head=95, ends=('10', '28'), elev=5, opened=1936, site='https://www.tsa.gov.tw/',
         types=['atr-72-600', 'airbus-a330-300', 'boeing-787-9', 'boeing-737-800'],
         story_zh=[('市區裡的一條跑道', '松山只有一條 2,605 公尺的跑道，起飛和降落輪流使用。機場就在臺北市區，附近的街道常能看到飛機低空經過。'),
                   ('1936 年就在這裡', '前身是 1936 年啟用的臺北飛行場，比桃園機場早了四十多年。現在以國內線為主，也有飛往東京羽田、首爾金浦等地的班機，並與空軍共用。')],
         story_en=[('One runway in the city', 'Songshan has a single 2,605 m runway shared by takeoffs and landings. It sits inside Taipei, so low-flying aircraft are a common sight on nearby streets.'),
                   ('Here since 1936', 'It began as Taihoku Airfield in 1936, more than forty years before Taoyuan opened. Most flights today are domestic, with some to cities such as Tokyo Haneda and Seoul Gimpo. The air force shares the field.')]),
    dict(code='KHH', icao='RCKH', slug='kaohsiung', lat=22.5771, lon=120.35, zh='高雄機場', en='Kaohsiung Airport', full_zh='高雄國際機場', full_en='Kaohsiung International Airport',
         runways=[('09/27', 3150)], head=90, ends=('09', '27'), elev=9, opened=1965, site='https://www.kia.gov.tw/',
         types=['airbus-a321neo', 'boeing-737-800', 'airbus-a320neo', 'atr-72-600'],
         story_zh=[('東西向的跑道', '高雄機場只有一條 3,150 公尺的跑道，正東正西擺放。從西邊進場的飛機會先飛過海面，再越過港區降落。'),
                   ('大家習慣叫它小港機場', '前身是日治時期的飛行場，1965 年改為民用，1969 年升格為國際航空站。機場位在小港區，因此有了這個名字。')],
         story_en=[('A runway from east to west', 'Kaohsiung has one 3,150 m runway that points due east and west. Aircraft arriving from the west cross the sea, then the harbor area, before landing.'),
                   ('Locals call it Siaogang Airport', 'It started as a Japanese-era airfield, opened to civil flights in 1965 and became an international airport in 1969. The nickname comes from Siaogang, the district around it.')]),
    dict(code='RMQ', icao='RCMQ', slug='taichung', lat=24.2647, lon=120.6208, zh='台中機場', en='Taichung Airport', full_zh='臺中國際機場', full_en='Taichung International Airport',
         runways=[('18/36', 3659)], head=0, ends=('36', '18'), elev=203, opened=2004, site='https://www.tca.gov.tw/',
         types=['atr-72-600', 'airbus-a321neo', 'boeing-737-800', 'airbus-a320neo'],
         story_zh=[('四座裡位置最高的', '機場在大肚台地上，標高 203 公尺，是這四座機場裡最高的。跑道長 3,659 公尺，和桃園的北跑道幾乎一樣長。'),
                   ('從清泉崗基地開始', '這裡原本是清泉崗空軍基地，2004 年 3 月 5 日開始民航服務，取代較靠近市區的水湳機場。現在仍與空軍共用。')],
         story_en=[('The highest of the four', 'The airport stands on the Dadu Plateau, 203 m above sea level, the highest of these four. Its 3,659 m runway is almost exactly as long as Taoyuan’s north runway.'),
                   ('It began as an air base', 'This was Ching Chuan Kang Air Base. Civil flights started on March 5, 2004, replacing Shuinan Airport closer to downtown. The air force still shares the field.')]),
]
COMPASS = [('北', 'north'), ('東北', 'northeast'), ('東', 'east'), ('東南', 'southeast'), ('南', 'south'), ('西南', 'southwest'), ('西', 'west'), ('西北', 'northwest')]
def compass(deg, en): return COMPASS[round(deg / 45) % 8][en]


ARRIVE = ('<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" transform="rotate(40 12 9.5)" '
          'd="M1 10L3.500 9L7.400 12L11 10.500L5 4L7.500 3L16.100 8.400L19 7.200C23.300 5.500 24.200 9.200 20.700 10.600L6 16.700Z"/><path d="M3 21.500H21"/></svg>')


# ───── 插圖：每座機場的地平線 ─────
def tower(x, y, h):
    """塔台：底座在 (x, y)，高 h。"""
    return (f'<path class="wall" d="M{x - 11} {y}l3-{h - 42}h16l3 {h - 42}z"/><path class="wall2" d="M{x} {y}v-{h - 42}h8l3 {h - 42}z"/>'
            f'<path class="cab" d="M{x - 25} {y - h + 12}l6 24h38l6-24z"/><path class="win" d="M{x - 21} {y - h + 15}l4 15h34l4-15z"/>'
            f'<path class="cab" d="M{x - 29} {y - h + 12}l8-8h42l8 8z"/><path class="line" d="M{x} {y - h + 4}v-22"/><circle class="beacon" cx="{x}" cy="{y - h - 20}" r="3.5"/>')


def blocks(items, y):
    """市區樓房：(x, 寬, 高)。窗戶在晚上會亮。"""
    o = []
    for n, (x, w, h) in enumerate(items):
        o.append(f'<path class="{"city" if n % 2 else "city2"}" d="M{x} {y}v-{h}h{w}v{h}z"/>')
        o += [f'<path class="pane" d="M{x + 8 + c * 13} {y - h + 11 + r * 16}h6v8h-6z"/>' for r in range(int((h - 18) / 16)) for c in range(int((w - 8) / 13)) if (n * 7 + r * 5 + c * 3) % 4 < 2]
    return ''.join(o)


def terminal(x, y, w):
    """航廈：弧形屋頂與一整排玻璃。"""
    bays = ''.join(f'<path class="line" d="M{x + i} {y}v-46"/>' for i in range(26, w - 10, 26))
    return (f'<path class="wall" d="M{x} {y}v-50h{w}v50z"/><path class="win" d="M{x + 8} {y - 6}v-36h{w - 16}v36z"/>{bays}'
            f'<path class="cab" d="M{x - 18} {y - 48}q{w * .25:.0f}-46 {w * .5 + 18:.0f}-30t{w * .5 + 18:.0f} 22v10z"/>')


def turbine(x, y, h, n):
    return f'<path class="wall" d="M{x - 3} {y}l1.500-{h}h3l1.500 {h}z"/><g class="rotor" style="--n:{n}s;transform-origin:{x}px {y - h}px"><path class="wall" d="M{x} {y - h}l-3-14 3-34 3 34z"/><path class="wall" d="M{x} {y - h}l-3-14 3-34 3 34z" transform="rotate(120 {x} {y - h})"/><path class="wall" d="M{x} {y - h}l-3-14 3-34 3 34z" transform="rotate(240 {x} {y - h})"/></g>'


def crane(x, y):
    return f'<path class="steel" d="M{x} {y}l10-92M{x + 52} {y}l-10-92M{x + 6} {y - 46}h40M{x - 46} {y - 92}h150M{x + 26} {y - 122}l-72 30M{x + 26} {y - 122}l78 30M{x + 26} {y - 92}v-30"/>'


CROP = {'TPE': '520 30 760 300', 'TSA': '420 30 760 300', 'KHH': '150 30 800 300', 'RMQ': '270 30 760 300'}   # 索引卡片的取景
def scene(kind, plane=True):
    y = 232
    if kind == 'TPE':
        far = '<path class="far" d="M0 232v-58q120-50 260-34t250-20 240 28 270-40 280 36 300-14v102z"/>'
        near = ('<path class="mid" d="M0 232v-30q200-26 420-10t460-8 720 6v42z"/><path class="pond" d="M70 226q70-12 150-3 40 7-20 9H84q-34-1-14-6zM318 229q50-9 112-1 20 4-20 5h-80q-26-1-12-4z"/>'
                + terminal(560, y, 330) + terminal(1010, y, 250) + tower(950, y, 158))
    elif kind == 'TSA':
        far = '<path class="far" d="M0 232v-70q90-60 190-44t190-46 220 60 230-26 260 40 250-34 260 30v90z"/>'
        near = (blocks([(40, 66, 92), (106, 48, 128), (160, 74, 74), (246, 52, 110), (300, 80, 86), (392, 46, 140), (440, 70, 98)], y)
                + blocks([(1060, 62, 104), (1124, 48, 146), (1176, 78, 88), (1262, 54, 122), (1320, 70, 78), (1400, 50, 132), (1452, 86, 96)], y) + terminal(600, y, 290) + tower(980, y, 132))
    elif kind == 'KHH':
        far = '<path class="sea" d="M0 232v-44h1600v44z"/><path class="far" d="M0 190q60-46 150-38t150 38zM1180 190q110-34 230-20t190 20z"/><path class="ship" d="M330 188l12 14h118l16-20h-34v-16h-18v16h-40v-8h-34v14z"/>'
        near = crane(120, y) + crane(236, y) + blocks([(1210, 60, 108), (1274, 46, 150), (1326, 74, 84), (1410, 52, 124), (1466, 90, 92)], y) + terminal(600, y, 330) + tower(962, y, 144)
    else:
        far = '<path class="far" d="M0 232v-84q80-26 150-60l70-34 66 44 78-54 92 72 80-34 110 66 120-52 96 40 90-62 84 58 120-46 110 66 90-36 244 60v56z"/>'
        near = '<path class="mid" d="M0 232v-34h470q40 0 70-14h560q40 0 80 16h420v32z"/>' + turbine(110, 206, 104, 7) + turbine(230, 208, 88, 9) + turbine(344, 206, 108, 8) + turbine(1330, 206, 96, 8.5) + turbine(1460, 208, 110, 7.5) + terminal(640, y, 250) + tower(960, y, 150)
    lamps = ''.join(f'<circle class="lamp" cx="{x}" cy="262" r="3"/>' for x in range(30, 1600, 64))
    dash = ''.join(f'<path class="dash" d="M{x} 290h56"/>' for x in range(20, 1600, 116))
    sock = '<g class="sock"><path class="line" d="M1000 262v-46"/><path class="cone" d="M1000 217l44 5v9l-44 6z"/></g>'
    jet = '<g class="lander"><image href="/assets/fleet/airbus-a321neo.svg" width="236" height="72" x="0" y="0"/></g>' if plane else ''
    return f'<svg class="scene" viewBox="{"0 0 1600 330" if plane else CROP[kind]}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">{far}{near}<path class="grass" d="M0 232h1600v98H0z"/><path class="strip" d="M0 268h1600v44H0z"/>{lamps}{dash}{sock}{jet}</svg>'


# ───── 雷達圖 ─────
RANGE = 40   # 公里
def radar(p, en):
    R, C, k = 278, 300, 278 / RANGE
    t = lambda zh, eng: eng if en else zh
    a = math.radians(p['head'])
    ux, uy = math.sin(a), -math.cos(a)
    o = [f'<svg class="radar" id="radar" viewBox="0 0 600 600" role="img" aria-label="{t(p["zh"] + "周圍 40 公里的飛機位置", "Aircraft within 40 km of " + p["en"])}"><circle cx="{C}" cy="{C}" r="{R}" class="scope"/>']
    for deg in range(0, 360, 30):
        s, c = math.sin(math.radians(deg)), math.cos(math.radians(deg))
        o.append(f'<path class="spoke" d="M{C + 14 * s:.1f} {C - 14 * c:.1f}L{C + R * s:.1f} {C - R * c:.1f}"/>')
    for d in (10, 20, 30):
        o.append(f'<circle cx="{C}" cy="{C}" r="{d * k:.1f}" class="ring"/><text class="mark" x="{C + d * k * .5 + 5:.1f}" y="{C + d * k * .866 + 15:.1f}">{d} km</text>')
    for (zh, eng), x, y in ((('北', 'N'), C, 46), (('東', 'E'), 558, 306), (('南', 'S'), C, 568), (('西', 'W'), 42, 306)):
        o.append(f'<text class="mark pole" x="{x}" y="{y}" text-anchor="middle">{t(zh, eng)}</text>')
    o.append(f'<path class="sweep" d="M{C} {C}L{C} {C - R}A{R} {R} 0 0 1 {C + R * math.sin(.62):.1f} {C - R * math.cos(.62):.1f}Z"/>')
    o.append(f'<path class="final" d="M{C - ux * 20 * k:.1f} {C - uy * 20 * k:.1f}L{C + ux * 20 * k:.1f} {C + uy * 20 * k:.1f}"/>')
    n = len(p['runways'])
    for i, (_, length) in enumerate(p['runways']):
        off = (i - (n - 1) / 2) * 11
        x, y, h = C - uy * off, C + ux * off, length / 1000 * k / 2
        o.append(f'<path class="rwy" d="M{x - ux * h:.1f} {y - uy * h:.1f}L{x + ux * h:.1f} {y + uy * h:.1f}"/>')
    for q in PORTS:
        dx, dy = (q['lon'] - p['lon']) * math.cos(math.radians(p['lat'])) * 111.32, (q['lat'] - p['lat']) * 111.32
        if q is not p and math.hypot(dx, dy) < RANGE - 3:
            o.append(f'<g class="other"><circle cx="{C + dx * k:.1f}" cy="{C - dy * k:.1f}" r="5"/><text x="{C + dx * k:.1f}" y="{C - dy * k + 26:.1f}" text-anchor="middle">{q["code"]}</text></g>')
    o.append('<g id="blips"></g></svg>')
    return ''.join(o)


def build(env):
    from build_fleet import shell, crumbs, ticket, FLEETS
    icon, site, urls = env['icon'], env['SITE'], []
    extra = f'<link rel="stylesheet" href="/assets/airport.css?v={env["V"]}">\n<script>document.documentElement.dataset.sky=(h=>h<5||h>=18.5?"night":h<7?"dawn":h<16.5?"day":"dusk")((Date.now()/36e5+8)%24)</script>\n<script type="module" src="/js/airport.js?v={env["V"]}"></script>\n'

    def foot(en):
        return ('''<p>Made and maintained by <a href="https://sectools.tw/tools">sectools.tw</a> · <a href="/en/">Fly to Japan</a> · <a href="https://gacha-sho.sectools.tw/">Airlines Gacha</a></p>
  <p>Flight data © <a href="https://www.adsb.lol/" rel="noopener">adsb.lol</a> contributors, licensed under <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noopener">ODbL 1.0</a>. Airport figures come from Wikipedia and SkyVector, checked in December 2026.</p>
  <p>Not affiliated with any airport or airline. Do not use for navigation. The artwork is our own and simplified.</p>''' if en else
                '''<p>由 <a href="https://sectools.tw/tools">sectools.tw</a> 製作與維護・<a href="/">飛向日本</a>・<a href="https://gacha-sho.sectools.tw/">資安航空扭蛋</a></p>
  <p>航班資料 © <a href="https://www.adsb.lol/" rel="noopener">adsb.lol</a> 貢獻者，採 <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noopener">ODbL 1.0</a> 授權。機場數據整理自 Wikipedia 與 SkyVector，2026 年 12 月查閱。</p>
  <p>本站與各機場、航空公司無關，不可用於飛航用途。插圖為本站繪製，經過簡化。</p>''')

    def write(en, path, title, desc, body, lds, image, port):
        urls.append(shell(env, en, path, title, desc, body, lds, image, foot=foot(en), extra=extra, attrs=f'class="manual fleet port" data-port="{port}"'))

    for en in (False, True):
        t = lambda zh, eng: eng if en else zh
        pre = t('', '/en')
        fleet = {a['slug']: a for a in FLEETS[en]}
        status = f'<p class="status" id="status" data-kind="wait" role="status"><i></i><span>{t("正在連線", "Connecting")}</span></p>'
        play = lambda name: ticket(icon, t, t('看完別人飛，換你飛', 'Now fly one yourself'), t(f'從桃園起飛，前往東京、大阪或沖繩。約五分鐘一趟。', 'Take off from Taoyuan for Tokyo, Osaka or Okinawa. A trip takes about five minutes.'), t('開始飛行', 'Start flying'))

        # ── 單一機場 ──
        for p in PORTS:
            name, full = p[t('zh', 'en')], p[t('full_zh', 'full_en')]
            path = f'/airport/{p["slug"]}/'
            longest = max(l for _, l in p['runways'])
            figures = [('IATA', p['code'], ''), ('ICAO', p['icao'], ''), (t('跑道', 'Runways'), len(p['runways']), t('條', '')), (t('最長跑道', 'Longest runway'), f'{longest:,}', t('公尺', 'm')),
                       (t('標高', 'Elevation'), p['elev'], t('公尺', 'm')), (t('民航啟用', 'Civil flights since') if p['code'] in ('RMQ', 'KHH') else t('啟用', 'Opened'), p['opened'], t('年', ''))]
            rows = 6 if p['code'] == 'TPE' else 3
            blank = '<li><a><span class="leaf" aria-hidden="true">' + '<i>&nbsp;</i>' * 7 + '</span><span class="who"></span><b></b></a></li>'
            half = lambda key, ic, title, col: f'<div class="half"><h2>{ic}{title}</h2><p class="heads"><span>{t("航班", "Flight")}</span><span>{t("航空公司與機型", "Airline and aircraft")}</span><span>{col}</span></p><ol id="{key}">{blank * rows}</ol></div>'
            signs = ''.join(f'<li><b class="tile">{e}</b><p>{t(f"機頭朝{compass(h, 0)}，由{compass(h + 180, 0)}往{compass(h, 0)}起降", f"Aircraft land and take off toward the {compass(h, 1)}")}</p></li>' for e, h in ((p['ends'][0], p['head']), (p['ends'][1], (p['head'] + 180) % 360)))
            tiles = ''.join(f'<a href="{pre}/fleet/{s}/" data-type="{s}"><img src="/assets/fleet/{s}-side.svg" alt="" width="220" height="70" loading="lazy"><strong>{fleet[s]["name"]}</strong><small>{t("認識這款飛機", "About this aircraft")}</small></a>' for s in p['types'])
            others = ''.join(f'<a href="{pre}/airport/{q["slug"]}/"><b>{q["code"]}</b><span>{q[t("zh", "en")]}</span></a>' for q in PORTS if q is not p)
            title = t(f'{name}即時起降看板｜進場、起飛航班與起降方向｜資安航空', f'{name} live board ({p["code"]}) | Arrivals, departures and runway direction | SecTools Airlines')
            desc = t(f'{full}（{p["code"]}）即時起降看板：哪些航班正在進場、誰剛起飛、現在往哪個方向起降，並用雷達圖顯示機場周圍 40 公里的飛機。免費、免下載。',
                     f'Live board for {full} ({p["code"]}): see which flights are landing, which just took off and which runway direction is in use, with a radar view of aircraft within 40 km.')
            body = f"""
<div class="hall" data-code="{p['code']}">
{env['masthead'](pre + path)}
<header class="welcome">
  <p class="trail"><a href="{pre}/live/">{t('即時航班', 'Live flights')}</a><a href="{pre}/airport/">{t('機場看板', 'Airport boards')}</a></p>
  <h1><b class="tile">{p['code']}</b>{name}</h1>
  <p class="lead">{t(f'{full}的即時起降看板。', f'Live arrivals and departures at {full}.')}</p>
  {status}
</header>
<aside class="wind" id="wind" aria-live="polite"><b class="tile" data-end>{icon('aircraft')}</b><p><small>{t('現在的起降方向', 'Current direction')}</small><strong data-way>{t('判斷中', 'Checking')}</strong><span data-why>{t('等待低空的飛機', 'Waiting for low aircraft')}</span></p></aside>
{scene(p['code'])}
</div>
<section class="solari" aria-label="{t('起降看板', 'Arrivals and departures')}">
  <div class="halves">{half('in', ARRIVE, t('進場中', 'Arriving'), t('抵達約', 'Lands in'))}{half('out', icon('depart'), t('剛起飛', 'Just departed'), t('高度', 'Altitude'))}</div>
  <p class="taxi" id="taxi"></p>
  <p class="aside">{t(f'看板依飛機的位置、航向與升降率推估，不是機場公告的時刻。接機或搭機請看<a href="{p["site"]}" rel="noopener">機場官網</a>。', f'This board is estimated from aircraft position, heading and vertical speed. It is not the published schedule. For pickups or travel, check the <a href="{p["site"]}" rel="noopener">official airport site</a>.')}</p>
</section>
<main>
<section class="scopeRow">
  <div>{radar(p, en)}</div>
  <div>
    <h2>{t('機場周圍 40 公里', 'Within 40 km')}</h2>
    <p class="key"><span class="k1">{t('進場', 'Arriving')}</span><span class="k2">{t('起飛', 'Departing')}</span><span class="k3">{t('經過', 'Passing')}</span></p>
    <p>{t('飛機逆風起降比較省跑道，所以風向一變，整座機場就會換方向。', 'Aircraft land and take off into the wind to use less runway, so the whole airport switches direction when the wind changes.')}</p>
    <ol class="ends">{signs}</ol>
    <a class="go" href="{pre}/live/#apt-{p['code'].lower()}">{t('在地圖上看', 'Open the live map')}{icon('forward')}</a>
  </div>
</section>
</main>
<dl class="figures">{''.join(f'<div><dt>{a}</dt><dd>{b}{f"<small>{c}</small>" if c else ""}</dd></div>' for a, b, c in figures)}</dl>
<main>
<section class="story"><h2>{t(f'認識{name}', f'About {name}')}</h2><div>{''.join(f'<h3>{a}</h3><p>{b}</p>' for a, b in p[t('story_zh', 'story_en')])}
<table><thead><tr><th>{t('跑道', 'Runway')}</th><th>{t('長度', 'Length')}</th><th>{t('方向', 'Direction')}</th></tr></thead><tbody>{''.join(f'<tr><th>{r}</th><td>{l:,} {t("公尺", "m")}</td><td>{way(p, en)}</td></tr>' for r, l in p['runways'])}</tbody></table></div></section>
<section class="seen"><h2>{t('這裡常見的機型', 'Aircraft you may see here')}</h2><div class="tiles">{tiles}</div></section>
{play(name)}
</main>
<nav class="ports" aria-label="{t('其他機場', 'Other airports')}">{others}</nav>
"""
            lds = [crumbs(site, (t('即時航班', 'Live flights'), pre + '/live/'), (t('機場看板', 'Airport boards'), pre + '/airport/'), (name, pre + path)),
                   {'@context': 'https://schema.org', '@type': 'WebPage', 'name': title, 'description': desc, 'url': site + pre + path, 'inLanguage': t('zh-Hant', 'en'), 'dateModified': env['TODAY'],
                    'about': {'@type': 'Airport', 'name': full, 'iataCode': p['code'], 'icaoCode': p['icao'], 'url': p['site'], 'geo': {'@type': 'GeoCoordinates', 'latitude': p['lat'], 'longitude': p['lon']}}}]
            write(en, path, title, desc, body, lds, f'/assets/airport/{t("", "en/")}{p["slug"]}.jpg', p['code'])

        # ── 索引 ──
        qas = [(t('看板的資料從哪裡來？', 'Where does the data come from?'),
                t('飛機會用 ADS-B 廣播自己的位置，由 adsb.lol 的志工接收站收集。我們約每 1 至 3 分鐘取得一次，再依位置、航向與升降率推估誰在進場、誰剛起飛。', 'Aircraft broadcast their position by ADS-B, and volunteer receivers for adsb.lol collect it. We fetch it every one to three minutes, then estimate who is landing and who just left from position, heading and vertical speed.')),
               (t('和機場官網的時刻表有什麼不同？', 'How is this different from the official schedule?'),
                t('官網顯示表定與預計時間，這裡顯示現在真的在附近飛的飛機。接機、轉機請以機場或航空公司公告為準。', 'The official site lists scheduled and expected times. This page shows aircraft that are flying nearby right now. For pickups and connections, rely on the airport or airline.')),
               (t('為什麼找不到某一班？', 'Why is a flight missing?'),
                t('飛機可能還沒靠近、飛得太低收不到訊號，或沒有開啟 ADS-B。軍機多半不會出現。', 'It may still be far away, too low to be received, or not broadcasting ADS-B. Military aircraft usually do not appear.')),
               (t('跑道號碼是什麼意思？', 'What do runway numbers mean?'),
                t('號碼是跑道的磁方位除以 10。05 大約朝 50 度，也就是東北方；反過來就是 23。桃園有兩條平行跑道，所以再加上 L（左）和 R（右）。', 'The number is the runway’s magnetic heading divided by ten. Runway 05 points to about 50 degrees, or northeast, and the other end is 23. Taoyuan has two parallel runways, so L (left) and R (right) are added.'))]
        title = t('台灣機場即時起降看板｜桃園、松山、高雄、台中機場｜資安航空', 'Taiwan airport live boards | Taoyuan, Songshan, Kaohsiung and Taichung | SecTools Airlines')
        desc = t('一次看桃園、松山、高雄、台中四座機場的即時起降：現在有幾架進場、誰剛起飛、往哪個方向起降。免費、免下載。', 'Live arrivals and departures at Taoyuan, Songshan, Kaohsiung and Taichung airports, with the runway direction in use. Free, with nothing to download.')
        cards = ''.join(f"""<a class="portCard" href="{pre}/airport/{p['slug']}/" data-card="{p['code']}">{scene(p['code'], False)}<span class="who"><b class="tile">{p['code']}</b><strong>{p[t('zh', 'en')]}<small data-way>{t('判斷中', 'Checking')}</small></strong></span>
<span class="nums"><span><em data-in>–</em>{t('進場', 'arriving')}</span><span><em data-out>–</em>{t('起飛', 'departing')}</span><span><em data-ground>–</em>{t('地面', 'on ground')}</span></span></a>""" for p in PORTS)
        body = f"""
<div class="hall index">
{env['masthead'](pre + '/airport/')}
<header class="welcome">
  <p class="trail"><a href="{pre}/live/">{t('即時航班', 'Live flights')}</a></p>
  <h1>{t('機場起降看板', 'Airport boards')}</h1>
  <p class="lead">{t('四座機場，現在誰在降落、誰剛起飛。', 'Who is landing and who just left, at four airports.')}</p>
  {status}
</header>
</div>
<section class="solari cards">{cards}</section>
<main>
<section class="story"><h2>{t('怎麼看這個看板', 'How to read the boards')}</h2><div>{''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q, a in qas)}</div></section>
{play('')}
</main>
"""
        lds = [crumbs(site, (t('即時航班', 'Live flights'), pre + '/live/'), (t('機場看板', 'Airport boards'), pre + '/airport/')),
               {'@context': 'https://schema.org', '@type': 'FAQPage', 'inLanguage': t('zh-Hant', 'en'), 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in qas]}]
        write(en, '/airport/', title, desc, body, lds, f'/assets/airport/{t("", "en/")}airports.jpg', '')
    return urls


def way(p, en):
    a, b = compass(p['head'] + 180, en), compass(p['head'], en)
    return f'{a.capitalize()}–{b}' if en else f'{a}－{b}'
