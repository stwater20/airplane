"""即時航班地圖：產生 /live/ 與 /en/live/。由 build_pages.py 呼叫。"""
import json, os

MAPLIBRE = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl'
SRI = {'js': 'sha384-SYKAG6cglRMN0RVvhNeBY0r3FYKNOJtznwA0v7B5Vp9tr31xAHsZC0DqkQ/pZDmj',
       'css': 'sha384-MinO0mNliZ3vwppuPOUnGa+iq619pfMhLVUXfC4LHwSCvF9H+6P/KO4Q7qBOYV5V'}
ICONS = {
    'close': '<path d="M6 6l12 12M18 6L6 18"/>',
    'search': '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    'next': '<path d="M9 5l7 7-7 7"/>',
    'aim': '<circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/>',
    'share': '<path d="M12 15V3.5M7.5 8L12 3.5 16.5 8"/><path d="M5 12v7.5h14V12"/>',
    'shuffle': '<path d="M4 7h3.5l8 10H20M4 17h3.5l2-2.5M13.500 9.500L15.500 7H20"/><path d="M17.500 4.500L20 7l-2.500 2.500M17.500 14.500L20 17l-2.500 2.500"/>',
}


def build(env, ready):
    """ready 為 False 時只展示快照：不收進網站地圖，也請搜尋引擎先不要索引。"""
    urls = []
    for en in (False, True):
        t = lambda zh, eng: eng if en else zh
        home, url = t('/', '/en/'), t('', '/en') + '/live/'
        title = t('台灣上空即時航班地圖｜飛機即時位置、桃園機場起降看板｜資安航空', 'Live flights over Taiwan | Aircraft map and airport boards | SecTools Airlines')
        desc = t('免費即時航班地圖。查看台灣上空每架飛機的位置、高度、速度與航向，以及桃園、松山、高雄、台中機場正在進場和剛起飛的航班，也能認識它的機型。',
                 'A free live flight map of Taiwan. See aircraft positions, altitude, speed and heading, plus arrivals and departures around Taoyuan, Songshan, Kaohsiung and Taichung.')
        qas = [
            (t('資料多久更新一次？', 'How often does it update?'),
             t('伺服器約每 1 至 3 分鐘取得一次新資料。兩次更新之間，飛機會依當時的速度與航向推算移動，所以實際位置可能略有差距。',
               'The server fetches new data every one to three minutes. Between updates, aircraft move by their last known speed and heading, so actual positions can differ slightly.')),
            (t('為什麼有些飛機找不到？', 'Why can’t I find some aircraft?'),
             t('地圖涵蓋以台灣為中心約 460 公里的範圍，靠志工架設的接收站收訊。飛機若在範圍外、飛得太低、沒有開啟 ADS-B，就不會出現。機主申請不公開的飛機也不會顯示。',
               'The map covers about 460 km around Taiwan and relies on receivers run by volunteers. Aircraft outside that area, flying too low or not broadcasting ADS-B will not appear. Aircraft whose owners asked not to be shown are also left out.')),
            (t('可以拿來查接機時間嗎？', 'Can I use it to time an airport pickup?'),
             t('不建議。起降狀態是推估結果，實際時刻請以機場或航空公司公告為準，也不可用於飛航用途。',
               'It is not recommended. Status here is estimated, so check the airport or airline for actual times. Do not use this map for navigation.')),
        ]
        lds = [{'@context': 'https://schema.org', '@type': 'WebApplication', 'name': t('台灣上空即時航班地圖', 'Live flights over Taiwan'), 'url': env['SITE'] + url,
                'applicationCategory': 'TravelApplication', 'operatingSystem': 'Web', 'inLanguage': t('zh-Hant', 'en'), 'isAccessibleForFree': True,
                'publisher': {'@type': 'Organization', 'name': 'sectools.tw', 'url': 'https://sectools.tw/'}},
               {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in qas]}]
        ld = ''.join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>\n' for x in lds)
        sprite = ''.join(f'<symbol id="i-{k}" viewBox="0 0 24 24">{v}</symbol>' for k, v in ICONS.items())
        glyph = lambda name: f'<svg class="glyph" aria-hidden="true"><use href="#i-{name}"/></svg>'
        tabs = [('sum', t('概況', 'Overview')), ('board', t('機場', 'Airports')), ('rank', t('排行', 'Records')), ('air', t('航空公司', 'Airlines'))]
        stats = [('sAir', t('飛行中', 'Airborne')), ('sLow', t('低於 3,000 公尺', 'Below 10,000 ft')), ('sHome', t('台灣的航空公司', 'Taiwanese airlines')), ('sGround', t('在地面', 'On the ground'))]
        more = [(home + 'airport/', 'clock', t('機場起降看板', 'Airport boards'), t('桃園、松山、高雄、台中，附 40 公里雷達', 'Four airports, each with a 40 km radar')),
                (home, 'depart', t('自己飛一趟日本', 'Fly to Japan yourself'), t('3D 飛行遊戲，約五分鐘', 'A 3D flight game, about five minutes')),
                (home + 'fleet/', 'aircraft', t('機隊圖鑑', 'Fleet guide'), t('14 款飛機的尺寸、航程與辨認方法', 'Size, range and spotting tips for 14 aircraft')),
                ('https://train.sectools.tw/live/', 'route', t('台灣列車即時動態', 'Live trains in Taiwan'), t('臺鐵、高鐵與捷運列車位置', 'TRA, high-speed rail and metro positions'))]
        html = f"""<!doctype html>
<html lang="{t('zh-Hant', 'en')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta name="author" content="sectools.tw">
<meta name="robots" content="{'index, follow, max-image-preview:large' if ready else 'noindex'}">
<link rel="canonical" href="{env['SITE']}{url}">
<link rel="alternate" hreflang="zh-Hant" href="{env['SITE']}/live/">
<link rel="alternate" hreflang="en" href="{env['SITE']}/en/live/">
<link rel="alternate" hreflang="x-default" href="{env['SITE']}/live/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{t('sectools.tw', 'SecTools Airlines')}">
<meta property="og:url" content="{env['SITE']}{url}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="{env['SITE']}/assets/fleet/og/{t('', 'en/')}fleet.jpg">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#c9e5d9">
<link rel="icon" href="/assets/mark.svg?v=2" type="image/svg+xml">
<link rel="preconnect" href="https://tiles.openfreemap.org" crossorigin>
<link rel="stylesheet" href="{MAPLIBRE}.css" integrity="{SRI['css']}" crossorigin="anonymous">
<link rel="stylesheet" href="/assets/terminal.css?v=5">
<link rel="stylesheet" href="/assets/live.css?v={env['V']}">
<script defer src="{MAPLIBRE}.js" integrity="{SRI['js']}" crossorigin="anonymous"></script>
<script defer src="/js/navigation.js?v=2"></script>
<script type="module" src="/js/live.js?v={env['V']}"></script>
{ld}</head>
<body class="manual live">
<svg hidden>{sprite}</svg>
<div class="bar">{env['masthead'](url)}</div>
<main>
<div id="map" role="region" aria-label="{t('台灣上空航班地圖', 'Map of flights over Taiwan')}"></div>
<aside id="panel">
  <header>
    <button id="grab" aria-expanded="false" aria-controls="sheet" aria-label="{t('展開或收合面板', 'Expand or collapse the panel')}"></button>
    <h1>{t('台灣上空即時航班', 'Live flights over Taiwan')}</h1>
    <p id="status" data-kind="wait" role="status"><i></i><span>{t('正在連線', 'Connecting')}</span></p>
  </header>
  <div class="tabs" role="tablist" aria-label="{t('航班資料', 'Flight data')}">{''.join(f'<button role="tab" data-tab="{k}" id="tab-{k}" aria-controls="t-{k}" aria-selected="{str(k == "sum").lower()}">{name}</button>' for k, name in tabs)}</div>
  <div class="scroll" id="sheet">
    <form id="search" role="search">{glyph('search')}<input id="q" type="search" autocomplete="off" enterkeyhint="search" placeholder="{t('航班、註冊號或航空公司', 'Flight, registration or airline')}" aria-label="{t('搜尋航班', 'Search flights')}"></form>
    <div id="found" hidden></div>
    <section id="t-sum" role="tabpanel" aria-labelledby="tab-sum">
      <dl class="stats">{''.join(f'<div><dt>{name}</dt><dd id="{k}">–</dd></div>' for k, name in stats)}</dl>
      <button class="wide" id="random">{glyph('shuffle')}{t('隨機跟一架飛機', 'Follow a random flight')}</button>
      <div class="scale"><span>{t('低空', 'Low')}</span><i></i><span>{t('高空', 'High')}</span></div>
      <p class="note">{t('顏色越深飛得越高，橘色是選取的飛機。虛線是資料涵蓋範圍。', 'Darker aircraft are higher, and orange marks your selection. The dashed line shows the coverage area.')}</p>
      <nav class="more">{''.join(f'<a href="{u}">{env["icon"](i)}<span>{a}<small>{b}</small></span></a>' for u, i, a, b in more)}</nav>
      <h2>{t('關於這張地圖', 'About this map')}</h2>
      {''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q, a in qas)}
      <p class="note">{t('航班資料 © <a href="https://www.adsb.lol/" rel="noopener">adsb.lol</a> 貢獻者，採 <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noopener">ODbL 1.0</a> 授權。底圖由 <a href="https://openfreemap.org/" rel="noopener">OpenFreeMap</a> 提供。由 <a href="https://sectools.tw/tools">sectools.tw</a> 製作與維護，與地圖上的航空公司及機場無關。',
                         'Flight data © <a href="https://www.adsb.lol/" rel="noopener">adsb.lol</a> contributors, licensed under <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noopener">ODbL 1.0</a>. Base map by <a href="https://openfreemap.org/" rel="noopener">OpenFreeMap</a>. Made and maintained by <a href="https://sectools.tw/tools">sectools.tw</a>. Not affiliated with the airlines or airports shown.')}</p>
    </section>
    <section id="t-board" role="tabpanel" aria-labelledby="tab-board" hidden></section>
    <section id="t-rank" role="tabpanel" aria-labelledby="tab-rank" hidden></section>
    <section id="t-air" role="tabpanel" aria-labelledby="tab-air" hidden></section>
  </div>
</aside>
<aside id="card" aria-label="{t('航班資料', 'Flight details')}" hidden></aside>
</main>
<noscript><p>{t('請開啟 JavaScript 以顯示即時航班。', 'Please enable JavaScript to see live flights.')}</p></noscript>
</body>
</html>
"""
        out = os.path.join(env['ROOT'], url.strip('/'))
        os.makedirs(out, exist_ok=True)
        with open(os.path.join(out, 'index.html'), 'w', encoding='utf-8') as f:
            f.write(html)
        urls.append(env['SITE'] + url)
    return urls if ready else []
