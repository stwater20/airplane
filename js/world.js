import * as THREE from 'three';
import { canopy, controlTower } from './structures.js?v=20261230132949';
import { airfieldDetail, airfieldMaterials } from './airfield-detail.js?v=20261230132949';
import { cover, snowy } from './snow.js?v=20261230132949';
import { COASTLINES, MOUNTAINS, AIRPORTS, toWorld } from './geo.js?v=20261230132949';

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
// 水泥停機坪：每格 8m 的接縫、深淺不一、油漬
const concreteTex = () => canvasTexture(512, 512, (g, w, h) => {
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const v = 142 + Math.random() * 15; g.fillStyle = `rgb(${v},${v},${v - 4})`; g.fillRect(i * 128, j * 128, 128, 128);
  }
  speckle(g, w, h, 9000, 0.12);
  for (let k = 0; k < 7; k++) {
    const x = Math.random() * w, y = Math.random() * h, r = 8 + Math.random() * 26;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(40,38,34,0.28)'); gr.addColorStop(1, 'rgba(40,38,34,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.fillStyle = 'rgba(55,54,52,0.58)';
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

// Bake sunlit edges and self-shadowing into four cloud shapes. R is luminance,
// G is rim light, B is the diffuse noise field also sampled by the cirrus layer.
function cumulus() {
  const canvas = document.createElement('canvas');
  const W=canvas.width=1024, H=canvas.height=512;
  const g=canvas.getContext('2d');
  let seed=22079;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  for (let i=0; i<4; i++) {
    g.save(); g.translate((i%2)*512, Math.floor(i/2)*256);
    // Broad updrafts and small clusters have independent profiles.
    for (let j=0; j<92; j++) {
      const t=random(), x=51+t*410;
      const column=Math.sin(t*Math.PI)*(.56+.28*Math.cos(t*14+i*2)+.16*Math.sin(t*27+i));
      const y=176+random()*25-(46+random()*73)*column;
      const r=15+random()*34+32*column;
      const gradient=g.createRadialGradient(x,y,0,x,y,r);
      gradient.addColorStop(0,'#ffffffbd'); gradient.addColorStop(.45,'#ffffff80');
      gradient.addColorStop(1,'#ffffff00');
      g.fillStyle=gradient;
      g.fillRect(x-r,y-r,r*2,r*2);
    }
    g.restore();
  }
  const img=g.getImageData(0,0,W,H), data=img.data;
  const grain=fbmTexture(256,[[0,0],[1,0xffffff]],54);
  const noise=grain.image.getContext('2d').getImageData(0,0,256,256).data;
  const field=(x,y)=>noise[(((y&255)<<8)+(x&255))*4]/255-.49;
  const density=new Float32Array(W*H);
  for (let y=0; y<H; y++) for (let x=0; x<W; x++) {
    const k=y*W+x, u=x%512, v=y%256;
    const n=field(x,y)+.54*field(3*x,3*y)+.29*field(7*x,7*y);
    const xx=x+Math.round(40*field(y,x)+8*field(4*y,4*x));
    const yy=y+Math.round(30*n);
    const edge=Math.min(1,u/40,(512-u)/40,v/30,(256-v)/38);
    const cloud=(data[(yy*W+xx)*4+3] || 0)/255;
    density[k]=Math.max(0,(cloud*(.96+n*.76)+n*.36)*edge);
    data[4*k+2]=255*(.49+n*.78);
  }
  for (let y=0; y<H; y++) for(let x=0; x<W; x++) {
    const k=y*W+x, d=density[k];
    const light=.17*(density[k-W*5-2]||0)+.36*(density[k-W*17-6]||0)+.47*(density[k-W*36-13]||0);
    const rim=Math.max(0,d-light);
    data[4*k]=255*(.49 + .0026*(170-y%256) + .51*rim - .18*light + .28*field(x,y));
    data[4*k+1]=255*rim;
    data[4*k+3]=255*THREE.MathUtils.smoothstep(d,.115,1.08);
  }
  grain.dispose();
  // Preserve the noise field even where the cloud is fully transparent.
  // A canvas round-trip would premultiply it by the opacity.
  const map=new THREE.DataTexture(new Uint8Array(data.buffer),W,H);
  map.flipY=true;
  map.generateMipmaps=true;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  return map;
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
  const vapor = cumulus();
  const drift = { value: 0 };
  const skyGeo = new THREE.SphereGeometry(1000, 48, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      vapor: { value: vapor }, drift, haze: { value: scene.fog.color },
      top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() },
      sunSize: { value: 1 }, stars: { value: 0 },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }',
    fragmentShader: `
      uniform sampler2D vapor; uniform float drift;
      uniform vec3 haze;
      uniform vec3 top, bottom, sunDir, sunCol; uniform float sunSize, stars; varying vec3 vP;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main(){
        vec3 d = normalize(vP);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(bottom, top, pow(h, 0.37));
        if (d.y < 0.0) col = mix(bottom, bottom * 0.7, clamp(-d.y * 4.0, 0.0, 1.0));
        float s = max(dot(d, sunDir), 0.0);
        // High ice clouds stretch with the upper wind, above the cumulus banks.
        vec2 uv = d.xz * vec2(.14,.35) / (.17+h) + cameraPosition.xz/155000. - vec2(drift/155000.,0.);
        float wisp = texture2D(vapor,uv).b * .68 + texture2D(vapor,uv*2.55+vec2(.24,.11)).b * .32;
        float veil = smoothstep(.48,.84,wisp) * smoothstep(.01,.22,h) * (1.-stars);
        col = mix(col, mix(bottom,sunCol,.52), veil * (.38 + .14*s));
        col += sunCol * (pow(s, 6.0) * 0.18 + pow(s, 60.0) * 0.45) * sunSize;
        col += sunCol * smoothstep(0.99955, 0.9998, s) * 4.0 * min(1.,sunSize * 2.);
        float dusk = smoothstep(1.,1.75,sunSize);
        col += dusk * vec3(1.,.26,.07) * exp(-abs(d.y-.035)*7.) * (.35 + pow(s,12.));
        col += dusk * vec3(1.,.75,.26) * smoothstep(.9987,.99895,s) * 5.;
        if (stars > 0.0 && d.y > 0.02) {
          vec3 c = floor(d * 380.0);
          float st = step(0.9975, hash(c));
          col += vec3(st * stars * (0.6 + 0.4 * hash(c + 1.0)));
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // Terrain and sea already fade to the fog colour in display space.
        gl_FragColor.rgb = mix(linearToOutputTexel(vec4(haze,1.)).rgb,gl_FragColor.rgb,smoothstep(.001,.092,d.y));
      }`,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);

  // 海洋：程式波浪法線＋菲涅耳反射＋太陽反光
  // 地形上的淺灘與外海共用同一個光照模型，接縫兩側有相同的波紋和倒影。
  const ocean = scene.userData.ocean = {
    uniforms: {
      reef: { value: new THREE.Vector2(toWorld(127.5, 26.28).x, toWorld(127.5, 26.28).z) },
      detailMap: { value: vapor },
      time: { value: 0 }, deep: { value: new THREE.Color() }, skyCol: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, sunInt: { value: 1 },
    },
    source: `
      uniform sampler2D detailMap;
      uniform vec2 reef;
      uniform float time, sunInt;
      uniform vec3 deep, skyCol, sunDir, sunCol;

      vec3 oceanLight(vec2 p, float shelf, float surf){
        vec3 V = normalize(cameraPosition - vec3(p.x,0.,p.y));
        mat2 wind = mat2(.96,.28,-.28,.96);
        vec2 q = wind*p;
        // 兩組波系往不同方向傳播，紋理的 mipmap 讓遠方細浪自然消退。
        vec3 swell = texture2D(detailMap, q/vec2(4920.,2630.) + vec2(.006,-.011)*time).rgb;
        vec3 chop = texture2D(detailMap, (wind*q)/vec2(865.,345.) + vec2(-.014,-.043)*time).rgb;
        vec3 spray = texture2D(detailMap, p/vec2(193.,86.) + vec2(.021,-.084)*time).rgb;
        float current = texture2D(detailMap, p/17200. + .18*swell.bb).b;
        vec2 g = (swell.rg-.5)*.15 + (chop.rg-.5)*.23 + (spray.rg-.5)*.17;
        vec3 N = normalize(vec3(g.x,1.,g.y));
        float island = 1.-smoothstep(25000.,78000.,distance(p,reef));
        float daylight = min(1.,sunInt)*(.08+.92*smoothstep(.018,.48,skyCol.g));
        float currentLight = smoothstep(.25,.74,current*.73+swell.b*.27);
        vec3 water = deep*(.68+.46*currentLight);
        water = mix(water,vec3(.001,.32,.42)*daylight, island*(.13+.54*currentLight));
        vec3 shallows = mix(vec3(.018,.26,.25),vec3(.016,.68,.58),island);
        water = mix(water,shallows*daylight,shelf*(.48+.46*island));
        water += vec3(.14,.19,.14)*daylight*shelf*shelf;
        water *= .86+.25*chop.b+.09*spray.b;
        float fres = pow(1.-clamp(dot(N,V),.0,1.),4.);
        vec3 col = mix(water,skyCol,.045+.78*fres);
        vec3 R = reflect(-V,N);
        float sd = max(dot(R,sunDir),0.);
        col += sunCol * sunInt * (pow(sd,260.)*2.9 + pow(sd,18.)*.10);
        float alignment = max(0.,dot(normalize(R.xz+.00001),normalize(sunDir.xz)));
        float streak = pow(alignment,45.)*exp(-abs(R.y-sunDir.y)*5.);
        col += sunCol*sunInt*streak*(.19+.83*chop.b)*(1.-smoothstep(.1,.56,sunDir.y));
        return mix(col,skyCol*.53+vec3(.63)*daylight,surf*(.28+.7*spray.b));
      }`,
  };
  const seaMat = new THREE.ShaderMaterial({
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...ocean.uniforms },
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
      ${ocean.source}
      varying vec3 vW;
      void main(){
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4(oceanLight(vW.xz,0.,0.), 1.0);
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
  const airfieldMats = airfieldMaterials();
  const facade = facadeTex();
  const roofMat = snowy(new THREE.MeshLambertMaterial({ color: 0x8f969f }));
  const runwayGlows = [];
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
      runwayGlows.push(airfieldDetail(field, rw, [a, b], c, rot, RUNWAY_Y, airfieldMats, code));

      // 機坪與航廈
      const px = -dirZ, pz = dirX; // 右側法向
      const apron = new THREE.Mesh(scaleUV(new THREE.PlaneGeometry(400, rw.length * .5 + 110), 400 / 32, (rw.length * .5 + 110) / 32), apronMat);
      apron.rotation.set(-Math.PI / 2, 0, rot);
      apron.position.set(c.x + px * 350, LAND_Y + 0.6, c.z + pz * 350);
      apron.receiveShadow = true;
      field.add(apron);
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

      const halfLen = rw.length / 2, halfWid = rw.width / 2;
      runways.push({ cx: c.x, cz: c.z, dirX, dirZ, halfLen, halfWid, lineUp:code === 'TSA' ? .92 : .45, heading: rw.heading, id: rw.id, airport: code, ils: rw.ils });
    }
  }

  // 雲（Instanced billboard）
  // 讓雲層分布在飛機周圍，不用繪製整段航路上數千公里外的雲。
  const puffList = [];
  const cloudCount = matchMedia('(pointer: coarse)').matches ? 55 : 76;
  for (let i = 0; i < cloudCount; i++) {
    const cx = Math.random() * 100000, cz = Math.random() * 100000;
    const y = 2400 + Math.random() * 3200;
    const size = 2800 + Math.random() * 6100;
    for (let k = -1; k <= 1; k++) {
      puffList.push([cx + k * size * .52, y - Math.abs(k) * Math.random() * 480, cz + k * size * .5, size * (k ? .45 + Math.random() * .45 : 1)]);
    }
  }
  // 高空才看見的下層雲海。保留近景視線，避免遮住觀景地標。
  for (let i=0; i<98; i++) puffList.push([Math.random()*100000,950+Math.random()*550,Math.random()*100000,6500+Math.random()*8500]);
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
        if(fract(instanceMatrix[3].z*.014)>.5) vUv.x=1.-vUv.x;
        vec2 tile = vec2(mod(variant, 2.), floor(variant * .5));
        vUv = (clamp(vUv,.012,.988) + tile) * .5;
        vec3 offset = instanceMatrix[3].xyz - cameraPosition;
        offset.xz = mod(offset.xz + vec2(drift,0.) + 50000., 100000.) - 50000.;
        float d = length(offset.xz);
        cover = smoothstep(6200.,13000.,d) * (1.-smoothstep(39000.,50000.,d));
        if (instanceMatrix[3].y < 1600.) cover *= smoothstep(1900.,3200.,cameraPosition.y)*smoothstep(13500.,23000.,d)*.86;
        if (cover < .001) { gl_Position = vec4(2.,2.,2.,1.); return; }
        vec4 mvPosition = viewMatrix * vec4(offset + cameraPosition, 1.);
        float sx = length(instanceMatrix[0].xyz);
        mvPosition.xy += position.xy * vec2(sx, sx * (.24 + .22 * fract(instanceMatrix[3].x * .017)));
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
        vec3 col = mix(shade, lit, smoothstep(.12, .93, c.r)) + lit * c.g * .38;
        gl_FragColor = vec4(col, c.a * cover * .96);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  cloudMat.uniforms.map.value = vapor;
  cloudMat.uniforms.drift = drift;
  const clouds = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), cloudMat, puffList.length);
  const cm = new THREE.Matrix4();
  puffList.forEach(([x, y, z, sz], i) => clouds.setMatrixAt(i, cm.makeScale(sz, sz, sz).setPosition(x, y, z)));
  clouds.frustumCulled = false;
  scene.add(clouds);

  const PRESETS = {
    day: { top: 0x0045b3, bottom: 0x87ccf4, fog: 0xb3d5ed, sunDir: [-0.5, 1, 0.3], sunCol: 0xfff1d6, sunI: 2.9, sunSize: 0.6,
      hemiSky: 0xdfefff, hemiGround: 0x8ba6bf, hemiI: 1.65, deep: 0x00577c, lit: 0xffffff, shade: 0x869fbf, stars: 0, city: false, exposure: 1.0 },
    dawn: { top: 0x24386f, bottom: 0xffb27a, fog: 0xeaa985, sunDir: [0.85, 0.1, -0.5], sunCol: 0xffa860, sunI: 2.0, sunSize: 1.3,
      hemiSky: 0xffd2b0, hemiGround: 0x5a4a50, hemiI: 1.3, deep: 0x1a2440, lit: 0xffd3ad, shade: 0x8d6a86, stars: 0, city: true, exposure: 1.05 },
    sunset: { top: 0x393275, bottom: 0xffa27c, fog: 0xed9a78, sunDir: [-.98,.092,-.18], sunCol: 0xff9e56, sunI: 2.6, sunSize: 1.75,
      hemiSky: 0xffd2bc, hemiGround: 0x564966, hemiI: 1.45, deep: 0x27365c, lit: 0xffe3b4, shade: 0x775578, stars: .06, city: true, exposure: 1.05 },
    night: { top: 0x01030b, bottom: 0x0c1834, fog: 0x0b1530, sunDir: [-0.3, 0.55, -0.6], sunCol: 0x9fb4ff, sunI: 0.55, sunSize: 0.25,
      hemiSky: 0x9fbae2, hemiGround: 0x283455, hemiI: 0.8, deep: 0x040a18, lit: 0x39436a, shade: 0x161c33, stars: 1, city: true, exposure: 1.25 },
  };
  const WINTER_SKY = {
    day: { top:0x86a9ca, bottom:0xdce6ee, fog:0xd0dce7, hemi:0xeaf2fb, ground:0xb4c4d4, sun:.6, lit:0xf6f9fc, shade:0xb3c1d0, sea:0x3f6377 },
    dawn: { top:0x5673aa, bottom:0xf2c8b2, fog:0xc0b5c6, hemi:0xc3d0ee, ground:0x8c9abd, sun:.6, lit:0xfbdccb, shade:0x8d92b4, sea:0x3a4f74 },
    sunset: { top:0x20366a, bottom:0xd8a297, fog:0xc39ca3, hemi:0xb2c4ef, ground:0x7788b4, sun:.5, lit:0xf2c3b3, shade:0x66729f, sea:0x2b4069 },
    night: { top:0x050b1b, bottom:0x1b2a49, fog:0x152240, hemi:0xa2b9ea, ground:0x3b4b70, sun:.9, lit:0x4a5880, shade:0x1c2645, sea:0x081226 },
  };
  let skyTime = 0;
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
      airfieldMats.rain.value = rainLevel;
      for (const glow of runwayGlows) {
        glow.visible = P.city || rainLevel > .2;
        glow.material.opacity = mode === 'night' ? .82 : .4;
      }
      this.exposure = P.exposure;
      // 雨天：天空與海面變灰暗、能見度降低、陽光減弱
      const rain = rainLevel;
      scene.fog.near = 1100 - 740*rain; scene.fog.far = 34600 - 17400*rain;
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
        scene.fog.near -= 790*snow; scene.fog.far -= 15900*snow;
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
      skyTime += dt;
      seaMat.uniforms.time.value = skyTime;
      drift.value = skyTime * 24;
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
