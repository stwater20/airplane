// 乘客登機：出發機場遠端停機位
// 接駁巴士 → 登機梯車 → 左前門；地面有導引線、機位編號、安全錐，引導員揮棒，右側有行李輸送帶車、行李拖車與空廚車
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { runways, RUNWAY_Y } from './world.js?v=20261230125216';
import { GEAR_H } from './aircraft.js?v=20261230125216';

const WALKERS = 30;
const APRON = 1.62;                         // 停機坪地面高度

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export class Boarding {
  // sc：機型縮放（登機梯高度、門位置都跟著變）；pax：乘客數
  constructor(scene, sc = 1, pax = 180, origin = 'TPE') {
    this.scene = scene; this.sc = sc; this.pax = pax;
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    const rw = runways.find((r) => r.airport === origin && (origin === 'TSA' || r.id.startsWith('05R')));
    this.rw = rw;
    const F = new THREE.Vector3(rw.dirX, 0, rw.dirZ), R = new THREE.Vector3(-rw.dirZ, 0, rw.dirX), U = new THREE.Vector3(0, 1, 0);
    const O = new THREE.Vector3(rw.cx, APRON, rw.cz).addScaledVector(F, -rw.halfLen * 0.49).addScaledVector(R, 330);
    this.standPos = O.clone().setY(RUNWAY_Y + GEAR_H - 0.4);
    this.yaw = -rw.heading * Math.PI / 180;
    this.quat = new THREE.Quaternion().setFromAxisAngle(U, this.yaw);
    // 機身座標（x 右、h 離地高、z 往機尾）→ 世界座標
    const W = (x, h, z) => O.clone().addScaledVector(R, x).addScaledVector(F, -z).setY(APRON + h);
    this.W = W;
    const add = (geo, mat, x, h, z, rotY = 0) => { const m = new THREE.Mesh(geo, mat); m.position.copy(W(x, h, z)); m.rotation.y = this.yaw + rotY; this.group.add(m); return m; };
    const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
    const white = lam(0xf4f5f7), grey = lam(0x8d939b), dark = lam(0x22262c), yellow = lam(0xffc61a), orange = lam(0xff7a1a), glass = lam(0x2b3b4d);

    // ── 地面標線：導引線、停止線、機位編號、機位邊界 ──
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xffd21f });
    const flat = (w, l, mat, x, z, rot = 0) => { const g = new THREE.PlaneGeometry(w, l); g.rotateX(-Math.PI / 2); const m = add(g, mat, x, 0.12, z, rot); return m; };
    flat(0.3, 70, lineMat, 0, 8);
    flat(5, 0.5, lineMat, 0, -22 * sc);
    const standTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#ffd21f'; g.font = 'bold 150px -apple-system, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('A5', w / 2, h / 2); });
    const sn = flat(6, 6, new THREE.MeshBasicMaterial({ map: standTex, transparent: true, depthWrite: false }), 0, -28 * sc);
    sn.rotation.z = Math.PI;
    const redMat = new THREE.MeshBasicMaterial({ color: 0xb8343a, transparent: true, opacity: 0.7 });
    for (const x of [-24, 24]) flat(0.15, 66, redMat, x, 4);
    for (const z of [-29, 37]) flat(48, 0.15, redMat, 0, z);

    // ── 安全錐、輪檔 ──
    const coneGeo = new THREE.ConeGeometry(0.22, 0.7, 10); coneGeo.translate(0, 0.35, 0);
    for (const [x, z] of [[-18.8, 3.4], [18.8, 3.4], [0, -21], [0, 23], [-6, -7], [6, -7]].map(([a, b]) => [a * sc, b * sc])) {
      add(coneGeo, orange, x, 0, z);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.12, 10), white); band.position.copy(W(x, 0.42, z)); this.group.add(band);
    }
    for (const dz of [-0.9, 0.9]) add(new THREE.BoxGeometry(0.9, 0.3, 0.35), yellow, 0, 0.15, -14 * sc + dz);

    // Combine fixed vehicles into a single vertex-coloured mesh. Local
    // coordinates keep thin window frames steady far from the world origin.
    const vehicles = [], paint = new THREE.Color();
    const ivory=0xe9edf0, tyre=0x171c24, steel=0x748391, chrome=0xc8d5dd;
    const teal=0x007866, gold=0xf5ae24, tint=0x21384a, glint=0x58788a;
    function piece(g, color, x, y, z) {
      g.translate(x,y,z);
      const data = new Float32Array(g.attributes.position.count*3);
      paint.set(color);
      for(let i=0;i<data.length;i+=3) paint.toArray(data,i);
      g.setAttribute('color',new THREE.BufferAttribute(data,3));
      vehicles.push(g);
    }
    function panel(x,y,z,w,h,d,color,r=0,angle=0) {
      const n=r ? 3 : 1;
      const g=new THREE.BoxGeometry(w,h,d,n,n,n);
      if(r) {
        // Bevel painted edges while retaining broad flat faces.
        const pos=g.attributes.position, normal=g.attributes.normal;
        const p=new THREE.Vector3(), offset=new THREE.Vector3();
        const bounds=new THREE.Vector3(w/2-r,h/2-r,d/2-r);
        const min=bounds.clone().negate();
        for(let i=0;i<pos.count;i++){
          p.fromBufferAttribute(pos,i);
          offset.copy(p).clamp(min,bounds);
          p.sub(offset).normalize();
          normal.setXYZ(i,p.x,p.y,p.z);
          p.multiplyScalar(r).add(offset);
          pos.setXYZ(i,p.x,p.y,p.z);
        }
      }
      if(angle) g.rotateZ(angle);
      piece(g,color,x,y,z);
    }
    function wheels(x,z,span,r,acrossX=true) {
      for(const side of [-1,1]){
        for (const [radius,width,shift,color] of [[1,.63,0,tyre],[.63,.1,.31,steel],[.49,.08,.37,chrome],[.23,.08,.42,0x45505e]]) {
          const g=new THREE.CylinderGeometry(radius*r,radius*r,width*r,16);
          if(acrossX) g.rotateZ(Math.PI/2); else g.rotateX(Math.PI/2);
          const d=side*(span+shift*r);
          piece(g,color,x+(acrossX?d:0),r,z+(acrossX?0:d));
        }
      }
    }

    // ── 登機梯車（左前門）──
    const doorX = -2.05 * sc, doorZ = -13.6 * sc, sill = 3.1 * sc;
    this.door = W(doorX, sill + 0.9, doorZ);
    const topX = doorX - 1.85, botX = topX - sill * 2.42, steps = Math.max(6, Math.round(sill / 0.22));
    const rise=Math.atan2(sill,topX-botX), mid=(topX+botX)/2, len=Math.hypot(topX-botX,sill);
    panel((doorX+topX)/2,sill,doorZ,1.85,.13,2.14,steel);
    for(let i=0;i<steps;i++){
      const f=(i+.5)/steps, x=botX+(topX-botX)*f;
      panel(x,sill*f,doorZ,(topX-botX)/steps,.1,1.86,steel);
      panel(x-.23,sill*f+.05,doorZ,.08,.03,1.86,gold);
    }
    for(const side of [-1,1]){
      const z=doorZ+side*.96;
      panel(mid,sill/2+.13,z,len,.41,.1,ivory,0,rise);
      panel(mid,sill/2+.06,z+side*.06,len,.115,.04,teal,0,rise);
      panel(mid,sill/2+1.1,z,len,.08,.08,chrome,0,rise);
      panel(mid,sill/2+.68,z,len,.048,.048,steel,0,rise);
      for(let k=0;k<=6;k++) panel(botX+(topX-botX)*k/6,sill*k/6+.66,z,.065,.9,.065,chrome);
      for(const x of [topX,doorX-.44]) panel(x,sill+.52,z,.075,1.04,.075,steel);
      panel(topX+.72,sill+.54,z,1.45,.9,.1,ivory);
      panel(topX+.72,sill+1.05,z,1.45,.08,.12,gold);
      // Hydraulic supports beneath the stair stringers.
      const lift=sill*.8-.62;
      panel(mid+.7,.62+lift/2,doorZ+side*.77,.16,Math.hypot(1.5,lift),.16,steel,0,-Math.atan2(1.5,lift));
    }
    // Keep the foot of the stairs and path from the bus clear.
    const chassis=topX-botX;
    panel(mid+1.17,.46,doorZ,chassis-1.5,.32,2.2,tyre,.09);
    panel(mid+1.17,.68,doorZ,chassis-1.45,.34,2.22,gold,.09);
    panel(topX-.35,1,doorZ,1.72,.6,2.15,ivory,.09);
    for (const x of [topX-.7,botX+2.1]) wheels(x,doorZ,1.08,.42,false);
    const cabX=botX+1.12, cabZ=doorZ+1.73;
    panel(cabX,.63,cabZ,2,.8,1.34,ivory,.15);
    panel(cabX,1.48,cabZ,1.88,1.02,1.28,tint,.16);
    panel(cabX,2.03,cabZ,1.97,.17,1.38,ivory,.08);
    panel(cabX,.31,cabZ,2.12,.2,1.38,tyre,.06);
    panel(cabX,1.81,cabZ+.641,1.51,.13,.015,glint);
    panel(cabX+.1,1.46,cabZ+.647,.08,.93,.035,ivory);
    panel(cabX-.12,2.18,cabZ,.24,.16,.26,0xff8214,.07);
    panel(cabX,.83,cabZ+.67,1.88,.11,.04,teal);
    for(const side of [-1,1]){
      panel(cabX+side*.83,1.46,cabZ+.61,.11,1.07,.08,ivory);
      panel(cabX-.99,.66,cabZ+side*.43,.09,.2,.31,0xffedb8);
    }
    wheels(cabX+.26,cabZ,.6,.33,false);

    // ── 機坪巴士 ──
    const bx = botX - 18, bz = doorZ + 6.5;
    const bus=(x,y,z,w,h,d,c,r)=>panel(bx+x,y,bz+z,w,h,d,c,r);
    bus(0,.9,0,2.62,1.24,12.5,0x036959,.16);
    bus(0,1.39,0,2.65,.15,12.45,0xf2ac49,.07);
    bus(0,2.25,0,2.61,1.6,12.4,tint,.18);
    bus(0,3.12,0,2.71,.29,12.52,ivory,.14);
    bus(0,3.34,.34,1.93,.24,4.6,chrome,.11);
    for(let j=-4;j<=4;j++) bus(0,3.47,.31+j*.35,1.56,.03,.09,steel);
    bus(0,.41,0,2.66,.19,12.55,tyre,.08);
    bus(0,1.33,-6.26,2.28,.38,.08,0x122734);
    for(let k=0;k<3;k++) bus(0,.91+k*.11,-6.26,1.35,.05,.04,0x132731);
    for(const side of [-1,1]){
      const x=side*1.31;
      for(let i=0;i<9;i++){
        const z=-5.43+i*1.35;
        bus(x,2.25,z,.04,1.47,.092,0x0d2028);
        bus(x,2.71,z+.59,.035,.24,1.17,glint);
      }
      for(const z of [-2.2,4.28]){
        bus(x,1.66,z,.064,2.62,1.35,ivory);
        for(const gap of [-.31,.31]) bus(x*1.03,1.73,z+gap,.05,2.36,.54,tyre);
        bus(x*1.05,.4,z,.15,.09,1.38,steel);
      }
      bus(x*.86,2.13,-6.142,.11,1.52,.13,ivory);
      bus(x,2.8,-6.04,.66,.07,.09,tyre);
      bus(x*1.2,2.61,-6.04,.17,.48,.24,tyre,.07);
      bus(x*.77,.83,-6.25,.48,.22,.07,0xffecc9);
      bus(x*.86,.83,6.25,.23,.58,.07,0xcb3a28);
      bus(x*.81,1.08,-6.24,.34,.08,.06,0xf78b28);
    }
    for(const z of [-4.37,3]) wheels(bx,bz+z,1.24,.49);
    const decal=(text,w,h,x,y,z,angle,color,bg)=>{
      const map=canvasTex(512,96,(ctx)=>{
        ctx.fillStyle=bg; ctx.fillRect(0,0,512,96);
        ctx.fillStyle=color; ctx.font='bold 63px -apple-system, "PingFang TC", sans-serif';
        ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(text,256,51,492);
      });
      add(new THREE.PlaneGeometry(w,h),new THREE.MeshLambertMaterial({map}),x,y,z,angle);
    };
    for(const side of [-1,1]) decal('資安航空  SecTools Airlines',4.48,.62,bx+side*1.32,.98,bz+.84,side*Math.PI/2,'#fff','#036959');
    decal('A5  •  SHUTTLE',2.13,.41,bx,2.77,bz-6.213,Math.PI,'#ffbf49','#101f28');
    const busDoor = W(bx + 1.6, 0, bz - 2.2);

    // ── 右側：行李輸送帶車、行李拖車隊、空廚車 ──
    const holdX = 2.1 * sc, holdZ = 8.5 * sc;
    const belt = add(new THREE.BoxGeometry(7.5, 0.25, 1.1), dark, holdX + 3.4, 1.3, holdZ);
    belt.rotateZ(Math.atan2(2.3 * sc, 7.0));
    add(new THREE.BoxGeometry(6, 0.8, 1.8), yellow, holdX + 4.2, 0.55, holdZ);
    this.beltBags = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.35, 0.8), lam(0xffffff), 7);
    const bagC = [0x2c3e50, 0xc0392b, 0x8e44ad, 0x16a085, 0x7f8c8d, 0xd35400, 0x34495e], cc = new THREE.Color();
    for (let i = 0; i < 7; i++) this.beltBags.setColorAt(i, cc.setHex(bagC[i]));
    this.beltBags.frustumCulled = false;
    this.group.add(this.beltBags);
    this.beltA = W(holdX + 7.2, 0.4, holdZ); this.beltB = W(holdX + 0.4, 2.7 * sc, holdZ);
    add(new THREE.BoxGeometry(1.6, 1.2, 2.4), yellow, 14 * sc, 0.75, 4 * sc);                                       // 拖車
    for (let k = 0; k < 3; k++) {
      const z = 8 * sc + k * 4.2;
      add(new THREE.BoxGeometry(1.8, 0.25, 3.4), grey, 14 * sc, 0.55, z);
      for (let j = 0; j < 5; j++) add(new THREE.BoxGeometry(0.5, 0.35 + (j % 2) * 0.15, 0.75), lam(bagC[(k * 5 + j) % 7]), 14 * sc - 0.5 + (j % 2) * 0.9, 0.85, z - 1.2 + Math.floor(j / 2) * 0.9);
    }
    const cx = 2.1 * sc + 4.1, cz = -12.2 * sc;
    add(new THREE.BoxGeometry(2.6, 2.6, 5), white, cx, 3.6 * sc, cz);                                     // 空廚車車廂（升起）
    add(new THREE.BoxGeometry(2.4, Math.max(0.5, 3.6 * sc - 2.4), 0.3), grey, cx, (3.6 * sc - 1.3) / 2, cz);  // 剪式升降
    add(new THREE.BoxGeometry(2.4, 1.8, 2), white, cx, 1.1, cz - 4);
    add(new THREE.BoxGeometry(2.42, 0.7, 1.2), glass, cx, 1.5, cz - 4.7);

    panel(cx,.42,cz-5.08,2.44,.2,.25,tyre,.07);
    panel(cx,.81,cz-5.01,1.12,.41,.09,steel,.04);
    for(const side of [-1,1]){
      panel(cx+side*.81,.81,cz-5.04,.42,.19,.1,0xffdf85);
      panel(cx+side*1.23,1.46,cz-4.37,.06,.82,.08,ivory);
    }
    panel(cx,.6,cz-1.3,2.33,.4,7.4,tyre,.09);
    panel(cx,3.6*sc-.78,cz,2.64,.38,5.02,teal);
    panel(cx,3.6*sc-.49,cz,2.64,.11,5.02,gold);
    for(const z of [cz-4.16,cz+1.38]) wheels(cx,z,1.15,.43);
    for(const z of [4*sc-.8,4*sc+.8]) wheels(14*sc,z,.8,.32);
    for(let k=0;k<3;k++) for(const dz of [-1,1]) wheels(14*sc,8*sc+k*4.2+dz,.84,.26);
    for(const x of [holdX+2.25,holdX+6]) wheels(x,holdZ,.87,.31,false);
    const fixed=add(mergeGeometries(vehicles),new THREE.MeshLambertMaterial({vertexColors:true}),0,0,0);
    fixed.receiveShadow=true;
    for(const g of vehicles) g.dispose();

    // ── 照明燈塔 ──
    const glowTex = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
    this.lamps = [];
    for (const [x, z] of [[34, -36], [34, 44]]) {
      add(new THREE.CylinderGeometry(0.3, 0.45, 26, 8), grey, x, 13, z);
      add(new THREE.BoxGeometry(3, 0.8, 1.2), dark, x, 26, z);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff1c9, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      s.visible=false; s.material.opacity=.54; s.scale.setScalar(8); s.position.copy(W(x, 25.6, z)); this.group.add(s); this.lamps.push(s);
    }

    // ── 引導員（揮紅色指揮棒）──
    this.marshal = [];
    const vest = lam(0xff8c1a), pants = lam(0x23324a), skin = lam(0xe8b98a);
    for (const x of [-2.5, 2.5]) {
      const p = new THREE.Group();
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.85, 0.24), pants); leg.position.y = 0.43; p.add(leg);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.65, 0.3), vest); body.position.y = 1.18; p.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), skin); head.position.y = 1.66; p.add(head);
      const arms = [];
      for (const side of [-1, 1]) {
        const arm = new THREE.Group(); arm.position.set(side * 0.3, 1.45, 0);
        const a = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.6, 0.11), vest); a.position.y = 0.28; arm.add(a);
        const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.55, 6), new THREE.MeshBasicMaterial({ color: 0xff3b30 })); wand.position.y = 0.8; arm.add(wand);
        const wg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff3b30, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); wg.scale.setScalar(.6); wg.material.opacity=.6; wg.position.y = 0.85; arm.add(wg);
        p.add(arm); arms.push({ arm, side });
      }
      p.scale.setScalar(1.15);
      p.position.copy(W(x, 0, -24 * sc));
      p.rotation.y = this.yaw + Math.PI;
      this.group.add(p);
      this.marshal.push(arms);
    }

    // ── 乘客路徑：巴士門 → 梯腳 → 梯頂 → 機門 ──
    this.path = [busDoor, W(botX - 0.6, 0, doorZ), W(topX, sill, doorZ), W(doorX - 0.2, sill, doorZ)];
    this.segLen = this.path.slice(1).map((p, i) => p.distanceTo(this.path[i]));
    this.totalLen = this.segLen.reduce((a, b) => a + b, 0);

    // ── 乘客（Instanced：軀幹、頭、頭髮、雙腿、雙臂、行李箱＋拉桿）──
    const box = (w, h, d, ty = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, ty, 0); return g; };
    const mk = (geo, color) => { const m = new THREE.InstancedMesh(geo, lam(color), WALKERS); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; this.group.add(m); return m; };
    this.parts = {
      torso: mk(box(0.44, 0.62, 0.26, 0.31), 0xffffff),
      head: mk(new THREE.SphereGeometry(0.13, 10, 8), 0xe8b98a),
      hair: mk(new THREE.SphereGeometry(0.14, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), 0xffffff),
      legL: mk(box(0.17, 0.82, 0.2, -0.41), 0xffffff), legR: mk(box(0.17, 0.82, 0.2, -0.41), 0xffffff),
      armL: mk(box(0.11, 0.58, 0.11, -0.29), 0xffffff), armR: mk(box(0.11, 0.58, 0.11, -0.29), 0xffffff),
      bag: mk(box(0.36, 0.5, 0.22, 0.25), 0xffffff), handle: mk(box(0.03, 0.5, 0.03, 0.25), 0x333333),
    };
    const shirts = [0xe74c3c, 0x3498db, 0xf1c40f, 0x2ecc71, 0x9b59b6, 0xecf0f1, 0x34495e, 0xff8fb8, 0xe67e22, 0x1abc9c];
    const trousers = [0x2c3e50, 0x34495e, 0x5d4037, 0x1f2a44, 0x7f8c8d, 0xbdc3c7];
    const hairs = [0x1b1b1b, 0x3e2723, 0x5d4037, 0x9e9e9e, 0x212121, 0x795548];
    const bags = [0x222222, 0xc0392b, 0x2980b9, 0x8e44ad, 0xd4a017, 0x7f8c8d, 0xff8fb8];
    for (let i = 0; i < WALKERS; i++) {
      const sh = cc.setHex(shirts[i % shirts.length]).clone();
      this.parts.torso.setColorAt(i, sh); this.parts.armL.setColorAt(i, sh); this.parts.armR.setColorAt(i, sh);
      const tr = cc.setHex(trousers[(i * 3) % trousers.length]).clone();
      this.parts.legL.setColorAt(i, tr); this.parts.legR.setColorAt(i, tr);
      this.parts.hair.setColorAt(i, cc.setHex(hairs[(i * 5) % hairs.length]));
      this.parts.bag.setColorAt(i, cc.setHex(bags[(i * 7) % bags.length]));
    }
    this.walkers = Array.from({ length: WALKERS }, (_, i) => ({ t: -i * 1.25, speed: 1.15 + ((i * 37) % 10) / 22, size: 0.88 + ((i * 53) % 20) / 100 }));
    this.t = 0;
  }

  start(ac) {
    this.group.visible = true;
    this.walkers.forEach((w, i) => { w.t = -i * 1.25; });
    ac.pos.copy(this.standPos);
    ac.quat.copy(this.quat);
    ac.vel.set(0, 0, 0); ac.omega.set(0, 0, 0);
    ac.onGround = true; ac.throttle = 0; ac.brakes = true;
    ac.gearDown = true; ac.gearPos = 1; ac.flaps = 2; ac.flapPos = 2;
  }

  stop() { this.group.visible = false; }

  update(dt, night = false) {
    if (!this.group.visible) return;
    this.t += dt;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3();
    const local = new THREE.Matrix4(), part = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const P = this.parts;
    this.walkers.forEach((w, i) => {
      w.t += dt;
      let d = w.t * w.speed;
      if (d > this.totalLen) { w.t = -Math.random() * 1.2; d = 0; }
      if (d <= 0) { for (const k in P) P[k].setMatrixAt(i, zero); return; }
      let s = 0; while (s < this.segLen.length - 1 && d > this.segLen[s]) { d -= this.segLen[s]; s++; }
      const a = this.path[s], b = this.path[s + 1];
      p.copy(a).lerp(b, Math.min(1, d / this.segLen[s]));
      const yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z));
      q.setFromAxisAngle(up, yaw);
      const phase = w.t * w.speed * 5.2;
      p.y += Math.abs(Math.sin(phase)) * 0.04;
      m.compose(p, q, new THREE.Vector3(w.size, w.size, w.size));
      const swing = Math.sin(phase) * 0.5;
      const set = (mesh, x, y, z, rx = 0) => { local.makeRotationX(rx).setPosition(x, y, z); part.multiplyMatrices(m, local); mesh.setMatrixAt(i, part); };
      set(P.legL, -0.11, 0.84, 0, swing); set(P.legR, 0.11, 0.84, 0, -swing);
      set(P.torso, 0, 0.84, 0); set(P.head, 0, 1.62, 0); set(P.hair, 0, 1.64, 0.01);
      set(P.armL, -0.29, 1.42, 0, -swing * 0.8); set(P.armR, 0.29, 1.42, 0, 0.35);          // 右手拉行李
      set(P.bag, 0.42, 0, 0.55); set(P.handle, 0.38, 0.5, 0.42, 0.5);
    });
    for (const k in P) P[k].instanceMatrix.needsUpdate = true;
    // 輸送帶上的行李往上送
    for (let i = 0; i < 7; i++) {
      const f = ((this.t * 0.18 + i / 7) % 1);
      p.copy(this.beltA).lerp(this.beltB, f).y += 0.25;
      m.compose(p, q.setFromAxisAngle(up, -this.yaw), new THREE.Vector3(1, 1, 1));
      this.beltBags.setMatrixAt(i, m);
    }
    this.beltBags.instanceMatrix.needsUpdate = true;
    // 引導員揮棒
    for (const arms of this.marshal) for (const { arm, side } of arms) arm.rotation.z = side * (2.4 + Math.sin(this.t * 3.2) * 0.45);
    for (const l of this.lamps) l.visible = night;
  }

  get total() { return this.pax; }
}
