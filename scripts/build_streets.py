"""Build compact, independently streamable city extracts from a Protomaps daily archive.
See tiles/streets/README.md for dependencies, attribution and the geometry format.
"""
import argparse
import gzip
import json
import math
import subprocess
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from pathlib import Path

import mapbox_earcut
import mapbox_vector_tile
import numpy as np
import shapely as sh
from pmtiles.reader import Reader, deserialize_directory, find_tile, zxy_to_tileid

# Centres are in WGS84. Distances are in the same local projection as js/geo.js.
LON = 111320 * math.cos(math.radians(30))
LAT = 110540
Z = 15
N = 2**Z
ROOT = Path(__file__).resolve().parents[1]
AREAS = {
    'Taipei': (121.5645, 25.034, 2700),
    'HND': (139.7454, 35.6586, 2700),
    'Sumida': (139.8107, 35.7101, 2700),
    'Bay': (139.632, 35.456, 2650),
    'CTS': (141.356, 43.061, 2600),
    'FUK': (130.3515, 33.593, 2650),
    'Kobe': (135.187, 34.68, 2600),
    'Hakodate': (140.709, 41.77, 3400),
    'TSA-air': (121.5525, 25.0694, 2950),
    'TPE-air': (121.230, 25.077, 3700),
    'NRT-air': (140.3864, 35.776, 3650),
    'HND-air': (139.779, 35.546, 3250),
    'OKA-air': (127.66, 26.205, 3400),
    'FUK-air': (130.451, 33.585, 3200),
    'CTS-air': (141.689, 42.775, 3600),
    'KIX-air': (135.2445, 34.432, 3500),
}


def mercator(lon, lat):
    return (lon+180)/360*N, (1-math.asinh(math.tan(math.radians(lat)))/math.pi)*N/2


def tiles(area):
    lon, lat, r = area
    dx, dy = (r+95)/LON, (r+95)/LAT
    west, north = mercator(lon-dx, lat+dy)
    east, south = mercator(lon+dx, lat-dy)
    return [(x, y) for x in range(int(west), int(east)+1) for y in range(int(north), int(south)+1)]


def extract(version, folder, keys):
    """Read just the directories and contiguous byte ranges for each requested area."""
    url = f'https://build.protomaps.com/{version}.pmtiles'
    folder.mkdir(parents=True, exist_ok=True)

    def fetch(offset, size):
        raw = subprocess.check_output([
            'curl', '-fsSL', '-A', 'SecToolsAirlines-CityBuilder/1.0 (https://airplane.sectools.tw/)',
            '--retry', '3', '--max-time', '60', '--max-filesize', str(size),
            '-r', f'{offset}-{offset+size-1}', url])
        if len(raw) != size:
            raise ValueError('Incomplete PMTiles range')
        return raw

    @lru_cache(None)
    def directory(start, size):
        return deserialize_directory(fetch(start, size))

    if all((folder/f'{x}_{y}.pbf').is_file() for x,y in keys):
        return
    header = Reader(fetch).header()
    assert header['max_zoom'] == Z
    ranges = []
    for x, y in sorted(keys):
        path = folder / f'{x}_{y}.pbf'
        if path.exists():
            continue
        idx = zxy_to_tileid(Z, x, y)
        listing = directory(header['root_offset'], header['root_length'])
        item = find_tile(listing, idx)
        while item and not item.run_length:
            listing = directory(header['leaf_directory_offset']+item.offset, item.length)
            item = find_tile(listing, idx)
        if not item:
            raise ValueError(f'No entry for {x}/{y}')
        start = header['tile_data_offset']+item.offset
        ranges.append((start, start+item.length, path))

    jobs = []
    for a, b, path in sorted(ranges):
        if not jobs or a > jobs[-1][-1][1]+2048 or b-jobs[-1][0][0] > 3000000:
            jobs.append([])
        jobs[-1].append((a,b,path))

    def download(job):
        offset = job[0][0]
        chunk = fetch(offset, job[-1][1]-offset)
        for a,b,path in job:
            path.write_bytes(gzip.decompress(chunk[a-offset:b-offset]))

    print(f'{len(ranges)} tiles in {len(jobs)} PMTiles ranges', flush=True)
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(download, jobs))

# Only geometry, widths and heights enter the game, no address or name data.
WIDTH = {'motorway':22, 'trunk':20, 'primary':18, 'secondary':15, 'tertiary':12,
         'residential':7, 'service':4, 'living_street':5, 'rail':6, 'unclassified':7}
GREEN = {'park':1, 'garden':1, 'grass':1, 'recreation_ground':1, 'playground':1,
         'forest':2, 'wood':2, 'nature_reserve':2, 'cemetery':2, 'scrub':2,
         'pitch':3, 'golf_course':3, 'farmland':3, 'orchard':3, 'meadow':3,
         'beach':4, 'sand':4, 'parking':5, 'industrial':5, 'pedestrian':6, 'school':6,
         'university':6, 'hospital':6, 'zoo':1}
# The precise game mesh replaces footprints belonging to a landmark.
LANDMARKS = {
    'Taipei': (0, 0, 75), 'HND': (0, 0, 52), 'Sumida': (0, 0, 39),
    'CTS': (43, -12, 26), 'FUK': (0, -30, 28), 'Kobe': (-27,-291,18)
}


def parts(g, kind):
    if g.geom_type == kind:
        if not g.is_empty:
            yield g
    elif hasattr(g, 'geoms'):
        for part in g.geoms:
            yield from parts(part, kind)


def unpack(folder, name):
    lon, lat, radius = AREAS[name]
    ox, oy = mercator(lon, lat)
    buckets = defaultdict(list)
    for x,y in tiles(AREAS[name]):
        blob = (folder / f'{x}_{y}.pbf').read_bytes()
        layers = mapbox_vector_tile.decode(blob, default_options={'y_coord_down':True})
        for layer in ('landuse','water','roads','buildings'):
            if layer not in layers:
                continue
            extent = layers[layer]['extent']
            def project(line):
                return [[round((x-ox+u/extent)*360*LON/N,2),
                         round((lat-math.degrees(math.atan(math.sinh(
                             math.pi*(1-2*(y+v/extent)/N)))))*LAT,2)] for u,v in line]
            for feat in layers[layer]['features']:
                prop = feat['properties']
                kind = prop.get('kind')
                geo = feat['geometry']
                typ = geo['type']
                if 'Polygon' not in typ and not (layer=='roads' and 'LineString' in typ):
                    continue
                if layer=='buildings':
                    if kind=='address' or prop.get('layer',0)<0:
                        continue
                    code = (round(prop.get('height',0)*10), round(prop.get('min_height',0)*10), kind=='building_part')
                elif layer=='roads':
                    if 'LineString' not in typ or kind not in ('highway','major_road','minor_road','rail','path'):
                        continue
                    if prop.get('is_tunnel') or prop.get('layer',0)<0:
                        continue
                    detail = prop.get('kind_detail', '')
                    width = WIDTH.get(detail, {'highway':19,'major_road':14,'minor_road':6,'rail':5,'path':2}[kind])
                    if prop.get('oneway')=='yes' and width>=10:
                        width = round(width*.63)
                    if prop.get('is_link'):
                        width = min(7,width)
                    code = (width, int(kind=='rail')+2*int(bool(prop.get('is_bridge'))))
                elif layer=='landuse':
                    if kind not in GREEN:
                        continue
                    code=GREEN[kind]
                else:
                    code=0
                items = geo['coordinates'] if typ.startswith('Multi') else [geo['coordinates']]
                for i,raw in enumerate(items):
                    if layer=='roads':
                        if len(raw)<2:
                            continue
                        g=sh.LineString(project(raw))
                    else:
                        if len(raw[0])<4:
                            continue
                        g=sh.Polygon(project(raw[0]),[project(hole) for hole in raw[1:] if len(hole)>=4])
                        if not g.is_valid:
                            g=g.buffer(0)
                    buckets[(layer,code,feat.get('id') or (x,y,i,len(buckets)))].append(g)
    for (layer,code,_),geoms in buckets.items():
        g=geoms[0] if len(geoms)==1 else sh.union_all(geoms,grid_size=.1)
        if layer=='roads':
            if g.geom_type=='MultiLineString':
                g=sh.line_merge(g)
            for line in parts(g,'LineString'):
                yield layer,code,line
        else:
            for poly in parts(g,'Polygon'):
                yield layer,code,poly


def coords(ring):
    pts = np.rint(sh.get_coordinates(ring)*2).astype(np.int32)
    return pts[:-1][np.any(np.diff(pts,axis=0),axis=1)]


def outline(g):
    rings=[coords(g.exterior)]
    rings.extend(coords(h) for h in g.interiors if h.length>20)
    return [r for r in rings if len(r)>=3]


def building_entry(g, height, base, approx):
    rings=outline(g)
    if not rings:
        return
    vertices=np.concatenate(rings)
    ends=np.cumsum([len(s) for s in rings],dtype=np.uint32)
    faces=mapbox_earcut.triangulate_int32(vertices,ends)
    if len(faces)<3:
        return
    # Earcut emits positive triangles on the x-z plane. Reverse those faces in WebGL.
    return [(-height if approx else height),base,vertices.ravel().tolist(),ends[:-1].tolist(),faces.tolist()]


def build(params):
    name,folder,out=params
    lon,lat,radius=AREAS[name]
    bounds=sh.box(-radius,-radius,radius,radius)
    roads,cover,buildings,fragments=[],[],[],[]
    for layer,code,g in unpack(folder,name):
        if layer=='roads':
            if not g.intersects(bounds):
                continue
            line=g.simplify(.9)
            pts=np.rint(sh.get_coordinates(line)*2).astype(np.int32).ravel().tolist()
            if len(pts)>=4:
                roads.append([*code,pts])
        elif layer=='buildings':
            if g.area<26:
                continue
            x,z=g.centroid.coords[0]
            d=math.hypot(x,z)
            if d>radius or max(abs(x),abs(z))>radius-34:
                continue
            h,base,part=code
            if name in LANDMARKS:
                a,b,keep=LANDMARKS[name]
                if math.hypot(x-a,z-b)<keep and (h>850 or g.area<13000):
                    continue
            # Keep fine detail in the flight foreground and the tallest buildings on the horizon.
            cutoff = 32 if d<1550 else 79 if d<2100 else 187
            if part and h>160: cutoff=21
            if g.area<cutoff and h<220:
                continue
            if h<0 or base>=h>0 or base<0:
                continue
            p=g.simplify(.72 if d<1500 else 1.25)
            if part:
                fragments.append(p)
            buildings.append((p,h,base,part,d))
        elif g.area>68 and g.intersects(bounds):
            for p in parts(g.intersection(bounds).simplify(1.5),'Polygon'):
                rings=outline(p)
                if rings:
                    cover.append([code,[a.ravel().tolist() for a in rings]])

    index=sh.STRtree(fragments)
    rows=[]
    for p,h,base,part,d in buildings:
        approx=not h
        if not part and fragments:
            # Do not extrude a large envelope on top of independently mapped building parts.
            match=index.query(p,predicate='intersects')
            if len(match):
                overlaps=p.intersection(sh.union_all(index.geometries.take(match))).area/p.area
                if overlaps>.78: continue
                if overlaps>.28 and h>118:
                    h=118
                    approx=True
        # The mapped domed roofs are modelled separately, leaving the observed base outline.
        if name=='Taipei' and p.area>24000 and p.distance(sh.Point(-474,-929))==0:
            h,approx=315,True
        if not h:
            # Dimension-based low rise prior, clearly distinguished from map heights in the output.
            h=round(min(32,5.2+max(0,math.sqrt(p.area)-7)*.39)*10)
            h=max(h,base+30)
        if h<=base or h>6500:
            continue
        b=building_entry(p,h,base,approx)
        if b:
            rows.append((d,b))
    # Stable spatial ordering for reproducible exports.
    rows.sort(key=lambda v:v[0] if abs(v[1][0])<230 else v[0]*.35)
    roads.sort(key=lambda row:((row[1]>>1), row[0]))
    cover.sort(key=lambda row: (row[0]==0, -row[0]))
    result=dict(id=name,center=[lon,lat],radius=radius,
                buildings=[row for _,row in rows],roads=roads,cover=cover)
    path=out/(name+'.json')
    path.write_text(json.dumps(result,separators=(',',':'))+'\n')
    print(name,len(rows),'footprints,',sum(b[0]>0 for _,b in rows),'with height,',
          len(roads),'street/rail paths,',len(cover),'areas,',path.stat().st_size//1024,'KiB',flush=True)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache',type=Path,help='Temporary directory for local PMTiles cutouts')
    parser.add_argument('--version',default='20261227')
    parser.add_argument('--area',choices=AREAS,action='append')
    parser.add_argument('--out',type=Path,default=ROOT/'tiles'/'streets')
    parser.add_argument('--jobs',type=int,default=3)
    args=parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    names=args.area or list(AREAS)
    folder=args.cache/args.version
    extract(args.version,folder,{t for name in names for t in tiles(AREAS[name])})
    catalog = {key:list(value) for key,value in AREAS.items()}
    (args.out/'areas.json').write_text(json.dumps(catalog,indent=2)+'\n')
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(args.jobs) as pool:
        list(pool.map(build,[(name,folder,args.out) for name in names]))


if __name__=='__main__':
    main()
