// 真實地形：USGS/NOAA 高程（公有領域）＋ NASA Blue Marble 地表顏色，近距離疊加程序細節
// 圖磚由 scripts/build_tiles.py 產生，放在 tiles/
import * as THREE from 'three';
import { centers } from './blocks.js?v=20261230234456';
import { cityPlan, planOrigin, suburbMap } from './districts.js?v=20261230234456';
import { cover } from './snow.js?v=20261230234456';
import { toWorld, toLonLat, AIRPORTS } from './geo.js?v=20261230234456';

const populated=[
  ...centers.map(p=>({...p,r:17200})),
  ...Object.values(AIRPORTS).filter(a=>!a.flat).map(a=>({...toWorld(a.runways[0].lon,a.runways[0].lat),r:6850})),
  ...Object.values(AIRPORTS).map(a=>({...toWorld(a.city.lon,a.city.lat),r:Math.max(7800,a.city.radius*2)})),
  toWorld(135.187,34.68), toWorld(140.709,41.77)
];

const BASE = 'tiles/';
const REFINE_DIST = 69000;      // 鏡頭距離小於此值時改用高解析度（z11）
const DROP_DIST = 160000;
const EXAG = 1.1;               // 高度略微誇大，讓山脈從高空更有立體感
// 順時針列出邊界頂點，供各精度的圖磚共用。
function perimeter(size) {
  const edge = [];
  for (let i = 0; i < size; i++) edge.push(i);
  for (let i = 0; i < size; i++) edge.push(i * (size + 1) + size);
  for (let i = 0; i < size; i++) edge.push((size + 1) ** 2 - 1 - i);
  for (let i = 0; i < size; i++) edge.push((size - i) * (size + 1));
  return edge;
}
const edges = {32:perimeter(32), 64:perimeter(64)};
const harbor = toWorld(135.187,34.68);

// 在既有色彩屬性儲存兩種尺度的陸地比例，分別控制水線與淺灘。
// 邊界先沿接縫取樣，鄰近圖磚載入後再銜接兩側的漸層。
function smoothCoast(colors, n) {
  const row = 4*n;
  for (let pass = 0; pass < 3; pass++) {
    const src = pass === 0 ? 3 : 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j*row + i*4 + src;
      colors[k-src+1] = i === 0 || i === n-1 ? colors[k] :
        (colors[k-4]+2*colors[k]+colors[k+4])*.25;
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j*row + i*4;
      colors[k] = j === 0 || j === n-1 ? colors[k+1] :
        (colors[k-row+1]+2*colors[k+1]+colors[k+row+1])*.25;
      if (pass === 0) colors[k+3] = colors[k]*.85 + colors[k+3]*.15;
    }
  }
}

const x2lon = (x, z) => x / 2 ** z * 360 - 180;
const y2lat = (y, z) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) * 180) / Math.PI;
const lon2x = (lon, z) => (lon + 180) / 360 * 2 ** z;
const lat2y = (lat, z) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z; };

// 機場周邊壓平，讓手工跑道與停機坪正常顯示
// 內陸機場：圓形壓平；海上／臨海機場（flat: 'box'）：只在跑道周圍做出長方形陸地
const FLAT = Object.values(AIRPORTS).map((a) => {
  const r = a.runways[0], c = toWorld(r.lon, r.lat), hr = r.heading * Math.PI / 180;
  return { box: a.flat === 'box', x: c.x, z: c.z, dx: Math.sin(hr), dz: -Math.cos(hr), half: r.length / 2 + 900, wid: 1100 };
});
function flatten(wx, wz) {
  let f = 1;
  for (const p of FLAT) {
    let t;
    if (p.box) {
      const ox = wx - p.x, oz = wz - p.z;
      const e = Math.max(Math.abs(ox * p.dx + oz * p.dz) - p.half, Math.abs(-ox * p.dz + oz * p.dx) - p.wid);
      t = Math.min(1, Math.max(0, e / 500));
    } else {
      t = Math.min(1, Math.max(0, (Math.hypot(wx - p.x, wz - p.z) - 4000) / 4000));
    }
    f = Math.min(f, t * t * (3 - 2 * t));
  }
  return f;
}

function detailTexture() {
  const size = 256, c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size);
  const rnd = (x, y, o) => { const n = Math.sin(x * 127.1 + y * 311.7 + o * 74.7) * 43758.5453; return n - Math.floor(n); };
  const noise = (x, y, o, per) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const w = (a) => ((a % per) + per) % per;
    const a = rnd(w(xi), w(yi), o), b = rnd(w(xi + 1), w(yi), o), cc = rnd(w(xi), w(yi + 1), o), d = rnd(w(xi + 1), w(yi + 1), o);
    return a + (b - a) * u + (cc - a) * v + (a - b - cc + d) * u * v;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let n = 0, amp = 0.5, f = 4;
    for (let o = 0; o < 5; o++) { n += amp * noise(x / size * f, y / size * f, o, f); amp *= 0.5; f *= 2; }
    const k = (y * size + x) * 4;
    img.data[k + 2] = Math.round(255 * n); img.data[k + 3] = 255;
  }
  // 藍色是高度，紅綠儲存週期紋理的偏導數，供海浪與山坡共用。
  const mask = size - 1;
  const sample = (x,y) => img.data[4*((y&mask)*size+(x&mask))+2];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const k = (y*size+x)*4;
    img.data[k] = 128 + 12*(sample(x+1,y)-sample(x-1,y));
    img.data[k+1] = 128 + 12*(sample(x,y-1)-sample(x,y+1));
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export class Terrain {
  constructor(scene) {
    this.scene = scene;
    this.ready = false;
    this.night = { value:0 };
    this.nodes9 = new Map();      // key -> { mesh, children, state }
    this.dem11 = new Map();       // key -> Int16Array (65x65)
    this.fineEdges = new Map();
    this.imageRequests = 0;
    this.baseMap = new THREE.DataTexture(new Uint8Array([112,144,99,255]),1,1);
    this.baseMap.colorSpace = THREE.SRGBColorSpace;
    this.baseMap.needsUpdate = true;
    this.loader = new THREE.TextureLoader();
    scene.userData.ocean.uniforms.detailMap.value = detailTexture();
    this.suburbs = suburbMap();
    this.material = new Map();    // 每張 z8 影像一個材質
    this.lastUpdate = 0;
    this.loading = 0;
  }

  async load() {
    const [idx, demBuf] = await Promise.all([
      fetch(BASE + 'index.json?v=2').then((r) => r.json()),
      fetch(BASE + 'dem9.bin?v=2').then((r) => r.arrayBuffer()),
    ]);
    this.index = idx;
    const dem9 = new Int16Array(demBuf);
    this.dem9 = new Map();
    idx.dem9.forEach((k, i) => this.dem9.set(k, dem9.subarray(i * 33 * 33, (i + 1) * 33 * 33)));
    this.img8 = new Set(idx.img8);
    this.set11 = new Set(idx.levels['11']);
    this.refine9 = new Set(idx.refine['9']);
    for (const k of idx.levels['9']) {
      const [x, y] = k.split(',').map(Number);
      const mesh = this.buildMesh(9, x, y, this.dem9.get(k), 33);
      if (!mesh) continue;
      this.scene.add(mesh);
      const c = toWorld(x2lon(x + 0.5, 9), y2lat(y + 0.5, 9));
      this.nodes9.set(k, { x, y, mesh, cx: c.x, cz: c.z, children: null, state: 'coarse', farSince: 0, retryAt: 0 });
    }
    this.ready = true;
    return this;
  }

  matFor(z, x, y) {
    const sx = Math.floor(x / 2 ** (z - 8)), sy = Math.floor(y / 2 ** (z - 8));
    const key = `${sx},${sy}`;
    if (!this.img8.has(key)) return null;
    if (!this.material.has(key)) {
      const m = new THREE.MeshLambertMaterial({ map: this.baseMap, vertexColors: true, alphaTest: 0.5, color: new THREE.Color(1.35, 1.35, 1.35) });
      m.userData.imageUrl = `${BASE}img/8/${sx}_${sy}.jpg`;
      m.userData.retryAt = 0;
      m.onBeforeCompile = (sh) => {
        const point = (lon, lat) => { const p = toWorld(lon, lat); return { value: new THREE.Vector2(p.x, p.z) }; };
        sh.uniforms.suburbs = {value:this.suburbs};
        sh.uniforms.cityPlan = cityPlan;
        sh.uniforms.planOrigin = planOrigin;
        sh.uniforms.fukuoka = point(130.3515,33.593);
        sh.uniforms.yokohama = point(139.632,35.456);
        sh.uniforms.nightLights = this.night;
        sh.uniforms.snowCover = cover;
        sh.uniforms.river = point(139.799,35.712);
        sh.uniforms.quay = point(135.187,34.68);
        sh.uniforms.kerama = point(127.35, 26.20);
        sh.uniforms.fuji = point(138.72986, 35.36666);
        const ocean = this.scene.userData.ocean;
        Object.assign(sh.uniforms, ocean.uniforms);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 terrainNormal;\nattribute vec2 aFill;\nvarying vec2 vFill;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvFill = aFill; terrainNormal = normal;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 terrainNormal;\nvarying vec2 vFill;\nuniform sampler2D cityPlan, suburbs; uniform vec4 planOrigin; uniform vec2 fukuoka, yokohama, kerama, river, quay, fuji; uniform float nightLights, snowCover;\n' + ocean.source)
          .replace('#include <map_fragment>', `#include <map_fragment>
            // 手工橋面、河岸和神戶碼頭下方讓出水面，不讓低解析度地形蓋過實景模型。
            vec2 block = vWP.xz - planOrigin.xy;
            float surveyed = planOrigin.w;
            float edgeDistance = max(abs(block.x),abs(block.y))*2./max(1.,planOrigin.z);
            bool mapped = surveyed>.5 && edgeDistance<1.;
            vec2 bank = vWP.xz - river, port = vWP.xz - quay;
            if (!mapped && abs(bank.y)<2300. && abs(bank.x - 170.*sin(bank.y/500.)) < 151.) discard;
            if (!mapped && abs(port.x)<1825. && port.y > -220. && port.y < 1800.) discard;
            // 填海造陸處（衛星影像是海）改成草地色
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.40, 0.22), vFill.x);
            // Rotate noise layers independently so the ridges are not aligned with the tile axes.
            mat2 rot = mat2(.8,.6,-.6,.8);
            vec2 slopeUV = rot*vWP.xz;
            float broad = texture2D(detailMap,slopeUV/21870.).b;
            float patches = texture2D(detailMap,vWP.xz/4340.).b;
            vec3 hills = texture2D(detailMap,rot*slopeUV/1130.).rgb;
            float middle = hills.b;
            vec3 canopy = texture2D(detailMap,slopeUV/231.).rgb;
            float fine = canopy.b;
            float grain = clamp(.6*patches + .4*middle + .39*(broad-.5),.0,1.);
            vec3 landN = normalize(terrainNormal);
            float ridge = clamp(1.-abs(landN.y),.0,1.);
            float relief = smoothstep(.012,.28,length(landN.xz));
            float mountain = smoothstep(760.,1930.,vWP.y);
            // 富士山的放射狀山溝沿著火山錐下降，海拔愈低，雪線愈受溝谷深度影響。
            vec2 cone = vWP.xz-fuji;
            float radius = length(cone);
            float volcano = (1.-smoothstep(6600.,12800.,radius))*mountain;
            vec2 channels = cone/max(490.,radius)*5.6 + cone/7400.;
            channels += vec2(patches,middle)*vec2(.34,.15);
            float gullies = texture2D(detailMap,channels).b;
            float valley = mix(.46*patches+.34*middle+.20*fine, gullies*.66+.18*middle+.16*fine, volcano);
            float ravine = smoothstep(.33,.64,valley);
            float rock = smoothstep(1620.,2540.,vWP.y+(patches-.5)*540.+ridge*3200.);
            float snow = smoothstep(2530.,3190.,vWP.y+(ravine-.5)*880.+(grain-.5)*650.-ridge*1940.);
            vec3 forest = mix(vec3(.018,.073,.048),vec3(.168,.293,.117),smoothstep(.19,.82,grain));
            vec3 granite = mix(vec3(.047,.045,.055),vec3(.224,.197,.185),.32*middle+.68*ravine);
            vec3 soil = mix(diffuseColor.rgb,forest,.49+.29*smoothstep(100.,700.,vWP.y));
            soil = mix(soil,granite,rock);
            soil = mix(soil,vec3(.76,.87,.99),snow);
            float shade = .83+.32*smoothstep(.31,.74,broad);
            float facets = dot(canopy.rg-.5,rot*sunDir.xz) + .94*dot(hills.rg-.5,rot*rot*sunDir.xz);
            float sideLight = dot(landN.xz,sunDir.xz);
            shade *= clamp(1.+1.25*sideLight + relief*((ravine-.5)*.52 + .72*facets),.49,1.49);
            diffuseColor.rgb = soil*shade*(.65+.39*middle+.31*fine);
            vec2 coast = vWP.xz-fukuoka, bay = vWP.xz-yokohama;
            vec2 wharf = vec2(dot(bay,vec2(.847,-.531)),dot(bay,vec2(.531,.847)));
            if (!mapped && abs(wharf.x)<1050.+max(0.,wharf.y-300.)*.84 && wharf.y > -175. && wharf.y < 2100.) discard;
            if (!mapped && abs(coast.x)<1600. && coast.y < -174.+40.*sin(coast.x*.004) && coast.y > -2000.) discard;
            vec2 townUV = rot*vWP.xz/2680.+vec2(.16*broad+.06*patches,.075*grain);
            vec3 town = texture2D(suburbs,townUV).rgb;
            float density = smoothstep(.03,.69,vFill.y+.65*(grain-.5))*(1.-smoothstep(88.,273.,vWP.y))*step(.015,vFill.y);
            vec3 outskirts = mix(town.r*vec3(.48,.458,.45),forest,town.g);
            float urban = step(1.,planOrigin.z)*(1.-smoothstep(2040.,2730.,length(block)));
            if(surveyed>.5) urban=1.-smoothstep(.84,1.,edgeDistance);
            density *= (1.-urban)*(.55+.4*smoothstep(.22,.61,broad));
            diffuseColor.rgb = mix(diffuseColor.rgb, outskirts, density);
            totalEmissiveRadiance += vec3(.89,.372,.128)*density*nightLights*town.b*.71;
            vec2 planUV = block/max(1.,planOrigin.z)+.5;
            vec4 planTex = texture2D(cityPlan,planUV);
            if(mapped && planTex.a<.48) discard;
            vec3 plan = planTex.rgb;
            float road = 1.-smoothstep(.31,.45,plan.r);
            vec3 surface = mix(vec3(.58,.55,.50),vec3(.24,.29,.34),road)*plan.r;
            surface = mix(surface,vec3(.037,.147,.063)*(.7+middle*.5),plan.g);
            if(mapped){
              surface *= vec3(.91,.96,1.02)*(.65+.62*middle);
              if(plan.r>.87 && plan.g>.36) surface=vec3(.77,.604,.371)*(.78+.38*fine);
            }
            diffuseColor.rgb = mix(diffuseColor.rgb,surface*(.68+fine*.6),urban);
            totalEmissiveRadiance += vec3(.95,.438,.128)*urban*nightLights*plan.b*mix(.83,.56,surveyed);
            float shore = coast.y + 174. - 40.*sin(coast.x*.004);
            float sand = (1.-surveyed)*(1.-smoothstep(29.,68.,shore+fine*31.)) * (1.-smoothstep(1270.,1595.,abs(coast.x))) * step(.0,shore);
            diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.89,.706,.441)*(.81+.3*fine),sand);
            float island = 1. - smoothstep(35000.,80000.,distance(vWP.xz,kerama));
            float coastNoise = texture2D(detailMap,vWP.xz/970.).b;
            float foam = texture2D(detailMap,vWP.xz/485.).b;
            float detail = (patches-.5)*.22 + (coastNoise-.5)*.17 + (fine-.5)*.067;
            float mask = mix(vColor.a,vColor.r,.27) + detail;
            // 港區與人工島保持原有配置，天然海岸則由同一條水線銜接陸地和波浪。
            float built = mapped ? 1. : max(urban,vFill.x);
            float coastal = smoothstep(.001,.22,vColor.r);
            float shallows = smoothstep(.0,.55,vColor.r+(detail+.21*(foam-.5))*coastal);
            shallows *= .80+.2*smoothstep(.22,.67,coastNoise);
            float sandline = smoothstep(.461,.51,mask)*(1.-smoothstep(.50,.54+.09*foam,mask));
            sandline *= 1.-.57*relief;
            vec3 beach = mix(vec3(.206,.184,.148),vec3(.84,.67,.392),island);
            diffuseColor.rgb = mix(diffuseColor.rgb,beach*(.72+.46*fine),sandline*(1.-built));
            // 下雪天：平地與山坡積雪，樹林和街道透出底色。
            float drift = smoothstep(.2,.62,grain*.55+foam*.45) * smoothstep(.44,.6,mask) * mix(1.,.8,urban) * mix(1.,.45,road*urban);
            // 中海拔的針葉林留住深色，遠看才有層次
            float woods = smoothstep(260.,900.,vWP.y + (grain-.5)*700.) * (1.-smoothstep(1900.,2700.,vWP.y + (grain-.5)*900.));
            drift *= 1. - .82*woods;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80,.87,.94)*(.86+.2*coastNoise), snowCover*(.4-.12*woods+.56*drift)*smoothstep(.4,.5,mask));`)
          .replace('#include <color_fragment>', `
            diffuseColor.rgb *= vColor.b;
            diffuseColor.a = max(built,step(.001,vColor.r));`)
          .replace('#include <opaque_fragment>', `
            if(mask < .51 && built < 1.) {
              float wave = .5+.5*sin(mask*118.-time*1.6+foam*4.);
              float surf = smoothstep(.32,.46,mask)*(.36+.64*wave)*smoothstep(.23,.56,foam);
              vec3 water = oceanLight(vWP.xz,shallows,surf);
              outgoingLight = mix(water,outgoingLight,max(built,smoothstep(.435,.51,mask)));
            }
            #include <opaque_fragment>`);
      };
      this.material.set(key, m);
    }
    return this.material.get(key);
  }

  // dem：(n x n) 高度格點，對應整個圖磚
  buildMesh(z, x, y, dem, n) {
    const mat = this.matFor(z, x, y);
    if (!mat || !dem) return null;
    const span = 1 / 2 ** (z - 8);
    const ox = (x % 2 ** (z - 8)) * span, oy = (y % 2 ** (z - 8)) * span;
    // 近景保留 65 × 65 高程樣本；較遠的圖磚維持 33 × 33。
    const N = n - 1, edge = edges[N];
    const base = (N + 1) ** 2, count = base + edge.length;
    const pos = new Float32Array(count * 3), uv = new Float32Array(count * 2), col = new Float32Array(count * 4), fill = new Float32Array(count*2);
    const mid=toWorld(x2lon(x+.5,z),y2lat(y+.5,z));
    const areas=populated.filter(p=>Math.abs(mid.x-p.x)<64000 && Math.abs(mid.z-p.z)<64000);
    let k = 0;
    for (let j = 0; j <= N; j++) {
      const lat = y2lat(y + j / N, z);
      for (let i = 0; i <= N; i++) {
        const lon = x2lon(x + i / N, z);
        const w = toWorld(lon, lat);
        const h = dem[j*n+i];
        const f = flatten(w.x, w.z);
        const land = h > 0.5 || f < 1;
        let y3 = land ? (0.6 + (Math.max(h, 0) * EXAG + 1.5 - 0.6) * f) : 0.3;
        if (Math.abs(w.x-harbor.x)<2200 && Math.abs(w.z-harbor.z)<1350) y3=Math.min(y3,7);
        pos.set([w.x, y3, w.z], k * 3);
        uv.set([ox + span * i / N, 1 - (oy + span * j / N)], k * 2);
        const snow = h > 3100 ? 1.45 : 1;
        const landMask = land ? 1 : 0;
        col.set([landMask, 0, snow, landMask], k * 4);
        fill[2*k] = h <= 0.5 && f < 1 ? 1 : 0;
        let density=0;
        for(const area of areas){
          const dist2=(w.x-area.x)**2+(w.z-area.z)**2;
          density=Math.max(density,1-dist2/(area.r || 11100)**2);
        }
        fill[2*k+1]=density;
        k++;
      }
    }
    if (z === 11) smoothCoast(col,n);
    const idx = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    // 接縫向下延伸，避免相鄰高程樣本不同時透出海面。法線沿用地表，避免方格陰影。
    const surfaceCount = idx.length;
    edge.forEach((v, i) => {
      const next = (i + 1) % edge.length;
      idx.push(v, edge[next], base + i, edge[next], base + next, base + i);
      pos.copyWithin((base + i) * 3, v * 3, v * 3 + 3);
      pos[(base + i) * 3 + 1] = Math.max(0, pos[v * 3 + 1] - 480);
      uv.copyWithin((base + i) * 2, v * 2, v * 2 + 2);
      col.copyWithin((base + i) * 4, v * 4, v * 4 + 4);
      fill.copyWithin((base + i) * 2, v * 2, v * 2 + 2);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
    geo.setAttribute('aFill', new THREE.BufferAttribute(fill, 2));
    geo.setIndex(idx.slice(0, surfaceCount));
    geo.computeVertexNormals();
    edge.forEach((v, i) => geo.attributes.normal.copyAt(base + i, geo.attributes.normal, v));
    geo.setIndex(idx);
    if (z === 11) this.joinCoasts(x,y,geo);
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
  }

  // 圖磚邊界的兩份高程偶爾落在水線兩側。共用相鄰兩排的色彩，
  // 包括接縫的垂直面，避免沙灘在圖磚邊緣被直線截斷。保留原高程和法線。
  joinCoasts(x,y,geo) {
    const key = x + ',' + y;
    const color = geo.attributes.color;
    this.fineEdges.set(key,color);
    geo.addEventListener('dispose', () => this.fineEdges.delete(key));
    const edge = edges[64];
    const base = 65*65;
    for (const [side,dx,dy] of [[0,0,-1],[1,1,0],[2,0,1],[3,-1,0]]) {
      const other = this.fineEdges.get((x+dx)+','+(y+dy));
      if (!other) continue;
      const step = dx+65*dy;
      for (let i=1;i<64;i++) {
        const a = side*64+i;
        const b = ((side+2)%4)*64+64-i;
        for (const channel of [0,3]) {
          const blend = (color.array[4*(edge[a]-step)+channel] + other.array[4*(edge[b]+step)+channel])*.5;
          color.array[4*edge[a]+channel] = color.array[4*(base+a)+channel] = blend;
          other.array[4*edge[b]+channel] = other.array[4*(base+b)+channel] = blend;
        }
      }
      color.needsUpdate = other.needsUpdate = true;
    }
  }

  // 只請求能見範圍內的地表影像。下載期間用共用底色，避免同時載入整條航線。
  loadImage(material, now) {
    const info = material.userData;
    info.retryAt = Infinity;
    this.imageRequests++;
    const texture = this.loader.load(info.imageUrl, () => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      material.map = texture;
      this.imageRequests--;
    }, undefined, () => {
      texture.dispose();
      this.imageRequests--;
      info.retryAt = now + 8;
    });
  }

  // 依鏡頭距離切換 z9 / z11
  update(cam, now) {
    if (!this.ready || now - this.lastUpdate < 0.3) return;
    this.lastUpdate = now;
    const nearby = [];
    const images = new Map();
    for (const [key, n] of this.nodes9) {
      const d = Math.hypot(cam.x - n.cx, cam.z - n.cz);
      const m = n.mesh.material;
      if (d < 135000 && now >= m.userData.retryAt) {
        images.set(m, Math.min(d, images.get(m) ?? Infinity));
      }
      if (n.state !== 'fine') n.mesh.visible = d < 145000;
      if (!this.refine9.has(key)) continue;
      if (d < REFINE_DIST) {
        n.farSince = 0;
        if (n.state === 'coarse' && now >= n.retryAt) nearby.push({ n, d });
        else if (n.state === 'fine' && !n.showFine) { n.showFine = true; n.mesh.visible = false; n.children.forEach((c) => { c.visible = true; }); }
      } else if (n.state === 'fine') {
        n.showFine = false;
        n.mesh.visible = d < 145000;
        n.children.forEach((c) => { c.visible = false; });
        if (!n.farSince) n.farSince = now;
        else if (d > DROP_DIST && now - n.farSince > 10) {
          n.children.forEach((c) => { this.scene.remove(c); c.geometry.dispose(); });
          n.children = null; n.state = 'coarse';
        }
      }
    }
    for (const [material] of [...images].sort((a,b) => a[1] - b[1])) {
      if (this.imageRequests >= 2) break;
      this.loadImage(material, now);
    }
    // 觀景轉場後先載入鏡頭所在區塊，再填補周圍遠景。
    nearby.sort((a, b) => a.d - b.d);
    for (const { n } of nearby) {
      if (this.loading >= 3) break;
      this.loadChildren(n);
    }
  }

  async loadChildren(n) {
    n.state = 'loading'; this.loading++;
    try {
      const kids = [];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const cx = n.x * 4 + i, cy = n.y * 4 + j, ck = `${cx},${cy}`;
        if (this.set11.has(ck)) kids.push([cx, cy, ck]);
      }
      // 每組依序下載，最多三組並行。全部成功後才切換，避免半套圖磚殘留。
      for (const [, , ck] of kids) {
        if (this.dem11.has(ck)) continue;
        const response = await fetch(`${BASE}dem/11/${ck.replace(',', '_')}.bin`);
        if (!response.ok) throw new Error('DEM ' + response.status);
        const dem = new Int16Array(await response.arrayBuffer());
        if (dem.length !== 65 * 65) throw new Error('Invalid DEM size');
        this.dem11.set(ck, dem);
      }
      const meshes = [];
      for (const [cx, cy, ck] of kids) {
        const m = this.buildMesh(11, cx, cy, this.dem11.get(ck), 65);
        if (m) { m.visible = false; this.scene.add(m); meshes.push(m); }
      }
      n.children = meshes;
      n.state = 'fine';
    } catch (e) {
      n.state = 'coarse';
      n.retryAt = this.lastUpdate + 10;
    } finally {
      this.loading--;
    }
  }

  detailedAt(wx, wz) {
    const {lon,lat}=toLonLat(wx,wz);
    const key=Math.floor(lon2x(lon,9))+','+Math.floor(lat2y(lat,9));
    return this.nodes9.get(key)?.showFine === true;
  }

  // 地形高度（公尺，世界座標），供碰撞、安全保護使用
  heightAt(wx, wz) {
    if (!this.ready) return 0;
    const { lon, lat } = toLonLat(wx, wz);
    const f = flatten(wx, wz);
    for (const [z, n, get] of [[11, 65, (k) => this.dem11.get(k)], [9, 33, (k) => this.dem9.get(k)]]) {
      const fx = lon2x(lon, z), fy = lat2y(lat, z);
      const tx = Math.floor(fx), ty = Math.floor(fy);
      const dem = get(`${tx},${ty}`);
      if (!dem) continue;
      const u = (fx - tx) * (n - 1), v = (fy - ty) * (n - 1);
      const i = Math.min(n - 2, Math.floor(u)), j = Math.min(n - 2, Math.floor(v)), a = u - i, b = v - j;
      const h = dem[j * n + i] * (1 - a) * (1 - b) + dem[j * n + i + 1] * a * (1 - b) + dem[(j + 1) * n + i] * (1 - a) * b + dem[(j + 1) * n + i + 1] * a * b;
      return Math.max(0, h) * EXAG * f;
    }
    return 0;
  }
}
