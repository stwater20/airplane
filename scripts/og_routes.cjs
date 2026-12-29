// Run against the local static server after build_pages.py. Browser tool only, no client dependency.
// node scripts/og_routes.cjs http://127.0.0.1:8000
const { chromium } = require('playwright');
const path = require('node:path');
const base = new URL(process.argv[2] || 'http://127.0.0.1:8000');
if (!['127.0.0.1','localhost'].includes(base.hostname)) throw new Error('Use a local preview server.');
const cards = [
  ['home', '飛向日本', '松山・桃園出發　｜　免費 3D 飛行模擬遊戲'],
  ['en', 'Fly to Japan', 'Free 3D flight simulator from Taipei'],
  ['faq', '常見問題', '飛向日本　｜　遊戲說明與存檔'],
  ['guide', '飛行攻略', '模擬飛行　｜　操控、穿環與拍照'],
  ['route', '台北飛日本', '六座機場　｜　觀景航線指南'],
  ['en-route', 'Routes to Japan', 'Six airports from Okinawa to Hokkaido'],
];
const codes = { tokyo:'NRT', osaka:'KIX', okinawa:'OKA', haneda:'HND', fukuoka:'FUK', sapporo:'CTS' };
for (const [region, title, english] of [['tokyo','東京成田','Tokyo Narita'],['osaka','大阪','Osaka'],['okinawa','沖繩','Okinawa'],['haneda','東京羽田','Haneda'],['fukuoka','福岡','Fukuoka'],['sapporo','札幌','Sapporo']]) {
  cards.push(['route-'+region, '台北飛'+title, '模擬航線指南　｜　觀景與拍照', region]);
  cards.push(['en-route-'+region, 'Taipei to '+english, 'Scenic flight and photo guide', region]);
}

async function render() {
  const browser = await chromium.launch({ channel:'chrome', args:['--disable-gpu'] });
  try {
    const tab = await browser.newPage({ viewport:{width:1200,height:630}, reducedMotion:'reduce' });
    tab.setDefaultTimeout(40000);
    await tab.goto(new URL('/',base).href);
    for (const [file,title,note,region] of cards) {
      const en = file.startsWith('en');
      const scene = region ? `<img class="land" src="/assets/postcards/${region}.svg">`
        : '<div class="panorama"><i class="sunrise"></i><i class="cloudBank"></i><i class="mount"></i><i class="coast"></i><i class="landmark"></i></div>';
      await tab.setContent(`<!doctype html><html lang="${en?'en':'zh-Hant'}"><head>
        <base href="${base.origin}/"><meta charset="utf-8">
        <link href="/assets/terminal.css?v=5" rel="stylesheet">
        <style>
          *{box-sizing:border-box;animation:none!important}body{margin:0;overflow:hidden;background:#fcf6e6;color:#093f3c;font:600 24px -apple-system,sans-serif}
          main{position:absolute;inset:0;isolation:isolate}
          .land,.panorama{position:absolute;inset:0 0 0 auto;width:1040px;height:100%;object-fit:cover;z-index:-2}
          .panorama{left:150px;width:1220px}.panorama .mount,.panorama .coast{left:70px}.panorama .landmark{display:none}.panorama .sunrise{left:56%}
          main::after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,#faf7e9 8%,#faf7e9fa 26%,#faf7e9de 36%,transparent 65%)}
          .jet{width:440px;position:absolute;right:102px;top:83px;transform:rotate(-10deg);filter:drop-shadow(0 9px 13px #152d3833)}
          header{display:flex;gap:12px;align-items:center;letter-spacing:.035em}header img{width:68px}
          main{padding:50px 65px}.pair{margin-top:85px;letter-spacing:.16em;color:#966040;font-size:21px}
          h1{font:700 91px/1.08 var(--display);margin:18px 0 24px;max-width:650px;text-wrap:balance}
          h1:lang(en){font:normal ${title.length>13?74:86}px/1.04 Georgia;letter-spacing:-.045em;max-width:555px}
          footer{position:absolute;bottom:46px;font-size:19px;letter-spacing:.04em}
        </style></head>
        <body><main>${scene}<img class="jet" src="/assets/sky/jet.svg"><header><img src="/assets/mark.svg">SecTools Airlines</header>
          <div class="pair">TSA · TPE　/　${codes[region]||'JAPAN'}</div><h1>${title}</h1><div>${note}</div>
          <footer>${en?'Fictional flight · Simulation only':'虛構航班｜僅供遊戲模擬'}</footer>
        </main></body></html>`,{ waitUntil:'load' });
      await tab.evaluate(async()=>{await Promise.all(Array.from(document.images,img=>img.decode()));await document.fonts.ready});
      await tab.screenshot({path:path.join(__dirname,'../assets/postcards',file+'.jpg'),type:'jpeg',quality:90});
      console.log(file+'.jpg');
    }
  } finally { await browser.close(); }
}
render().catch(e=>{console.error(e);process.exitCode=1});
