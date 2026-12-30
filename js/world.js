import * as THREE from 'three';
import { canopy, controlTower } from './structures.js?v=20261230103636';
import { cover, halo, snowy } from './snow.js?v=20261230103636';
import { COASTLINES, MOUNTAINS, AIRPORTS, toWorld } from './geo.js?v=20261230103636';

export const RUNWAY_Y = 2.0;      // 跑道表面高度
const LAND_Y = 1.0;

// 地表碰撞與跑道資訊
export const runways = [];        // { cx, cz, dirX, dirZ, halfLen, halfWid, heading, id, airport }
export const mountains = [];      // { x, z, h, r }

function noiseTexture(base, vary, size = 256, cells = 16, speckle = 0.15) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const cs = size / cells;
  for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) {
    const t = Math.random();
    const col = base.clone().lerp(vary, t);
    g.fillStyle = `#${col.getHexString()}`;
    g.fillRect(i * cs, j * cs, cs + 1, cs + 1);
  }
  const img = g.getImageData(0, 0, size, size);
  for (let k = 0; k < img.data.length; k += 4) {
    const n = (Math.random() - 0.5) * 255 * speckle;
    img.data[k] += n; img.data[k + 1] += n; img.data[k + 2] += n;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// 平滑分形雜訊貼圖（多層次田野、林地、裸土），比方塊雜訊自然
function fbmTexture(size, stops, seed = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const rnd = (x, y, o) => { const n = Math.sin(x * 127.1 + y * 311.7 + o * 74.7 + seed * 19.3) * 43758.5453; return n - Math.floor(n); };
  const noise = (x, y, o, per) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const w = (a) => ((a % per) + per) % per;
    const a = rnd(w(xi), w(yi), o), b = rnd(w(xi + 1), w(yi), o), cc = rnd(w(xi), w(yi + 1), o), d = rnd(w(xi + 1), w(yi + 1), o);
    return a + (b - a) * u + (cc - a) * v + (a - b - cc + d) * u * v;
  };
  const cols = stops.map(([t, hex]) => [t, new THREE.Color(hex)]);
  const tmp = new THREE.Color();
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let n = 0, amp = 0.5, f = 4;
    for (let o = 0; o < 5; o++) { n += amp * noise(x / size * f, y / size * f, o, f); amp *= 0.5; f *= 2; }
    let i = 0; while (i < cols.length - 2 && n > cols[i + 1][0]) i++;
    const [t0, c0] = cols[i], [t1, c1] = cols[i + 1];
    tmp.copy(c0).lerp(c1, Math.min(1, Math.max(0, (n - t0) / (t1 - t0))));
    const k = (y * size + x) * 4;
    img.data[k] = tmp.r * 255; img.data[k + 1] = tmp.g * 255; img.data[k + 2] = tmp.b * 255; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// ── 機場地面材質 ──
function canvasTexture(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function speckle(g, w, h, n, alpha) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${alpha * Math.random()})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}
// 水泥停機坪：每格 25m 的接縫、深淺不一、油漬
const concreteTex = () => canvasTexture(512, 512, (g, w, h) => {
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const v = 150 + Math.random() * 22; g.fillStyle = `rgb(${v},${v},${v - 4})`; g.fillRect(i * 128, j * 128, 128, 128);
  }
  speckle(g, w, h, 9000, 0.12);
  for (let k = 0; k < 7; k++) {
    const x = Math.random() * w, y = Math.random() * h, r = 8 + Math.random() * 26;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(40,38,34,0.28)'); gr.addColorStop(1, 'rgba(40,38,34,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.fillStyle = 'rgba(70,70,68,0.7)';
  for (let k = 0; k <= 4; k++) { g.fillRect(k * 128 - 1, 0, 2, h); g.fillRect(0, k * 128 - 1, w, 2); }
});
// 草地：割草條紋＋深淺斑塊
const grassTex = () => canvasTexture(512, 512, (g, w, h) => {
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#657f47' : '#68814b'; g.fillRect(i * 64, 0, 64, h); }
  for (let k = 0; k < 40; k++) {
    const x = Math.random() * w, y = Math.random() * h, r = 20 + Math.random() * 60;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const dark = Math.random() < 0.5;
    gr.addColorStop(0, dark ? 'rgba(40,70,25,0.25)' : 'rgba(160,170,90,0.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  speckle(g, w, h, 14000, 0.15);
});
// 滑行道柏油：黃色中心線
const taxiTex = () => canvasTexture(128, 512, (g, w, h) => {
  g.fillStyle = '#46474a'; g.fillRect(0, 0, w, h);
  speckle(g, w, h, 3000, 0.1);
  g.fillStyle = '#e8b81c'; g.fillRect(w / 2 - 3, 0, 6, h);
  g.fillStyle = 'rgba(232,184,28,0.9)'; g.fillRect(4, 0, 3, h); g.fillRect(w - 7, 0, 3, h);
});
// 航廈玻璃帷幕：橫向玻璃帶、窗框、反光
const facadeTex = () => canvasTexture(512, 256, (g, w, h) => {
  g.fillStyle = '#d9dde3'; g.fillRect(0, 0, w, h);
  const gr = g.createLinearGradient(0, 40, 0, 220); gr.addColorStop(0, '#5c7894'); gr.addColorStop(0.5, '#2f4a66'); gr.addColorStop(1, '#3d5a78');
  g.fillStyle = gr; g.fillRect(0, 40, w, 180);
  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.beginPath(); g.moveTo(60, 40); g.lineTo(160, 40); g.lineTo(80, 220); g.lineTo(-20, 220); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(330, 40); g.lineTo(380, 40); g.lineTo(300, 220); g.lineTo(250, 220); g.closePath(); g.fill();
  g.fillStyle = '#c5cad1';
  for (let x = 0; x <= w; x += 32) g.fillRect(x - 2, 40, 4, 180);
  g.fillRect(0, 128, w, 4);
  g.fillStyle = '#9aa1aa'; g.fillRect(0, 220, w, 36);
});
function scaleUV(geo, sx, sy) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
  return geo;
}

function runwayTexture(lengthM, widthM, labels) {
  const W = 128, H = 2048;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#3a3a3d';
  g.fillRect(0, 0, W, H);
  // 雜訊
  for (let i = 0; i < 4000; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},0.06)`;
    g.fillRect(Math.random() * W, Math.random() * H, 2, 2);
  }
  const pxPerM = H / lengthM;
  g.fillStyle = '#e8e8e8';
  // 中心線
  for (let y = 80 * pxPerM; y < H - 80 * pxPerM; y += 50 * pxPerM) g.fillRect(W / 2 - 1.5, y, 3, 30 * pxPerM);
  // 邊線
  g.fillRect(3, 0, 2, H); g.fillRect(W - 5, 0, 2, H);
  // 兩端
  for (const end of [0, 1]) {
    const y0 = end ? H - 6 - 45 * pxPerM : 6;
    for (let s = 0; s < 8; s++) {
      const x = 10 + s * 7 + (s >= 4 ? 18 : 0);
      g.fillRect(x, y0, 4, 45 * pxPerM);
    }
    // 瞄準點（兩條粗白塊）
    const yz = end ? H - 400 * pxPerM - 60 * pxPerM : 400 * pxPerM;
    g.fillRect(26, yz, 16, 60 * pxPerM);
    g.fillRect(W - 42, yz, 16, 60 * pxPerM);
    // 著陸區標線：150m 起每 150m 一組（3、2、2、1 條）
    [[150, 3], [300, 2], [550, 2], [700, 1], [850, 1]].forEach(([d, n]) => {
      const y = end ? H - (d + 22) * pxPerM : d * pxPerM;
      for (let k = 0; k < n; k++) { g.fillRect(14 + k * 7, y, 4, 22 * pxPerM); g.fillRect(W - 18 - k * 7, y, 4, 22 * pxPerM); }
    });
    // 輪胎磨痕
    for (let k = 0; k < 70; k++) {
      const d = 250 + Math.random() * 650, y = end ? H - d * pxPerM : d * pxPerM;
      g.fillStyle = `rgba(15,15,15,${0.08 + Math.random() * 0.12})`;
      g.fillRect(W / 2 - 22 + Math.random() * 44, y, 2 + Math.random() * 3, (8 + Math.random() * 30) * pxPerM);
    }
    g.fillStyle = '#e8e8e8';
  }
  // 跑道號碼
  g.font = 'bold 34px sans-serif';
  g.textAlign = 'center';
  g.save(); g.translate(W / 2, H - 70 * pxPerM - 4); g.fillText(labels[0], 0, 0); g.restore();
  g.save(); g.translate(W / 2, 70 * pxPerM + 4); g.rotate(Math.PI); g.fillText(labels[1], 0, 0); g.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

// 將四組雲的輪廓和明暗放在同一張紋理，所有雲只需一次繪製。
function cumulus() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 512;
  const g = canvas.getContext('2d');
  // 先疊出整朵雲的密度，最後才統一打光，避免每團水氣都各自帶一圈亮邊。
  let seed = 479;
  const random = () => (seed = Math.imul(16807,seed) >>> 0) / 4294967296;
  for (let cloud = 0; cloud < 4; cloud++) {
    g.save();
    g.translate((cloud % 2) * 512, Math.floor(cloud / 2) * 256);
    for (let i = 0; i < 214; i++) {
      const u = random(), x = 45 + u * 422;
      const envelope = Math.sin(u * Math.PI) * (.64 + .33 * Math.sin(x * .033 + cloud * 2));
      const y = 179 - (30 + random() * 80) * envelope + random() * 18;
      const r = 6 + random() * 25 + 20 * envelope;
      const gradient = g.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, '#ffffffa6');
      gradient.addColorStop(.54, '#ffffff62');
      gradient.addColorStop(1, '#ffffff00');
      g.fillStyle = gradient;
      g.fillRect(x-r, y-r, r*2, r*2);
    }
    g.restore();
  }
  const img = g.getImageData(0, 0, canvas.width, canvas.height);
  const grain = fbmTexture(128, [[0,0],[1,0xffffff]], 54);
  const noise = grain.image.getContext('2d').getImageData(0,0,128,128).data;
  const layers = new Uint8ClampedArray(img.data);
  const sample = (x,y) => noise[((y & 127)*128+(x & 127))*4]/255-.5;
  for (let y=0; y<canvas.height; y++) for (let x=0; x<canvas.width; x++) {
    const k = (y * canvas.width + x) * 4;
    const dx = Math.round(25 * sample(x,y)+5 * sample(x*3,y*3));
    const dy = Math.round(20 * sample(y,x)+4 * sample(y*3,x*3));
    const sx = (x % 512)+dx, sy = (y % 256)+dy;
    const density = sx < 0 || sx >= 512 || sy < 0 || sy >= 256 ? 0 : layers[k+3+4*(dx+dy*canvas.width)] / 255;
    img.data[k+3] = 0;
    if (!density) continue;
    const n = sample(x+41,y+3) + .33 * sample(y*3,x*3);
    const altitude = (185 - y % 256) / 93;
    const edge = Math.min(1, (1-density)*2);
    img.data[k] = 143 + altitude * 78 + 65 * n + 35 * edge;
    img.data[k+1] = 255 * edge;
    img.data[k+2] = 255 * (.5+n);
    img.data[k+3] = 255 * THREE.MathUtils.smoothstep(density + .7*n, .17, .88);
  }
  grain.dispose();
  g.putImageData(img,0,0);
  return new THREE.CanvasTexture(canvas);
}

// 手工地形（真實地形載入失敗時的備援）
const legacy = { land: [], mountains: [] };

export function buildWorld(scene) {
  // 天空與霧
  scene.background = new THREE.Color(0x8fbbe8);
  scene.fog = new THREE.Fog(0xa9c8ea, 8000, 160000);

  const hemi = new THREE.HemisphereLight(0xdfefff, 0x445533, 1.4);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff3dd, 2.2);
  sun.position.set(-0.5, 1, 0.3).normalize();
  scene.add(sun);
  scene.add(sun.target);

  // 天空穹頂：漸層＋太陽光暈＋夜晚星空
  // A single seamless, mipmapped turbulence field drives cirrus, sea chop and cloud shadows.
  const wind = fbmTexture(256, [[0,0],[1,0xffffff]], 817);
  wind.colorSpace = THREE.NoColorSpace;
  wind.anisotropy = 1;
  const motion = { value: 0 };
  const skyGeo = new THREE.SphereGeometry(1000, 48, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() },
      sunSize: { value: 1 }, stars: { value: 0 }, wind: { value: wind }, time: motion, haze: { value: scene.fog.color },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }',
    fragmentShader: `
      uniform vec3 top, bottom, sunDir, sunCol, haze; uniform float sunSize, stars; varying vec3 vP;
      uniform sampler2D wind;
      uniform float time;
      float field(vec2 p) { return texture2D(wind, p).r; }
      float constellations(vec3 dir, float size) {
        vec3 p = dir * size;
        vec3 cell = floor(p);
        float h = fract(sin(dot(cell, vec3(17.13,91.45,73.13))) * 27411.41);
        float radius = length(fract(p) - .5);
        return smoothstep(.981,1.,h) * (1.-smoothstep(.035,.34,radius));
      }
      void main(){
        vec3 d = normalize(vP);
        float h = max(0., d.y);
        float dusk = smoothstep(.8,1.55,sunSize);
        float s = clamp(dot(d,sunDir),0.,1.);
        float halo = pow(s,10.);
        vec3 zenith = mix(top,vec3(.042,.095,.22),dusk*.4);
        vec3 col = mix(bottom,zenith,1.-exp(-h*5.5));
        col += dusk * vec3(.54,.135,.045) * exp(-h*11.) * (.35+halo);
        col += sunCol * sunSize * (halo*.19 + pow(s,92.)*.64);
        // Wispy high clouds travel on a horizontal plane above the local cumulus.
        vec2 uv = d.xz / (.16+h) * vec2(.13,.23) + vec2(.00084,.00022)*time;
        float a = field(uv);
        float b = field(uv*2.83 + .25*a);
        float veil = smoothstep(.4,.76,.75*a + .25*b) * smoothstep(.005,.12,h);
        if (stars > .01) {
          vec3 axis = normalize(vec3(.41,.58,-.71));
          vec2 belt = vec2(dot(d,axis),dot(d,vec3(-.6,.77,.18)));
          float dust = field(belt*.92) + .39*field(belt*6.);
          float galaxy = exp(-abs(belt.x+.08*dust)*9.)*smoothstep(.32,1.06,dust);
          float spark = constellations(d,160.) + .43*constellations(d,323.);
          col += stars * smoothstep(.01,.24,h) * (vec3(1.,.91,.8)*spark*(1.+galaxy)
                  + vec3(.023,.025,.057)*galaxy);
        }
        vec3 cirrus = mix(bottom*1.22, sunCol*(.75+.62*halo), dusk*.75);
        col = mix(col,cirrus,veil*(.55+.23*dusk));
        float disc = smoothstep(.99936-dusk*.0005,.99958-dusk*.0005,s);
        col += sunCol * (disc*4.5 + pow(s,618.)*.57)*min(1.,sunSize*2.);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // The sea and terrain fog is applied after tone mapping.
        float horizon = 1.-smoothstep(0.,.085,h);
        gl_FragColor.rgb = mix(gl_FragColor.rgb,linearToOutputTexel(vec4(haze,1.)).rgb,horizon*(1.-disc));
      }`,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);

  // 海洋：程式波浪法線＋菲涅耳反射＋太陽反光
  const seaMat = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      reef: { value: new THREE.Vector2(toWorld(127.5, 26.28).x, toWorld(127.5, 26.28).z) },
      time: motion, wind: { value: wind }, deep: { value: new THREE.Color() }, skyCol: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, sunInt: { value: 1 },
    }]),
    vertexShader: `
      #include <common>
      #include <fog_pars_vertex>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vW;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <fog_pars_fragment>
      #include <logdepthbuf_pars_fragment>
      uniform sampler2D wind; uniform vec2 reef; uniform float time, sunInt; uniform vec3 deep, skyCol, sunDir, sunCol;
      varying vec3 vW;
      void main(){
        #include <logdepthbuf_fragment>
        vec2 p = vW.xz; float t = time;
        vec3 V = normalize(cameraPosition - vW);
        float dist = length(cameraPosition - vW);
        // Break up regular swells with two independent, oblique wind fields.
        vec2 uv = p * vec2(.00084,.00146);
        float a = texture2D(wind,uv + vec2(.008,.017)*t).r;
        float b = texture2D(wind,mat2(-.7,.87,.87,.7)*uv*2.41 - vec2(.013,.021)*t).r;
        float swell = texture2D(wind,p*.00032 + vec2(0.,.001)*t).r;
        float shadow = texture2D(wind,(p-vec2(t*24.,0.))*.000064).r;
        vec2 g = vec2(a-.5,b-.5) + vec2(.16,.18)*sin(vec2(.016,.031)*p + vec2(.83,1.3)*t + 8.*swell);
        float k = .1 + .21*(1.-smoothstep(400.,4900.,dist));
        vec3 N = normalize(vec3(g.x*k,1.,g.y*k));
        float lagoon = (1.-smoothstep(23000.,75000.,distance(p,reef))) * (.12+.65*smoothstep(.19,.83,shadow+swell*.23));
        vec3 water = mix(deep,vec3(.006,.56,.51)*min(1.,sunInt),lagoon);
        water *= (.73+.44*swell+.22*a)*(1.-.33*smoothstep(.5,.78,shadow));
        vec3 R = reflect(-V,N);
        float fres = pow(1.-clamp(dot(N,V),0.,1.),3.);
        vec3 col = mix(water,skyCol*(.83+.25*shadow),.035+.76*fres);
        float sd = clamp(dot(R,sunDir),0.,1.);
        float alignment = clamp(dot(normalize(R.xz+.00001),normalize(sunDir.xz)),0.,1.);
        float streak = pow(alignment,67.)*exp(-abs(V.y-sunDir.y)*6.8);
        float shimmer = smoothstep(.52,.81,.49*a+.51*b);
        col += sunCol * sunInt * (.13*pow(sd,18.)+3.7*pow(sd,460.) + streak*(.11+1.92*shimmer));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(8e6, 8e6), seaMat);
  sea.rotation.x = -Math.PI / 2;
  scene.add(sea);

  // 陸地
  const landTex = fbmTexture(512, [[0.25, 0x4f8239], [0.42, 0x6a9a45], [0.52, 0x93ad59], [0.6, 0xb0ab72], [0.7, 0x83a052], [0.8, 0x4d7a3a]]);
  landTex.repeat.set(1 / 6000, 1 / 6000);
  const landMat = new THREE.MeshLambertMaterial({ map: landTex });
  for (const pts of Object.values(COASTLINES)) {
    const shape = new THREE.Shape(pts.map(([lon, lat]) => {
      const w = toWorld(lon, lat);
      return new THREE.Vector2(w.x, -w.z);
    }));
    const geo = new THREE.ShapeGeometry(shape, 1);
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, landMat);
    m.position.y = LAND_Y;
    scene.add(m);
    legacy.land.push(m);
    // 海灘邊
    const edge = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(pts.map(([lon, lat]) => { const w = toWorld(lon, lat); return new THREE.Vector3(w.x, LAND_Y + 0.5, w.z); })),
      new THREE.LineBasicMaterial({ color: 0xd9cf9a }),
    );
    scene.add(edge);
    legacy.land.push(edge);
  }

  // 山：低多邊形山峰，有稜線起伏與高度分層顏色（綠坡 → 岩石 → 積雪）
  const mtnMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const cGreen = new THREE.Color(0x4a6e33), cGreen2 = new THREE.Color(0x5f7d3c), cRock = new THREE.Color(0x7a7262), cRock2 = new THREE.Color(0x8c877c), cSnow = new THREE.Color(0xf3f6fa);
  for (const [lon, lat, h, r, snow] of MOUNTAINS) {
    const w = toWorld(lon, lat);
    const geo = new THREE.ConeGeometry(r, h, 26, 9, true).toNonIndexed();
    const pos = geo.attributes.position;
    const seed = Math.random() * 100;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const f = (v.y + h / 2) / h;                         // 0 山腳 → 1 山頂
      const ang = Math.atan2(v.z, v.x);
      const ridge = 1 + 0.22 * Math.sin(ang * 3 + seed) + 0.12 * Math.sin(ang * 7 + seed * 1.7) + 0.06 * Math.sin(ang * 13 + seed * 0.3);
      const bulge = 1 + 0.25 * Math.sin(f * Math.PI);       // 山腰略為飽滿
      v.x *= ridge * bulge; v.z *= ridge * bulge;
      v.y += (Math.sin(ang * 5 + seed) * 0.03 + (Math.random() - 0.5) * 0.02) * h * (1 - f) * (f > 0.02 ? 1 : 0);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    const colors = new Float32Array(pos.count * 3);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i += 3) {
      // 以三角形平均高度上色，維持低多邊形風格
      const fy = ((pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3 + h / 2) / h;
      const jitter = Math.random() * 0.08;
      if (snow && fy > 0.74 + jitter) tmp.copy(cSnow);
      else if (fy > 0.5 + jitter) tmp.copy(cRock).lerp(cRock2, Math.random());
      else tmp.copy(cGreen).lerp(cGreen2, Math.random());
      for (let k = 0; k < 3; k++) colors.set([tmp.r, tmp.g, tmp.b], (i + k) * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mtnMat);
    legacy.mountains.push(m);
    m.position.set(w.x, h / 2, w.z);
    scene.add(m);
    mountains.push({ x: w.x, z: w.z, h, r });
  }

  // 機場
  const airfields=[];
  const grassMat = snowy(new THREE.MeshLambertMaterial({ map: grassTex() }), .96);
  const apronMat = snowy(new THREE.MeshLambertMaterial({ map: concreteTex() }), .42);
  const taxiMat = snowy(new THREE.MeshLambertMaterial({ map: taxiTex() }), .22);
  const facade = facadeTex();
  const roofMat = snowy(new THREE.MeshLambertMaterial({ color: 0x8f969f }));
  const lights = { w: [], r: [], g: [], b: [] };
  const addLight = (kind, x, y, z, sc = 1) => lights[kind].push([x, y, z, sc]);
  for (const [code, ap] of Object.entries(AIRPORTS)) {
    for (const [rwIndex, rw] of ap.runways.entries()) {
      const c = toWorld(rw.lon, rw.lat);
      const hr = rw.heading * Math.PI / 180;
      const dirX = Math.sin(hr), dirZ = -Math.cos(hr);
      const rot = -hr; // 繞 Y 軸，使 -Z 指向跑道方向

      const field=new THREE.Group();
      scene.add(field);
      airfields.push({field,c});
      const gW = 1300, gL = rw.length + 1600;
      const grass = new THREE.Mesh(scaleUV(new THREE.PlaneGeometry(gW, gL), gW / 243, gL / 531), grassMat);
      grass.rotation.set(-Math.PI / 2, 0, rot);
      grass.position.set(c.x - dirZ * 120, LAND_Y + 0.4 - rwIndex * 0.1, c.z + dirX * 120);
      grass.receiveShadow = true;
      field.add(grass);

      let [a, b] = rw.id.split('/');
      if (Math.abs(((parseInt(a, 10) * 10 - rw.heading + 540) % 360) - 180) > 90) [a, b] = [b, a];
      const tex = runwayTexture(rw.length, rw.width, [a, b]);
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(rw.width, rw.length), snowy(new THREE.MeshLambertMaterial({ map: tex }), .1));
      strip.rotation.set(-Math.PI / 2, 0, rot);
      strip.position.set(c.x, RUNWAY_Y, c.z);
      strip.receiveShadow = true;
      field.add(strip);
      // 跑道肩（淺色鋪面）
      const shoulder = new THREE.Mesh(new THREE.PlaneGeometry(rw.width + 16, rw.length + 60), snowy(new THREE.MeshLambertMaterial({ color: 0x8a8b86 }), .7));
      shoulder.rotation.set(-Math.PI / 2, 0, rot);
      shoulder.position.set(c.x, RUNWAY_Y - 0.15, c.z);
      shoulder.receiveShadow = true;
      field.add(shoulder);

      // 機坪與航廈
      const px = -dirZ, pz = dirX; // 右側法向
      const apron = new THREE.Mesh(scaleUV(new THREE.PlaneGeometry(400, rw.length * 0.5), 400 / 100, rw.length * 0.5 / 100), apronMat);
      apron.rotation.set(-Math.PI / 2, 0, rot);
      apron.position.set(c.x + px * 350, LAND_Y + 0.6, c.z + pz * 350);
      apron.receiveShadow = true;
      field.add(apron);
      // 滑行道：從跑道連到停機坪（三條），加上停止線
      for (const f of [-0.36, 0, 0.36]) {
        const tl = 150 - (rw.width / 2 + 4);
        const tw = new THREE.Mesh(scaleUV(new THREE.PlaneGeometry(23, tl), 1, tl / 40), taxiMat);
        tw.rotation.set(-Math.PI / 2, 0, rot + Math.PI / 2);
        const sAl = f * rw.length, mid = rw.width / 2 + 4 + tl / 2;
        tw.position.set(c.x + dirX * sAl + px * mid, LAND_Y + 0.75, c.z + dirZ * sAl + pz * mid);
        tw.receiveShadow = true;
        field.add(tw);
        for (let k = 0; k <= tl; k += 30) for (const side of [-1, 1]) {
          const lx = c.x + dirX * (sAl + side * 13) + px * (rw.width / 2 + 4 + k), lz = c.z + dirZ * (sAl + side * 13) + pz * (rw.width / 2 + 4 + k);
          addLight('b', lx, LAND_Y + 1.1, lz, 0.7);
        }
      }
      // 航廈：玻璃帷幕＋屋頂
      const tL = rw.length * 0.48;
      const fTex = facade.clone(); fTex.repeat.set(tL / 60, 1); fTex.needsUpdate = true;
      const fEnd = facade.clone(); fEnd.repeat.set(2, 1); fEnd.needsUpdate = true;
      const fm = new THREE.MeshLambertMaterial({ map: fTex }), fe = new THREE.MeshLambertMaterial({ map: fEnd });
      const term = new THREE.Mesh(new THREE.BoxGeometry(120, 22, tL), [fm, fm, roofMat, roofMat, fe, fe]);
      term.rotation.y = rot;
      term.position.set(c.x + px * 600, 11, c.z + pz * 600);
      term.castShadow = true; term.receiveShadow = true;
      field.add(term);
      term.add(canopy(tL));
      const tower = controlTower();
      tower.position.set(c.x + px * 520 + dirX * rw.length * 0.25, 0, c.z + pz * 520 + dirZ * rw.length * 0.25);
      field.add(tower);

      // 跑道燈與進場燈
      const halfLen = rw.length / 2, halfWid = rw.width / 2;
      for (let s = -halfLen; s <= halfLen; s += 60) {
        for (const side of [-1, 1]) {
          addLight('w', c.x + dirX * s + px * side * (halfWid + 2), RUNWAY_Y + 0.8, c.z + dirZ * s + pz * side * (halfWid + 2));
        }
      }
      for (const end of [-1, 1]) {
        for (let k = -halfWid; k <= halfWid; k += 6) {
          addLight(end < 0 ? 'g' : 'r', c.x + dirX * end * halfLen + px * k, RUNWAY_Y + 0.8, c.z + dirZ * end * halfLen + pz * k);
        }
        // 進場燈（延伸 900m）
        for (let d = 30; d <= 900; d += 30) {
          const s = end * (halfLen + d);
          addLight('w', c.x + dirX * s, RUNWAY_Y + 3, c.z + dirZ * s, d % 150 === 0 ? 3.2 : 2);
        }
      }
      runways.push({ cx: c.x, cz: c.z, dirX, dirZ, halfLen, halfWid, lineUp:code === 'TSA' ? .92 : .45, heading: rw.heading, id: rw.id, airport: code, ils: rw.ils });
    }
  }

  const bulb = new THREE.IcosahedronGeometry(0.42, 0);
  const lightColors = { w: 0xffffee, r: 0xff3020, g: 0x30ff60, b: 0x3a7bff };
  for (const [kind, list] of Object.entries(lights)) {
    const im = new THREE.InstancedMesh(bulb, new THREE.MeshBasicMaterial({ color: lightColors[kind] }), list.length);
    const mm = new THREE.Matrix4();
    list.forEach(([x, y, z, sc], i) => im.setMatrixAt(i, mm.makeScale(sc, sc, sc).setPosition(x, y, z)));
    scene.add(im);
  }

  const runwayGlow = halo(Object.entries(lights).flatMap(([kind, list]) => list.map(([x, y, z, sc]) => [x, y, z, lightColors[kind], kind === 'b' ? 5 : 7 + sc * 2])));
  scene.add(runwayGlow);

  // 雲（Instanced billboard）
  // 讓雲層分布在飛機周圍，不用繪製整段航路上數千公里外的雲。
  // Stable cloud positions for a particular stretch of the route.
  let seed = 5623;
  const windSample = () => ((seed = Math.imul(1664525,seed) + 1013904223 >>> 0) / 4294967296);
  const puffList = [];
  const cloudCount = matchMedia('(pointer: coarse)').matches ? 64 : 98;
  for (let i = 0; i < cloudCount; i++) {
    const cx = windSample() * 100000, cz = windSample() * 100000;
    const y = 2400 + windSample() * 3200;
    const size = 2800 + windSample() * 6100;
    for (let k = -1; k <= 1; k++) {
      puffList.push([cx + k * size * .52, y - Math.abs(k) * windSample() * 480, cz + k * size * .5, size * (k ? .45 + windSample() * .45 : 1)]);
    }
  }
  // 高空才看見的下層雲海。保留近景視線，避免遮住觀景地標。
  for (let i=0; i<98; i++) puffList.push([windSample()*100000,950+windSample()*550,windSample()*100000,6500+windSample()*8500]);
  const cloudMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { drift: { value: 0 }, map: { value: null }, lit: { value: new THREE.Color(1, 1, 1) }, shade: { value: new THREE.Color(0.75, 0.8, 0.88) } }]),
    vertexShader: `
      #include <common>
      #include <fog_pars_vertex>
      #include <logdepthbuf_pars_vertex>
      varying vec2 vUv; varying float cover; uniform float drift;
      void main() {
        vUv = uv;
        float variant = floor(fract(instanceMatrix[3].y * .033) * 4.);
        vec2 tile = vec2(mod(variant, 2.), floor(variant * .5));
        vUv = (clamp(uv,.012,.988) + tile) * .5;
        vec3 offset = instanceMatrix[3].xyz - cameraPosition;
        offset.xz = mod(offset.xz + vec2(drift,0.) + 50000., 100000.) - 50000.;
        float d = length(offset.xz);
        cover = smoothstep(6200.,13000.,d) * (1.-smoothstep(39000.,50000.,d));
        if (instanceMatrix[3].y < 1600.) cover *= smoothstep(1900.,3200.,cameraPosition.y)*smoothstep(13500.,23000.,d)*.86;
        if (cover < .001) { gl_Position = vec4(2.,2.,2.,1.); return; }
        vec4 mvPosition = viewMatrix * vec4(offset + cameraPosition, 1.);
        float sx = length(instanceMatrix[0].xyz);
        mvPosition.xy += position.xy * vec2(sx, sx * (.24 + .34 * fract(instanceMatrix[3].x * .017)));
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <fog_pars_fragment>
      #include <logdepthbuf_pars_fragment>
      uniform sampler2D map; uniform vec3 lit, shade;
      varying vec2 vUv; varying float cover; uniform float drift;
      void main() {
        #include <logdepthbuf_fragment>
        vec4 c = texture2D(map, vUv);
        vec3 col = mix(shade,lit,smoothstep(.52,.99,c.r));
        col += lit * (.39*c.g + .14*c.b) * smoothstep(.58,.92,c.r);
        gl_FragColor = vec4(col, c.a * cover * .76);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  cloudMat.uniforms.map.value = cumulus();
  const clouds = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), cloudMat, puffList.length);
  const cm = new THREE.Matrix4();
  puffList.forEach(([x, y, z, sz], i) => clouds.setMatrixAt(i, cm.makeScale(sz, sz, sz).setPosition(x, y, z)));
  clouds.frustumCulled = false;
  scene.add(clouds);

  const PRESETS = {
    day: { top: 0x175688, bottom: 0xb0e4f3, fog: 0xb0d4e1, sunDir: [-0.5, 1, 0.3], sunCol: 0xfff1d6, sunI: 2.9, sunSize: 0.6,
      hemiSky: 0xdfefff, hemiGround: 0x8ba6bf, hemiI: 1.65, deep: 0x006377, lit: 0xffffff, shade: 0xb4c0d2, stars: 0, city: false, exposure: 1.0 },
    dawn: { top: 0x24386f, bottom: 0xffb27a, fog: 0xeaa985, sunDir: [0.85, 0.1, -0.5], sunCol: 0xffa860, sunI: 2.0, sunSize: 1.3,
      hemiSky: 0xffd2b0, hemiGround: 0x5a4a50, hemiI: 1.3, deep: 0x1a2440, lit: 0xffd3ad, shade: 0x8d6a86, stars: 0, city: true, exposure: 1.05 },
    sunset: { top: 0x393275, bottom: 0xffad82, fog: 0xc18b80, sunDir: [-.98,.092,-.18], sunCol: 0xff9e56, sunI: 2.6, sunSize: 1.75,
      hemiSky: 0xffe0cb, hemiGround: 0x564966, hemiI: 1.68, deep: 0x143951, lit: 0xffe3b4, shade: 0xa36376, stars: .06, city: true, exposure: 1.05 },
    night: { top: 0x01030b, bottom: 0x25385b, fog: 0x152646, sunDir: [-0.3, 0.55, -0.6], sunCol: 0x9fb4ff, sunI: 0.55, sunSize: 0.25,
      hemiSky: 0x9fbae2, hemiGround: 0x283455, hemiI: 0.8, deep: 0x040a18, lit: 0x39436a, shade: 0x161c33, stars: 1, city: true, exposure: 1.25 },
  };
  const WINTER_SKY = {
    day: { top:0x86a9ca, bottom:0xdce6ee, fog:0xd0dce7, hemi:0xeaf2fb, ground:0xb4c4d4, sun:.6, lit:0xf6f9fc, shade:0xb3c1d0, sea:0x3f6377 },
    dawn: { top:0x5673aa, bottom:0xf2c8b2, fog:0xc0b5c6, hemi:0xc3d0ee, ground:0x8c9abd, sun:.6, lit:0xfbdccb, shade:0x8d92b4, sea:0x3a4f74 },
    sunset: { top:0x20366a, bottom:0xd8a297, fog:0xc39ca3, hemi:0xb2c4ef, ground:0x7788b4, sun:.5, lit:0xf2c3b3, shade:0x66729f, sea:0x2b4069 },
    night: { top:0x050b1b, bottom:0x1b2a49, fog:0x152240, hemi:0xa2b9ea, ground:0x3b4b70, sun:.9, lit:0x4a5880, shade:0x1c2645, sea:0x081226 },
  };
  const env = {
    sun, sky, sunDir: new THREE.Vector3(-0.5, 1, 0.3).normalize(), exposure: 1, mode: 'day',
    setTime(mode, rainLevel = this.weather === 'rain' ? 1 : 0, snowLevel = this.weather === 'snow' ? 1 : 0) {
      this.rainLevel = rainLevel;
      this.snowLevel = cover.value = snowLevel;
      const P = PRESETS[mode] || PRESETS.day;
      this.mode = mode;
      this.sunDir.set(...P.sunDir).normalize();
      skyMat.uniforms.top.value.set(P.top); skyMat.uniforms.bottom.value.set(P.bottom);
      skyMat.uniforms.sunDir.value.copy(this.sunDir); skyMat.uniforms.sunCol.value.set(P.sunCol);
      skyMat.uniforms.sunSize.value = P.sunSize; skyMat.uniforms.stars.value = P.stars;
      scene.fog.color.set(P.fog); scene.background.set(P.bottom);
      sun.color.set(P.sunCol); sun.intensity = P.sunI;
      hemi.color.set(P.hemiSky); hemi.groundColor.set(P.hemiGround); hemi.intensity = P.hemiI;
      seaMat.uniforms.deep.value.set(P.deep); seaMat.uniforms.skyCol.value.set(P.bottom);
      seaMat.uniforms.sunDir.value.copy(this.sunDir); seaMat.uniforms.sunCol.value.set(P.sunCol); seaMat.uniforms.sunInt.value = P.sunI / 2.4;
      cloudMat.uniforms.lit.value.set(P.lit); cloudMat.uniforms.shade.value.set(P.shade);
      runwayGlow.visible = P.city;
      runwayGlow.material.opacity = mode === 'night' ? .9 : .45;
      this.exposure = P.exposure;
      // 雨天：天空與海面變灰暗、能見度降低、陽光減弱
      const rain = rainLevel;
      scene.fog.near = 1100 - 740*rain; scene.fog.far = (mode === 'night' ? 32500 : 27400) - 12200*rain;
      if (rain) {
        const gray = new THREE.Color(mode === 'night' ? 0x0a0e16 : 0x6d7682);
        skyMat.uniforms.top.value.lerp(gray, .75*rain); skyMat.uniforms.bottom.value.lerp(gray, .6*rain);
        skyMat.uniforms.sunSize.value *= 1-rain; skyMat.uniforms.stars.value *= 1-rain;
        scene.fog.color.lerp(gray, .7*rain); scene.background.copy(skyMat.uniforms.bottom.value);
        sun.intensity *= 1-.65*rain; hemi.intensity *= 1-.2*rain;
        seaMat.uniforms.deep.value.lerp(new THREE.Color(0x15212c), .5*rain); seaMat.uniforms.skyCol.value.copy(scene.fog.color);
        seaMat.uniforms.sunInt.value *= 1-.85*rain;
        cloudMat.uniforms.lit.value.lerp(gray, .6*rain); cloudMat.uniforms.shade.value.lerp(new THREE.Color(0x3a414b), .7*rain);
        this.exposure *= 1+.05*rain;
      }
      // 下雪：每個時段各有一組冷色調，雪地才不會被夕陽染成沙地。地面反光讓暗部變亮，遠處沒入雪霧。
      const snow = snowLevel;
      if (snow) {
        const W = WINTER_SKY[mode] || WINTER_SKY.day, k = .88*snow, tint = new THREE.Color();
        const blend = (target, hex, amount = k) => target.lerp(tint.set(hex), amount);
        scene.fog.near -= 790*snow; scene.fog.far -= 10600*snow;
        blend(skyMat.uniforms.top.value, W.top); blend(skyMat.uniforms.bottom.value, W.bottom);
        skyMat.uniforms.stars.value *= 1-.75*snow; skyMat.uniforms.sunSize.value *= 1-.4*snow;
        blend(scene.fog.color, W.fog); scene.background.copy(skyMat.uniforms.bottom.value);
        sun.intensity *= 1 - (1-W.sun)*snow; blend(hemi.color, W.hemi); blend(hemi.groundColor, W.ground);
        blend(cloudMat.uniforms.lit.value, W.lit); blend(cloudMat.uniforms.shade.value, W.shade);
        blend(seaMat.uniforms.deep.value, W.sea, .7*snow);
        seaMat.uniforms.skyCol.value.copy(scene.fog.color); seaMat.uniforms.sunInt.value *= 1-.4*snow;
      }
    },
    setView(pos) {
      for(const {c,field} of airfields) field.visible=(pos.x-c.x)**2+(pos.z-c.z)**2 < 43500**2;
    },
    setWeather(w) { this.weather = w; },
    update(t, dt) {
      motion.value = t;
      cloudMat.uniforms.drift.value = (t * 24) % 100000;
      const wet = this.weather === 'rain' ? 1 : 0;
      const cold = this.weather === 'snow' ? 1 : 0;
      if ((wet !== this.rainLevel || cold !== this.snowLevel) && dt > 0) {
        const ease = (now, goal) => now + Math.sign(goal-now) * Math.min(dt / 3, Math.abs(goal-now));
        this.setTime(this.mode, ease(this.rainLevel, wet), ease(this.snowLevel, cold));
      }
    },
    // 真實地形就緒：隱藏手工陸地與山
    useTerrain(heightAt) {
      provider = heightAt;
      for (const m of [...legacy.land, ...legacy.mountains]) m.visible = false;
    },
  };
  env.setTime('day');
  return env;
}

// 地表高度（陸地/海平面皆以 0 估算，山以錐體計算）
let provider = null;
export function terrainHeight(x, z) {
  if (provider) return provider(x, z);
  let h = 0;
  for (const m of mountains) {
    const d = Math.hypot(x - m.x, z - m.z);
    if (d < m.r) h = Math.max(h, m.h * (1 - d / m.r));
  }
  return h;
}

// 若位置在跑道上，回傳該跑道
export function runwayAt(x, z) {
  for (const r of runways) {
    const dx = x - r.cx, dz = z - r.cz;
    const along = dx * r.dirX + dz * r.dirZ;
    const across = dx * -r.dirZ + dz * r.dirX;
    if (Math.abs(along) <= r.halfLen + 60 && Math.abs(across) <= r.halfWid + 15) return r;
  }
  return null;
}
