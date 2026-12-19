#!/usr/bin/env python3
"""產生推廣頁（SEO 用）與 sitemap.xml。用法：python3 -I scripts/build_pages.py"""
import json, os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SITE = 'https://airplane.sectools.tw'
TODAY = '2026-12-18'

HREFLANG = (f'<link rel="alternate" hreflang="zh-Hant" href="{SITE}/">\n'
            f'<link rel="alternate" hreflang="en" href="{SITE}/en/">\n'
            f'<link rel="alternate" hreflang="x-default" href="{SITE}/">\n')

NAV = [('/', '開始飛行'), ('/live/', '即時航班'), ('/guide/', '遊戲攻略'), ('/route/', '航線介紹'), ('/faq/', '常見問題'), ('/en/', 'English')]


SUPPORT_STYLE = """<style>
/* SecTools.tw support */
.st-support { display: flex; justify-content: center; align-items: center; box-sizing: border-box; width: 100%; padding: 16px 0 0; }
.st-support a.st-coffee {
  display: inline-flex; align-items: center; justify-content: center;
  box-sizing: border-box; max-width: 100%; width: fit-content; min-height: 44px;
  padding: 8px; gap: 6px; border: 0; border-radius: 4px;
  background: transparent; color: inherit; text-decoration: none; text-transform: none;
  font: 500 14px/1.4 system-ui, sans-serif; letter-spacing: normal; white-space: nowrap;
}
.st-support a.st-coffee svg { flex: none; width: 16px; height: 16px; fill: none; stroke: currentColor; }
.st-support a.st-coffee span { font: inherit; color: inherit; letter-spacing: inherit; }
.st-support a.st-coffee:hover { background: transparent; color: inherit; text-decoration: underline; text-underline-offset: 3px; }
.st-support a.st-coffee:focus-visible { outline: 2px solid currentColor; outline-offset: 4px; }
@media print { .st-support, a.st-coffee { display: none; } }
</style>"""
SUPPORT = '<div class="st-support"><a class="st-coffee" href="https://sectools.tw/en/support" target="_blank" rel="noopener noreferrer"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h14v6a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6ZM17 10h2a3 3 0 0 1 0 6h-2M6 5V3m4 2V2m4 3V3"/></svg><span>Donate</span></a></div>'

def page(path, lang, title, desc, h1, eyebrow, lead, body, ld, cta='開始飛行'):
    url = SITE + path
    cur = ' aria-current="page"'
    nav = ''.join(f'<a href="{h}"{cur if h == path else ""}>{t}</a>' for h, t in NAV)
    crumbs = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': '飛向日本', 'item': SITE + '/'},
        {'@type': 'ListItem', 'position': 2, 'name': h1, 'item': url}]}
    lds = ''.join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>\n' for x in [crumbs] + ld)
    # 只有首頁與 /en/ 互為翻譯；攻略、航線、FAQ 沒有英文版，不能宣告 hreflang，否則會與 canonical 互相矛盾
    alternates = HREFLANG if path == '/en/' else ''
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
{alternates}<meta property="og:type" content="article">
<meta property="og:site_name" content="sectools.tw">
<meta property="og:url" content="{url}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta name="twitter:card" content="summary">
<meta name="theme-color" content="#102e30">
<link rel="icon" href="/assets/mark.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/site.css?v={TODAY}-4">
{lds}{SUPPORT_STYLE if lang == 'en' else ''}</head>
<body>
<nav class="nav"><div class="in"><a class="brand" href="/"><img src="/assets/mark.svg" width="22" height="22" alt="">資安航空</a>{nav}</div></nav>
<header class="hero">
  <div class="eyebrow">{eyebrow}</div>
  <h1>{h1}</h1>
  <p>{lead}</p>
  <a class="cta" href="/">{cta}</a>
</header>
<main>
{body}
<section class="card" style="text-align:center">
  <h2>{'Ready for takeoff?' if lang == 'en' else '準備好起飛了嗎？'}</h2>
  <p class="muted">{'Free, no download, works on phones and computers.' if lang == 'en' else '免費、免下載，手機和電腦瀏覽器直接玩。'}</p>
  <a class="cta" href="/">{cta}</a>
</section>
</main>
<footer>
  <p>{'Made and maintained by' if lang == 'en' else '由'} <a href="https://sectools.tw/tools">sectools.tw</a>{'' if lang == 'en' else ' 製作與維護'}・<a href="https://gacha-sho.sectools.tw/">{'SecTools Airlines Gacha' if lang == 'en' else '資安航空扭蛋'}</a></p>
  <p>{'Terrain' if lang == 'en' else '地形'}：USGS SRTM / GMTED2010、NOAA ETOPO1（Mapzen / AWS Terrain Tiles）・{'Imagery' if lang == 'en' else '地表影像'}：NASA Blue Marble（NASA GIBS）。{'Not affiliated with or endorsed by NASA, USGS or NOAA.' if lang == 'en' else '本遊戲與 NASA、USGS、NOAA 無關，亦未獲其背書。'}</p>
  <p>{'A game for entertainment only — not for real-world navigation.' if lang == 'en' else '本遊戲僅供娛樂，不可用於真實飛航。'}</p>
{SUPPORT if lang == 'en' else ''}</footer>
</body>
</html>
"""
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
    ('選擇目的地與機型', '從桃園出發，選東京、大阪或沖繩。展開「飛行設定」，可選隨景點變換的「沿途光影」，也可指定日出、白天、夕陽或夜晚，也可以決定要從登機開始，或直接上跑道。'),
    ('選擇飛行模式', '點機型下方的模式按鈕。想玩穿環，選「輕鬆飛行」。想專心看風景，選「自動觀光」，飛機會自行起飛、穿環和降落。想隱藏介面、聽風聲與音樂，選「療癒飛行」，機組會沿途替你拍照。想親自控制油門和起落架，選「專業模式」，展開操作指南查看各項按鍵。'),
    ('對準圓環', '輕鬆飛行會自動起飛。爬升與進場各有 8 個圓環，先沿金幣的方向飛，接近圓環時把手指往起點收，避免轉過頭。'),
    ('拍下沿途風景', '主線有三站，支線有四站。巡航時會自動切到地標跟拍視角。每站有 14 秒，按下拍照可得 100 分，等指針進入金色區域再拍可得 300 分。每站計分一次。'),
    ('平穩落地', '進場最後 120 公尺會自動對正跑道。落地後，點選旅途相片就能下載。回到「旅行護照」還能查看里程、紀念章與攝影圖鑑。'),
]
guide_body = '<section class="card"><h2>第一次飛行</h2>' + ''.join(
    f'<h3>{i + 1}. {t}</h3><p>{d}</p>' for i, (t, d) in enumerate(guide_steps)) + '</section>'
guide_body += '''<section class="card"><h2>飛行與觀景操作</h2><table>
<tr><th>手機</th><td>按住畫面拖曳。也可在設定選「按鈕操控」，或在支援的裝置上按手機圖示啟用傾斜操控。</td></tr>
<tr><th>鍵盤</th><td>用方向鍵或 W A S D 控制方向。按 <kbd>P</kbd> 暫停或繼續。</td></tr>
<tr><th>自動穿環</th><td>按指南針或 <kbd>O</kbd> 切換。穿環時拖曳或按方向鍵，就能接手。</td></tr>
<tr><th>療癒飛行</th><td>按工具列的播放圖示或 <kbd>I</kbd> 開啟。輕觸畫面或再按 <kbd>I</kbd> 恢復介面，飛機會繼續自動飛行。</td></tr>
<tr><th>切換視角</th><td>按攝影機或 <kbd>C</kbd> 切換跟拍、機翼、駕駛艙和塔台視角。</td></tr>
<tr><th>拍照</th><td>按相機或 <kbd>F</kbd>。觀景時若在其他視角，先按「回到地標視角」，再按一次拍照。</td></tr>
</table></section>
<section class="card"><h2>航線任務</h2>
<p>在機型下方點「航線任務」選擇行程。飛行途中按暫停可查看進度，落地時結算獎勵。</p>
<h3>穿越雨幕 · 250 分</h3><p>選動態天氣或雨天。爬升遇到陣雨時，提前對準第 4 環，在亂流中小幅修正方向並穿過藍環。</p>
<h3>航線探索 · 300 分</h3><p>同一趟飛行中，每一站都要拍下照片。支線多一站，別忘了留意空服員的提示。</p>
<h3>低空飛越 · 250 分</h3><p>進場的最後三環，至少穿過兩環，並在穿環時讓機翼左右傾斜不超過 10°。</p></section>
<section class="card"><h2>旅行護照</h2>
<p>抵達目的地可取得城市紀念章，累計里程可從見習飛行員一路升到榮譽機長，共六級。滿 650 公里開放沖繩「東北角追日」，1,700 公里開放大阪「神戶港夜航」，3,500 公里開放東京「隅田川花見」。</p>
<p>自動觀光和療癒飛行也有里程。從跳關選單切換階段會放棄本趟紀錄、里程與紀念章。今日挑戰固定飛主線。</p>
<p>攝影圖鑑在此瀏覽器保存十個景點各自最新的一張相片。若要長期保留，請點開相片下載。</p></section>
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
                 '遊戲攻略', '資安航空・飛行手冊', '從桃園出發，跟著金幣穿過圓環，沿途拍照，收集城市紀念章。', guide_body, [howto]))

# ── 航線介紹 ──
route_body = '''<section class="card"><h2>三條觀景航線</h2>
<p>輕鬆飛行、自動觀光與療癒飛行都會飛過台北 101。接下來的景點由目的地和支線決定，每站都有一次拍照加分的機會。</p>
<h3>東京成田 · NRT</h3><p>從台北 101 轉往富士山。等雪頂移到機身上方再按快門，入夜後從東京的街廓間找到晴空塔。「隅田川花見」支線在入夜前飛過櫻堤與紅橋。直線約 2,180 公里。</p>
<h3>大阪關西 · KIX</h3><p>飛過台北 101 後，看屋久島的山稜延伸入海。飛越明石海峽大橋時，試著把兩座橋塔一起收進畫面。「神戶港夜航」支線會接著飛往點燈的港灣。直線約 1,720 公里。</p>
<h3>沖繩那霸 · OKA</h3><p>從台北 101 飛向慶良間群島，選「東北角追日」支線還會先經過龜山島。接著沿沖繩西海岸觀察淺灘與深海的色差。切換機翼視角，可以看到海岸線從機翼下方掠過。直線約 650 公里。</p>
<p class="muted">主線有三個拍照點，支線有四個，段落間會直接轉場。專業模式使用完整航路，沒有穿環或拍照計分。</p></section>
<section class="card"><h2>東京成田航線概要</h2><table>
<tr><th>出發</th><td>臺灣桃園國際機場（TPE / RCTP），遊戲使用 05R 跑道起飛</td></tr>
<tr><th>抵達</th><td>東京成田國際機場（NRT / RJAA），遊戲使用 34L 跑道 ILS 進場</td></tr>
<tr><th>直線距離</th><td>約 2,180 公里（約 1,180 海里）</td></tr>
<tr><th>實際航班時間</th><td>一般約 3 小時左右（依風向與航路而定）</td></tr>
<tr><th>遊戲時間</th><td>自動觀光約 4 分鐘，輕鬆飛行約 5 分鐘，登機與滑行另計</td></tr>
</table></section>
<section class="card"><h2>地形與場景</h2><p>山脈與海岸使用公開高程資料與 NASA Blue Marble 地表影像。市區建築、橋梁、雪線和淺灘由遊戲繪製，地標大小與場景細節經過調整，方便玩家在小螢幕辨識。</p></section>
<section class="card"><h2>四座機場</h2>
<h3>臺灣桃園國際機場</h3><p>台灣最主要的國際機場，有兩條平行跑道（05L/23R、05R/23L）。遊戲裡會看到停機坪上的飛機、空橋、地勤車輛、消防車水門禮，以及在跑道旁揮手道別的地勤人員。</p>
<h3>東京成田國際機場</h3><p>位於千葉縣，是東京的主要國際門戶之一。遊戲中從南方經房總半島對準 34L 跑道，以 ILS 儀器進場降落。</p>
<h3>大阪關西國際機場</h3><p>建在大阪灣的海上人工島，跑道四面環海。遊戲中從西南方的海面進場 06R 跑道。</p>
<h3>沖繩那霸機場</h3><p>沖繩的主要機場，緊鄰海岸。遊戲中從北方沿海岸進場 18 號跑道。</p></section>'''
urls.append(page('/route/', 'zh-Hant', '桃園飛東京成田、大阪關西、沖繩那霸航線介紹：距離與飛行時間｜飛向日本',
                 '桃園（TPE）飛東京成田（NRT）、大阪關西（KIX）、沖繩那霸（OKA）航線介紹：三條觀景航線與拍照景點，包括富士山、明石海峽大橋和慶良間群島。在瀏覽器免費體驗。',
                 '桃園飛日本航線', 'TPE → NRT・KIX・OKA', '從桃園出發，飛往東京成田、大阪關西或沖繩那霸。在遊戲裡幾分鐘就能飛完，沿途看真實的海岸與山脈。',
                 route_body, [{'@context': 'https://schema.org', '@type': 'Article', 'headline': '桃園飛日本航線介紹',
                               'author': {'@type': 'Organization', 'name': 'sectools.tw', 'url': 'https://sectools.tw/'},
                               'publisher': {'@type': 'Organization', 'name': 'sectools.tw'}, 'datePublished': '2026-11-04', 'dateModified': TODAY,
                               'inLanguage': 'zh-Hant', 'mainEntityOfPage': SITE + '/route/'}]))

# ── 常見問題 ──
qas = [
    ('「飛向日本」要錢嗎？需要下載嗎？', '完全免費，不需要下載或註冊，用手機或電腦的瀏覽器打開 airplane.sectools.tw 就能玩。'),
    ('手機怎麼操作？', '直拿與橫拿都可以。拖曳即可轉向，也能在設定改成方向按鈕，或使用支援的手機傾斜操控。'),
    ('只想看風景，可以全程自動嗎？', '點機型下方的「輕鬆飛行」，選「自動觀光」可以自己切換鏡頭、拍照或接手操控。選「療癒飛行」會自動運鏡與拍照。輕觸畫面或按 I 可恢復介面，按 O 關閉自動穿環。'),
    ('一局要玩多久？', '從跑道開始，自動觀光約 4 分鐘，輕鬆飛行約 5 分鐘。可在飛行設定選擇是否加上登機與滑行。專業模式依實際操作而定。'),
    ('可以飛哪些航線？', '三條航線都從桃園出發，分別飛往東京成田、大阪關西與沖繩那霸。'),
    ('如何保留照片？', '觀景時按下拍照，結算時點選相片即可下載。「旅行護照」裡的「攝影圖鑑」會在本機瀏覽器保存各景點最新一張照片，沒有上傳到伺服器。若瀏覽器不允許儲存，請在結算時直接下載。'),
    ('為什麼有分數卻沒破紀錄？', '使用自動觀光、療癒飛行、途中開啟自動穿環，或從跳關選單切換階段，都可以賺金幣，但不會更新個人或今日最佳成績。輕鬆飛行內建的自動起降不影響紀錄。'),
    ('遊戲裡的地形是真的嗎？', '山脈與海岸參考 USGS、NOAA 的公開高程資料與 NASA Blue Marble 影像。城市和地標為遊戲場景，觀景航段會直接切換到拍照地點。'),
    ('資安航空是真的航空公司嗎？', '不是。「資安航空 SecTools Airlines」是 sectools.tw 為這款遊戲設計的虛構航空公司，與任何真實航空公司無關。'),
    ('怎麼解鎖支線？', '飛抵目的地就能累計里程，滿 650、1,700、3,500 公里會依序開放沖繩、大阪、東京的觀景支線。點機型下方的「航線任務」切換行程。使用跳關選單不累計里程。'),
    ('進度會保存嗎？', '里程、紀念章、金幣、塗裝、成就與最佳分數會存在你這台裝置的瀏覽器中。換裝置或清除瀏覽器資料後會重新開始。'),
    ('沒有聲音或語音廣播怎麼辦？', '請確認手機沒有開靜音，並在遊戲內開啟語音與音樂按鈕。語音使用裝置內建的英文語音，聲音會因裝置而異。'),
    ('這是誰做的？', '由 sectools.tw 製作與維護，也歡迎試試同系列的「資安航空扭蛋」gacha-sho.sectools.tw。'),
]
faq_body = '<section class="card"><h2>常見問題</h2>' + ''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q, a in qas) + '</section>'
urls.append(page('/faq/', 'zh-Hant', '常見問題：免費嗎？手機能玩嗎？地形是真的嗎？｜飛向日本',
                 '「飛向日本」3D 飛行小遊戲常見問題：免費免下載、手機直拿單手操作、自動起降不易墜機、一局約 5 分鐘、真實地形資料來源與進度保存方式。',
                 '常見問題', '資安航空・服務台', '關於費用、手機操作、遊戲時間、真實地形與資料保存的常見問題。', faq_body, [faq_ld(qas)]))

# ── English ──
en_body = '''<section class="card"><h2>Choose your flight</h2>
<p>Take off from Taiwan Taoyuan and fly to Tokyo Narita, Osaka Kansai or Okinawa Naha. The game interface is in Traditional Chinese.</p>
<h3>Casual flight · 輕鬆飛行</h3><p>Takeoff and landing are automatic. Drag or use the arrow keys to fly through eight rings on the climb and eight more on approach. Aim for the center to score a PERFECT. Chain hits for up to a ×5 multiplier.</p>
<h3>Sightseeing · 自動觀光</h3><p>The plane flies itself from takeoff to landing in about four minutes. Press O to toggle automatic guidance. Steer during a ring section to take over. Assisted flights earn coins but do not set records.</p>
<h3>Cinematic flight · 療癒飛行</h3><p>Watch the landscape with music, ambient sounds and automatic shots. Tap the screen or press I to restore the controls. The plane stays on autopilot until you take over.</p>
<h3>Professional · 專業模式</h3><p>Manage the throttle, gear, flaps and autopilot along a full route. Use a keyboard and open the controls guide in the mode menu.</p></section>
<section class="card"><h2>Photo stops and scenic detours</h2><p>Casual and sightseeing flights include three short flybys. Start at Taipei 101, then pass Mount Fuji and Tokyo Skytree, Yakushima and the Akashi Kaikyo Bridge, or the Kerama Islands and the west coast of Okinawa.</p>
<p>Press C to change views. In the landmark view, tap the camera or press F for 100 points per stop. Wait for the gold zone to earn 300 instead. Your passport (旅行護照) keeps the latest photo of each stop in this browser. Download favorites before clearing site data.</p><p>Landing earns a city stamp and mileage, including on automated flights. The stage jump menu disables both rewards. At 650, 1,700 and 3,500 km, choose 航線任務 to add a fourth stop on the Okinawa, Osaka and Tokyo routes respectively.</p></section>'''
urls.append(page('/en/', 'en', 'Fly to Japan | Free 3D Flight Game | SecTools Airlines',
                 'Fly from Taipei to Tokyo, Osaka or Okinawa in a browser. Try automatic sightseeing, fly through rings and take photos of the scenery.',
                 'Fly to Japan', 'SecTools Airlines', 'From Taipei to Tokyo, Osaka or Okinawa. Play in your browser on mobile or desktop.',
                 en_body, [{'@context': 'https://schema.org', '@type': 'VideoGame', 'name': 'Fly to Japan', 'url': SITE + '/', 'inLanguage': 'zh-Hant',
                            'genre': ['Simulation', 'Casual'], 'gamePlatform': ['Web browser', 'iOS', 'Android'],
                            'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'},
                            'author': {'@type': 'Organization', 'name': 'sectools.tw', 'url': 'https://sectools.tw/'}}],
                 cta='Play now'))

urls.insert(1, SITE + '/live/')   # 即時航班地圖（手寫頁面，不由本腳本產生）
with open(os.path.join(ROOT, 'sitemap.xml'), 'w', encoding='utf-8') as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
    for u in urls:
        pr = '1.0' if u == SITE + '/' else '0.8'
        f.write(f'  <url><loc>{u}</loc><lastmod>{TODAY}</lastmod><changefreq>weekly</changefreq><priority>{pr}</priority></url>\n')
    f.write('</urlset>\n')
print('\n'.join(urls))
