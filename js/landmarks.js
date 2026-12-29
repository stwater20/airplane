// 觀景航段的近景。每個街區與橋體以實例繪製，遠離鏡頭時整組剔除。
import * as THREE from 'three';
import { snowy } from './snow.js?v=20261229112318';
import { toWorld, TOURS } from './geo.js?v=20261229112318';

function blocks(parts, material) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), material, parts.length);
  const transform = new THREE.Object3D();
  parts.forEach(([x, y, z, w, h, d, color, tilt = 0], index) => {
    transform.position.set(x, y, z);
    transform.scale.set(w, h, d);
    transform.rotation.z = tilt;
    transform.updateMatrix();
    mesh.setMatrixAt(index, transform.matrix);
    mesh.setColorAt(index, new THREE.Color(color));
  });
  mesh.castShadow = false;
  return mesh;
}

// 淡路島與神戶之間的跨海吊橋，包含主纜、垂吊索與雙塔。
function akashi() {
  const truss = 0xc6dae4, cable = 0xd8f3ff;
  const parts = [[0, 70, 0, 4040, 19, 46, 0x64798c]];
  for (const side of [-1, 1]) {
    const t = side * 990;
    parts.push([t, 12, 0, 80, 30, 98, 0x768493]);
    for (const z of [-24, 24]) {
      parts.push([t, 161, z, 22, 286, 16, truss], [0, 78, z, 4040, 6, 6, cable]);
    }
    for (let y = 56; y <= 280; y += 52) parts.push([t, y, 0, 18, 11, 55, truss]);
    for (let i = 1; i < 5; i++) parts.push([t + i * 204 * side, 35, 0, 14, 70, 38, truss]);
  }
  const curve = x => Math.abs(x) < 990 ? 99 + 200 * (x / 990) ** 2 : 81 + 218 * ((1980 - Math.abs(x)) / 990) ** 2;
  for (let x = -1980; x < 1980; x += 45) {
    const y = curve(x), dy = curve(x + 45) - y;
    for (const z of [-24, 24]) {
      parts.push([x, (78 + y) / 2, z, 2.6, y - 78, 2.6, cable]);
      parts.push([x + 22.5, y + dy / 2, z, Math.hypot(45, dy) + 1, 6, 6, cable, Math.atan2(dy, 45)]);
    }
  }
  const bridge = blocks(parts, new THREE.MeshLambertMaterial({ emissive: 0x152131 }));
  const p = toWorld(135.022, 34.617);
  bridge.position.set(p.x, 0, p.z);
  bridge.rotation.y = 1.16;
  return bridge;
}

// 隅田川河面與櫻堤使用同一條中心線，兩岸留出步道與橋頭的空間。
const bank = toWorld(139.799,35.712);
const bend = z => Math.sin(z/500)*170;
function riverside() {
  const group = new THREE.Group();
  group.position.set(bank.x,0,bank.z);
  const park = [], river = [], parts = [];
  for (let z=-2300;z<2300;z+=35) {
    const x=bend(z);
    park.push([x,6,z,330,18,52,0x558859]);
    river.push([x,14,z,208,5,48,0x468a95]);
  }
  for (const z of [-380,390]) {
    const x = bend(z);
    parts.push([x,26,z,380,7,36,0x942f2e]);
    for (const side of [-1,1]) {
      for (let i=-8;i<=8;i++) {
        const h=8+32*(1-(i/8)**2);
        parts.push([x+i*19,28+h,z+side*16,22,5,4,0xeb5041,-i*.052],
          [x+i*19,28+h/2,z+side*16,2.5,h,2.5,0xba362e]);
      }
      parts.push([x+side*98,12,z,14,25,38,0x94979e]);
    }
  }
  group.add(blocks(park,snowy(new THREE.MeshLambertMaterial())),blocks(river,new THREE.MeshLambertMaterial()),
    blocks(parts,snowy(new THREE.MeshLambertMaterial({emissive:0x41100d}),.55)));
  const buds = [];
  let seed = 7341;
  const scatter = () => ((seed = (1664525*seed+1013904223)>>>0) / 4294967296);
  for (let z=-2050;z<=2050;z+=22) for (const side of [-1,1]) {
    if (Math.abs(Math.abs(z)-385)<39) continue;
    for (let j=0;j<2;j++) {
      const x = bend(z)+side*(122+26*j)+12*(scatter()-.5);
      const y = 24+scatter()*10;
      for(let c=0;c<5;c++) buds.push([x+19*(scatter()-.5),y+10*(scatter()-.5),z+scatter()*22,5+7*scatter()]);
    }
  }
  const foliage = new THREE.MeshLambertMaterial({emissive:0x4d1f2a});
  foliage.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vBud;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvBud = (instanceMatrix * vec4(position,1.)).xyz;');
    shader.fragmentShader = 'varying vec3 vBud;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float tex = sin(vBud.x*3.5+vBud.z)*sin(vBud.z*1.9+vBud.y*4.);
      diffuseColor.rgb *= (1.+.46*tex+.14*cos(vBud.y*2.));
    `);
  };
  snowy(foliage,.94,true);   // 雪天的櫻樹換成霧冰
  const trees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),foliage,buds.length);
  const m = new THREE.Matrix4();
  buds.forEach(([x,y,z,r],i)=>{
    trees.setMatrixAt(i,m.makeScale(r*1.2,r,r*1.34).setPosition(x,y,z));
    trees.setColorAt(i,new THREE.Color([0xffb2cc,0xffe7ef,0xeb92ab,0xffbed9,0x996279][Math.floor(scatter()*5)]));
  });
  group.add(trees);
  return group;
}

function kobeHarbor(material) {
  const p = toWorld(135.187,34.68);
  const port = new THREE.Group();
  port.position.set(p.x,0,p.z);
  const blocksOnShore = [[0,5,-280,3700,16,530,0x89939a]];
  const lamps = [];
  for (let n=-3;n<=3;n++) {
    const x=n*380;
    blocksOnShore.push([x,4,30,195,12,360,0x76858a]);
    for (let j=0;j<6;j++) blocksOnShore.push([x-65,15,45+j*23,42,10,14,[0xa94d33,0x4060aa,0xe6d9c4][j%3]]);
    for (let i=-8;i<=8;i++) lamps.push([x+i*11,15,205,4,3,4,0xffbe72]);
  }
  const skyline=[];
  for(let i=-20;i<=20;i++) for(let j=0;j<14;j++) {
    const x=i*87+21*Math.sin(i*j), h=35+127*(Math.cos(19*i+7*j)*.5+.5)**3;
    skyline.push([x,h/2,-240-j*70,56,h,47,0x96a5bd]);
  }
  for(let n=0;n<9;n++) blocksOnShore.push([159+n*12,19,-38,16,85-n*7,52,0xdce5dd,-.25]);
  port.add(blocks(skyline,material),blocks(blocksOnShore,new THREE.MeshLambertMaterial()),blocks(lamps,new THREE.MeshBasicMaterial()));
  const tower = new THREE.Group();
  const red = new THREE.MeshLambertMaterial({color:0xbf3b23,emissive:0xf61e09,emissiveIntensity:1.12,toneMapped:false});
  const white = new THREE.MeshBasicMaterial({color:0xffdeae});
  for(let i=0;i<18;i++) {
    const a=i*Math.PI/9;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(.74,.74,105,5),red);
    rod.rotation.order='YXZ'; rod.rotation.y=a; rod.rotation.x=.28;
    rod.position.set(6*Math.cos(a),67,-6*Math.sin(a)); tower.add(rod);
  }
  for (const [y,r,h] of [[19,16,8],[63,6,89],[103,14,15],[118,16,4]]) {
    const deck=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,24),white);
    deck.position.y=y; tower.add(deck);
  }
  tower.scale.setScalar(1.45);
  port.add(tower);
  // 港邊摩天輪。輪圈與車廂共用一個旋轉軸，支架固定在碼頭上。
  const { mount, wheel } = ferrisWheel();
  mount.position.set(-326,0,-54);
  port.add(mount);
  return { port, wheel };
}

function ferrisWheel() {
  const rim = [];
  for (let i=0; i<40; i++) {
    const a=i*Math.PI/20, b=a+Math.PI/40;
    rim.push([54*Math.cos(b),54*Math.sin(b),0,2,9,2,0xffcb91,b]);
    rim.push([54*Math.cos(a),54*Math.sin(a),0,5,5,5,i%2 ? 0xff806e : 0x98dfff]);
    if (i%4===0) rim.push([27*Math.cos(a),27*Math.sin(a),0,54,1.1,1,0x97bbef,a]);
  }
  const wheel = blocks(rim,new THREE.MeshBasicMaterial());
  wheel.position.y=74;
  const legs = [-1,1].map(side=>[side*12,42,4,4,69,6,0xe1ccb5,side*.36]);
  const mount=new THREE.Group();
  mount.add(wheel,blocks(legs,new THREE.MeshBasicMaterial()));
  return { mount, wheel };
}

function towerMaterial() {
  // 使用建物本地座標產生窗格，避免大世界座標的浮點誤差。
  const material = new THREE.MeshLambertMaterial();
  const night = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.night = night;
    const facade = 'varying vec3 facade; varying float wall, tint;\n';
    shader.vertexShader = facade + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      wall = 1. - abs(normal.y);
      facade = (instanceMatrix * vec4(position, 0.)).xyz;
      tint = fract(dot(instanceMatrix[3].xz, vec2(.1349,.6213)));`);
    shader.fragmentShader = facade + 'uniform float night;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 panel = vec2(facade.x + facade.z, facade.y) / vec2(5.,4.);
      vec2 edge = abs(fract(panel) - .5);
      float pane = (1.-step(.39,edge.x)) * (1.-step(.32,edge.y)) * wall;
      float fade = 1.-smoothstep(.2,1.5,fwidth(panel.y));
      float lights = step(.51+.37*tint,fract(sin(dot(floor(panel),vec2(74.45,127.1))+tint*4.7) * 5391.6));
      vec3 glow = mix(vec3(.87,.42,.12),vec3(.32,.52,.84),smoothstep(.34,.75,tint));
      diffuseColor.rgb *= mix(vec3(1.), vec3(.22,.41,.66),pane * fade);
      totalEmissiveRadiance += glow*lights*pane*night*fade;
    `);
  };
  return { material, night };
}

// 在城市中心沿街廓放置高低錯落的樓群。保持固定亂數種子，重飛仍能找到相同街口。
function city(center, heightAt, material, seed, district) {
  const rand = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const buildings = [];
  const colors = [0xd2dce1, 0xa0b5c9, 0xc7bfac, 0x85a6c4, 0xbacbdd, 0xe2ded5];
  for (let i = -30; i <= 30; i++) {
    for (let j = -30; j <= 30; j++) {
      const r = Math.hypot(i, j);
      if (r < 2.2 || r > 30 || rand() < .065) continue;
      const x = (i + Math.floor(i / 3) * .32) * 78;
      const z = (j + Math.floor(j / 3) * .32) * 78;
      // Keep the park, waterfront and flyby sight lines open.
      if (district && r>23) continue;
      if (district==='CTS' && Math.abs(z)<100 && x<0) continue;
      if (district==='FUK' && z < -90) continue;
      if (district==='bay' && (.53*x+.85*z > -235 || r<6)) continue;
      const riverZ = center.z + z - bank.z;
      if (Math.abs(riverZ) < 2360 && Math.abs(center.x + x - bank.x - bend(riverZ)) < 212) continue;
      const ground = heightAt(center.x + x, center.z + z);
      if (ground > 180 || (district && ground <= 0)) continue;
      const tall = rand() ** 4 * (1 - r / 32);
      const h = 16 + 34 * rand() + tall * (district === 'CTS' ? 52 : district ? 99 : 178);
      const width = 31 + rand() * 34;
      buildings.push([x, ground + h / 2 - 6, z, width, h + 12, 29 + rand() * 35, colors[Math.floor(rand() * colors.length)]]);
      if (tall > .22) buildings.push([x, ground + h + 4, z, width * .65, 10, 20, 0x8295a1]);
    }
  }
  const mesh = blocks(buildings, material);
  mesh.position.set(center.x, 0, center.z);
  return mesh;
}

// Lattice faces use two crossed instanced meshes. The light bands and observation decks
// retain their silhouettes at the sightseeing camera's distance.
function lookout(stop, heightAt, material) {
  const {x,z} = toWorld(stop.lon,stop.lat);
  const site = new THREE.Group();
  site.position.set(x, Math.max(1,heightAt(x,z)), z);
  const red = 0xec4727, white = 0xffe0ae, amber = 0xff9e3f;
  const glow = new THREE.MeshBasicMaterial({toneMapped:false});
  const light = [], solid = [];
  if (stop.name === '福岡塔') {
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(26,30,227,3),
      new THREE.MeshPhongMaterial({color:0x67c7da, emissive:0x103d58, shininess:80, flatShading:true}));
    glass.position.y=113.5;
    site.add(glass);
    for (let i=0;i<3;i++) {
      const edge=new THREE.Group();
      edge.rotation.y=i*2*Math.PI/3;
      const strips=[];
      for(let j=0;j<14;j++) strips.push([0,12+15*j,14,46,1.4,1.6,0xb0d9e5]);
      strips.push([0,130,14,47,6,3,white],[0,218,14,47,4,3,white]);
      edge.add(blocks(strips,glow));
      site.add(edge);
    }
    light.push([0,230,0,3,22,3,white],[0,242,0,3,4,3,red]);
  } else {
    const north = stop.name === '札幌電視塔';
    const foot = north ? 31 : 51;
    const height = north ? 111 : 246;
    const struts = [];
    const width = i => 5 + (foot - 5) * (1-i/12)**2;
    const dy=height/12;
    for (let i=0;i<12;i++) {
      const a=width(i), b=width(i+1), y=(i+.5)*dy;
      for (const side of [-1,1]) {
        struts.push([side*(a+b)/2,y,0,4,Math.hypot(dy,a-b)+1,4,red,side*Math.atan2(a-b,dy)]);
        struts.push([side*(a-b)/2,y,0,2,Math.hypot(dy,a+b),2,i%3?red:amber,side*Math.atan2(a+b,dy)]);
      }
      if(i) struts.push([0,i*dy,0,2*a,2,2,red]);
    }
    for(const angle of [0,Math.PI/2]){
      const face=blocks(struts,glow);
      face.rotation.y=angle;
      site.add(face);
    }
    for (const y of north?[68,90]:[145,243]) {
      const size=north ? (y<80?29:24) : (y<160?43:24);
      solid.push([0,y,0,size,15,size,0x344056]);
      for(const offset of [-6,1,6]) light.push([0,y+offset,0,size+2,3,size+2,white]);
    }
    const antenna=(north?148:333)-height;
    for(let i=0;i<9;i++) light.push([0,height+(i+.5)*antenna/9,0,6-i*.5,antenna/9,6-i*.5,i%2?white:red]);
    if (north) {
      for(let i=0;i<23;i++){
        const dx=-70-i*45;
        solid.push([dx,-6,0,46,16,105,0x294a38]);
        for(const side of [-1,1]) light.push([dx,6,side*47,36,3,4,amber]);
      }
    }
  }
  if(solid.length) site.add(blocks(solid,material));
  site.add(blocks(light,glow));
  return site;
}

function yokohama(material) {
  const p=toWorld(139.632,35.456);
  const harbor=new THREE.Group();
  harbor.position.set(p.x,0,p.z);
  harbor.rotation.y=.56;
  const skyline=[[0,5,0,1930,18,740,0x607687]];
  for(let i=-12;i<=12;i++){
    const h=42+105*(.5+.5*Math.sin(i*15))**2;
    skyline.push([80*i,h/2,-190,66,h,76,0x8ca3bc]);
  }
  for(const side of [-1,1]) {
    skyline.push([255+side*31,150,0,52,299,75,0x91a7bd]);
    skyline.push([255+side*49,146,0,22,292,90,0xc3cdd8]);
  }
  for(let i=0;i<18;i++){
    const h=50+135*Math.sqrt(1-(i/18)**2);
    skyline.push([-365+i*10,h/2,-10,11,h,90,0xe4e1cd]);
  }
  // Cargo piers and an arc of amber lamps along the sea wall.
  const lights=[];
  for (const x of [-793,-586,482,710]){
    skyline.push([x,6,480,133,14,265,0x606874]);
    for(let j=0;j<8;j++) skyline.push([x-14,20,393+j*26,64,15,18,j%2?0xa3453a:0x46748d]);
  }
  for (let j=0;j<3;j++) {
    const cx=[-595, -221, 671][j];
    for (let i=0;i<7;i++) {
      const x=cx+32*i;
      skyline.push([x,28,182,26,34,88,0xad6048],[x,48,182,29,8,93,0xd8b28c]);
      lights.push([x,31,227,19,8,3,0xffc37c]);
    }
  }
  for(let i=0;i<3;i++) {
    const x=270-i*570,z=740+i*311;
    skyline.push([x,6,z,154,19,33,0x174053],[x-13,22,z,102,20,24,0xfef1d8],[x-18,38,z,62,14,22,0xfef1d8]);
    lights.push([x-10,28,z+13,96,3,1,0xe8b54e]);
  }
  for (let x=-935;x<=935;x+=19) lights.push([x,18,367,7,5,5,0xffc37c]);
  harbor.add(blocks(lights,new THREE.MeshBasicMaterial()),blocks(skyline,material));
  const { mount, wheel }=ferrisWheel();
  mount.position.set(-15,14,205);
  mount.scale.setScalar(1.42);
  harbor.add(mount);
  return { harbor, wheel };
}

export function landmarks(scene) {
  const { material, night } = towerMaterial();
  snowy(material);
  const bridge = akashi();
  const lights = [];
  for (let x=-1980;x<=1980;x+=24) lights.push([x,86,24,5,5,5,0xffc577],[x,86,-24,5,5,5,0xffeab3]);
  const bridgeLights = blocks(lights, new THREE.MeshBasicMaterial({ toneMapped:false }));
  bridge.add(bridgeLights);
  const { port, wheel } = kobeHarbor(material);
  const { harbor, wheel:bayWheel } = yokohama(material);
  const districts = [bridge,riverside(),port,harbor];
  function populate(heightAt) {
    const first=districts.length;
    for(const dest of ['HND','FUK','CTS']) {
      const stop=TOURS[dest].at(-1);
      districts.push(lookout(stop,heightAt,material),
        city(toWorld(stop.lon,stop.lat),heightAt,material,Math.round(stop.lon*1000),dest));
    }
    districts.push(city(toWorld(139.632,35.456),heightAt,material,532,'bay'));
    districts.push(city(toWorld(121.5645, 25.034), heightAt, material, 101),
      city(toWorld(139.8107, 35.7101), heightAt, material, 634));
    scene.add(...districts.slice(first));
  }
  scene.add(...districts);
  return {
    populate,
    update(camera, mode, dt) {
      night.value = mode === 'day' ? 0 : mode === 'night' ? 1.04 : .35;
      if (port.visible) wheel.rotation.z += dt * .035;
      if (harbor.visible) bayWheel.rotation.z += dt * .045;
      bridgeLights.visible = mode !== 'day';
      for (const mesh of districts) mesh.visible = camera.position.distanceToSquared(mesh.position) < 24000 ** 2;
    },
  };
}
