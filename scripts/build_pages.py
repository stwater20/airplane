#!/usr/bin/env python3
"""更新首頁與英文大廳、攻略、航線、FAQ、機隊圖鑑和 sitemap.xml。用法：python3 -I scripts/build_pages.py"""
import json, os, re, sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_routes import ROUTES, build as build_routes, gallery, shelf, image_path, alternates, preview_tags

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SITE = 'https://airplane.sectools.tw'
TODAY = '2026-12-23'
ROUTES_UPDATED = '2026-12-29'

HREFLANG = (f'<link rel="alternate" hreflang="zh-Hant" href="{SITE}/">\n'
            f'<link rel="alternate" hreflang="en" href="{SITE}/en/">\n'
            f'<link rel="alternate" hreflang="x-default" href="{SITE}/">\n')

# 即時航班：Cloudflare Worker 接上 /api/live 之後改成 True，才會出現在選單與網站地圖
LIVE_READY = True

NAV = [('/fleet/', '機隊圖鑑'), ('/guide/', '遊戲攻略'), ('/route/', '航線介紹'), ('/faq/', '常見問題')]
if LIVE_READY:
    NAV.insert(1, ('/live/', '即時航班'))


def icon(name, cls='glyph'):
    return f'<svg class="{cls}" aria-hidden="true"><use href="/assets/airline.svg#{name}"/></svg>'


def masthead(path):
    en = path.startswith('/en/')
    home = path in ('/', '/en/')
    name = 'SecTools' if en else '資安航空'
    subtitle = 'AIRLINES' if en else 'SECTOOLS AIRLINES'
    brand = f'<img src="/assets/mark.svg?v=2" width="50" height="45" alt=""><span>{name}<small>{subtitle}</small></span>'
    brand = f'<button class="wordmark brandPill">{brand}</button>' if home else f'<a class="wordmark" href="{"/en/" if en else "/"}">{brand}</a>'
    links = ''.join(f'<a href="{u}"' + (' aria-current="page"' if u == path or u in ('/fleet/', '/route/') and path.startswith(u) or u == '/live/' and path.startswith('/airport/') else '') + f'>{label}</a>' for u, label in NAV)
    if en:
        here = lambda u: ' aria-current="page"' if path.startswith(u) else ''
        guide = f'<a href="/en/fleet/"{here("/en/fleet/")}>Fleet guide</a>' + (f'<a href="/en/live/"{here(("/en/live/", "/en/airport/"))}>Live flights</a>' if LIVE_READY else '')
        links = guide + ('<button data-open="guideEn">How to play</button><a href="/en/route/">Destinations</a><button data-open="faqEn">FAQ</button>' if home else f'<a href="/en/route/"{here("/en/route/")}>Destinations</a><a href="/en/">Fly to Japan</a>')
    url, lang, donate, menu = (path[3:], '繁中', 'Donate', 'Menu') if en else ('/en' + path if path.startswith(('/fleet/', '/live/', '/airport/', '/route/')) else '/en/', 'English', '贊助', '選單')
    return f"""<header class="masthead">
  {brand}
  <nav class="headLinks" id="headLinks">{links}</nav>
  <a class="locale" href="{url}">{icon("globe")}{lang}</a>
  <a class="donate" href="https://sectools.tw/{'en/' if en else ''}support" target="_blank" rel="noopener noreferrer">{icon("cup")}{donate}</a>
  <button class="navToggle" aria-label="{menu}" aria-controls="headLinks" aria-expanded="false">{icon("menu")}</button>
</header>"""


def panorama(home=False):
    motion = ('<i class="haze"></i><i class="flock"><span></span><span></span><span></span></i>'
              if home else '')
    return f"""<div class="panorama" aria-hidden="true">
    <i class="sunrise"></i><i class="cloudBank"></i>
    <i class="mount"></i><i class="coast"></i><i class="landmark"></i>
    {motion}<i class="airliner"></i><i class="grain"></i>
  </div>"""


def terminal(en):
    def t(zh, eng):
        return eng if en else zh

    short = {'NRT':('成田','Narita'), 'HND':('羽田','Haneda')}
    destinations = [(r['code'], slug, *short.get(r['code'], r['city'])) for slug,r in ROUTES.items()]
    cards = ''.join(f'<button class="destCard" data-dest="{code}"><img class="dIcon" src="/assets/postcards/{scene}.svg" alt=""><b>{t(zh,eng)}</b></button>' for code,scene,zh,eng in destinations)
    planes = [('narrow','a320','空中巴士 A320','Airbus A320','窄體客機，操控均衡','Balanced narrow-body'),
              ('wide','b777','波音 777','Boeing 777','廣體客機，飛行平穩','Stable wide-body'),
              ('biz','business','商務噴射機','Business jet','小巧靈活，轉向迅速','Quick and agile'),
              ('paper','paper','紙飛機','Paper plane','隱藏機型','Secret aircraft')]
    fleet = ''.join(f'<button data-plane="{key}" class="{"hidden" if key == "paper" else ""}">{icon(symbol, "profile")}<b>{t(name,title)}</b><small>{t(info,detail)}</small></button>' for key,symbol,name,title,info,detail in planes)
    def row(box, symbol, title, label):
        return f'<button class="optionRow" data-open="{box}">{icon(symbol)}{title}<strong id="{label}"></strong>{icon("chevron", "glyph arrow")}</button>'

    return f"""<main id="menu" class="home" data-city="NRT">
<div class="gate">
  {panorama(home=True)}
  {masthead('/en/' if en else '/')}
  <div class="concourse">
    <div class="poster">
      <div class="eyebrow"><i></i>TAIPEI　／　JAPAN</div>
      <h1>{t('飛向日本', 'Fly to Japan')}</h1>
      <p>{t('從松山或桃園起飛，親手駕駛或自動遊覽。', 'Depart from Songshan or Taoyuan. Fly your way.')}</p>
      <div class="quick">
        <button id="previewBtn" aria-pressed="false">{icon("apron")}<span>{t('3D 停機坪','3D preview')}</span></button>
        <button id="winterBtn" data-open="winter" hidden><svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2 3.8 16.8M9.4 4.4 12 6.6l2.6-2.2M9.4 19.6 12 17.4l2.6 2.2M3.9 10.6l3.2-1-.7-3.3M20.1 13.4l-3.2 1 .7 3.3M20.1 10.6l-3.2-1 .7-3.3M3.9 13.4l3.2 1-.7 3.3"/></svg><span>{t('聖誕夜航','Christmas flight')}</span></button>
      </div>
    </div>
    <section class="ticket" aria-label="{t('登機證','Boarding pass')}">
      <div class="stub">
        <div class="stubHead"><span>{icon('depart','jet')} BOARDING PASS</span><b>ST 123</b></div>
        <div class="airports" aria-live="polite">
          <button id="changeOrigin" data-open="origins" aria-haspopup="dialog" aria-label="{t('變更出發機場','Change departure')}">
            <strong id="originCode">TPE</strong><svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 9 7 7 7-7"/></svg>
            <small id="originName">{t('台灣桃園','Taipei Taoyuan')}</small>
          </button>
          <div class="flightPath"><span id="flightDistance"></span><i>{icon('aircraft','jet')}</i></div>
          <div><strong id="arrivalCode">NRT</strong><small id="arrivalName">{t('東京成田','Tokyo Narita')}</small></div>
        </div>
        <div class="fiction"><span>{t("虛構航班｜僅供遊戲模擬","Fictional flight · Simulation only")}</span>
          <button data-open="sharePlan"><svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V2M7 7l5-5 5 5M6 10H4v11h16V10h-2"/></svg>{t("分享行程","Share")}</button>
        </div>
      </div>
      <div class="booking">
        <div class="bookingTitle"><b>{t('目的地','Destination')}</b><span>{icon("clock")}<span id="destInfo"></span></span></div>
        <div class="destCards" role="group" aria-label="{t('目的地','Destination')}">{cards}</div>
        {row("fleet","sideview",t("選擇機型","Aircraft"),"aircraftLabel")}
        {row("modes","yoke",t("飛行模式","Flight mode"),"modeLabel")}
        {row("journey","route",t("航線任務","Itinerary"),"chapterLabel")}
        {row("preferences","sliders",t("飛行設定","Settings"),"conditions")}
        <button id="startBtn"><span>{t("開始飛行","Start flight")}</span>{icon("forward")}</button>
      </div>
    </section>
    <div class="lounge">
      <button data-open="challenge">{icon("daily")}<b>{t("今日挑戰","Daily flight")}</b><small id="dailySummary"></small></button>
      <button data-open="hangar">{icon("hangar")}<b>{t("機庫與扭蛋","Hangar")}</b><small><span class="coinBal">0</span> {t("金幣","coins")}</small></button>
      <button data-open="passport">{icon("passport")}<b>{t("旅行護照","Passport")}</b><small id="distanceSummary"></small></button>
    </div>
  </div>
  <footer class="ground">
    <span>{icon("trophy")} {t("最佳分數","Best score")} <b class="bestVal">0</b></span>
    <button id="seeRoutes">{t('探索航線','Explore routes')} <svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg></button>
    <button data-open="about">{t("製作與資料來源","Credits")}</button>
    <a target="_blank" rel="noopener" href="https://gacha-sho.sectools.tw/">{t("資安航空扭蛋","Airlines Gacha")} {icon("out")}</a>
  </footer>
</div>
{shelf(en)}
</main>
<dialog id="origins" aria-labelledby="originTitle">
  <button class="dismiss" aria-label="{t('關閉','Close')}"><svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 18 18M18 6 6 18"/></svg></button>
  <h2 id="originTitle">{t('選擇出發機場','Choose departure')}</h2>
  <button data-origin="TPE"><b>TPE</b><span>{t('台灣桃園國際機場','Taiwan Taoyuan')}<small>RCTP　/　{t('跑道','Runway')} 05R</small></span>{icon('depart','jet')}</button>
  <button data-origin="TSA"><b>TSA</b><span>{t('台北松山機場','Taipei Songshan')}<small>RCSS　/　{t('跑道','Runway')} 10</small></span>{icon('depart','jet')}</button>
  <p>{t('兩座機場都可飛往六個日本目的地。遊戲里程依目的地計算。','Both airports serve all six fictional routes. Game mileage depends on the destination.')}</p>
</dialog>
<dialog id="sharePlan" aria-labelledby="shareTitle">
  <button class="dismiss" aria-label="{t('關閉','Close')}"><svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 18 18M18 6 6 18"/></svg></button>
  <h2 id="shareTitle">{t('分享行程','Share your flight')}</h2>
  <div class="printCard">
    <img id="shareArt" width="720" height="405" alt="">
    <b id="shareCity"></b><p id="shareDetails"></p>
    <small>{t('虛構航班｜僅供遊戲模擬','Fictional flight · Simulation only')}</small>
  </div>
  <p>{t('連結只帶入飛行設定。隱藏機型與支線依對方的解鎖進度開放。','The link carries flight settings only. Secret aircraft and detours depend on the recipient’s unlocks.')}</p>
  <input id="planUrl" aria-label="{t('行程連結','Flight link')}" readonly>
  <div class="shareButtons">
    <button id="copyPlan" class="btn primary">{t('複製連結','Copy link')}</button>
    <button id="saveCard" class="btn gray">{t('下載明信片','Save postcard')}</button>
  </div>
  <output id="shareStatus" aria-live="polite"></output>
</dialog>
<dialog id="fleet" aria-labelledby="fleetTitle">
  <button class="dismiss" aria-label="{t("關閉","Close")}"><svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 18 18M18 6 6 18"/></svg></button>
  <h2 id="fleetTitle">{t("選擇機型","Aircraft")}</h2><div class="options">{fleet}</div>
  <p>{t('<a href="/fleet/">看機隊圖鑑，認識 14 種飛機</a>', '<a href="/en/fleet/">Meet 14 aircraft in the fleet guide</a>')}</p>
</dialog>
<dialog id="winter" aria-labelledby="winterTitle">
  <img class="scene" src="/assets/winter/sleigh.jpg" width="1200" height="600" loading="lazy" alt="{t('夕陽下的雪地上空，資安航空客機追上由馴鹿拉著的雪橇','An airliner catches up with a reindeer sleigh over snowy ground at sunset')}">
  <button class="dismiss" aria-label="{t("關閉","Close")}"><svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 18 18M18 6 6 18"/></svg></button>
  <h2 id="winterTitle">{t("聖誕夜航","Christmas flight")}</h2>
  <p>{t("桃園難得下雪。傍晚起飛，跟著禮物穿過圓環，入夜後降落在點著燈的東京成田。","It is snowing in Taoyuan for once. Take off at sunset, follow the gifts through the rings, and land among the lights of Tokyo Narita.")}</p>
  <dl>
    <dt>{t("任務","Mission")}</dt><dd>{t("爬升時連續穿過 3 環，追上前方的雪橇。","Fly through 3 rings in a row while climbing to catch the sleigh ahead.")}</dd>
    <dt>{t("獎勵","Reward")}</dt><dd><i class="paint"></i>{t("完成航班，獲得限定塗裝「聖誕紅」。","Finish the flight to receive the Christmas red livery.")}</dd>
    <dt>{t("期間","Dates")}</dt><dd>{t("每年 12 月 1 日至 1 月 10 日","December 1 to January 10, every year")}</dd>
  </dl>
  <p id="winterNote"></p>
  <button class="btn primary" id="winterStart">{t("出發","Take off")}</button>
</dialog>
<dialog id="about" aria-label="{t("製作與資料來源","Credits")}">
  <button class="dismiss" aria-label="{t("關閉","Close")}"><svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 18 18M18 6 6 18"/></svg></button>
  <h2>SecTools Airlines</h2>
  <p>{t("設計與維護","Made by")} <a href="https://sectools.tw/tools">sectools.tw</a></p>
  <p>{t("地形","Terrain")} · USGS SRTM / GMTED2010, NOAA ETOPO1 (Mapzen / AWS Terrain Tiles)<br>{t("地表影像","Imagery")} · NASA Blue Marble (NASA GIBS)</p>
  <p>{t("部分觀景區與機場周邊採用真實道路與建築輪廓。缺少高度的建築以面積估算，外牆與植栽由遊戲繪製。","Selected districts and airport surroundings use mapped streets and building footprints. Missing heights are estimated from footprint area. Façades and vegetation are simulated.")}</p>
  <p>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> · <a href="https://docs.protomaps.com/basemaps/downloads" target="_blank" rel="noopener">Protomaps</a><br><a href="/tiles/streets/" target="_blank" rel="noopener">{t("下載街景圖資","Download street data")} · ODbL 1.0</a></p>
  <p>{t("本遊戲與 NASA、USGS、NOAA 無關，亦未獲其背書。僅供娛樂，不可用於真實飛航。","This game is unaffiliated with NASA, USGS and NOAA. For entertainment only. Never use it for navigation.")}</p>
</dialog>"""


def page(path, lang, title, desc, h1, eyebrow, lead, body, ld, cta='開始飛行', href='/', image='', image_height=630):
    url = SITE + path
    en = lang == 'en'
    share = preview_tags(SITE, image or image_path(path), h1, title, desc, image_height)
    alt_links = alternates(SITE, 'route/') if path in ('/route/', '/en/route/') else ''
    if not en and path in ('/guide/', '/faq/'):
        body += '<section class="card"><h2>航線與拍照練習</h2>' + gallery(False) + '</section>'
    crumbs = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': 'Fly to Japan' if en else '飛向日本', 'item': SITE + ('/en/' if en else '/')},
        {'@type': 'ListItem', 'position': 2, 'name': h1, 'item': url}]}
    lds = ''.join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>\n' for x in [crumbs] + ld)
    html = f"""<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta name="author" content="sectools.tw">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="{url}">
{alt_links}
<meta property="og:type" content="article">
<meta property="og:locale" content="{'en_US' if en else 'zh_TW'}">
<meta property="og:site_name" content="sectools.tw">
<meta property="og:url" content="{url}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
{share}
<meta name="theme-color" content="#d0e6da">
<link rel="icon" href="/assets/mark.svg?v=2" type="image/svg+xml">
<link rel="stylesheet" href="/assets/terminal.css?v=5">
<link rel="stylesheet" href="/assets/site.css?v={TODAY}-4">
<link rel="stylesheet" href="/assets/routes.css?v=2">
<script defer src="/js/navigation.js?v=2"></script>
{lds}</head>
<body class="manual">
<div class="cover">
{panorama()}
{masthead(path)}
<header class="hero">
  <div class="eyebrow"><i></i>{eyebrow}</div>
  <h1>{h1}</h1>
  <p>{lead}</p>
  <small>{'Fictional flight · Simulation only' if en else '虛構航班｜僅供遊戲模擬'}</small>
  <a class="cta" href="{href}">{cta}{icon("forward")}</a>
</header>
</div>
<main>
{body}
<section class="card" style="text-align:center">
  <h2>{'Ready for takeoff?' if en else '準備好起飛了嗎？'}</h2>
  <p class="muted">{'Play for free in your browser on a phone or computer.' if en else '免費、免下載，手機和電腦瀏覽器直接玩。'}</p>
  <a class="cta" href="{href}">{cta}</a>
</section>
</main>
<footer>
  <p>由 <a href="https://sectools.tw/tools">sectools.tw</a> 製作與維護・<a href="https://gacha-sho.sectools.tw/">資安航空扭蛋</a></p>
  <p>地形來自 USGS SRTM / GMTED2010、NOAA ETOPO1（Mapzen / AWS Terrain Tiles），地表影像來自 NASA Blue Marble（NASA GIBS）。本遊戲與 NASA、USGS、NOAA 無關，亦未獲其背書。</p>
  <p>本遊戲僅供娛樂，不可用於真實飛航。</p>
</footer>
</body>
</html>
"""
    if en:
        html = re.sub(r'<footer>.*?</footer>', '<footer><p>Made by <a href="https://sectools.tw/tools">sectools.tw</a> · <a href="/en/fleet/">Fleet guide</a></p><p>Fictional flights for entertainment only. Never use this game for navigation.</p></footer>', html, flags=re.S)
    out = os.path.join(ROOT, path.strip('/'), 'index.html')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'w', encoding='utf-8') as f:
        f.write(html)
    return url


def faq_ld(qas):
    return {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [
        {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in qas]}


urls = [SITE + '/']

# ── 遊戲攻略 ──
guide_steps = [
    ('選擇目的地與機型', '點登機證左側的出發代碼切換松山或桃園，再從成田、羽田、大阪、沖繩、福岡和札幌中選一站。展開「飛行設定」，可選隨景點變換的「沿途光影」，也可指定日出、白天、夕陽或夜晚，也可在「起飛流程」選擇「登機與滑行」或「直接起飛」。想先認識飛機，到<a href="/fleet/">機隊圖鑑</a>看尺寸、航程與辨認方法。'),
    ('選擇飛行模式', '點「飛行模式」。想玩穿環，選「輕鬆飛行」。想專心看風景，選「自動觀光」，飛機會自行起飛、穿環和降落。想隱藏介面、聽風聲與音樂，選「療癒飛行」，機組會沿途替你拍照。想親自控制油門和起落架，選「專業模式」，展開操作指南查看各項按鍵。'),
    ('從停機位到跑道', '輕鬆飛行、自動觀光與療癒飛行都能從登機開始。登機完成後，飛機後推、啟動引擎，沿滑行道前往跑道。機組在滑行途中示範安全須知，飛機會先在跑道外等候，再進入跑道對正起飛。想從跑道開始，選「直接起飛」。今日挑戰與專業模式固定從跑道開始。'),
    ('對準圓環', '輕鬆飛行會自動起飛。爬升與進場各有 8 個圓環，先沿金幣的方向飛，接近圓環時把手指往起點收，避免轉過頭。'),
    ('拍下沿途風景', '主線有三站，支線有四站。巡航時會切到地標跟拍視角，自動觀光時選好的靠窗座位會保留。每站有 14 秒，按下拍照可得 100 分，等指針進入金色區域再拍可得 300 分。每站計分一次。'),
    ('從落地到靠站', '下降到離地 120 公尺時，飛機會自動對正跑道。接地後自動煞車，從左側出口離開跑道，沿滑行道前往 S2 停機位。六座日本機場的 S2 都是遊戲裡的虛構機位。停妥後就能查看成績、下載旅途相片。回到「旅行護照」還能查看里程、紀念章與攝影圖鑑。'),
]
guide_body = '<section class="card"><h2>第一次飛行</h2>' + ''.join(
    f'<h3>{i + 1}. {t}</h3><p>{d}</p>' for i, (t, d) in enumerate(guide_steps)) + '</section>'
guide_body += '''<section class="card"><h2>飛行與觀景操作</h2><table>
<tr><th>手機</th><td>按住畫面拖曳。也可在設定選「按鈕操控」，或在支援的裝置上按手機圖示啟用傾斜操控。</td></tr>
<tr><th>鍵盤</th><td>用方向鍵或 W A S D 控制方向。按 <kbd>P</kbd> 暫停或繼續。看到略過按鈕時，按空白鍵或 Enter 可略過目前階段。</td></tr>
<tr><th>穿環準星</th><td>手動穿環時，跟拍和駕駛艙的白色準星會依當下航向與速度預估穿越位置。變成薄荷綠代表目前在命中範圍內，轉彎、爬升和亂流都會改變落點。</td></tr>
<tr><th>自動穿環</th><td>按指南針或 <kbd>O</kbd> 切換。穿環時拖曳或按方向鍵就能接手。在自由環繞視角，拖曳只會轉動鏡頭，按方向鍵或關閉自動飛行即可接手。</td></tr>
<tr><th>療癒飛行</th><td>按工具列的播放圖示或 <kbd>I</kbd> 開啟。輕觸畫面或再按 <kbd>I</kbd> 恢復介面，飛機會繼續自動飛行。</td></tr>
<tr><th>切換視角</th><td>按攝影機旁的箭頭直接選擇視角。按攝影機或 <kbd>C</kbd> 可依序切換跟拍、機翼、駕駛艙等視角。</td></tr>
<tr><th>靠窗座位</th><td>開啟自動飛行或飛越地標時，從視角選單選擇左窗或右窗。左側可看見沿途地標。點窗邊選單的四角圖示隱藏介面，輕觸畫面恢復。</td></tr>
<tr><th>廣播聲音</th><td>按暫停，展開「廣播聲音與試聽」，可以聽林機長的問候、小晴介紹本趟航程、塔台的起飛許可和高度提示。按喇叭或 <kbd>V</kbd> 開關英文配音。關閉配音後仍有字幕。</td></tr>
<tr><th>自由環繞</th><td>自動觀光或飛越地標時，從跟拍視角按兩次攝影機或 <kbd>C</kbd>。拖曳可環繞機身，雙指開合或滑鼠滾輪可縮放。專業模式也能使用。</td></tr>
<tr><th>拍照</th><td>工具列的相機或 <kbd>F</kbd> 可拍下目前視角。使用地標跟拍或左窗視角拍攝可獲得觀景分數，等指針進入金色區間再拍可得 300 分。</td></tr>
</table></section>
<section class="card"><h2>航線任務</h2>
<p>點「航線任務」選擇行程。飛行途中按暫停可查看進度，落地時結算獎勵。</p>
<h3>穿越雨幕 · 250 分</h3><p>選動態天氣或雨天。爬升遇到陣雨時，提前對準第 4 環，在亂流中小幅修正方向並穿過藍環。</p>
<h3>追上雪橇 · 250 分</h3><p>只在<a href="/winter/">聖誕夜航</a>出現，取代「穿越雨幕」。爬升時連續穿過 3 環就能追上。</p>
<h3>航線探索 · 300 分</h3><p>同一趟飛行中，每一站都要拍下照片。支線多一站，別忘了留意空服員的提示。</p>
<h3>低空飛越 · 250 分</h3><p>進場的最後三環，至少穿過兩環，並在穿環時讓機翼左右傾斜不超過 10°。</p></section>
<section class="card"><h2>旅行護照</h2>
<p>抵達目的地可取得城市紀念章，累計里程可從見習飛行員一路升到榮譽機長，共六級。支線依累計里程解鎖。沖繩 650 公里、大阪 1,700 公里、羽田 2,120 公里、福岡 2,600 公里、成田 3,500 公里、札幌 4,800 公里。</p>
<p>自動觀光和療癒飛行也有里程。從跳關選單切換階段會放棄本趟紀錄、里程與紀念章。今日挑戰固定飛主線。</p>
<p>攝影圖鑑在此瀏覽器保存十八個景點各自最新的一張相片。若要長期保留，請點開相片下載。</p></section>
<section class="card"><h2>怎樣拿高分？</h2><div class="grid">
<div class="tile"><b>連續命中</b>每環 100 分，連續穿環的倍率最高 ×5。從中心穿過可得 PERFECT，另加 100 分。</div>
<div class="tile"><b>藍色圓環</b>每段第 4 環讓下一環得分加倍，第 8 環另加 300 分。穿過藍環後 5 秒內，金幣的分數也會加倍。</div>
<div class="tile"><b>照顧乘客</b>轉彎別太急。亂流時保持平穩可得 200 分，落地時乘客滿意度最高再加 500 分。</div>
<div class="tile"><b>今日挑戰</b>每天指定同一條航線、A320、天氣和圓環排列。啟用自動穿環或從跳關選單切換階段，仍可獲得金幣，分數不列入紀錄。</div>
</div></section>
<section class="card"><h2>機庫與扭蛋</h2><p>資安航空的綠色標準塗裝可免費使用。另有 8 款收藏塗裝，每次花 300 金幣轉扭蛋。抽到重複款會退回 100 金幣。在機庫點選已收藏的塗裝，下次出發時就能看到。</p></section>'''
howto = {'@context': 'https://schema.org', '@type': 'HowTo', 'name': '如何玩「飛向日本」飛行小遊戲',
         'step': [{'@type': 'HowToStep', 'name': t, 'text': d} for t, d in guide_steps]}
urls.append(page('/guide/', 'zh-Hant', '飛向日本遊戲攻略｜自動觀光、穿環、拍照與今日挑戰',
                 '學會切換自動飛行、瞄準圓環和使用機翼視角，完成航線任務、累計里程並解鎖觀景支線。手機和鍵盤都能操作。',
                 '遊戲攻略', '資安航空・飛行手冊', '從松山或桃園出發，跟著金幣穿過圓環，沿途拍照，收集城市紀念章。', guide_body, [howto]))

# ── 聖誕夜航（冬季活動）──
winter_qas = [
    ('聖誕夜航什麼時候可以飛？', '首頁的「聖誕夜航」按鈕每年 12 月 1 日到 1 月 10 日出現，以台灣時間為準。活動期間以外，從本頁的按鈕進入仍然可以飛。'),
    ('怎麼拿到「聖誕紅」塗裝？', '完成一次聖誕夜航並平安落地就會送出，自動觀光和療癒飛行也算。使用跳關選單切換階段則不會取得。塗裝存在這個瀏覽器裡，之後可在「機庫與扭蛋」切換。'),
    ('其他航線也能下雪嗎？', '可以。打開首頁的「飛行設定」，天氣選「下雪」，六條航線和專業模式都適用。'),
    ('桃園機場真的會下雪嗎？', '平地幾乎不會。遊戲裡的雪景是節慶設定，航班也是虛構的。'),
]
winter_body = '''<section class="card"><img class="shot" src="/assets/winter/sleigh.jpg" width="1200" height="600" alt="夕陽下的雪地上空，資安航空客機追上由六隻馴鹿拉著的雪橇">
<h2>跟著雪橇飛東京</h2>
<p>傍晚的桃園難得飄雪，跑道兩旁的雪松點了燈。起飛後，原本的金幣換成一路排開的禮物。再往前看，有人正駕著雪橇趕路。</p>
<p>航程約五分鐘，依序飛過積雪的台北 101、夕陽下的富士山和入夜的東京晴空塔，最後降落在點著聖誕燈的成田機場。</p></section>
<section class="card"><h2>怎麼追上雪橇</h2>
<h3>1. 沿著禮物對準圓環</h3><p>爬升段共有 8 個圓環。穿過第 1 環後，雪橇會出現在前方。</p>
<h3>2. 連續穿過 3 環</h3><p>每命中一環，雪橇就近一些。中途錯過會被拉開，重新累積即可。</p>
<h3>3. 收下禮物</h3><p>追上時可得 300 金幣，任務在落地時再加 250 分。</p>
<p>想輕鬆看風景，出發前把飛行模式改成「自動觀光」或「療癒飛行」，飛機會自己穿環追上去。</p></section>
<section class="card"><h2>限定獎勵</h2><div class="grid">
<div class="tile"><b>聖誕紅塗裝</b>第一次完成聖誕夜航時取得，不占扭蛋的八款收藏。</div>
<div class="tile"><b>雪橇快遞</b>追上雪橇後解鎖的成就。</div>
<div class="tile"><b>初雪</b>在下雪天自行駕駛並完成航班的成就，六條航線都可以。</div>
<div class="tile"><b>東京紀念章與里程</b>和一般航班一樣累計，跳關則不計。</div>
</div></section>
<section class="card"><h2>常見問題</h2>''' + ''.join(f'<h3>{q}</h3><p>{a}</p>' for q, a in winter_qas) + '''
<p>更多操作說明請看<a href="/guide/">遊戲攻略</a>，想認識飛機可以逛<a href="/fleet/">機隊圖鑑</a>。</p></section>'''
urls.append(page('/winter/', 'zh-Hant', '聖誕節飛行小遊戲｜聖誕夜航：在雪中從桃園飛往東京｜資安航空',
                 '免費的聖誕節網頁遊戲。從下雪的桃園機場起飛，跟著禮物穿過圓環、追上馴鹿雪橇，飛過積雪的台北 101 與富士山，降落在點燈的成田機場。',
                 '聖誕夜航', '資安航空・冬季限定', '桃園難得下雪。傍晚起飛，追上前方的雪橇，入夜後降落東京。', winter_body, [faq_ld(winter_qas)],
                 cta='搭乘聖誕夜航', href='/?event=winter', image='/assets/winter/sleigh.jpg', image_height=600))

# ── 航線介紹 ──
route_body = '''<section class="card"><h2>六條觀景航線</h2>
<p>輕鬆飛行、自動觀光與療癒飛行都會飛過台北 101。接下來的景點由目的地和支線決定，每站都有一次拍照加分的機會。</p>
''' + gallery(False) + '''
<h3>東京成田 · NRT</h3><p>從台北 101 轉往富士山。等雪頂移到機身上方再按快門，入夜後從東京的街廓間找到晴空塔。「隅田川花見」支線在入夜前飛過櫻堤與紅橋。遊戲里程約 2,180 公里。</p>
<h3>大阪關西 · KIX</h3><p>飛過台北 101 後，看屋久島的山稜延伸入海。飛越明石海峽大橋時，試著把兩座橋塔一起收進畫面。「神戶港夜航」支線會接著飛往點燈的港灣。遊戲里程約 1,720 公里。</p>
<h3>沖繩那霸 · OKA</h3><p>從台北 101 飛向慶良間群島，選「東北角追日」支線還會先經過龜山島。接著沿沖繩西海岸觀察淺灘與深海的色差。切換機翼視角，可以看到海岸線從機翼下方掠過。遊戲里程約 650 公里。</p>
<h3>東京羽田 · HND</h3><p>從橫濱港的摩天輪飛到亮燈的東京鐵塔。選「富士山繞飛」可在日落前多看一站雪頂。</p>
<h3>福岡 · FUK</h3><p>從鹿兒島灣的櫻島向北，沿海岸尋找福岡塔。「阿蘇山巡遊」會帶你繞過九州中部的山稜。</p>
<h3>札幌新千歲 · CTS</h3><p>越過函館灣，循大通公園找札幌電視塔。「支笏湖暮光」能在入夜前拍攝湖岸。</p>
<p class="muted">主線有三個拍照點，支線有四個，段落間會直接轉場。專業模式使用完整航路，沒有穿環或拍照計分。</p></section>
<section class="card"><h2>桃園飛成田範例</h2><table>
<tr><th>出發</th><td>臺灣桃園國際機場（TPE / RCTP），遊戲使用 05R 跑道起飛</td></tr>
<tr><th>抵達</th><td>東京成田國際機場（NRT / RJAA），遊戲使用 34L 跑道 ILS 進場</td></tr>
<tr><th>直線距離</th><td>約 2,180 公里（約 1,180 海里）</td></tr>
<tr><th>航程時間參考</th><td>約 3 小時，依風向與航路而定，僅作為遊戲背景資料</td></tr>
<tr><th>遊戲時間</th><td>從跑道出發，自動觀光約 5 分鐘，輕鬆飛行約 6 分鐘。從登機開始多約 2 分鐘</td></tr>
</table></section>
<section class="card"><h2>地形與場景</h2><p>山脈與海岸使用公開高程資料與 NASA Blue Marble 地表影像。台北信義、東京隅田川、橫濱港等觀景區與八座機場周邊，依 <a href="/tiles/streets/">OpenStreetMap 街景圖資</a> 繪製道路、建築外框與岸線。部分樓高為估算值，地標造型、外牆與植栽經過美術調整。</p></section>
<section class="card"><h2>出發與抵達機場</h2>
<h3>台北松山機場</h3><p>從市區的 10 跑道向東起飛。點登機證上的出發代碼，就能在松山與桃園之間切換。</p>
<h3>臺灣桃園國際機場</h3><p>台灣最主要的國際機場，有兩條平行跑道（05L/23R、05R/23L）。遊戲裡會看到停機坪上的飛機、空橋、地勤車輛，以及在跑道旁揮手道別的地勤人員。</p>
<h3>東京成田國際機場</h3><p>位於千葉縣，是東京的主要國際門戶之一。遊戲中從南方經房總半島對準 34L 跑道，以 ILS 儀器進場降落。</p>
<h3>大阪關西國際機場</h3><p>建在大阪灣的海上人工島，跑道四面環海。遊戲中從西南方的海面進場 06R 跑道。</p>
<h3>沖繩那霸機場</h3><p>沖繩的主要機場，緊鄰海岸。遊戲中從北方沿海岸進場 18 號跑道。</p>
<h3>東京羽田機場</h3><p>沿著東京灣飛向 34L 跑道，留意海岸邊的燈光。</p>
<h3>福岡機場</h3><p>從海面轉向福岡市區的 16L 跑道。</p>
<h3>新千歲機場</h3><p>越過北海道南側海岸，向北對準 01L 跑道。</p></section>'''
urls.append(page('/route/', 'zh-Hant', '松山、桃園飛日本｜六條模擬航線與拍照攻略｜飛向日本',
                 '從松山（TSA）或桃園（TPE）出發的虛構航班。比較東京成田、羽田、大阪、沖繩、福岡與札幌的遊戲里程、觀景地標與拍照時機。',
                 '台北飛日本航線', 'TSA · TPE　/　JAPAN', '從松山或桃園出發，選一座日本機場。每條航線都有專屬的拍照景點與支線，航班僅供遊戲模擬。',
                 route_body, [{'@context': 'https://schema.org', '@type': 'Article', 'headline': '台北飛日本航線介紹',
                               'author': {'@type': 'Organization', 'name': 'sectools.tw', 'url': 'https://sectools.tw/'},
                               'publisher': {'@type': 'Organization', 'name': 'sectools.tw'}, 'datePublished': '2026-11-04', 'dateModified': ROUTES_UPDATED,
                               'inLanguage': 'zh-Hant', 'mainEntityOfPage': SITE + '/route/'}]))

# ── 常見問題 ──
qas = [
    ('這是真實航班嗎？', '這是虛構航班，僅供遊戲模擬。登機證、飛行時間與航線安排都屬於遊戲內容，無法用來訂位、登機或查詢實際班機。'),
    ('「飛向日本」要錢嗎？需要下載嗎？', '完全免費，不需要下載或註冊，用手機或電腦的瀏覽器打開 airplane.sectools.tw 就能玩。'),
    ('手機怎麼操作？', '直拿與橫拿都可以。拖曳即可轉向，也能在設定改成方向按鈕，或使用支援的手機傾斜操控。'),
    ('只想看風景，可以全程自動嗎？', '點「飛行模式」，選「自動觀光」可以自己切換鏡頭、拍照或接手操控。選「療癒飛行」會自動運鏡與拍照。輕觸畫面或按 I 可恢復介面，按 O 關閉自動穿環。'),
    ('一局要玩多久？', '從跑道開始，自動觀光與療癒飛行約 5 分鐘，輕鬆飛行約 6 分鐘。在飛行設定選「登機與滑行」會多約 2 分鐘。今日挑戰與專業模式固定從跑道出發，專業模式時間依實際操作而定。'),
    ('降落後為什麼還沒看到成績？', '輕鬆飛行、自動觀光與療癒飛行都會在落地後自動煞車，再滑回虛構的 S2 停機位。停妥後才會結算。想快一點，離開跑道後點「直接靠站」。療癒飛行要先輕觸畫面或按 I 恢復介面。'),
    ('可以飛哪些航線？', '點登機證左側的機場代碼，可選松山（TSA）或桃園（TPE）。每座機場都有飛往成田、羽田、大阪關西、沖繩那霸、福岡和札幌新千歲的虛構航班。'),
    ('如何保留照片？', '觀景時按下拍照，結算時點選相片即可下載。「旅行護照」裡的「攝影圖鑑」會在本機瀏覽器保存各景點最新一張照片，沒有上傳到伺服器。若瀏覽器不允許儲存，請在結算時直接下載。'),
    ('為什麼有分數卻沒破紀錄？', '使用自動觀光、療癒飛行、途中開啟自動穿環，或從跳關選單切換階段，都可以賺金幣，但不會更新個人或今日最佳成績。輕鬆飛行內建的自動起降不影響紀錄。'),
    ('遊戲裡的地形是真的嗎？', '山脈與海岸參考 USGS、NOAA 的公開高程資料與 NASA Blue Marble 影像。部分觀景區及八座機場周邊採用 OpenStreetMap 道路與建築輪廓。缺少樓高時以建築面積估算，外牆、植栽與機場設施為模擬場景。'),
    ('資安航空是真的航空公司嗎？', '不是。「資安航空 SecTools Airlines」是 sectools.tw 為這款遊戲設計的虛構航空公司，與任何真實航空公司無關。'),
    ('怎麼解鎖支線？', '飛抵目的地就能累計里程，滿 650、1,700、2,120、2,600、3,500、4,800 公里會依序開放沖繩、大阪、羽田、福岡、成田與札幌的觀景支線。點「航線任務」切換行程。使用跳關選單不累計里程。'),
    ('進度會保存嗎？', '里程、紀念章、金幣、塗裝、成就與最佳分數會存在你這台裝置的瀏覽器中。換裝置或清除瀏覽器資料後會重新開始。'),
    ('沒有聲音或語音廣播怎麼辦？', '請先確認裝置音量和分頁的靜音設定。輕鬆飛行和自動飛行可按喇叭或 V 開啟廣播，再按暫停，展開「廣播聲音與試聽」測試。英文配音由網站提供，不需要安裝語音包。若音檔載入失敗，仍會顯示字幕。療癒飛行與專業模式沒有客艙廣播。'),
    ('這是誰做的？', '由 sectools.tw 製作與維護，也歡迎試試同系列的「資安航空扭蛋」gacha-sho.sectools.tw。'),
]
faq_body = '<section class="card"><h2>常見問題</h2>' + ''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q, a in qas) + '</section>'
urls.append(page('/faq/', 'zh-Hant', '常見問題：免費嗎？手機能玩嗎？地形是真的嗎？｜飛向日本',
                 '「飛向日本」3D 飛行小遊戲常見問題：免費免下載、手機直拿單手操作、自動起降不易墜機、一局約 5 至 8 分鐘、真實地形資料來源與進度保存方式。',
                 '常見問題', '資安航空・服務台', '關於費用、手機操作、遊戲時間、真實地形與資料保存的常見問題。', faq_body, [faq_ld(qas)]))

# ── English ──
en_body = '''<section class="card"><h2>How to play</h2>
<p>Select the departure code to switch between Taipei Songshan and Taiwan Taoyuan. Choose from six airports in Japan. Choose a mode on your boarding pass, then press Start flight.</p>
<h3>Gate or runway?</h3><p>In Settings, select Board and taxi to start at the gate in Casual, Sightseeing or Cinematic mode. Watch the aircraft push back, start its engines and taxi as the crew gives the safety briefing. The aircraft waits short of the runway before lining up for takeoff. Select Start on runway to take off right away. Daily and Professional flights always start on the runway.</p>
<h3>Casual flight</h3><p>Takeoff and landing are automatic. Drag or use the arrow keys to fly through eight rings on the climb and eight more on approach. In chase and cockpit views, the white marker predicts where you will cross the ring at your current velocity. It turns mint green when you are on target. Aim for the center to score a PERFECT. Chain hits for up to a ×5 multiplier.</p>
<h3>Sightseeing</h3><p>The plane flies itself from the runway to your arrival stand in about five minutes. Press O to toggle automatic guidance. Steer during a ring section to take over. Assisted flights earn coins but do not set records.</p>
<h3>After touchdown</h3><p>The aircraft brakes automatically, takes a left exit and taxis to S2, a fictional stand at all six destinations. Your flight summary appears once the aircraft has parked. Tap Park now during taxi-in to go straight to the stand.</p>
<h3>Keyboard shortcuts</h3><p>Press P to pause or resume. When a skip button appears, tap it or press Space or Enter to skip the current step.</p>
<h3>Free orbit</h3><p>On autopilot or during a flyby, press C twice from chase view. Drag to orbit and pinch or scroll to zoom. Dragging in orbit keeps autopilot on. Use the arrow keys during ring sections or switch off autopilot to take over. Use the camera button or F for a snapshot. Switch to landmark view or the left window for photo points.</p>
<h3>Window seats</h3><p>On autopilot or during a flyby, open the arrow next to the video camera. Pick the left window to see landmarks or the right window for the opposite view. Tap the four corners icon to hide the controls, then tap the screen to bring them back.</p>
<h3>Announcements</h3><p>In Casual or Sightseeing mode, pause and open Voices and previews to hear Captain Lin, your cabin crew, the tower and altitude calls. The game includes English recordings for your route. Press V to toggle the announcements. Captions stay on even if a clip cannot load.</p>
<h3>Cinematic flight</h3><p>Watch the landscape with music, ambient sounds and automatic shots. Tap the screen or press I to restore the controls. The plane stays on autopilot until you take over.</p>
<h3>Professional</h3><p>Manage the throttle, gear, flaps and autopilot along a full route. Use a keyboard and open the controls guide in the mode menu.</p></section>
<section class="card"><h2>Destinations</h2><p>Casual and sightseeing flights include three short flybys. Start at Taipei 101 and continue to Tokyo Narita, Haneda, Osaka, Okinawa, Fukuoka or Sapporo. Each route has an optional fourth stop.</p>
<p>Selected city scenes and airport surroundings use <a href="/tiles/streets/">OpenStreetMap street and building data</a> with estimated heights where necessary. Press C to change views. In landmark view or at the left window, tap the camera or press F for 100 points per stop. Wait for the gold zone to earn 300 instead. Your passport keeps the latest photo of each stop in this browser. Download favorites before clearing site data.</p><p>Landing earns a city stamp and mileage, including on automated flights. The stage jump menu disables both rewards. Open Itinerary to add a fourth stop. The detours unlock at 650 km for Okinawa, 1,700 for Osaka, 2,120 for Haneda, 2,600 for Fukuoka, 3,500 for Narita and 4,800 for Sapporo.</p></section>'''
route_en = '<section class="card"><h2>Six destinations from Taipei</h2>' + gallery(True) + '<p>Choose a guide to see the photo stops, practise the shutter timing and set up your flight. The classic itinerary has three stops. A detour adds a fourth once you reach its mileage requirement.</p></section>'
route_en += en_body.split('</section>\n', 1)[1]
route_en += '<section class="card"><h2>Which flight should I choose?</h2>' + ''.join(
    f'<h3>{r["airport"][1]} · {r["km"]:,} km</h3><p>{r["tip"][1]}</p>' for r in ROUTES.values()) + '</section>'
urls.append(page('/en/route/', 'en', 'Taipei to Japan | Flight simulator routes and photo guides',
                 'Compare six fictional flights from Songshan and Taoyuan to Japan. Explore the landmarks, practise taking photos and plan a sightseeing flight from Taipei.',
                 'Routes to Japan','TSA · TPE / JAPAN','Choose a departure in Taipei and fly to one of six airports in Japan.',
                 route_en, [{'@context':'https://schema.org','@type':'CollectionPage','name':'Routes to Japan','url':SITE + '/en/route/'}],
                 cta='Plan a flight', href='/en/'))

game = Path(ROOT, 'index.html')
zh = game.read_text(encoding='utf-8')
def insert_terminal(html, en):
    fragment = '\n'.join(line for line in terminal(en).splitlines() if line.strip())
    return re.sub(r'<!-- terminal -->.*?<!-- /terminal -->',
                  lambda match: '<!-- terminal -->\n' + fragment + '\n<!-- /terminal -->', html, flags=re.S)

zh = insert_terminal(zh, False)
zh_title = '飛向日本｜松山、桃園出發的免費 3D 飛行模擬遊戲'
zh_desc = '從松山或桃園起飛，飛往東京成田、羽田、大阪、沖繩、福岡或札幌。駕駛客機穿環、拍照或自動觀光。免費 3D 飛行模擬遊戲，手機與電腦瀏覽器都能玩。所有班機皆為虛構。'
zh = re.sub('<title>.*?</title>', f'<title>{zh_title}</title>', zh)
zh = re.sub(r'<meta name="description".*?>', f'<meta name="description" content="{zh_desc}">', zh)
zh = re.sub(r'<meta property="og:title".*?(?=<script type="application/ld)', lambda _: (
    f'<meta property="og:title" content="{zh_title}">\n<meta property="og:description" content="{zh_desc}">\n' +
    preview_tags(SITE,image_path('/'),'資安航空客機飛越富士山',zh_title,zh_desc) + '\n'), zh, flags=re.S)
zh = re.sub(r'("alternateName": "SecTools Airlines Flight Simulator",).*?(?=\n  "url")',
            lambda m: m[1] + '\n  "image": "' + SITE + image_path('/') + '",', zh, flags=re.S)
game.write_text(zh, encoding='utf-8')
# 英文版共用遊戲 DOM、存檔與模組，從根目錄讀取遊戲的相對資源。
def english_game(source):
    title = 'Fly to Japan | Free 3D flight simulator | SecTools Airlines'
    description = 'Fly fictional routes from Songshan or Taoyuan to Tokyo, Osaka, Okinawa, Fukuoka or Sapporo. Take the controls or watch the scenery on autopilot in this free browser game.'
    url = SITE + '/en/'
    ld = {'@context': 'https://schema.org', '@type': 'VideoGame', 'name': 'Fly to Japan',
          'url': url, 'inLanguage': ['en', 'zh-Hant'], 'description': description,
          'genre': ['Simulation', 'Casual'], 'gamePlatform': ['Web browser', 'iOS', 'Android'],
          'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'},
          'author': {'@type': 'Organization', 'name': 'sectools.tw', 'url': 'https://sectools.tw/'}}
    ld['image'] = SITE + image_path('/en/')
    html = insert_terminal(source, True).replace('lang="zh-Hant">', 'lang="en">', 1)
    head = f"""<base href="/">
<title>{title}</title>
<meta name="theme-color" content="#d0e6da">
<meta name="description" content="{description}">
<meta name="author" content="sectools.tw">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="{url}">
{HREFLANG}<meta property="og:type" content="website">
<meta property="og:site_name" content="SecTools Airlines">
<meta property="og:locale" content="en_US">
<meta property="og:url" content="{url}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{description}">
{preview_tags(SITE, image_path('/en/'), 'SecTools Airlines flying over Mount Fuji', title, description)}
<script type="application/ld+json">{json.dumps(ld)}</script>
"""
    html = html[:html.index('<title>')] + head + html[html.index('<link rel="icon"'):]
    html = html.replace('https://sectools.tw/support', 'https://sectools.tw/en/support').replace('小額贊助','Donate')
    guide = en_body.split('</section>\n')[0]
    faq = """<h2>Flight FAQ</h2>
<h3>How long is a flight?</h3><p>From the runway, allow about six minutes for Casual or five for Sightseeing and Cinematic flights. Starting at the gate adds about two minutes. Daily and Professional flights start on the runway. Flight time in Professional mode depends on how you fly.</p>
<h3>Why is the aircraft still moving after landing?</h3><p>In Casual, Sightseeing and Cinematic modes, the aircraft brakes and taxis to fictional stand S2 before showing your results. To skip the taxi, choose Park now after leaving the runway. In Cinematic mode, tap the screen or press I to bring back the controls first.</p>
<h3>Is this a real flight?</h3><p>No. SecTools Airlines and its flights are fictional. This is a free browser game for entertainment only.</p>
<h3>Can I play on my phone?</h3><p>Yes. Drag to steer, or choose buttons in Settings. For professional mode, use a keyboard.</p>
<h3>Where is my progress saved?</h3><p>Coins, mileage and photos stay in this browser. Download your photos before clearing site data.</p>"""
    dialogs = ''.join(f'<dialog id="{key}" aria-label="{label}"><button class="dismiss" aria-label="Close"><svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 18 18M18 6 6 18"/></svg></button>{body}</dialog>\n'
                      for key,label,body in [('guideEn','How to play',guide+'</section>'),
                          ('faqEn','FAQ',faq)])
    html = html.replace('<!-- /terminal -->', dialogs)
    html = re.sub(r'<details class="settings">.*?</details>', """<details class="settings">
      <summary>Professional controls</summary>
      <p>Hold R for full thrust. At 150 kt, pull up with S or ↓. Retract the gear with G and the flaps with Z. Above 400 ft, press K, U and N for autopilot, autothrottle and navigation.</p>
      <p>Use T and Y to change time speed. On approach set ALT to 3,000 and SPD to 180, then press L for ILS.</p>
      <p>W A S D · steer<br>R / F · thrust<br>Z / X · flaps<br>Space / H · brakes / spoilers<br>C / M / P · camera / map / pause</p>
    </details>""", html, flags=re.S)
    translations = {
        '飛行設定':'Flight settings', '飛行時段':'Time of day', '沿途光影':'Scenic', '白天':'Day', '日出':'Dawn',
        '夕陽':'Sunset', '夜晚':'Night', '隨機':'Random', '天氣':'Weather', '動態':'Dynamic', '晴天':'Clear', '雨天':'Rain', '下雪':'Snow', '聖誕紅':'Christmas red',
        '沿途光影會隨觀景航段轉換時段，專業模式則維持白天。動態天氣在爬升途中帶來一場陣雨。':'Scenic lighting changes at each landmark. Professional mode stays in daylight with this option. Dynamic weather brings a shower on the climb.',
        '輕鬆飛行操控':'Casual controls','操控方式':'Controls','拖曳操控':'Drag','按鈕操控':'Buttons',
        '起飛流程':'Departure','登機與滑行':'Board and taxi','直接起飛':'Start on runway',
        '從登機開始多約 2 分鐘，可看後推、滑行與對正跑道。今日挑戰與專業模式固定從跑道出發。':'Start at the gate to see pushback, taxi and runway line-up. Allow two extra minutes. Daily and Professional flights always start on the runway.',
        '航線任務':'Itinerary','本趟任務':'Flight missions','旅行護照':'Passport','升級進度':'Rank progress','護照頁面':'Passport pages',
        '飛行紀錄':'Logbook','攝影圖鑑':'Photo album','城市紀念章':'City stamps','觀景支線與任務':'Detours and missions',
        '飛抵目的地，累計里程解鎖支線。從大廳的「航線任務」選擇行程。打勾代表已完成的任務。':'Land at your destination to earn miles and unlock detours. Choose one under Itinerary. Checkmarks indicate completed missions.',
        '旅途相片':'Your photos','每個景點保留最新一張照片。點選照片可放大與下載。':'The most recent photo of each stop is saved. Select a photo to view or download it.',
        '下載照片':'Download photo','飛行模式':'Flight mode','輕鬆飛行':'Casual',
        '自動起降與靠站。拖曳或用方向鍵穿過圓環，巡航時拍照加分。':'Takeoff, landing and parking are automatic. Drag or use the arrow keys to fly through rings. Photograph landmarks for extra points.',
        '自動觀光':'Sightseeing','自動穿環、賞景、降落與靠站。隨時可接手，保留金幣，分數不列入紀錄。':'Watch the scenery on autopilot all the way to your stand. Take over at any time. You earn coins but cannot set a record.',
        '療癒飛行':'Cinematic','全程自動，電影運鏡與輕音樂。隱藏介面，沿途自動拍照。輕觸畫面或按 I 可恢復介面。':'Watch the scenery with music and automatic photography. Tap or press I to restore the controls.',
        '專業模式':'Professional','自行操控油門、襟翼和起落架，建議使用鍵盤。':'Manage the throttle, flaps and landing gear. A keyboard is recommended.',
        '今日挑戰':'Daily flight','每天一條指定航線，使用 A320 挑戰相同的圓環排列與天氣。自動飛行和跳關不計入最佳分數。':'Fly an A320 on a new course each day. Using autopilot or skipping stages disqualifies the score.',
        '開始挑戰':'Start challenge','準備飛行中…':'Preparing for departure…','正在載入 3D 場景':'Loading the 3D world','重新載入':'Reload',
        '機庫與扭蛋':'Hangar','用飛行賺到的金幣轉扭蛋，收集限定塗裝。':'Spend the coins you earn in flight to collect liveries.','金幣':'Coins',
        '已收集':'Collected','轉一次扭蛋':'Draw a livery','資安航空標準塗裝':'SecTools standard livery',
        '成就':'Achievements','資安航空扭蛋':'Airlines Gacha','完成':'Done','關閉':'Close',
        # 飛行中的介面
        '穿環 0 / 0':'Rings 0 / 0','準備中':'Getting ready','滿意度 100%':'Comfort 100%','繫好安全帶':'Seatbelt','時速':'Speed','高度 0 ft':'Alt 0 m',
        '暫停':'Pause','切換視角':'Change view','語音廣播':'Voice','背景音樂':'Music','自動飛行':'Autopilot','跳到階段':'Skip to a stage','拍照':'Take a photo',
        '療癒飛行（I）':'Cinematic (I)','傾斜手機操控':'Tilt control','空服員・小晴':'Xiaoqing, cabin crew','輕觸畫面或按 I 恢復介面':'Tap the screen or press I to show the controls',
        '切換療癒飛行':'Switch to cinematic flight?','開啟療癒飛行':'Start cinematic flight','保留目前模式':'Keep this mode',
        '飛機會接手操控、隱藏介面並自動拍照。保留金幣與里程，本趟不列入最佳紀錄。輕觸畫面或按 I 可恢復介面。':'The plane flies itself, hides the controls and takes photos. You keep your coins and miles, but this flight will not set a record. Tap the screen or press I to show the controls again.',
        '飛行暫停':'Flight paused','繼續飛行':'Resume','結束並回到大廳':'End flight',
        '跳關不計最佳成績、里程與紀念章':'Skipping gives up records, miles and stamps','起飛':'Takeoff','爬升圓環':'Climb','巡航拍照':'Photo stops','進場降落':'Approach',
        '方向按鈕':'Direction buttons','爬升':'Climb','左轉':'Turn left','右轉':'Turn right','下降':'Descend',
        '自動駕駛 (K)':'Autopilot (K)','自動油門 (U)':'Autothrottle (U)','航路導航 (N)':'Route navigation (N)','ILS 進場 (L)':'ILS approach (L)',
        '油門+':'Thrust+','起落架':'Gear','襟翼+':'Flaps+','油門−':'Thrust−','煞車':'Brakes','襟翼−':'Flaps−','視角':'View','加速':'Time','減速板':'Spoilers',
        '鍵盤操作':'Keyboard','轉向／爬升下降':'Turn, climb, descend','或':'or','滑鼠':'Mouse','按住拖曳＝搖桿':'Hold and drag to steer','略過目前階段':'Skip current step',
        '視角・暫停':'View, pause','自動飛行・跳階段':'Autopilot, skip stage','拍照・語音・音樂':'Photo, voice, music','按':'Press','顯示／隱藏':'to show or hide',
        '地形：USGS SRTM/GMTED2010、NOAA ETOPO1（Mapzen/AWS Terrain Tiles）・地表影像：NASA Blue Marble（NASA GIBS）':'Terrain: USGS SRTM/GMTED2010, NOAA ETOPO1 (Mapzen/AWS Terrain Tiles) · Imagery: NASA Blue Marble (NASA GIBS)',
        '再飛一次':'Fly again','分享成績':'Share','機庫・扭蛋':'Hangar','查看旅行護照':'View passport','降落後來轉一顆資安航空扭蛋':'Draw a capsule at Airlines Gacha','回主選單':'Main menu',
        '喜歡嗎？看看 sectools.tw 的更多作品':'Enjoyed it? See more from sectools.tw',
    }
    # 只翻譯完整的文字節點與標籤，前後空白保留。
    def localize(match):
        return re.sub(r'(?<=>)[^<>]+(?=<)|(?<=aria-label=")[^"]+(?=")|(?<=title=")[^"]+(?=")',
                      lambda m: m[0].replace(m[0].strip(), translations.get(m[0].strip(), m[0].strip())) if m[0].strip() else m[0], match[0])
    html = re.sub(r'<body>.*</body>', localize, html, flags=re.S)
    for zh_text, en_text in (('跳過後推', 'Skip pushback'), ('略過對正', 'Skip line-up'), ('直接靠站', 'Park now'),
                             ('跳過滑行', 'Skip taxi'), ('跳過登機', 'Skip boarding'), ('略過觀景', 'Skip sightseeing'), ('跳過安全示範', 'Skip briefing')):
        assert zh_text in html
        html = html.replace(zh_text, en_text)
    html = re.sub(r'<noscript>.*?</noscript>', '<noscript>Please enable JavaScript to play Fly to Japan.</noscript>', html)
    return html


Path(ROOT, 'en', 'index.html').write_text(english_game(zh), encoding='utf-8')

urls.append(SITE + '/en/')

# ── 機隊圖鑑 ──
from build_fleet import build as build_fleet
from build_live import build as build_live
from build_airports import build as build_airports
V = re.search(r'js/lobby\.js\?v=(\d+)', zh)[1]   # bump-version.sh 寫入的版本，即時航班與機場看板一起使用
env = {'V': V, 'ROOT': ROOT, 'SITE': SITE, 'TODAY': TODAY, 'icon': icon, 'masthead': masthead}
urls += build_routes(env)
urls += build_fleet(env)
urls += build_live(env, LIVE_READY)
if LIVE_READY:
    urls += build_airports(env)

with open(os.path.join(ROOT, 'sitemap.xml'), 'w', encoding='utf-8') as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n')
    for u in urls:
        pr = '1.0' if u == SITE + '/' else '0.8'
        path = u[len(SITE):]
        page = Path(ROOT, path.strip('/'), 'index.html').read_text(encoding='utf-8')
        picture = re.search(r'<meta property="og:image" content="([^"]+)"', page)
        photo = f'<image:image><image:loc>{picture[1]}</image:loc></image:image>' if picture else ''
        updated = TODAY
        if path in ('/', '/en/', '/guide/', '/faq/', '/winter/') or path.startswith(('/route/', '/en/route/')):
            updated = ROUTES_UPDATED
        f.write(f'  <url><loc>{u}</loc><lastmod>{updated}</lastmod><changefreq>weekly</changefreq><priority>{pr}</priority>{photo}</url>\n')
    f.write('</urlset>\n')
print('\n'.join(urls))
