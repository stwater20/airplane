"""把機隊圖鑑的主視覺拍成 1200x630 分享圖（中文 assets/fleet/og/*.jpg，英文 assets/fleet/og/en/*.jpg）。改了圖鑑的插圖或文案後再跑一次。

用法：python3 -I scripts/og_fleet.py [機型代號 en/機型代號 ...]    需要 macOS 與 Google Chrome。
"""
import concurrent.futures
import functools
import http.server
import os
import subprocess
import sys
import tempfile
import threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'fleet', 'og')
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
CSS = b'''<style>
html{overflow:hidden}.desk,.figures,main,.board,.onward,footer,.masthead>*:not(:first-child),.gateSign a,.trail{display:none!important}
.stand{height:630px!important;min-height:630px!important;--gutter:64px!important;--ground:78px!important;--mast:84px!important}
.stand:not(.lobby){--m:min(calc((100cqw - 128px) / (var(--L) + 2)),calc(262px / (var(--H) + 1)))!important}
.fleet .arrival{padding-top:18px}.fleet .arrival h1{font-size:112px}.fleet .arrival p{font-size:28px}
*,*::before{animation:none!important}</style></head>'''


class Studio(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if not self.path.startswith('/_og/'):
            return super().do_GET()
        lang, slug = os.path.split(self.path[5:])
        with open(os.path.join(ROOT, lang, 'fleet', '' if slug == 'fleet' else slug, 'index.html'), 'rb') as f:
            page = f.read().replace(b'</head>', CSS, 1)
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.end_headers()
        self.wfile.write(page)

    def log_message(self, *args):
        pass


os.makedirs(os.path.join(OUT, 'en'), exist_ok=True)
http.server.ThreadingHTTPServer.request_queue_size = 256  # 預設 5，平行拍照時圖片會被拒絕連線
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Studio, directory=ROOT))
threading.Thread(target=server.serve_forever, daemon=True).start()
planes = sorted(d for d in os.listdir(os.path.join(ROOT, 'fleet')) if os.path.isdir(os.path.join(ROOT, 'fleet', d)))
slugs = sys.argv[1:] or [lang + slug for lang in ('', 'en/') for slug in ['fleet'] + planes]


def shoot(slug, tmp):
    name = slug.replace('/', '-')
    png, jpg = os.path.join(tmp, name + '.png'), os.path.join(OUT, slug + '.jpg')
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', f'--user-data-dir={tmp}/{name}',
                    '--window-size=1200,630', '--virtual-time-budget=4000', f'--screenshot={png}',
                    f'http://127.0.0.1:{server.server_port}/_og/{slug}'], capture_output=True, timeout=90)
    subprocess.run(['sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', '84', png, '--out', jpg], capture_output=True, check=True)
    return f'{slug} {os.path.getsize(jpg) // 1024} KB'


with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) if sys.version_info >= (3, 10) else tempfile.TemporaryDirectory() as tmp:
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        for line in pool.map(lambda slug: shoot(slug, tmp), slugs):
            print(line, flush=True)
server.shutdown()
