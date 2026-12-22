"""各機型的插圖幾何。機長、翼展、機高是真實數字；其餘（輪位、引擎、翼根位置）依公開三視圖的比例估計，只供插圖使用。

單位公尺。x 從機鼻往後，z 從地面往上，y 從機身中線往翼尖。
wing = (翼根前緣 x, 根弦, 翼尖後掠位移, 翼尖弦, 根高, 上反高度)
stab = (根前緣 x, 根弦, 後掠位移, 尖弦, 根高, 上反高度)
fin  = (根前緣, 根後緣, 尖前緣, 尖後緣)
main = [(主輪中心 x, 前後輪數)]
"""

GEO = {
    'a320neo': dict(length=37.57, span=35.80, height=11.76, geo=dict(
        d=4.14, width=3.95, c=3.86, nose='airbus', mask=False, wheel=.58, nose_wheel=.38, nose_gear=5.07, main=[(17.71, 1)],
        wing=(11.4, 7.0, 8.9, 1.6, 2.5, 1.45), tip='sharklet', tiph=2.4, stab=(31.3, 3.9, 3.7, 1.35, 4.75, .75), stab_span=12.45,
        fin=(28.9, 34.9, 33.7, 36.0), fillet=1.6,
        engines=[dict(x=10.7, z=1.62, len=4.6, d=2.42, y=5.75, k=.26)],
        rows=[(6.6, 29.6, 4.45)], doors=[(4.9, 4.0), (15.3, 4.3, .5, 1.0), (16.2, 4.3, .5, 1.0), (31.0, 4.0)], title=10.9)),
    'a321neo': dict(length=44.51, span=35.80, height=11.76, geo=dict(
        d=4.14, width=3.95, c=3.86, nose='airbus', wheel=.6, nose_wheel=.38, nose_gear=5.07, main=[(21.98, 1)],
        wing=(15.6, 7.0, 8.9, 1.6, 2.5, 1.45), tip='sharklet', tiph=2.4, stab=(38.2, 3.9, 3.7, 1.35, 4.75, .75), stab_span=12.45,
        fin=(35.8, 41.8, 40.6, 42.9), fillet=1.6,
        engines=[dict(x=14.9, z=1.62, len=4.6, d=2.42, y=5.75, k=.26)],
        rows=[(6.6, 36.6, 4.45)], doors=[(4.9, 4.0), (19.4, 4.2, .5, 1.0), (20.3, 4.2, .5, 1.0), (27.9, 4.0, .8, 1.7), (37.9, 4.0)], title=12.6)),
    '737-800': dict(length=39.47, span=35.79, height=12.57, geo=dict(
        d=4.01, width=3.76, c=3.42, nose='boeing', wheel=.56, nose_wheel=.36, nose_gear=4.05, main=[(19.65, 1)],
        wing=(13.3, 7.3, 9.0, 1.55, 2.1, 1.5), tip='sharklet', tiph=2.5, stab=(32.5, 4.0, 4.0, 1.3, 4.3, .85), stab_span=14.35,
        fin=(30.4, 36.6, 35.6, 37.9), fillet=4.6, dorsal=1.15,
        engines=[dict(x=12.6, z=1.5, len=4.4, d=2.06, y=4.83, k=.2, flat=True)],
        rows=[(6.4, 31.8, 3.98)], doors=[(4.75, 3.5, .86, 1.83), (17.2, 3.85, .5, .97), (18.1, 3.85, .5, .97), (33.2, 3.5, .76, 1.83)], title=11.4)),
    'a330-300': dict(length=63.66, span=60.30, height=16.79, geo=dict(
        d=5.64, width=5.64, c=4.85, nose='airbus', wheel=.7, nose_wheel=.52, nose_gear=6.67, main=[(32.05, 2)],
        wing=(20.3, 11.6, 16.6, 2.3, 3.1, 2.3), tip='sharklet', tiph=1.7, stab=(53.6, 5.9, 5.9, 2.0, 5.95, 1.3), stab_span=19.4,
        fin=(49.7, 59.3, 57.4, 61.2), fillet=2.4, crown=1.7,
        engines=[dict(x=19.0, z=2.3, len=7.0, d=3.1, y=9.37, k=.24)],
        rows=[(8.2, 51.6, 5.55)], doors=[(6.4, 5.1, 1.07, 1.93), (18.0, 5.1, 1.07, 1.93), (37.9, 5.1, .8, 1.7), (52.9, 5.1, 1.07, 1.93)], title=12.2)),
    'a330-900': dict(length=63.69, span=64.00, height=16.79, geo=dict(
        d=5.64, width=5.64, c=4.85, nose='airbus', mask=True, wheel=.7, nose_wheel=.52, nose_gear=6.67, main=[(32.05, 2)],
        wing=(20.3, 11.6, 16.7, 2.1, 3.1, 2.5), tip='curl', tiph=2.6, stab=(53.6, 5.9, 5.9, 2.0, 5.95, 1.3), stab_span=19.4,
        fin=(49.7, 59.3, 57.4, 61.2), fillet=2.4, crown=1.7,
        engines=[dict(x=18.4, z=2.38, len=7.2, d=3.5, y=9.37, k=.24)],
        rows=[(8.2, 51.6, 5.55)], doors=[(6.4, 5.1, 1.07, 1.93), (18.0, 5.1, 1.07, 1.93), (37.9, 5.1, .8, 1.7), (52.9, 5.1, 1.07, 1.93)], title=12.2)),
    'a350-900': dict(length=66.80, span=64.75, height=17.05, geo=dict(
        d=6.09, width=5.96, c=5.15, nose='smooth', mask=True, wheel=.7, nose_wheel=.53, nose_gear=4.65, main=[(33.3, 2)],
        wing=(21.4, 12.6, 17.6, 2.3, 3.2, 2.7), tip='curl', tiph=2.7, stab=(55.9, 6.2, 5.9, 2.1, 6.25, 1.2), stab_span=18.8,
        fin=(52.0, 62.2, 60.6, 64.6), fillet=2.6, taper_lo=3.2,
        engines=[dict(x=20.3, z=2.55, len=7.4, d=3.85, y=10.5, k=.25)],
        rows=[(8.6, 53.8, 5.85, .28, .42, .635)], doors=[(6.7, 5.4, 1.07, 1.95), (18.8, 5.4, 1.07, 1.95), (39.6, 5.4, 1.07, 1.95), (55.2, 5.4, 1.07, 1.95)], title=12.75)),
    'a350-1000': dict(length=73.79, span=64.75, height=17.08, geo=dict(
        d=6.09, width=5.96, c=5.15, nose='smooth', mask=True, wheel=.7, nose_wheel=.53, nose_gear=4.65, main=[(37.1, 3)],
        wing=(25.2, 12.9, 17.6, 2.3, 3.2, 2.7), tip='curl', tiph=2.7, stab=(62.9, 6.2, 5.9, 2.1, 6.25, 1.2), stab_span=18.8,
        fin=(59.0, 69.2, 67.6, 71.6), fillet=2.6, taper_lo=3.2,
        engines=[dict(x=24.1, z=2.55, len=7.4, d=3.85, y=10.5, k=.25)],
        rows=[(8.6, 60.8, 5.85, .28, .42, .635)], doors=[(6.7, 5.4, 1.07, 1.95), (21.0, 5.4, 1.07, 1.95), (44.6, 5.4, 1.07, 1.95), (62.2, 5.4, 1.07, 1.95)], title=13.85)),
    '787-9': dict(length=62.81, span=60.12, height=17.09, geo=dict(
        d=5.94, width=5.77, c=4.95, nose='smooth', wheel=.68, nose_wheel=.5, nose_gear=5.3, main=[(31.1, 2)],
        wing=(20.0, 11.6, 18.2, 1.2, 3.1, 3.3), tip='raked', stab=(52.3, 5.9, 6.0, 1.8, 5.9, 1.3), stab_span=19.8,
        fin=(48.9, 58.3, 57.4, 60.9), fillet=3.0, taper_lo=3.0,
        engines=[dict(x=19.2, z=2.4, len=6.3, d=3.5, y=9.9, k=.24, chevron=True)],
        rows=[(8.0, 50.2, 5.6, .3, .5, .61)], doors=[(6.2, 5.1, 1.07, 1.93), (17.6, 5.1, 1.07, 1.93), (36.9, 5.1, 1.07, 1.93), (51.6, 5.1, 1.07, 1.93)], title=11.9)),
    '777-300er': dict(length=73.86, span=64.80, height=18.85, geo=dict(
        d=6.20, width=6.20, c=5.3, nose='boeing', wheel=.68, nose_wheel=.54, nose_gear=5.9, main=[(37.1, 3)],
        wing=(24.2, 13.3, 19.3, 1.3, 3.3, 2.9), tip='raked', stab=(62.0, 7.0, 6.6, 2.2, 6.3, 1.5), stab_span=21.5,
        fin=(57.9, 68.6, 66.9, 71.0), fillet=2.2, taper_lo=3.4, end_up=.3, end_lo=-.02,
        engines=[dict(x=22.6, z=2.52, len=7.6, d=3.9, y=9.9, k=.22)],
        rows=[(9.0, 60.2, 6.0)], doors=[(6.8, 5.55, 1.07, 1.9), (17.6, 5.55, 1.07, 1.9), (31.6, 5.55, 1.07, 1.9), (46.7, 5.55, 1.07, 1.9), (61.4, 5.55, 1.07, 1.9)], title=12.2)),
    '747-8': dict(length=76.3, span=68.40, height=19.51, geo=dict(
        d=6.5, width=6.5, c=5.25, nose='747', hump=1.75, hump_end=25.5, wheel=.66, nose_wheel=.6, nose_gear=7.9, main=[(35.6, 2), (39.0, 2)],
        wing=(20.6, 15.6, 22.8, 1.9, 3.3, 3.4), tip='raked', stab=(64.6, 7.4, 6.9, 2.4, 6.4, 1.9), stab_span=22.2,
        fin=(59.4, 70.6, 69.4, 73.9), fillet=2.8, taper_lo=3.3, crown=1.5,
        engines=[dict(x=30.4, z=3.05, len=5.6, d=3.0, y=20.8, k=.57, chevron=True), dict(x=22.8, z=2.35, len=5.8, d=3.0, y=11.7, k=.27, chevron=True)],
        rows=[(3.4, 62.4, 5.75), (9.6, 29.4, 8.35)], doors=[(7.6, 5.3, 1.07, 1.93), (18.0, 5.3, 1.07, 1.93), (30.6, 5.3, 1.07, 1.93), (45.8, 5.3, 1.07, 1.93), (60.3, 5.3, 1.07, 1.93)], title=(23.8, 6.62), font=12.5)),
    'a380': dict(length=72.72, span=79.75, height=24.09, geo=dict(
        d=8.41, width=7.14, c=6.45, nose='a380', wheel=.7, nose_wheel=.63, nose_gear=4.97, main=[(33.6, 2), (36.9, 3)],
        wing=(20.4, 18.4, 25.0, 3.6, 4.1, 4.6), tip='fence', stab=(57.3, 9.6, 9.6, 3.6, 7.9, 2.0), stab_span=30.37,
        fin=(51.4, 65.6, 63.4, 69.3), fillet=2.6, taper_up=2.2, taper_lo=2.75, crown=1.25,
        engines=[dict(x=32.3, z=3.7, len=6.0, d=3.5, y=25.7, k=.58), dict(x=22.6, z=2.95, len=6.2, d=3.5, y=14.9, k=.25)],
        rows=[(8.2, 56.4, 6.35), (10.6, 52.8, 8.95)], doors=[(6.7, 5.9, 1.07, 1.93), (15.8, 5.9, 1.07, 1.93), (30.2, 5.9, 1.07, 1.93), (43.6, 5.9, 1.07, 1.93), (55.2, 5.9, 1.07, 1.93),
                                                             (12.8, 8.5, 1.07, 1.93), (31.6, 8.5, 1.07, 1.93), (48.8, 8.5, 1.07, 1.93)], title=(23.7, 7.15), font=13.5)),
    'atr72': dict(length=27.17, span=27.05, height=7.65, geo=dict(
        d=2.77, width=2.77, c=2.05, nose='atr', wheel=.43, nose_wheel=.23, nose_gear=1.75, main=[(12.52, 1)], sponson=(9.7, 15.6),
        wing=(11.2, 2.6, .5, 1.6, 3.62, .28), tip='flat', stab=(24.6, 1.8, .55, 1.0, 7.42, .05), stab_span=7.31, tee=True,
        fin=(21.0, 24.9, 24.2, 26.5), fillet=3.2, taper_up=2.7, taper_lo=3.0, crown=2.2, sweep=18.6,
        engines=[dict(x=8.1, z=3.35, len=5.1, d=1.0, y=4.05, k=.3, prop=3.93, rear=False)],
        rows=[(5.2, 20.9, 2.45, .27, .4, .762)], doors=[(4.0, 2.2, .75, 1.6), (21.8, 2.1, .75, 1.75)], title=(17.6, 2.86), font=5)),
    'g650': dict(length=30.41, span=30.36, height=7.82, geo=dict(
        d=2.67, width=2.68, c=2.62, nose='gulf', wheel=.44, nose_wheel=.27, nose_gear=3.05, main=[(16.1, 1)],
        wing=(11.2, 6.6, 9.6, 1.35, 1.75, .85), tip='sharklet', tiph=1.55, stab=(26.4, 2.5, 2.5, 1.15, 7.5, .05), stab_span=10.7, tee=True,
        fin=(22.6, 26.7, 26.3, 29.2), fillet=2.4, taper_up=2.9, taper_lo=3.9, crown=2.3, end_up=.22, end_lo=.02, sweep=19.6,
        engines=[dict(x=18.9, z=3.35, len=5.0, d=1.75, y=2.35, rear=True)],
        rows=[(6.9, 17.6, 2.95, .7, .5, 1.42)], doors=[(5.6, 2.7, .85, 1.65)], title=11.5)),
    'concorde': dict(length=61.66, span=25.60, height=12.20, geo=dict(
        d=3.1, width=2.88, c=5.2, nose='needle', wheel=.6, nose_wheel=.4, nose_gear=17.6, main=[(35.8, 2)],
        wing=(15.4, 36.6, 0, 0, 4.15, 0), tip='none', stab=(0, 0, 0, 0, 0, 0),
        fin=(42.0, 55.4, 53.6, 56.0), fillet=1.2, taper_up=3.4, taper_lo=5.2, crown=3.3, end_up=.18, end_lo=.02, sweep=44.6,
        engines=[dict(x=36.6, z=3.0, len=13.6, d=2.05, y=5.1)],
        rows=[(12.4, 44.4, 5.55, .16, .22, .5)], doors=[(11.3, 5.05, .75, 1.65), (29.0, 5.05, .75, 1.65)], title=20.2)),
}
