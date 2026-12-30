#!/bin/sh
# 為靜態入口及模組（包含動態 import）加上同一個版本，避免載入多份模組狀態。
# 用法：sh scripts/bump-version.sh
set -eu
cd "$(dirname "$0")/.."
python3 -I - <<'PY'
from datetime import datetime
from pathlib import Path
import re

version = datetime.now().strftime('%Y%m%d%H%M%S')
for path in [Path('index.html'), *Path('js').glob('*.js')]:
    target = r'js/lobby\.js|assets/flight\.css|/assets/departures\.css' if path.suffix == '.html' else r'\./[\w-]+\.js'
    src = path.read_text(encoding='utf-8')
    output = re.sub(r"""(['"])(""" + target + r""")(?:\?v=\d+)?\1""",
                    lambda m: m[1] + m[2] + '?v=' + version + m[1], src)
    if output != src:
        path.write_text(output, encoding='utf-8')
print('version', version)
PY
python3 -I scripts/build_pages.py
