// 觀景航段的近景。每個街區與橋體以實例繪製，遠離鏡頭時整組剔除。
import * as THREE from 'three';
import { architecture, finishFor } from './architecture.js?v=20261230132949';
import { randomStream } from './blocks.js?v=20261230132949';
import { lattice, quayside, landmarkNight } from './structures.js?v=20261230132949';
import { neighborhoods } from './districts.js?v=20261230132949';
import { snowy } from './snow.js?v=20261230132949';
import { toWorld, TOURS } from './geo.js?v=20261230132949';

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

function waterfront(build,count,rows,spacing,start,seed){
  const rand=randomStream(seed), lots=[];
  const units=['arc','loft','garden','crown','office','sail','avenue','spire'];
  for(let i=-count;i<=count;i++) for(let j=0;j<rows;j++){
    const kind=units[Math.floor(rand()*units.length)];
    const h=(['loft','garden','avenue'].includes(kind)?47:113)*(.55+rand());
    lots.push({x:i*spacing+10*(rand()-.5),z:start-j*78,y:12,w:46+rand()*22,
      d:42+rand()*22,h,angle:0,kind,color:finishFor(kind,rand)});
  }
  return build(lots);
}

function promenade(width, z, y) {
  const rand=randomStream(width);
  const count=Math.floor(width/18)*2;
  const trees=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),
    snowy(new THREE.MeshLambertMaterial(),.8,true),count);
  const m=new THREE.Matrix4();
  for(let i=0;i<count;i++) {
    const r=5+rand()*7;
    trees.setMatrixAt(i,m.makeScale(r*1.21,r*1.47,r).setPosition(
      Math.floor(i/2)*18-width/2,y+r*.85,z+i%2*21+rand()*6));
    trees.setColorAt(i,new THREE.Color([0x3e7049,0x365b36,0x6d8f54,0x344e2d][i%4]));
  }
  return trees;
}

function kobeHarbor(build) {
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
  port.add(waterfront(build,20,14,87,-245,597),promenade(3540,-165,13));
  const crane=quayside([-1140,760],349);
  crane.position.z=-412;
  port.add(crane);
  for(let n=0;n<9;n++) blocksOnShore.push([159+n*12,19,-38,16,85-n*7,52,0xdce5dd,-.25]);
  port.add(blocks(blocksOnShore,new THREE.MeshLambertMaterial()),blocks(lamps,new THREE.MeshBasicMaterial()));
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
  return { port, wheel, tower, mount };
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
  const night = landmarkNight;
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
      for(let j=0;j<14;j++) strips.push([0,12+15*j,-15+j*.13,47,1.1,1.2,0x8ab9cc]);
      for(let j=-2;j<=2;j++) strips.push([j*10,113,-14.8,1.25,226,2,0x335d74]);
      strips.push([0,130,-15,49,6,3,white],[0,218,-14,47,4,3,white]);
      edge.add(blocks(strips,glow));
      site.add(edge);
    }
    light.push([0,230,0,3,22,3,white],[0,242,0,3,4,3,red]);
  } else {
    const north = stop.name === '札幌電視塔';
    site.add(lattice(north));
    if (north) {
      for(let i=0;i<23;i++){
        const dx=-70-i*45;
        solid.push([dx,-6,0,46,16,105,0x294a38]);
        for(const side of [-1,1]) light.push([dx,6,side*47,36,3,4,amber]);
      }
    }
  }
  if(solid.length) site.add(blocks(solid,material));
  if(light.length) site.add(blocks(light,glow));
  return site;
}

function yokohama(material,build) {
  const p=toWorld(139.632,35.456);
  const harbor=new THREE.Group();
  harbor.position.set(p.x,0,p.z);
  harbor.rotation.y=.56;
  const skyline=[[0,5,0,1930,18,740,0x607687]];
  harbor.add(waterfront(build,11,1,82,-182,316),quayside([-793,710],338),
    promenade(1860,-113,14),promenade(1860,310,14));
  for(const z of [93,259,292]){
    skyline.push([0,14.4,z,1905,1,23,0x334850]);
    for(let i=-36;i<=36;i++) skyline.push([i*26,15.2,z,12,.5,1.7,0xf3e7ba]);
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
  return { harbor, wheel, mount };
}

export function landmarks(scene) {
  const { material, night } = towerMaterial();
  snowy(material);
  const bridge = akashi();
  const lights = [];
  for (let x=-1980;x<=1980;x+=24) lights.push([x,86,24,5,5,5,0xffc577],[x,86,-24,5,5,5,0xffeab3]);
  const bridgeLights = blocks(lights, new THREE.MeshBasicMaterial({ toneMapped:false }));
  bridge.add(bridgeLights);
  const build=architecture(night);
  const { port, wheel, tower, mount } = kobeHarbor(build);
  const { harbor, wheel:bayWheel, mount:bayMount } = yokohama(material,build);
  const towns = neighborhoods(scene,night,build);
  const river=riverside(), districts = [bridge,river,port,harbor];
  const actualPort=new THREE.Group(),actualBay=new THREE.Group(),arches=new THREE.Group();
  actualPort.position.copy(port.position);
  actualBay.position.copy(harbor.position);
  const sky=toWorld(139.8107,35.7101);
  arches.position.set(sky.x,0,sky.z);
  // Two red arches on surveyed Sumida crossings, independent of the fallback river.
  for(const [a,b,x,z] of [[-1068,42,-1200,-44],[-1420,669,-1574,595]]){
    const arch=[], span=Math.hypot(x-a,z-b);
    for(const side of [-1,1]) for(let i=-10;i<=10;i++){
      const h=4+17*(1-(i/10)**2);
      arch.push([i*span/21,h,side*8,span/21+1,2,1.5,0xde352c,-i*.047],
        [i*span/21,h/2,side*8,1,h,1,0xab3028]);
    }
    const piece=blocks(arch,new THREE.MeshLambertMaterial({emissive:0x64140b}));
    piece.rotation.y=-Math.atan2(z-b,x-a);
    piece.position.set((x+a)/2,6,(b+z)/2);
    arches.add(piece);
  }
  const portTower=tower.clone(), kobeWheel=mount.clone(), cosmo=bayMount.clone();
  portTower.position.set(-27,0,-291);
  portTower.scale.setScalar(.9);
  kobeWheel.position.set(-175,2,145);kobeWheel.scale.setScalar(.66);
  cosmo.position.set(460,2,67);cosmo.scale.setScalar(.87);
  cosmo.rotation.y=.59;
  actualPort.add(portTower,kobeWheel);actualBay.add(cosmo);
  actualPort.visible=actualBay.visible=arches.visible=false;
  scene.add(actualPort,actualBay,arches);
  const lookouts=[];
  function populate(heightAt) {
    const first=districts.length;
    for(const dest of ['HND','FUK','CTS']) {
      const stop=TOURS[dest].at(-1);
      const structure=lookout(stop,heightAt,material);
      if(dest==='CTS'){structure.position.x+=43;structure.position.z-=12;}
      if(dest==='FUK') structure.position.z-=30;
      lookouts.push(structure);
      districts.push(structure);
    }
    towns.populate(heightAt);
    scene.add(...districts.slice(first));
  }
  scene.add(...districts);
  return {
    populate,
    update(camera, mode, dt, terrain, target, ahead) {
      night.value = mode === 'day' ? 0 : mode === 'night' ? 1.04 : .35;
      const district=towns.update(camera,terrain,target,ahead);
      actualPort.visible=district==='Kobe';
      actualBay.visible=district==='Bay';
      arches.visible=district==='Sumida';
      if(actualPort.visible) kobeWheel.children[0].rotation.z+=dt*.035;
      if(actualBay.visible) cosmo.children[0].rotation.z+=dt*.045;
      // The fallback park is replaced by the real Odori lawn and paths.
      if(lookouts.length) {
        const sapporo=lookouts[2];
        for(const item of sapporo.children) if(item.isInstancedMesh) item.visible=district!=='CTS';
        for(const towerSite of lookouts) {
          const p=towerSite.position;
          if(towerSite.visible) p.y=Math.max(1,terrain.heightAt(p.x,p.z));
        }
      }
      if (port.visible) wheel.rotation.z += dt * .035;
      if (harbor.visible) bayWheel.rotation.z += dt * .045;
      bridgeLights.visible = mode !== 'day';
      for (const mesh of districts) mesh.visible = camera.position.distanceToSquared(mesh.position) < 24000 ** 2;
      if(arches.visible) river.visible=false;
      if(actualPort.visible) port.visible=false;
      if(actualBay.visible) harbor.visible=false;
    },
  };
}
