"""機隊圖鑑的等比例插圖。所有座標都是公尺：x 從機鼻往後量，z 從地面往上量，y 從機身中線往翼尖量。

側視圖機鼻朝右、放下起落架停在地面，1 公尺 = 10 個 SVG 單位，14 種機型共用同一個比例。
"""
import math

U = 10          # 每公尺幾個單位
PAD = 2.0       # 四周留白（公尺）

INK, JADE, APRICOT = '#083f3c', '#05655a', '#fe925b'


def f(v):
    return f'{v:.1f}'.rstrip('0').rstrip('.')


class Side:
    def __init__(self, a):
        self.a = a
        self.g = a['geo']
        self.L, self.H = a['length'], a['height']
        self.top = self.H + PAD
        self.w = (self.L + 2 * PAD) * U
        self.h = (self.top + 1.0) * U

    def X(self, x): return (self.L + PAD - x) * U
    def Y(self, z): return (self.top - z) * U
    def p(self, x, z): return f'{f(self.X(x))} {f(self.Y(z))}'

    def path(self, *cmds):
        out = []
        for c in cmds:
            if isinstance(c, str):
                out.append(c)
            else:
                out.append(c[0] + ' '.join(self.p(*pt) for pt in c[1:]))
        return ''.join(out)

    # ───── 機身 ─────
    def hull(self):
        g, L = self.g, g_len(self)
        D, c = g['d'], g['c']
        up, lo = c + D / 2, c - D / 2
        kind = g.get('nose', 'airbus')
        tz = c - D * {'needle': .02, 'gulf': .13, 'atr': .16, '747': .1, 'a380': .17}.get(kind, .13)
        crown = g.get('crown', 1.75) * D
        tail_up, tail_lo = L - g.get('taper_up', 2.6) * D, L - g.get('taper_lo', 3.35) * D
        e1, e2 = c + D * g.get('end_up', .33), c + D * g.get('end_lo', .15)

        d = [('M', (0, tz))]
        if kind == 'needle':          # 協和號：細長機鼻
            d += [('C', (1.2, tz + .32), (3.6, c + D * .1), (5.4, c + D * .22)), ('C', (6.6, c + D * .36), (7.6, up - .02), (9.6, up))]
        elif kind == '747':
            h = g['hump']
            d += [('C', (.02, tz + D * .16), (.5, c + D * .22), (1.35, c + D * .42)), ('C', (2.3, up + h * .1), (3.4, up + h * .62), (4.6, up + h * .86)),
                  ('C', (6.4, up + h), (7.8, up + h), (10, up + h)), ('L', (g['hump_end'], up + h)),
                  ('C', (g['hump_end'] + 4, up + h), (g['hump_end'] + 5, up), (g['hump_end'] + 10, up))]
        elif kind == 'a380':
            d += [('C', (.02, tz + D * .13), (.5, c + D * .02), (1.6, c + D * .16)), ('C', (3.4, c + D * .35), (5.6, up), (10.4, up))]
        elif kind == 'smooth':        # 787、A350：機鼻與擋風玻璃連成一線
            d += [('C', (.02, tz + D * .13), (.12 * D, c + D * .06), (.36 * D, c + D * .2)), ('C', (.75 * D, c + D * .4), (1.15 * D, up), (crown, up))]
        elif kind == 'boeing':        # 737、777：機鼻較尖，擋風玻璃有明顯折角
            d += [('C', (.01, tz + D * .1), (.16 * D, c - D * .02), (.44 * D, c + D * .11)), ('L', (.80 * D, c + D * .35)), ('C', (1.02 * D, c + D * .46), (1.3 * D, up), (crown, up))]
        elif kind == 'gulf':
            d += [('C', (.03, tz + D * .12), (.3 * D, c + D * .02), (.62 * D, c + D * .13)), ('L', (1.05 * D, c + D * .38)), ('C', (1.3 * D, c + D * .47), (1.6 * D, up), (crown * 1.15, up))]
        elif kind == 'atr':
            d += [('C', (.02, tz + D * .14), (.18 * D, c + D * .0), (.42 * D, c + D * .11)), ('L', (.80 * D, c + D * .38)), ('C', (1.02 * D, c + D * .48), (1.3 * D, up), (crown, up))]
        else:                         # A320、A330：圓鼻，擋風玻璃微折
            d += [('C', (.0, tz + D * .15), (.13 * D, c + D * .02), (.34 * D, c + D * .14)), ('L', (.68 * D, c + D * .35)), ('C', (.9 * D, c + D * .46), (1.25 * D, up), (crown, up))]
        d += [('L', (tail_up, up)), ('C', (tail_up + .9 * D, up), (L - .9 * D, e1 + D * .06), (L - .1 * D, e1)),
              ('C', (L, e1 - .01), (L, e2 + .02), (L - .12 * D, e2)),
              ('C', (L - 1.1 * D, e2 - D * .16), (tail_lo + 1.05 * D, lo), (tail_lo, lo)), ('L', ((3.2 if kind == 'needle' else 1.35) * D, lo)),
              ('C', ((2 if kind == 'needle' else .62) * D, lo), (.04 * D, tz - D * .24), (0, tz)), 'Z']
        return self.path(*d)

    def fin(self):
        rl, rt, tl, tt = self.g['fin']                 # 根前緣、根後緣、尖前緣、尖後緣
        zr = self.g['c'] + self.g['d'] * .42
        base, tip = zr + self.g['d'] * .06, self.H
        fil = self.g.get('fillet', 2.2)
        r = min(.5, (tt - tl) * .22)
        if 'dorsal' in self.g:                         # 737：前面多一截低矮的背鰭，前緣有明顯折角
            dz = self.g['dorsal']
            return self.path(('M', (rl - fil, zr)), ('C', (rl - fil * .7, base + dz * .32), (rl - fil * .3, base + dz * .7), (rl, base + dz)), ('L', (tl - r * .4, tip - r)), ('Q', (tl, tip), (tl + r, tip)),
                             ('L', (tt - r * .5, tip)), ('Q', (tt, tip), (tt, tip - r * .8)), ('L', (rt, zr - self.g['d'] * .06)), 'Z')
        return self.path(('M', (rl - fil, zr)), ('C', (rl - fil * .2, base + .05), (rl, base + (tip - base) * .05), (rl + (tl - rl) * .1, base + (tip - base) * .1)),
                         ('L', (tl - r * .4, tip - r)), ('Q', (tl, tip), (tl + r, tip)), ('L', (tt - r * .5, tip)), ('Q', (tt, tip), (tt, tip - r * .8)), ('L', (rt, zr - self.g['d'] * .06)), 'Z')

    def stab(self):
        x, cr, dx, ct, z, dz = self.g['stab']          # 根前緣、根弦、後掠位移、尖弦、根高、上反
        return self.path(('M', (x, z)), ('L', (x + dx, z + dz + .1)), ('L', (x + dx + ct, z + dz)), ('L', (x + cr, z - .15)), ('Q', (x + cr * .4, z - .42), (x, z)), 'Z')

    def wing(self):
        x, cr, dx, ct, z, dz = self.g['wing']
        t = cr * .055
        return self.path(('M', (x - .25, z)), ('C', (x + dx * .3, z + dz * .34 + t * .7), (x + dx * .7, z + dz * .72 + t * .3), (x + dx, z + dz + .08)), ('L', (x + dx + ct, z + dz - .06)),
                         ('C', (x + dx * .72 + cr * .55, z + dz * .56), (x + cr + dx * .22, z + dz * .1), (x + cr, z - t * .35)), ('C', (x + cr * .6, z - t * 1.7), (x + cr * .12, z - t * 1.5), (x - .25, z)), 'Z')

    def winglet(self):
        kind = self.g.get('tip', 'raked')
        x, cr, dx, ct, z, dz = self.g['wing']
        x0, x1, z0 = x + dx, x + dx + ct, z + dz
        if kind == 'sharklet':
            h = self.g.get('tiph', 2.4)
            return self.path(('M', (x0 + ct * .1, z0)), ('C', (x0 + ct * .55, z0 + h * .12), (x0 + ct * .8, z0 + h * .5), (x0 + ct * 1.02, z0 + h)), ('L', (x0 + ct * 1.42, z0 + h)),
                             ('C', (x1 + ct * .28, z0 + h * .5), (x1 + ct * .1, z0 + h * .15), (x1, z0 - .06)), 'Z')
        if kind == 'curl':      # A350、A330neo 的弧形翼尖
            h = self.g.get('tiph', 2.2)
            return self.path(('M', (x0 - ct * .15, z0)), ('C', (x0 + ct * .7, z0 + h * .05), (x0 + ct * 1.35, z0 + h * .45), (x0 + ct * 1.95, z0 + h)), ('L', (x0 + ct * 2.12, z0 + h * .98)),
                             ('C', (x1 + ct * .85, z0 + h * .42), (x1 + ct * .4, z0 + h * .1), (x1, z0 - .06)), 'Z')
        if kind == 'fence':
            return self.path(('M', (x0 + ct * .2, z0)), ('L', (x0 + ct * .8, z0 + 1.2)), ('L', (x0 + ct * 1.05, z0 + 1.2)), ('L', (x1, z0)), ('L', (x0 + ct * .95, z0 - 1.1)), ('L', (x0 + ct * .72, z0 - 1.1)), 'Z')
        return ''

    # ───── 引擎 ─────
    def engine(self, e):
        x, z, n, d = e['x'], e['z'], e['len'], e['d']
        r = d / 2
        cowl = self.cowl(e)
        core = self.path(('M', (x + n * .78, z + r * .5)), ('L', (x + n * .97, z + r * .3)), ('L', (x + n * 1.13, z + .06)), ('L', (x + n * .97, z - r * .32)), ('L', (x + n * .78, z - r * .52)), 'Z')
        xw, cr, dx, ct, zw, dz = self.g['wing']
        k = e.get('k', .3)          # 引擎在半翼展上的位置
        wx, wz = xw + dx * k, zw + dz * k
        pylon = self.path(('M', (x + n * .3, z + r * .95)), ('C', (x + n * .45, z + r * 1.32), (wx - .5, wz + .15), (wx + .4, wz + .12)), ('L', (wx + cr * .34, wz - .1)), ('L', (x + n * .98, z + r * .28)), ('L', (x + n * .75, z + r * .5)), 'Z')
        o = f'<path d="{pylon}" fill="url(#pylon)"/><path d="{core}" fill="#5d7377"/>'
        if e.get('chevron'):        # 787、747-8 的鋸齒狀噴口
            pts, m = [], 7
            for i in range(m + 1):
                zz = z + r * .76 - (r * 1.5) * i / m
                pts.append((x + n * .8, zz))
                if i < m:
                    pts.append((x + n * .8 + .3, zz - r * .75 / m))
            o += f'<path d="{self.path(("M", pts[0]), ("L", *pts[1:]), "Z")}" fill="#0b5a51"/>'
        o += f'<path d="{cowl}" fill="url(#cowl)"/>'
        lip = self.path(('M', (x + .02, z + r * .86)), ('Q', (x - .22, z), (x + .06, z - r * (.74 if e.get('flat') else .84))), ('L', (x + n * .075, z - r * (.86 if e.get('flat') else .97))), ('Q', (x + n * .03, z), (x + n * .075, z + r * .98)), 'Z')
        o += f'<path d="{lip}" fill="#e6ecea"/>'
        o += f'<path d="{self.path(("M", (x + n * .42, z + r * 1)), ("Q", (x + n * .39, z), (x + n * .42, z - r * .98)))}" stroke="#ffffff" stroke-opacity=".28" stroke-width=".7" fill="none"/>'
        return o

    def cowl(self, e):
        x, z, n, r = e['x'], e['z'], e['len'], e['d'] / 2
        return self.path(('M', (x + .02, z + r * .86)), ('C', (x + n * .1, z + r * 1.03), (x + n * .3, z + r * 1.06), (x + n * .5, z + r * .97)), ('L', (x + n * .8, z + r * .76)),
                         ('L', (x + n * .8, z - r * .74)), ('C', (x + n * .55, z - r * .98), (x + n * .28, z - r * 1.02), (x + n * .1, z - r * (.86 if e.get('flat') else 1))),
                         ('L', (x + .06, z - r * (.74 if e.get('flat') else .84))), ('Q', (x - .22, z), (x + .02, z + r * .86)), 'Z')

    def prop(self, e):              # ATR：渦輪螺旋槳短艙
        x, z, n, d = e['x'], e['z'], e['len'], e['d']
        r = d / 2
        nac = self.path(('M', (x + .3, z + r * .55)), ('C', (x + 1.2, z + r * 1.05), (x + 2.2, z + r * 1.1), (x + n * .6, z + r)), ('L', (x + n, z + r * .3)), ('C', (x + n * .8, z - r * .9), (x + n * .4, z - r * 1.3), (x + 1, z - r * 1.15)),
                        ('C', (x + .5, z - r * 1.05), (x + .32, z - r * .7), (x + .3, z - r * .5)), 'Z')
        spin = self.path(('M', (x - .55, z)), ('Q', (x - .2, z + .34), (x + .34, z + .36)), ('L', (x + .34, z - .36)), ('Q', (x - .2, z - .34), (x - .55, z)), 'Z')
        o = f'<path d="{nac}" fill="url(#cowl)"/><path d="{self.path(("M", (x + .6, z - r * 1.02)), ("Q", (x + 1.3, z - r * .62), (x + 2.1, z - r * 1.24)), "Z")}" fill="#062f2d" opacity=".6"/>'
        if self.air:
            o += f'<ellipse cx="{f(self.X(x + .02))}" cy="{f(self.Y(z))}" rx="1.9" ry="{f(e["prop"] / 2 * U)}" fill="#2c3f42" opacity=".32"/>'
        for ang in () if self.air else (0, 60, 120, 180, 240, 300):      # 六葉槳側看只露出高度
            zz = z + math.cos(math.radians(ang + 14)) * e['prop'] / 2
            o += f'<path d="{self.path(("M", (x - .05, z)), ("Q", (x - .24, (z + zz) / 2), (x - .04, zz)), ("L", (x + .1, zz)), ("Q", (x + .2, (z + zz) / 2), (x + .16, z)), "Z")}" fill="#2c3f42"/>'
        return o + f'<path d="{spin}" fill="{APRICOT}"/>'

    # ───── 起落架 ─────
    def gear(self, x, wheels, r, attach, far=False):
        pitch = r * 2.22
        xs = [x + (i - (wheels - 1) / 2) * pitch for i in range(wheels)]
        o = f'<path d="{self.path(("M", (x - .16, attach)), ("L", (x - .12, r)), ("L", (x + .12, r)), ("L", (x + .2, attach)), "Z")}" fill="#9fb0ae"/>'
        if wheels > 1:
            o += f'<path d="{self.path(("M", (xs[0], r + .1)), ("L", (xs[-1], r + .1)), ("L", (xs[-1], r - .1)), ("L", (xs[0], r - .1)), "Z")}" fill="#7f9391"/>'
        for q in xs:
            o += f'<circle cx="{f(self.X(q))}" cy="{f(self.Y(r))}" r="{f(r * U)}" fill="#1b2a2d"/><circle cx="{f(self.X(q))}" cy="{f(self.Y(r))}" r="{f(r * U * .46)}" fill="#a9b8b5"/>'
        return o

    def far_gear(self):
        g, lo, zw = self.g, self.g['c'] - self.g['d'] / 2, self.g['wing'][4]
        return ''.join(f'<g opacity=".55">{self.gear(m[0] - .35, m[1], g.get("wheel", .58), max(zw, lo) if zw <= g["c"] else lo + .2)}</g>' for m in g['main'])

    def near_gear(self):
        g, lo, zw, wr = self.g, self.g['c'] - self.g['d'] / 2, self.g['wing'][4], self.g.get('wheel', .58)
        return self.gear(g['nose_gear'], 1, g.get('nose_wheel', wr * .8), lo + g['d'] * .06) + ''.join(
            self.gear(m[0], m[1], wr, (zw + .1) if zw <= g['c'] else lo + .25) for m in g['main'])

    def gear_svg(self):
        """只有起落架，和 svg() 同一張畫布，墊在 air 版後面就能往上收。"""
        return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {f(self.w)} {f(self.h)}">{self.far_gear()}{self.near_gear()}</svg>'

    # ───── 窗與門 ─────
    def windows(self):
        g, o = self.g, ''
        for row in g['rows']:
            x0, x1, z = row[:3]
            w, h, step = (row + g.get('pane', (.25, .36, .533)))[3:6] if len(row) > 3 else g.get('pane', (.25, .36, .533))
            skip = [d for d in g['doors'] if abs(d[1] - (z - .45)) < 1.1]
            x, d = x0, ''
            while x <= x1:
                if all(abs(x - q[0]) > .85 for q in skip):
                    X, Y = self.X(x + w / 2), self.Y(z + h / 2)
                    r = min(w, h) * U * .46
                    W, HH = w * U, h * U
                    d += f'M{f(X + r)} {f(Y)}h{f(W - 2 * r)}q{f(r)} 0 {f(r)} {f(r)}v{f(HH - 2 * r)}q0 {f(r)}-{f(r)} {f(r)}h-{f(W - 2 * r)}q-{f(r)} 0-{f(r)}-{f(r)}v-{f(HH - 2 * r)}q0-{f(r)} {f(r)}-{f(r)}Z'
                x += step
            o += f'<path d="{d}" fill="#24444c"/>'
        for x, z, *s in g['doors']:
            w, h = s or (.95, 1.9)
            o += f'<rect x="{f(self.X(x + w / 2))}" y="{f(self.Y(z + h * .72))}" width="{f(w * U)}" height="{f(h * U)}" rx="2.4" fill="none" stroke="#8ba19e" stroke-width=".8"/>'
        return o

    def cockpit(self):
        g = self.g
        D, c, kind = g['d'], g['c'], g.get('nose', 'airbus')
        glass = 'url(#glass)'
        def poly(*pts, fill=glass, extra=''):
            return f'<path d="{self.path(("M", (pts[0][0] * D, c + pts[0][1] * D)), ("L", *[(q[0] * D, c + q[1] * D) for q in pts[1:]]), "Z")}" fill="{fill}" {extra}stroke-linejoin="round"/>'
        s = 'stroke="#f6f7f0" stroke-width="1.1" '
        if kind == 'needle':
            return poly((1.52, .14), (1.95, .30), (2.35, .40), (2.42, .24), (2.0, .12), extra=s)
        if kind == '747':
            z = (g['c'] + g['d'] / 2 + g['hump'] * .28 - c) / D
            return poly((.40, z), (.52, z + .10), (.66, z + .10), (.66, z - .02), extra=s) + poly((.67, z - .02), (.67, z + .10), (.83, z + .09), (.83, z - .01), extra=s)
        if kind == 'a380':
            return poly((.22, .055), (.31, .145), (.42, .145), (.42, .03), extra=s) + poly((.43, .03), (.43, .145), (.55, .14), (.55, .035), extra=s) + poly((.56, .035), (.56, .138), (.64, .128), (.66, .045), extra=s)
        if kind == 'smooth':
            o = ''
            if g.get('mask'):
                o = poly((.30, .15), (.47, .275), (.62, .34), (.86, .30), (.92, .15), (.82, .075), (.47, .075), fill='#16272c', extra='stroke="#16272c" stroke-width="1.6" ')
            return o + poly((.36, .15), (.51, .275), (.65, .275), (.64, .125), extra=s) + poly((.655, .125), (.665, .275), (.83, .245), (.80, .125), extra=s)
        if kind == 'boeing':
            return poly((.44, .115), (.71, .30), (.79, .295), (.75, .10), extra=s) + poly((.765, .10), (.805, .295), (.93, .265), (.905, .10), extra=s)
        if kind == 'atr':
            return poly((.43, .13), (.74, .345), (.84, .335), (.80, .11), extra=s) + poly((.815, .11), (.855, .335), (1.0, .30), (.97, .12), extra=s)
        if kind == 'gulf':
            return poly((.66, .13), (1.0, .345), (1.16, .33), (1.13, .10), extra=s) + poly((1.15, .10), (1.18, .33), (1.42, .29), (1.38, .12), extra=s)
        o = ''
        if g.get('mask'):
            o = poly((.29, .115), (.56, .315), (.78, .335), (.96, .275), (.96, .12), (.84, .065), (.40, .065), fill='#16272c', extra='stroke="#16272c" stroke-width="1.6" ')
        return o + poly((.35, .12), (.60, .30), (.71, .297), (.68, .10), extra=s) + poly((.695, .10), (.725, .297), (.86, .262), (.86, .19), (.83, .10), extra=s)

    def svg(self, air=False):
        """停在地面的完整側視圖。air=True 是起飛後的樣子：沒有影子和起落架，螺旋槳轉成一片。"""
        a, g = self.a, self.g
        self.air = air
        D, c, L = g['d'], g['c'], g_len(self)
        lo, up = c - D / 2, c + D / 2
        hull, fin = self.hull(), self.fin()
        xw, cr, dx, ct, zw, dz = g['wing']
        high = zw > c
        o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {f(self.w)} {f(self.h)}">']
        y0, y1 = self.Y(up + g.get('hump', 0)), self.Y(lo)
        o.append(f'''<defs>
<linearGradient id="hull" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="{f(y0)}" y2="{f(y1)}"><stop stop-color="#fff4dc"/><stop offset=".1" stop-color="#fffef8"/><stop offset=".5" stop-color="#f8f8f1"/><stop offset=".72" stop-color="#d9e2dd"/><stop offset=".9" stop-color="#a3b5b3"/><stop offset="1" stop-color="#7c9392"/></linearGradient>
<linearGradient id="paint" x2=".2" y2="1"><stop stop-color="#1b9481"/><stop offset=".5" stop-color="#05655a"/><stop offset="1" stop-color="#043f3c"/></linearGradient>
<linearGradient id="cowl" x2="0" y2="1"><stop stop-color="#4bb3a1"/><stop offset=".2" stop-color="#0a7b6d"/><stop offset=".55" stop-color="#05594f"/><stop offset=".92" stop-color="#062f2f"/><stop offset="1" stop-color="#3c6463"/></linearGradient>
<linearGradient id="wing" x2="0" y2="1"><stop stop-color="#e9efea"/><stop offset=".45" stop-color="#b9c8c4"/><stop offset="1" stop-color="#7a9190"/></linearGradient>
<linearGradient id="pylon" x2="0" y2="1"><stop stop-color="#c6d2ce"/><stop offset="1" stop-color="#7f9695"/></linearGradient>
<linearGradient id="glass" x2="1" y2="1"><stop stop-color="#5d8086"/><stop offset="1" stop-color="#122d37"/></linearGradient>
<radialGradient id="shade"><stop stop-color="#0a2b2a" stop-opacity=".42"/><stop offset=".6" stop-color="#0a2b2a" stop-opacity=".2"/><stop offset="1" stop-color="#0a2b2a" stop-opacity="0"/></radialGradient>
<clipPath id="h"><path d="{hull}"/></clipPath><clipPath id="t"><path d="{fin}"/></clipPath></defs>''')
        if not air:
            o.append(f'<ellipse cx="{f(self.X(self.L * .5))}" cy="{f(self.Y(-.05))}" rx="{f(self.L * .47 * U)}" ry="{f(min(9.4, 5 + D * .9))}" fill="url(#shade)"/>')
        # 遠側起落架與引擎
        if not air:
            o.append(self.far_gear())
        # 垂直尾翼
        o.append(f'<path d="{fin}" fill="url(#paint)"/>')
        rl, rt, tl, tt = g['fin']
        fh = self.H - up
        o.append(f'<g clip-path="url(#t)"><path d="{self.path(("M", (rl - 4, self.H + 1)), ("L", (tt + 4, self.H + 1)), ("L", (tt + 4, self.H - fh * .115)), ("C", (tt - 1, self.H - fh * .10), (tl, self.H - fh * .17), (rl - 4, self.H - fh * .32)), "Z")}" fill="#ffae6b"/></g>')
        if g.get('tee') is None and 'logo' not in g:
            lx, lz, ls = tl + (tt - tl) * .55 - (tl - rl) * .28, up + fh * .55, fh * .031
            o.append(f'<g transform="translate({f(self.X(lx) - 32 * ls)} {f(self.Y(lz) - 24 * ls)}) scale({ls:.3f})"><circle cx="46" cy="12" r="9" fill="#ffaa5f"/><path fill="#fffcef" d="M1 17c14 0 24 4 29 11C39 23 51 19 64 19 50 24 42 31 35 38 27 48 20 53 7 54c10-5 14-11 14-17C20 30 11 22 1 17Z"/><path fill="#a8e3d0" d="M0 28c6 0 13 2 16 6 3 4 1 9-7 14 3-8 0-13-9-20Zm27 26c11-11 13-19 29-25-11 9-14 22-29 25Z"/></g>')
        # 方向舵縫
        o.append(f'<path d="{self.path(("M", (tt - (tt - tl) * .3, self.H - .15)), ("L", (rt - (rt - rl) * .24, up + .1)))}" stroke="#ffffff" stroke-opacity=".35" stroke-width=".9"/>')
        # 翼身整流罩：只露出機腹下的弧線
        if not high and kind_of(g) != 'needle':
            b = D * .085
            o.append(f'<path d="{self.path(("M", (xw - D * .9, lo + D * .1)), ("C", (xw + D * .2, lo - b), (xw + cr * .2, lo - b), (xw + cr * .5, lo - b)), ("C", (xw + cr * .9, lo - b), (xw + cr + D * .3, lo - b * .4), (xw + cr + D * 1.1, lo + D * .1)), "Z")}" fill="#8da2a0"/>')
        # 機身
        o.append(f'<path d="{hull}" fill="url(#hull)" stroke="#b7c4bf" stroke-width=".6"/>')
        s = g.get('sweep', L - 4.3 * D)       # 尾段塗裝的起點
        o.append(f'<g clip-path="url(#h)"><path d="{self.path(("M", (s - 1.4 * D, lo - 1)), ("C", (s + .3 * D, lo + D * .2), (s + 1.3 * D, c + D * .1), (s + 2.0 * D, up + 1)), ("L", (L + 3, up + 1)), ("L", (L + 3, lo - 1)), "Z")}" fill="url(#paint)"/>'
                 f'<path d="{self.path(("M", (s - 1.4 * D - .1, lo - 1)), ("C", (s + .3 * D, lo + D * .2), (s + 1.3 * D, c + D * .1), (s + 2.0 * D, up + 1)))}" fill="none" stroke="#ffae6b" stroke-width="{f(max(1.6, D * .55))}"/>'
                 f'<path d="{self.path(("M", (0, lo - 1)), ("L", (0, lo + D * .02)), ("L", (L, lo + D * .02)), ("L", (L, lo - 1)), "Z")}" fill="#0a2b2a" opacity=".16"/>'
                 f'<path d="{self.path(("M", (D * 1.4, up - D * .055)), ("L", (L - 2.7 * D, up - D * .055)))}" stroke="#ffffff" stroke-width="{f(D * .35)}" stroke-linecap="round" opacity=".8"/></g>')
        o.append(self.windows())
        o.append(self.cockpit())
        # 機身上的名稱
        wz = g['rows'][0][2]
        top = wz + (g['rows'][0][4] if len(g['rows'][0]) > 3 else .36) / 2      # 窗戶上緣
        band = up - top
        fs = g.get('font', band * .43 / .72 * U)
        tx, tz = g['title'] if isinstance(g['title'], tuple) else (g['title'], top + band * .2)
        o.append(f'<text x="{f(self.X(tx))}" y="{f(self.Y(tz))}" text-anchor="middle" font-family="Helvetica Neue,Arial,sans-serif" font-size="{f(fs)}" font-weight="700" letter-spacing=".2" fill="#05655a">SecTools Airlines</text>')
        if kind_of(g) != 'needle':
            o.append(f'<ellipse cx="{f(self.X(L - .02 * D))}" cy="{f(self.Y(c + D * (g.get("end_up", .33) + g.get("end_lo", .15)) / 2))}" rx="{f(D * .25)}" ry="{f(D * .62)}" fill="#0a2b2a"/>')
        # 水平尾翼
        o.append(f'<path d="{self.stab()}" fill="url(#wing)" stroke="#8ea19f" stroke-width=".5"/>')
        # 起落架
        if not air:
            o.append(self.near_gear())
        if g.get('sponson'):       # ATR 機腹兩側的輪艙
            x0, x1 = g['sponson']
            o.append(f'<path d="{self.path(("M", (x0, lo + .5)), ("C", (x0 + .8, lo - .28), (x1 - 1, lo - .3), (x1, lo + .5)), ("C", (x1 - 1, lo + .95), (x0 + .8, lo + .95), (x0, lo + .5)), "Z")}" fill="url(#wing)" stroke="#8ea19f" stroke-width=".5"/>')
        if kind_of(g) == 'needle':
            o.append(self.delta())
        else:
            # 機尾引擎在機翼後方，先畫；翼吊引擎由外到內
            for e in g['engines']:
                if e.get('rear'):
                    o.append(self.rear_engine(e))
            wing = f'<path d="{self.wing()}" fill="url(#wing)" stroke="#6f8786" stroke-width=".6"/>'
            tipd = self.winglet()
            tip = f'<path d="{tipd}" fill="url(#paint)" stroke="#d5e6df" stroke-width=".7"/>' if tipd else ''
            pods = ''.join(self.engine(e) for e in sorted(g['engines'], key=lambda q: q['y']) if not e.get('rear') and not e.get('prop'))
            if high:
                o.append(wing + ''.join(self.prop(e) for e in g['engines']))
            else:
                o.append(wing + tip + pods)
        o.append('</svg>')
        return '\n'.join(o)

    def rear_engine(self, e):
        x, z, n, r = e['x'], e['z'], e['len'], e['d'] / 2
        d = self.path(('M', (x, z + r * .9)), ('C', (x + n * .2, z + r * 1.05), (x + n * .5, z + r * 1.05), (x + n, z + r * .55)), ('L', (x + n, z - r * .5)), ('C', (x + n * .5, z - r * 1.02), (x + n * .2, z - r * 1.05), (x, z - r * .86)), ('Q', (x - .15, z), (x, z + r * .9)), 'Z')
        lip = self.path(('M', (x, z + r * .9)), ('Q', (x - .15, z), (x, z - r * .86)), ('L', (x + n * .07, z - r * .97)), ('Q', (x + n * .03, z), (x + n * .07, z + r * .98)), 'Z')
        return f'<path d="{d}" fill="url(#cowl)"/><path d="{lip}" fill="#e6ecea"/>'

    def delta(self):               # 協和號：S 形前緣三角翼，引擎成對收在翼下
        x, cr, dx, ct, z, dz = self.g['wing']
        body = self.path(('M', (x, z + .12)), ('C', (x + cr * .3, z + .28), (x + cr * .7, z + .2), (x + cr, z)), ('L', (x + cr + 1.2, z - .12)), ('C', (x + cr * .8, z - .62), (x + cr * .35, z - .5), (x, z + .12)), 'Z')
        e = self.g['engines'][0]
        box = self.path(('M', (e['x'], z - .28)), ('L', (e['x'] + .9, z - e['d'])), ('L', (e['x'] + e['len'] * .72, z - e['d'])), ('L', (e['x'] + e['len'], z - e['d'] * .8)), ('L', (e['x'] + e['len'] + .4, z - .2)), 'Z')
        return (f'<path d="{box}" fill="url(#cowl)"/><path d="{self.path(("M", (e["x"], z - .28)), ("L", (e["x"] + .9, z - e["d"])), ("L", (e["x"] + 1.3, z - e["d"])), ("L", (e["x"] + .5, z - .28)), "Z")}" fill="#e6ecea"/>'
                f'<path d="{body}" fill="url(#wing)" stroke="#6f8786" stroke-width=".6"/>')


def kind_of(g): return g.get('nose', 'airbus')
def g_len(s): return s.g.get('hull', s.L)


# ───── 俯視圖（線稿，機鼻朝右，和側視圖同比例）─────
def plan(a):
    g, L, B = a['geo'], a['length'], a['span']
    w2 = g['width'] / 2
    X = lambda x: (L + PAD - x) * U
    Y = lambda y: (B / 2 + PAD - y) * U
    P = lambda x, y: f'{f(X(x))} {f(Y(y))}'
    xw, cr, dx, ct, zw, dz = g['wing']
    hl = g.get('hull', L)
    k = {'needle': 5.6, 'gulf': 2.2, 'atr': 2.0}.get(kind_of(g), 1.7) * g['width']
    tl = g.get('taper_lo', 3.35) * g['width']
    n1, n2 = ((k * .3, w2 * .22), (k * .55, w2)) if kind_of(g) == 'needle' else ((.02, w2 * .55), (k * .45, w2))
    fus = (f'M{P(0, 0)}C{P(*n1)} {P(*n2)} {P(k, w2)}L{P(hl - tl, w2)}C{P(hl - tl * .45, w2)} {P(hl - .8, w2 * .3)} {P(hl, w2 * .12)}'
           f'L{P(hl, -w2 * .12)}C{P(hl - .8, -w2 * .3)} {P(hl - tl * .45, -w2)} {P(hl - tl, -w2)}L{P(k, -w2)}C{P(n2[0], -n2[1])} {P(n1[0], -n1[1])} {P(0, 0)}Z')
    def half(s):
        b = B / 2 * s
        if kind_of(g) == 'needle':
            return f'M{P(xw - 1, 0)}C{P(xw + 6, w2 * .9 * s)} {P(xw + 12, 3.1 * s)} {P(xw + 18, 4.9 * s)}C{P(xw + 25, 7.4 * s)} {P(xw + 28.5, 10.6 * s)} {P(xw + 32.6, 12.2 * s)}Q{P(xw + 34.2, b)} {P(xw + 35.6, b)}L{P(xw + 36.4, b)}L{P(xw + cr, 5 * s)}L{P(xw + cr, 0)}Z'
        if zw > g['c']:                 # 上單翼：機翼整片跨過機身，外段才開始收窄
            return f'M{P(xw, 0)}L{P(xw, b * .36)}L{P(xw + dx, b * .985)}Q{P(xw + dx + .1, b)} {P(xw + dx + .4, b)}L{P(xw + dx + ct, b)}L{P(xw + cr, b * .36)}L{P(xw + cr, 0)}Z'
        kink = g.get('kink', .34)
        tipx = xw + dx
        kx = xw + dx * kink
        te_k = xw + cr + (.35 if ct > 1.9 else .1)
        rake = ct * .7 if g.get('tip', 'raked') in ('raked', 'curl') else ct * .12
        return (f'M{P(xw - .6, w2 * .5 * s)}L{P(xw, w2 * s)}L{P(tipx, b * .955)}Q{P(tipx + rake * .6, b * .985)} {P(tipx + rake, b)}L{P(tipx + ct + rake * .55, b)}'
                f'L{P(tipx + ct, b * .95)}L{P(te_k + dx * .02, b * kink * 1.05)}L{P(xw + cr, w2 * s)}Z')
    sx, scr, sdx, sct, sz, sdz = g['stab']
    sb = g['stab_span'] / 2 if 'stab_span' in g else 0
    stab = ''.join(f'M{P(sx, .4 * s)}L{P(sx + sdx, sb * s)}L{P(sx + sdx + sct, sb * s)}L{P(sx + scr, .4 * s)}Z' for s in (1, -1)) if sb else ''
    pods = ''
    for e in g['engines']:
        for s in (1, -1):
            r = e['d'] / 2
            x0, x1, y = e['x'], e['x'] + e['len'], e['y'] * s
            pods += f'M{P(x0, y + r * .9)}Q{P(x0 + (x1 - x0) * .3, y + r * 1.1)} {P(x1, y + r * .55)}L{P(x1, y - r * .55)}Q{P(x0 + (x1 - x0) * .3, y - r * 1.1)} {P(x0, y - r * .9)}Z'
            if e.get('prop'):
                pods += f'M{P(x0 - .05, y + e["prop"] / 2)}L{P(x0 - .05, y - e["prop"] / 2)}'
    W, H = (L + 2 * PAD) * U, (B + 2 * PAD) * U
    top = zw > g['c']
    wings = f'<path d="{half(1)}{half(-1)}"/>'
    body = f'<path d="{fus}"/>'
    rear = any(e.get('rear') for e in g['engines'])
    mid = (f'<path d="{pods}"/>' + wings + body) if not rear else (wings + f'<path d="{pods}"/>' + body)
    if top:
        mid = f'<path d="{pods}"/>' + body + wings
    fin = f'<path d="M{P(g["fin"][0], 0)}L{P(g["fin"][3], 0)}" stroke-width="3" stroke-linecap="round"/>'
    fs = W * .038
    gap = fs * 2.2
    length = dim_h(X(L), X(0), H + gap * .35, f'{a["length"]:.1f} m', fs)
    span = dim_v(W + gap * .2, Y(B / 2), Y(-B / 2), f'{B:.1f} m', fs)
    body = f'{mid}<path d="{stab}"/>{fin}'
    return blueprint(W + gap * 1.35, H + gap, body + span + length)


# ───── 藍圖線稿 ─────
LINE, FILL = '#d8efe3', '#125049'


def blueprint(w, h, body):
    body = body.replace('<path ', '<path vector-effect="non-scaling-stroke" ')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {f(w)} {f(h)}"><g fill="{FILL}" stroke="{LINE}" stroke-width="1.3" stroke-linejoin="round" '
            f'font-family="Helvetica Neue,Arial,sans-serif">{body}</g></svg>')


def label(x, y, text, fs, extra=''):
    return f'<text x="{f(x)}" y="{f(y)}" font-size="{f(fs)}" font-weight="600" text-anchor="middle" stroke="none" fill="#ffbd8a" {extra}>{text}</text>'


def dim_h(x0, x1, y, text, fs):
    t = fs * .35
    return (f'<path fill="none" stroke="#ffbd8a" d="M{f(x0)} {f(y - t)}v{f(2 * t)}M{f(x1)} {f(y - t)}v{f(2 * t)}M{f(x0)} {f(y)}H{f(x1)}"/>' + label((x0 + x1) / 2, y + fs * 1.15, text, fs))


def dim_v(x, y0, y1, text, fs):
    t, m = fs * .35, (y0 + y1) / 2
    return (f'<path fill="none" stroke="#ffbd8a" d="M{f(x - t)} {f(y0)}h{f(2 * t)}M{f(x - t)} {f(y1)}h{f(2 * t)}M{f(x)} {f(y0)}V{f(y1)}"/>'
            + label(x + fs * 1.15, m, text, fs, f'transform="rotate(-90 {f(x + fs * 1.15)} {f(m)})"'))


def side_line(a):
    """側視線稿：標出機高。"""
    s = Side(a)
    g = s.g
    P = lambda d, extra='': f'<path d="{d}" {extra}/>' if d else ''
    needle, high = kind_of(g) == 'needle', g['wing'][4] > g['c']
    wr = g.get('wheel', .58)
    wheels = [(g['nose_gear'], g.get('nose_wheel', wr * .8))]
    for x, n in g['main']:
        wheels += [(x + (i - (n - 1) / 2) * wr * 2.22, wr) for i in range(n)]
    gear = ''.join(f'<path d="M{s.p(x, r)}L{s.p(x, g["c"] - g["d"] * .4)}"/>' for x, r in wheels[:1] + [(m[0], wr) for m in g['main']])
    gear += ''.join(f'<circle vector-effect="non-scaling-stroke" cx="{f(s.X(x))}" cy="{f(s.Y(r))}" r="{f(r * U)}"/>' for x, r in wheels)
    out = gear + P(s.fin()) + P(s.hull())
    if not needle:
        out += P(s.stab())
        if g['engines'][0].get('rear'):
            e = g['engines'][0]
            out += P(s.cowl(e))
        out += P(s.wing()) + P(s.winglet())
        out += ''.join(P(s.cowl(e)) for e in sorted(g['engines'], key=lambda q: q['y']) if not e.get('rear'))
        e = g['engines'][0]
        if e.get('prop'):
            out += f'<path d="M{s.p(e["x"], e["z"] + e["prop"] / 2)}L{s.p(e["x"], e["z"] - e["prop"] / 2)}"/>'
    else:
        x, cr, z, e = g['wing'][0], g['wing'][1], g['wing'][4], g['engines'][0]
        out += P(s.path(('M', (e['x'], z - .28)), ('L', (e['x'] + .9, z - e['d'])), ('L', (e['x'] + e['len'] * .72, z - e['d'])), ('L', (e['x'] + e['len'], z - .8 * e['d'])), ('L', (e['x'] + e['len'] + .4, z - .2)), 'Z'))
        out += P(s.path(('M', (x, z + .12)), ('L', (x + cr * .6, z + .25)), ('L', (x + cr + 1.2, z - .12)), ('L', (x + cr * .6, z - .55)), 'Z'))
    fs = s.w * .038
    gap = fs * 2.2
    ground = f'<path fill="none" stroke-dasharray="6 5" stroke-opacity=".5" d="M0 {f(s.Y(0))}H{f(s.w)}"/>'
    return blueprint(s.w + gap * 1.35, s.h + 4, ground + out + dim_v(s.w + gap * .2, s.Y(s.H), s.Y(0), f'{s.H:.1f} m', fs))


# ───── 停機坪背景與地勤 ─────
def horizon():
    """遠景：山、塔台、棚廠與航廈。底邊就是地平線。"""
    masts = ''.join(f'<path d="M{x} 260V96" stroke="#3f7c74" stroke-width="3"/><path d="M{x - 16} 96h32" stroke="#3f7c74" stroke-width="6"/>' for x in (270, 640, 900, 1290))
    fins = ''.join(f'<path d="M{x} 226l{-14 * k:.0f} {-46 * k:.0f}h{14 * k:.0f}l{34 * k:.0f} {46 * k:.0f}Z" fill="{c}"/><path d="M{x - 14 * k:.0f} 226h{130 * k:.0f}q14 0 18 9l-150 1Z" fill="#dcebe2"/>' for x, k, c in ((420, 1, '#2f7f74'), (742, .8, '#d98a5d'), (1010, .9, '#2f7f74')))
    glass = ''.join(f'<path d="M{x} 196v44" stroke="#8cc0b4" stroke-width="2"/>' for x in range(1184, 1566, 16))
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 260" preserveAspectRatio="xMidYMax slice">
<path d="M0 260V150Q120 96 260 132T520 118 800 142 1080 104 1330 128 1600 150V260Z" fill="#9cc9bd" opacity=".62"/>
<path d="M0 260V196Q160 150 340 184T720 172 1040 190 1360 164 1600 196V260Z" fill="#74aca1" opacity=".66"/>
<path d="M40 260V204Q120 164 200 204V260Z" fill="#4f8d84"/><path d="M58 260V214H182V260Z" fill="#76aca2"/>
{masts}
<path d="M544 260 550 92H572L578 260Z" fill="#4f8d84"/><path d="M528 92 536 56H586L594 92Z" fill="#2c6b63"/><path d="M533 84 538 64H584L589 84Z" fill="#cfe9dd"/><path d="M561 56V20" stroke="#2c6b63" stroke-width="4"/>
{fins}
<path d="M1150 260V200Q1370 124 1590 200V260Z" fill="#4f8d84"/><path d="M1168 240V205Q1370 144 1572 205V240Z" fill="#2c6b63"/>{glass}
<path d="M0 240H1600V260H0Z" fill="#8fb9ab"/></svg>'''


def bridge():
    """空橋：viewBox 以公尺 ×10 計，左端貼機門，地板高度在 y=34。"""
    glass = ''.join(f'<rect x="{x}" y="10" width="15" height="13" rx="1.5"/>' for x in range(46, 330, 19))
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 84" preserveAspectRatio="xMinYMin meet">
<path d="M96 36h9V84h-9ZM84 78h33v6H84ZM270 36h12V84h-12Z" fill="#8da6a0"/>
<path d="M30 3H340V36H30Z" fill="#dfe8df"/><path d="M30 3H340V7H30Z" fill="#05655a"/><path d="M30 31H340V36H30Z" fill="#a9bcb5"/>
<g fill="#6f9d97">{glass}</g>
<path d="M0 6 30 0V38L0 35Z" fill="#c4d3ca"/><path d="M0 6 8 4V36L0 35Z" fill="#5d7a75"/></svg>'''


def ground_crew():
    """行李拖車與地勤，1 公尺 = 10 單位。"""
    wheel = lambda x, r=3.6: f'<circle cx="{x}" cy="{27 - r}" r="{r}" fill="#1b2a2d"/><circle cx="{x}" cy="{27 - r}" r="{r * .42:.1f}" fill="#a9b8b5"/>'
    bags = [('#fe925b', 0, 9, 7), ('#05655a', 10, 8, 9), ('#e9d9b5', 19, 8, 6), ('#2f7f74', 1, 11, 5), ('#c9683a', 13, 9, 4)]
    def cart(x, order):
        o = ''.join(f'<rect x="{x + 1.5 + q[1]}" y="{(19 if i < 3 else 11.5) - q[3]}" width="{q[2]}" height="{q[3]}" rx="1.2" fill="{q[0]}"/>' for i, q in ((i, bags[j]) for i, j in enumerate(order)))
        return f'{o}<path d="M{x} 19h30v2.6H{x}Z" fill="#45635f"/><path d="M{x} 3v18M{x + 30} 3v18M{x - 1} 3h32" stroke="#45635f" stroke-width="1.2" fill="none"/>{wheel(x + 6, 2.8)}{wheel(x + 24, 2.8)}<path d="M{x + 30} 21h7" stroke="#1b2a2d" stroke-width="1"/>'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 110 28"><ellipse cx="55" cy="26.4" rx="53" ry="1.6" fill="#0a2b2a" opacity=".22"/>
{cart(2, (0, 1, 2, 3, 4))}{cart(39, (1, 2, 0, 4, 3))}
<path d="M77 14h9l3-3h9l7 7v6H77Z" fill="#fe925b"/><path d="M77 20h28v4H77Z" fill="#c9683a"/><path d="M85 14V3h9l2 11" fill="none" stroke="#45635f" stroke-width="1.2"/><circle cx="88.4" cy="6.4" r="1.8" fill="#8a5a3c"/><path d="M86 14q0-6 2.4-6t3 6Z" fill="#05655a"/>{wheel(82)}{wheel(99, 3.2)}</svg>'''


def marshaller():
    """揮著指揮棒的引導員，畫面高 2.8 公尺。動畫寫在 SVG 裡，尊重減少動態的設定。"""
    arm = lambda cls, x, dx: (f'<g class="{cls}"><path d="M{x} 13.4 {x + dx * 3.6:.1f} 9.2" stroke="#fe925b" stroke-width="1.5" stroke-linecap="round"/>'
                              f'<path d="M{x + dx * 3.6:.1f} 9.2 {x + dx * 4.4:.1f} 4.6" stroke="#fff3d6" stroke-width="1.2" stroke-linecap="round"/></g>')
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 28"><style>
.a,.b{{animation:w 1.5s ease-in-out infinite alternate}}.a{{transform-origin:8px 13.4px}}.b{{transform-origin:12px 13.4px;animation-name:v}}
@keyframes w{{from{{transform:rotate(-38deg)}}to{{transform:rotate(24deg)}}}}@keyframes v{{from{{transform:rotate(38deg)}}to{{transform:rotate(-24deg)}}}}
@media (prefers-reduced-motion:reduce){{.a,.b{{animation:none}}}}</style>
<ellipse cx="10" cy="27" rx="6" ry=".9" fill="#0a2b2a" opacity=".22"/>{arm("a", 8, -1)}{arm("b", 12, 1)}
<circle cx="10" cy="10.6" r="1.9" fill="#8a5a3c"/><path d="M7.4 10.2a2.7 2.7 0 0 1 5.2 0Z" fill="#fdf3dc"/><path d="M7.6 12.8h4.8l.5 6.8H7.1Z" fill="#fe925b"/><path d="M7.4 15.6h5.2" stroke="#fdf3dc" stroke-width=".8"/>
<path d="M7.4 19.2h5.2l.2 7.8h-2L10 21.2 9.2 27h-2Z" fill="#133f3c"/></svg>'''
