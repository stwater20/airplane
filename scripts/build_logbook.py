"""Bilingual editorial pages, backed by captures of the playable simulation."""
from pathlib import Path
from html import escape
import json

ART = '/assets/art/'
STILLS = '/assets/logbook/'


def build(env):
    urls = []
    for en in (False, True):
        home = '/en/' if en else '/'
        site = env['SITE']
        def t(zh, english):
            return english if en else zh

        def cta(url, label):
            return f'<a class="fly" href="{url}">{label}{env["icon"]("forward")}</a>'

        def link(dest, mode='auto', origin='TSA'):
            return f'{home}?origin={origin}&amp;dest={dest}&amp;mode={mode}&amp;tod=story&amp;weather=clear&amp;intro=runway'

        shots = [
            ('taipei', 'TSA', t('地標跟拍','Chase view'), t('松山起飛，繞過台北 101','Past Taipei 101'),
             t('在觀景航段，鏡頭會跟著機身轉向地標。等白線進入拍照條中央的金色區域，按下快門，試試看能拿到多少分。',
               'On a scenic pass the camera follows your aircraft past the landmark. Wait for the white line to reach the gold band, then take the shot for extra points.'),
             link('NRT','casual')),
            ('wing', 'KIX', t('機翼視角','Wing view'), t('從機翼看明石海峽','Sunset over Akashi Strait'),
             t('自動觀光飛到明石海峽時，點一下航程進度條，選「機翼」再繼續飛行。留意橋塔從翼尖滑過的那一刻。',
               'On the Akashi Strait pass, tap the flight progress bar, select Wing and resume. Watch the bridge towers slip past the wingtip.'),
             link('KIX')),
            ('cockpit','TSA',t('駕駛艙','Cockpit'),t('松山機場，跑道 10','Songshan, runway 10'),
             t('在專業模式按一次 C 鍵切進駕駛艙。沿著跑道中線加速，抬起機頭後，看看台北盆地的山稜線。',
               'In professional mode, press C once to enter the cockpit. Accelerate along the centreline, lift the nose and look for the mountains around Taipei.'),
             link('HND','pro')),
            ('okinawa','OKA',t('療癒飛行','Cinematic'),t('留一個傍晚給沖繩','An evening over Okinawa'),
             t('從桃園往沖繩西海岸飛去。療癒飛行會自動駕駛、切換鏡位和拍照。想把介面叫回來，點一下畫面就好。',
               'Fly from Taoyuan to Okinawa. Cinematic mode takes the controls, changes angles and saves photos for you. Tap the view to bring the controls back.'),
             link('OKA','cinema','TPE')),
        ]
        # The selector and all copy work without any client-side translation library.
        gallery = ''.join(f'''<article class="frame">
  <figure><img src="{STILLS}{file}.webp" width="1440" height="810" loading="lazy" alt="{title}"><figcaption>ST 123　 /　 {code}</figcaption></figure>
  <div><h3>{title}</h3><p>{copy}</p>{cta(href,t('選這趟航班','Choose this flight'))}</div>
</article>''' for file,code,_,title,copy,href in shots)
        choices = [
            ('tokyo', t('東京鐵塔','Tokyo Tower'), t('看機身的舷窗。日落後，座艙裡的暖光一盞一盞亮在城市上方。','Look along the fuselage. At night the warm cabin windows stand out against the city lights.')),
            ('taipei', t('台北 101','Taipei 101'), t('鏡頭往上抬了一點，帶進更遠的山脊。機翼多了襟翼接縫，機腹也換上深綠飾帶。','The higher framing reveals more of the ridgeline. Look for the flap seams on the wings and the green sweep under the windows.')),
            ('islands', t('慶良間群島','Kerama Islands'), t('看兩座島中間的水色。如今能看見深淺交錯的水紋和雲影，近處的浪光也隨風移動。','Look between the islands for changing water colour and patches of cloud shadow. Small ripples break up the reflections.')),
        ]

        def tabs(items):
            return '<div class="tabs">' + ''.join(f'<button type="button" aria-pressed="{str(i==0).lower()}">{label}</button>' for i,label in enumerate(items)) + '</div>'

        comparison = ''.join(f'''<article class="frame">
  <figure class="compare">
    <img src="{STILLS}{name}.webp" loading="lazy" alt="{label} · {t('新版','After')}" width="1440" height="810">
    <img class="before" src="{STILLS}{name}-before.webp" loading="lazy" alt="{label} · {t('改版前','Before')}" width="1440" height="810">
    <b>{t('改版前','Before')}</b><b>{t('新版','After')}</b><i aria-hidden="true"></i>
    <input type="range" value="44" min="0" max="100" aria-label="{label} · {t('舊版畫面比例','Earlier version percentage')}">
  </figure>
  <p>{copy}</p>
</article>''' for name,label,copy in choices)
        about = f'''
<section class="band" id="views">
  <div class="wrap" data-gallery>
    <small>01　 /　 ON BOARD</small>
    <h2>{t('這一趟，想坐哪裡？','Where would you like to sit?')}</h2>
    <p>{t('從台北松山或桃園起飛，六個日本機場任你選。想挑戰穿環、控制落地速度，可以自己飛。想看風景，就把操控交給自動駕駛。','Depart from Songshan or Taoyuan for one of six airports in Japan. Fly through rings and practise your landing, or hand the controls to the autopilot.')}</p>
    {tabs(s[2] for s in shots)}
    {gallery}
  </div>
</section>
<section class="band paper" id="changes">
  <div class="wrap" data-gallery>
    <small>02　 /　 BEFORE &amp; AFTER</small>
    <h2>{t('同一段航程，兩次快門','The same flight, two editions')}</h2>
    <p>{t('把中間的白線往左右拖，看看同一個觀景點改了哪些細節。用鍵盤也能按方向鍵比較。','Drag the white line or use the arrow keys to compare two captures at the same point on the route.')}</p>
    {tabs(c[1] for c in choices)}
    {comparison}
  </div>
</section>
<section class="band" id="film">
  <div class="wrap">
    <small>03　 /　 IN FLIGHT</small>
    <h2>{t('十二秒，從白天飛進夜裡','Day to night in twelve seconds')}</h2>
    <p>{t('四段遊戲實錄，從台北 101 飛過慶良間群島，掠過明石海峽大橋，再到東京看夜景。影片無聲，航段已加速剪接。','A silent, accelerated montage of four in-game views. Taipei 101, the Kerama Islands, Akashi Kaikyo Bridge and Tokyo after dark.')}</p>
    <video controls playsinline muted preload="none" width="1024" height="576" poster="{STILLS}wing.webp" aria-label="{t('四段航班的遊戲實拍','Gameplay from four scenic passes')}" src="{STILLS}flight.mp4"></video>
    <aside><h3>{t('窗外的城市怎麼來的？','How did we build the cities?')}</h3>
      <p>{t('台北、東京等重點區域，街道和建築輪廓取自 OpenStreetMap。資料沒有樓高時，遊戲會推估高度，再補上窗戶與屋頂。遠景和部分地標經過簡化，航程也有壓縮。','Selected areas in Taipei, Tokyo and other cities use street lines and building footprints from OpenStreetMap. The game estimates missing heights and adds windows and roofs. Distant scenery and some landmarks are simplified, and flight times are compressed.')}</p></aside>
    <a class="letterLink" href="{home}thanks/"><img loading="lazy" src="{ART}xiaoqing.webp" alt=""><span>{t('空服員小晴，留了一封信給你','A letter from Xiaoqing, your cabin attendant')}{env["icon"]("forward")}</span></a>
  </div>
</section>'''
        letter = [
            ('01', 'TSA', t('起飛以前','Before takeoff'), t('先替你留個靠窗的位置。','I saved you a window seat.'),
             t('你好，我是小晴。平常你聽到我說的第一句話，大概是提醒你繫好安全帶。今天飛機停妥了，想多說幾句。','Hello, it’s Xiaoqing. Usually the first thing you hear from me is a reminder to fasten your seat belt. Now that we’re parked, I have a little more time.'),
             t('從松山離地時，我最喜歡往河邊看。剛才還得等紅燈才能過的那座橋，才一下子，就能用一根手指遮住了。','When we lift off from Songshan, I always look for the river. The bridge where I had to wait at a red light on my way to work is suddenly small enough to hide behind one finger.')),
            ('02', 'KIX', t('飛過海峽','Over the strait'), t('有一張照片，我差點沒拍到。','The photo I almost missed.'),
             t('那天，夕陽剛好落在明石海峽大橋旁邊。我一直等，想等機翼尖端和橋塔排成一線。等我按下快門，橋塔早就溜到後面去了。','One evening the sun was setting beside the Akashi Kaikyo Bridge. I waited for the wingtip to line up with a tower. By the time I pressed the shutter, the tower had slipped behind us.'),
             t('後來翻相簿，才發現照片角落有一艘小船，拖著一條好長、好亮的尾巴。現在我最常看的，反而是那張。','Later, in the corner of the photo, I noticed a tiny boat trailing a long ribbon of light. That’s the picture I keep going back to.')),
            ('03', 'HND', t('抵達之後','After arrival'), t('謝謝你，陪我們飛了這一趟。','Thank you for flying with us.'),
             t('也謝謝每一位告訴我們「這裡看不清楚」、願意再飛一次看看的人。下回有人從同一扇窗望出去，也許就能多認出一條街、一座橋。','Thank you for pointing out the places that were hard to see, and for flying again to take another look. The next person at this window might recognise one more street or bridge because of you.'),
             t('下次想看海，或只是想找個地方坐一下，隨時回來。你的靠窗座位，我會記得。','Come back whenever you miss the sea, or just need somewhere to sit for a while. I’ll remember your window seat.')),
        ]
        notes = ''.join(f'''<article><small>{num}　 /　 {code}　 ·　 {stamp}</small><h2>{title}</h2><p>{one}</p><p>{two}</p></article>''' for num,code,stamp,title,one,two in letter)
        thanks = f'''
<section class="letter paper" id="letter">
  <div class="post">
    <header><img src="/assets/mark.svg" alt=""><span>AIR MAIL<br>SECTOOLS AIRLINES</span><i>ST 123<br>TAIPEI</i></header>
    {notes}
    <div class="signature">{t('資安航空　空服員','Cabin crew, SecTools Airlines')}<b>{t('小晴','Xiaoqing')}</b></div>
  </div>
</section>
<section class="sendoff">
  <img src="{ART}fuji.webp" alt="" loading="lazy">
  <div><small>SECTOOLS AIRLINES　 /　 ST 123</small><h2>{t('下次，空中見。','See you in the sky.')}</h2>
  {cta(link('KIX','cinema'),t('搭上小晴的夕陽航班','Watch the sunset with Xiaoqing'))}
  <a href="{home}about/">{t('看看遊戲怎麼做的','Behind the game')}</a></div>
</section>'''

        for name, body in [('about',about), ('thanks',thanks)]:
            is_letter = name == 'thanks'
            lang = t('zh-Hant','en')
            url = f'{home}{name}/'
            canonical = site + url
            urls.append(canonical)
            art = ART+'xiaoqing.webp' if is_letter else STILLS+'tokyo.webp'
            title = (t('小晴的感謝信','A letter from Xiaoqing') if is_letter else t('關於飛向日本｜3D 飛行模擬遊戲實拍','About Fly to Japan | 3D flight simulator gameplay')) + t('｜資安航空',' | SecTools Airlines')
            desc = t('資安航空的虛構空服員小晴，寫給每一位飛向日本的玩家。從松山的河岸，到明石海峽的夕陽。','A thank-you letter to every player from Xiaoqing, a fictional SecTools Airlines cabin attendant.') if is_letter else t('從松山、桃園飛往日本。透過遊戲實拍比較駕駛艙、機翼和地標視角，看台北、東京與沖繩的美術演進。','Explore cockpit, wing and landmark views on fictional flights from Taipei to Japan. Compare real gameplay captures and watch a short flight demo.')
            label = t('空服員小晴的感謝信','A letter from Xiaoqing') if is_letter else t('台灣　／　日本　 ·　遊戲實拍','TAIWAN　／　JAPAN　 ·　 GAMEPLAY')
            headline = t('致每一位','To everyone') if is_letter else t('從台北起飛','From Taipei')
            headline2 = t('靠窗的你','by the window') if is_letter else t('飛向日本','to Japan')
            lead = t('謝謝你，把一點時間留給窗外。','Thank you for taking a moment to look outside.') if is_letter else t('飛過東京鐵塔，才發現整座城市都亮了。','Watch the city light up beneath Tokyo Tower.')
            next_id = 'letter' if is_letter else 'views'
            actions = cta('#letter',t('讀信','Read the letter')) if is_letter else (cta(home,t('開始飛行','Start flying')) +
                f'<a href="#changes">{t("美術演進","Before &amp; after")}</a><a href="#film">{t("試玩影片","Watch gameplay")}</a>')
            ld = {'@context':'https://schema.org','@type':'WebPage' if is_letter else 'AboutPage',
                  'name':title,'description':desc,'inLanguage':lang,'url':canonical,'image':site+art,
                  'about':{'@type':'VideoGame','name':t('飛向日本','Fly to Japan'),'url':site+home}}
            dots = ''.join(f'<i style="--n:{i};--y:{(i*37)%94}%;--d:{10+(i*7)%13}s"></i>' for i in range(20))
            output = f'''<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{escape(title)}</title>
<meta name="description" content="{escape(desc)}">
<meta name="robots" content="index,follow,max-image-preview:large">
<meta name="theme-color" content="#082d36">
<link rel="canonical" href="{canonical}">
<link rel="alternate" hreflang="zh-Hant" href="{site}/{name}/">
<link rel="alternate" hreflang="en" href="{site}/en/{name}/">
<link rel="alternate" hreflang="x-default" href="{site}/{name}/">
<meta property="og:type" content="website">
<meta property="og:title" content="{escape(title)}">
<meta property="og:description" content="{escape(desc)}">
<meta property="og:url" content="{canonical}">
<meta property="og:image" content="{site}{art}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/mark.svg">
<link rel="stylesheet" href="/assets/logbook.css?v={env['V']}-2">
<script type="application/ld+json">{json.dumps(ld,ensure_ascii=False)}</script>
<script defer src="/js/logbook.js?v={env['V']}"></script>
</head>
<body class="{name}">
<header class="nav">
 <a href="{home}"><img src="/assets/wing.svg" width="44" height="40" alt="">{t('資安航空','SecTools Airlines')}</a>
 <a hreflang="{t('en','zh-Hant')}" href="{t('/en/','/')}{name}/">{t('English','繁中')}</a>
 <button hidden data-off="{t('暫停動畫','Pause motion')}" data-on="{t('播放動畫','Play motion')}"></button>
</header>
<main>
<section class="cover">
 <picture>{'' if is_letter else '<source media="(max-width:600px) and (orientation:portrait)" srcset="/assets/logbook/tokyo-portrait.webp">'}<img fetchpriority="high" class="back" src="{art}" alt="{label}"></picture>
 <div class="glints" aria-hidden="true">{dots}</div>
 <div class="copy"><small>{label}</small><h1><span>{headline}</span>{headline2}</h1>
 <p>{lead}</p><div class="actions">{actions}</div></div>
 <a class="down" href="#{next_id}" aria-label="{t('往下閱讀','Read on')}"></a>
</section>
{body}
</main>
<footer>
 <nav><a href="{home}">{t('回到登機證','Boarding pass')}</a><a href="{home}route/">{t('航線介紹','Routes')}</a><a href="{home}{'about' if is_letter else 'thanks'}/">{t('關於遊戲','About') if is_letter else t('小晴的感謝信','A letter from Xiaoqing')}</a></nav>
 <p>{t('資安航空為虛構航空公司，所有航班僅供遊戲模擬。','SecTools Airlines and all flights are fictional and for simulation only.')}</p>
{'' if is_letter else '<p>© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · <a href="/tiles/streets/">Protomaps / ODbL</a> · USGS / NOAA / Mapzen · NASA Blue Marble</p>'}
</footer>
</body></html>
'''
            path = Path(env['ROOT'],url.strip('/'),'index.html')
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(output,encoding='utf-8')
    return urls
