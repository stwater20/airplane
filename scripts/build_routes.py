"""Bilingual route guides and departure-lounge links. Text describes game scenery."""
from html import escape
import json
from pathlib import Path


ROUTES = {
    'tokyo': {
        'code': 'NRT', 'km': 2180, 'unlock': 3500, 'branch': 2,
        'city': ('東京成田', 'Tokyo Narita'), 'airport': ('東京成田', 'Tokyo Narita'),
        'label': ('雪頂與燈火', 'Snow and city lights'),
        'extra': ('隅田川花見', 'Sumida blossoms'),
        'art': ('富士山、晴空塔與隅田川上的紅橋', 'Mount Fuji and Tokyo Skytree behind a red bridge on the Sumida River'),
        'intro': ('越過富士山的雪線，等晴空塔亮燈。想多看一段櫻花，就沿著隅田川的兩座紅橋飛。',
                  'Fly over the snow line on Mount Fuji, then watch Tokyo Skytree light up. Take the detour to trace two red bridges along the cherry-lined Sumida River.'),
        'tip': ('選「沿途光影」，富士山會在白天出現，晴空塔則留到夜裡。想拍到有街廓細節的東京，可以把時段固定在白天再飛一次。',
                'Scenic lighting gives you daylight over Mount Fuji and a night pass over Tokyo Skytree. Try a second flight in Day mode to see the streets around the tower.'),
        'stops': [
            ('台北 101','Taipei 101','先用塔尖當對焦點。等機翼離開塔身，留下兩者之間的一小段天空。','Frame the spire first. Wait until a sliver of sky separates the wing from the tower.'),
            ('富士山','Mount Fuji','雪線比山腳清楚。等機身滑過山腰，讓白色山頂完整露在機背上方。','Look for the bright snow line. Let the aircraft cross the lower slope so the summit stays clear above the fuselage.'),
            ('隅田川櫻堤','Sumida River','從河道的彎折處找紅橋。第一座橋離開機翼時，第二座橋剛好能和櫻堤一起入鏡。','Follow the bend in the river. As the wing clears the first red bridge, frame the second against the pink embankment.'),
            ('東京晴空塔','Tokyo Skytree','用上下兩層展望台辨認晴空塔。把較高的一層留在機頭前方，城市燈光就能鋪滿下半張。','Find the two observation decks. Leave the upper one ahead of the nose and fill the lower half of the frame with city lights.'),
        ],
    },
    'osaka': {
        'code': 'KIX', 'km': 1720, 'unlock': 1700, 'branch': 3,
        'city': ('大阪', 'Osaka'), 'airport': ('大阪關西', 'Osaka Kansai'),
        'label': ('海峽晚霞', 'Sunset on the strait'),
        'extra': ('神戶港夜航', 'Kobe after dark'),
        'art': ('夕陽下的明石海峽大橋與渡船', 'A ferry passing under the Akashi Kaikyo Bridge at sunset'),
        'intro': ('從屋久島的山稜一路飛向明石海峽。雙塔之間的鋼纜會切過夕陽，往前再一站就是神戶港的夜色。',
                  'Follow Yakushima’s ridges to the Akashi Kaikyo Bridge. Watch the sun dip behind the suspension cables, then continue to Kobe Harbor on the evening detour.'),
        'tip': ('選「自動觀光」和「沿途光影」，把操縱交給飛機。在大橋前先用地標視角拍下雙塔，再切到機翼視角看海面。',
                'Choose Sightseeing with Scenic lighting. Photograph both bridge towers in the landmark view, then switch to the wing camera to follow the water.'),
        'stops': [
            ('台北 101','Taipei 101','留意水平線。讓機翼與塔身形成斜角，遠方的城市就不會被機身全部遮住。','Watch the horizon. Catch the wing at an angle to the tower so the fuselage leaves part of the city in view.'),
            ('屋久島','Yakushima','從山脈最高處往海面找，等海岸形成一條完整的弧線，再把雲影和島嶼一起收進來。','Trace the ridge down to the sea. Wait for a clean arc of coastline to frame the island and the shadows of the clouds.'),
            ('明石海峽大橋','Akashi Kaikyo Bridge','先找兩座橋塔，再看鋼纜最低的地方。機身滑進兩塔之間時，橋面會在畫面下方連成一線。','Find both towers and the lowest point of the cables. Catch the jet between the towers with the bridge deck stretching across the frame.'),
            ('神戶港','Kobe Harbor','港塔的細腰是夜裡最好認的輪廓。等它離開機尾，讓碼頭的光點延伸到岸邊。','Look for the narrow waist of the port tower. Let it clear the tail so the pier lights form a line along the shore.'),
        ],
    },
    'okinawa': {
        'code': 'OKA', 'km': 650, 'unlock': 650, 'branch': 1,
        'city': ('沖繩', 'Okinawa'), 'airport': ('沖繩那霸', 'Okinawa Naha'),
        'label': ('珊瑚海', 'The coral coast'),
        'extra': ('東北角追日', 'Island sunrise'),
        'art': ('沖繩的礁湖、帆船與海島', 'A sailboat in a turquoise Okinawan lagoon'),
        'intro': ('從台北 101 飛向慶良間群島，沿著淺綠色的礁湖轉進沖繩西海岸。完成一次有效降落，就能累積下一趟追日所需的里程。',
                  'Fly from Taipei 101 to the Kerama Islands, then follow the turquoise shallows along Okinawa’s west coast. One qualifying landing here earns the miles for the sunrise detour.'),
        'tip': ('第一次先飛經典航線，途中不使用跳關。抵達那霸可獲得 650 公里，回到大廳打開「航線任務」，就能選擇加入龜山島的支線。',
                'Fly the classic route without skipping stages. A landing at Naha earns 650 km. Return to Itinerary in the lobby to add the sunrise pass over Turtle Island.'),
        'stops': [
            ('台北 101','Taipei 101','找塔身一節一節向上收窄的輪廓。支線的清晨光線會讓大樓變成剪影。','Find the stepped outline of the tower. The detour begins at dawn, turning the buildings into silhouettes.'),
            ('龜山島','Turtle Island','在海面上找隆起的龜背。等島影完整離開機身下緣，海上的晨光就會勾出島形。','Look for a rounded ridge like a turtle’s shell. Wait for it to clear the belly of the aircraft so the morning light outlines the island.'),
            ('慶良間群島','Kerama Islands','別只盯著最大的島。從白沙岸往外看，淺綠水色和深海的交界能替照片畫出自然的邊框。','Look past the largest island. Use the boundary between the pale green shallows and the deep sea as the edge of your frame.'),
            ('沖繩西海岸','West Okinawa','沿著海岸線找轉彎處。在沿途光影模式下，最後一段會切到夕陽，讓機鼻朝向海面餘暉。','Look for the bend in the coastline. Scenic lighting turns to sunset on this pass. Time the shot so the nose points toward the reflection.'),
        ],
    },
    'haneda': {'code': 'HND',
     'km': 2120,
     'unlock': 2120,
     'branch': 1,
     'city': ['東京羽田', 'Tokyo Haneda'],
     'airport': ['東京羽田', 'Tokyo Haneda'],
     'label': ['海港與紅塔', 'Port lights'],
     'extra': ['富士山繞飛', 'Fuji detour'],
     'art': ['橫濱港的夕照、摩天輪與亮燈的東京鐵塔', 'A harbour at dusk, a Ferris wheel and Tokyo Tower'],
     'intro': ['往羽田的班機先繞過橫濱港。摩天輪還映著一點夕陽，抵達東京上空時，橘紅色的鐵塔已經亮了。',
               'Fly over Yokohama as the last sunlight catches the Ferris wheel. By the time you reach Tokyo, the orange lattice of Tokyo '
               'Tower glows above the streets.'],
     'tip': ['想看兩種不同的東京？成田線能拍到晴空塔，羽田線則從橫濱港轉向東京鐵塔。解鎖支線後，途中還能多拍一張富士山。',
             'Head to Haneda for Tokyo Tower or Narita for Skytree. The Fuji detour gives you a fourth shot before you reach the bay.'],
     'stops': [['台北 101', 'Taipei 101', '把塔頂留在畫面上方，讓台北的街廓填滿下半部。', 'Leave room above the spire and fill the bottom of the frame with Taipei.'],
               ['富士山', 'Mount Fuji', '順著山腰找到雪線，等機翼和山坡平行時拍下來。', 'Wait for the wing to follow the slope below the snow line.'],
               ['橫濱港',
                'Yokohama Harbor',
                '沿著海岸找摩天輪，把輪廓和港邊的高樓一起框進去。',
                'Follow the shoreline to the Ferris wheel. Frame the circle against the tall waterfront buildings.'],
               ['東京鐵塔',
                'Tokyo Tower',
                '從樓房間找橘紅色的塔身，等觀景台離開機翼再拍。',
                'Look for the orange lattice. Release the shutter as its observation deck clears your wing.']]},
    'fukuoka': {'code': 'FUK',
     'km': 1300,
     'unlock': 2600,
     'branch': 2,
     'city': ['福岡', 'Fukuoka'],
     'airport': ['福岡', 'Fukuoka'],
     'label': ['火山與海風', 'Volcanic coast'],
     'extra': ['阿蘇山巡遊', 'Aso loop'],
     'art': ['福岡塔與海濱的金色夕陽、帆船和松樹', 'Fukuoka Tower overlooking sailboats and pine trees at sunset'],
     'intro': ['先從空中辨認櫻島伸向海灣的山腳，再沿九州向北。夕陽把海面染成金色時，福岡塔就在海岸邊。',
               'Trace the slopes of Sakurajima down to the bay, then fly north over Kyushu. Look for the slender Fukuoka Tower on the shore as '
               'the water turns gold.'],
     'tip': ['如果喜歡看地形，試試阿蘇山支線。先從櫻島認出單一的山體，再找阿蘇山遠近兩層的山稜，看看哪個角度最容易分辨。',
             'Try the Aso loop for a lesson in silhouettes. Compare Sakurajima’s single volcanic mass with the ridges surrounding Mount Aso.'],
     'stops': [['台北 101',
                'Taipei 101',
                '以塔身的垂直線條作為起點，拍下離開台北的第一張照片。',
                'Start your album with the vertical lines of Taipei 101 rising above the city.'],
               ['櫻島', 'Sakurajima', '找山腳伸進鹿兒島灣的地方，讓一段海岸線留在視野裡。', 'Follow the slopes down to Kagoshima Bay and include a strip of coastline.'],
               ['阿蘇山', 'Mount Aso', '把近處的山稜放在下緣，讓後排的山峰露出來。', 'Place the nearest ridge low in the frame so the peaks behind it stay visible.'],
               ['福岡塔',
                'Fukuoka Tower',
                '玻璃塔面朝著博多灣。等纖細的塔尖離開機翼，按下快門。',
                'Watch for the glass spire on Hakata Bay. Shoot when the tip clears the wing.']]},
    'sapporo': {'code': 'CTS',
     'km': 2720,
     'unlock': 4800,
     'branch': 2,
     'city': ['札幌', 'Sapporo'],
     'airport': ['札幌新千歲', 'Sapporo New Chitose'],
     'label': ['北國暮色', 'Northern dusk'],
     'extra': ['支笏湖暮光', 'Lake Shikotsu'],
     'art': ['雪山下的札幌電視塔、街燈與冬夜松林', 'Sapporo TV Tower, street lights and pine trees beneath snowy peaks'],
     'intro': ['越過津輕海峽，從函館灣一路向北。最後一站在札幌，循著大通公園的燈光，找出紅色的電視塔。',
               'Cross the Tsugaru Strait and head north from Hakodate Bay. Follow the lights of Odori Park to the red TV tower on the last '
               'pass over Sapporo.'],
     'tip': ['選擇「沿途光影」，讓函館灣的白天一路過渡到札幌夜色。想收一張冬季明信片，可以在起飛前把天氣切換成下雪。',
             'Choose Scenic for daylight over Hakodate and a night pass over Sapporo. For a winter postcard, pick Snow in Settings before '
             'takeoff.'],
     'stops': [['台北 101',
                'Taipei 101',
                '把台北 101 放在照片中央，到了札幌再用同樣的構圖拍電視塔。',
                'Centre Taipei 101. Try the same composition for the TV tower at your final stop.'],
               ['函館灣',
                'Hakodate Bay',
                '沿海灣找向外突出的半島，把山與海之間的城市拍進去。',
                'Find the peninsula jutting into the bay and frame the town between the hills and the sea.'],
               ['支笏湖',
                'Lake Shikotsu',
                '沿著湖岸找被群山包圍的水面，在夕陽下拍出層疊的山影。',
                'Look for the water enclosed by mountain ranges. Catch their overlapping silhouettes at dusk.'],
               ['札幌電視塔',
                'Sapporo TV Tower',
                '順著公園兩側的燈光找紅色塔架，等塔尖從機身旁出現。',
                'Follow the park lights to the red tower. Shoot as the antenna emerges beside the aircraft.']]},
}


def gallery(en, skip=None):
    base = '/en/' if en else '/'
    cards = []
    for slug, route in ROUTES.items():
        if slug == skip:
            continue
        cards.append(f"""<a class="illustrationCard" href="{base}route/{slug}/">
          <img src="/assets/postcards/{slug}.svg" width="720" height="405" loading="lazy" alt="{route['art'][en]}">
          <span class="cityPair"><b>{route['city'][en]}</b><small>{route['code']} · {route['km']:,} km</small></span>
          <span class="cityNote">{route['label'][en]}<svg class="glyph" aria-hidden="true"><use href="/assets/airline.svg#forward"/></svg></span>
        </a>""")
    return '<div class="cityGallery">' + ''.join(cards) + '</div>'


def shelf(en):
    return f"""<section class="shelf" id="scenicRoutes" aria-labelledby="shelfTitle">
  <div class="shelfHeading">
    <h2 id="shelfTitle">{'Scenic routes from Taipei' if en else '從松山或桃園，飛往日本'}</h2>
    <button id="toGate">{'Back to boarding pass' if en else '回到登機證'} <span aria-hidden="true">↑</span></button>
  </div>
  <p>{'Explore the photo stops, practise your shutter timing and unlock scenic detours in the flight simulator.' if en else '先看觀景順序，在出發前練習拍照。飛抵目的地累積里程，就能解鎖新的觀景支線。'}</p>
  {gallery(en)}
</section>"""


def alternates(site, relative):
    return '\n'.join(f'<link rel="alternate" hreflang="{lang}" href="{site}{prefix}{relative}">' for lang, prefix in
                     [('zh-Hant','/'), ('en','/en/'), ('x-default','/')])


def preview_tags(site, image, alt, title, desc, height=630):
    url = site + image
    return f"""<meta property="og:image" content="{url}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="{height}">
<meta property="og:image:alt" content="{escape(alt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{escape(title)}">
<meta name="twitter:description" content="{escape(desc)}">
<meta name="twitter:image" content="{url}">
<meta name="twitter:image:alt" content="{escape(alt)}">"""


def image_path(path):
    key = path.strip('/').replace('/', '-') or 'home'
    return '/assets/postcards/' + key + '.jpg'

def build(env):
    site, header = env['SITE'], env['masthead']
    urls = []
    for en in (False, True):
        base = '/en/' if en else '/'
        lang = 'en' if en else 'zh-Hant'
        def t(zh, english):
            return english if en else zh

        for slug, r in ROUTES.items():
            relative = f'route/{slug}/'
            path = base + relative
            url = site + path
            code, city, airport = r['code'], r['city'][en], r['airport'][en]
            image = image_path(path)
            name = t(f'台北飛{airport}（{code}）', f'Taipei to {airport} ({code})')
            headline = t(f'{name}飛行模擬與拍照攻略', f'{name} flight simulator and photo guide')
            title = headline + t('｜資安航空',' | SecTools Airlines')
            desc = t(f'在免費 3D 飛行遊戲中體驗從松山或桃園飛往{airport}的虛構航班。', f'Fly a fictional flight from Songshan or Taoyuan to {airport} in a free 3D simulator. ') + r['intro'][en]
            home = t('飛向日本','Fly to Japan')
            crumb = {'@context':'https://schema.org', '@type':'BreadcrumbList', 'itemListElement':[
                {'@type':'ListItem', 'position':1, 'name':home, 'item':site + base},
                {'@type':'ListItem', 'position':2, 'name':t('航線介紹','Destinations'), 'item':site + base + 'route/'},
                {'@type':'ListItem', 'position':3, 'name':airport, 'item':url}]}
            article = {'@context':'https://schema.org','@type':'Article','headline':headline,'description':desc,
                       'author':{'@type':'Organization','name':'SecTools Airlines','url':site+base},
                       'inLanguage':lang,'image':site+image,'mainEntityOfPage':url,
                       'about':{'@type':'VideoGame','name':home,'url':site+base}}
            stops = []
            for i, stop in enumerate(r['stops']):
                extra = i == r['branch']
                number = t('支線','Extra') if extra else f'{i + int(i < r["branch"]):02d}'
                stops.append(f"""<li class="{'extra' if extra else 'standard'}"><span>{number}</span>
                  <div><h3>{stop[en]}</h3><p>{stop[2+en]}</p></div></li>""")
            distance = f"{r['unlock']:,} km"
            preset = base + '?dest=' + code + '&amp;tod=story&amp;weather=clear&amp;mode='
            page = f"""<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="{escape(desc)}">
<meta name="theme-color" content="#faf8ef">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="{url}">
{alternates(site, relative)}
<link rel="icon" href="/assets/mark.svg?v=2" type="image/svg+xml">
<meta property="og:type" content="article">
<meta property="og:locale" content="{t('zh_TW','en_US')}">
<meta property="og:site_name" content="SecTools Airlines">
<meta property="og:url" content="{url}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{escape(desc)}">
{preview_tags(site, image, r['art'][en], title, desc)}
<script type="application/ld+json">{json.dumps(crumb, ensure_ascii=False)}</script>
<script type="application/ld+json">{json.dumps(article, ensure_ascii=False)}</script>
<link rel="stylesheet" href="/assets/terminal.css?v=5">
<link rel="stylesheet" href="/assets/routes.css?v=2">
<script defer src="/js/navigation.js?v=2"></script>
<script defer src="/js/practice.js?v=1"></script>
</head>
<body class="manual journal">
{header(path)}
<main>
  <nav class="trail" aria-label="{t('所在位置','Breadcrumb')}"><a href="{base}">{home}</a><span>/</span><a href="{base}route/">{t('航線介紹','Destinations')}</a><span>/</span>{airport}</nav>
  <article>
    <header class="routeCover">
      <div class="routeLead">
        <div class="eyebrow"><i></i>TSA · TPE　/　{code}</div>
        <h1>{t('台北飛','Taipei to ')}{city}</h1>
        <p>{r['intro'][en]}</p>
        <div class="routeNumbers"><b>{r['km']:,} km</b> · {t('經典航線 3 站','3 classic stops')} · {t('約 4–5 分鐘','4–5 min')}</div>
        <p class="flyFrom">{t('自動觀光・選擇出發機場','Sightseeing · Choose departure')}</p>
        <div class="originActions">
          <a class="routeButton" href="{preset}auto&amp;origin=TSA">{t('松山','Songshan')} TSA{env['icon']('forward')}</a>
          <a class="routeButton" href="{preset}auto&amp;origin=TPE">{t('桃園','Taoyuan')} TPE{env['icon']('forward')}</a>
        </div>
        <small>{t('虛構航班｜僅供遊戲模擬','Fictional flight · Simulation only')}</small>
      </div>
      <figure class="postmark">
        <div class="postView"><img src="/assets/postcards/{slug}.svg" alt="{r['art'][en]}" width="720" height="405" fetchpriority="high"><i></i></div>
        <figcaption><b>{airport}</b><span>{r['label'][en]}</span><em>{code}</em></figcaption>
      </figure>
    </header>
    <div class="itinerary">
      <section>
        <h2>{t('沿途拍照點','Photo stops')}</h2>
        <p>{t('以「沿途光影」時段飛行。經典航線依序經過三站，解鎖支線後可多停一站。','Choose Scenic lighting for these views. The classic route has three stops. The detour adds one more.')}</p>
        <ol class="stops">{''.join(stops)}</ol>
        <p class="detour"><b>{r['extra'][en]} · {distance}</b>{t(' 累計里程達標後，到大廳的「航線任務」選擇支線。使用跳關會放棄本趟里程。',' Open Itinerary in the lobby to select this detour once you reach the mileage shown. Skipping stages forfeits mileage.')}</p>
      </section>
      <aside>
        <div class="practice" data-practice hidden>
          <h2>{t('練習抓快門','Shutter practice')}</h2>
          <p>{t('每站有 14 秒。指針進入金色區間時拍照，可得 300 分，其餘時段為 100 分。','Each stop lasts 14 seconds. Take the shot in the gold zone for 300 points, or earn 100 outside it.')}</p>
          <div class="timing" aria-hidden="true"><i></i><b></b></div>
          <div class="scale" aria-hidden="true"><span>0 s</span><span>5 – 9 s</span><span>14 s</span></div>
          <button class="routeButton" type="button"><span>{t('開始練習','Start practice')}</span>{env['icon']('camera')}</button>
          <output aria-live="polite">{t('練習分數不會寫入遊戲紀錄。','Practice scores stay out of your flight log.')}</output>
        </div>
        <h2>{t('機長筆記','Pilot notes')}</h2>
        <p>{r['tip'][en]}</p>
        <p>{t('正式遊戲中用地標視角，按相機或 F 鍵拍照。每站只計分一次。','In the game, use the landmark view. Tap the camera or press F to take a photo. Only the first photo at each stop scores.')}</p>
        <a class="routeLink" href="{preset}casual">{t('設定輕鬆飛行','Set up casual flight')}{env['icon']('forward')}</a>
        <a class="routeLink" href="{preset}cinema">{t('設定療癒飛行','Set up cinematic flight')}{env['icon']('forward')}</a>
      </aside>
    </div>
  </article>
  <section class="moreCities"><h2>{t('下一趟飛哪裡？','Where to next?')}</h2>{gallery(en,slug)}</section>
</main>
<footer><a href="{base}">{home} · SecTools Airlines</a><a href="{base}fleet/">{t('機隊圖鑑','Fleet guide')}</a><a href="{base}route/">{t('所有航線','All routes')}</a></footer>
</body>
</html>
"""
            out = Path(env['ROOT'], path.strip('/'), 'index.html')
            out.parent.mkdir(exist_ok=True, parents=True)
            out.write_text(page,encoding='utf-8')
            urls.append(url)
    return urls
