// 乘客登機：出發機場遠端停機位
// 接駁巴士 → 登機梯車 → 左前門；地面有導引線、機位編號、安全錐，引導員揮棒，右側有行李輸送帶車、行李拖車與空廚車
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { runways, RUNWAY_Y } from './world.js?v=20261230234456';
import { GEAR_H } from './aircraft.js?v=20261230234456';

const WALKERS = 30;
const clamp = x => Math.max(0,Math.min(1,x));
const ease = x => { const t=clamp(x); return t*t*(3-2*t); };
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
    this.apron = new THREE.Group();
    this.group.add(this.apron);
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
    const add = (geo, mat, x, h, z, rotY = 0) => { const m = new THREE.Mesh(geo, mat); m.position.copy(W(x, h, z)); m.rotation.y = this.yaw + rotY; this.apron.add(m); return m; };
    const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
    const white = lam(0xf4f5f7), grey = lam(0x8d939b), dark = lam(0x22262c), yellow = lam(0xffc61a), orange = lam(0xff7a1a);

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
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.12, 10), white); band.position.copy(W(x, 0.42, z)); this.apron.add(band);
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
    function rounded(w,h,d,r) {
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
      return g;
    }
    function panel(x,y,z,w,h,d,color,r=0,angle=0) {
      const g=rounded(w,h,d,r);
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

    const enamel = new THREE.MeshLambertMaterial({vertexColors:true});
    const batch = (parent=this.apron) => {
      const m=new THREE.Mesh(mergeGeometries(vehicles),enamel);
      m.receiveShadow=true;
      parent.add(m);
      for (const g of vehicles) g.dispose();
      vehicles.length=0;
      return m;
    };
    const atStand = () => {
      const mesh=batch();
      mesh.position.copy(O);
      mesh.rotation.y=this.yaw;
      return mesh;
    };
    const glowTex = canvasTex(64,64,g=>{
      const r=g.createRadialGradient(32,32,0,32,32,32);
      for(const [v,a] of [[0,1],[.16,.75],[.38,.23],[1,0]]) r.addColorStop(v,'rgba(255,255,255,'+a+')');
      g.fillStyle=r; g.fillRect(0,0,64,64);
    });
    const halo = (parent,color,size) => {
      const sprite=new THREE.Sprite(new THREE.SpriteMaterial({ map:glowTex,color,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true }));
      sprite.scale.setScalar(size); parent.add(sprite); return sprite;
    };

    // Towbar linked to the nose gear. The entire tractor uses aircraft-local
    // coordinates so the link stays connected as the aircraft turns.
    const nose = -14*sc, tow = nose - (sc>1 ? 9.2 : 7.2);
    const tug = (x,y,z,w,h,d,c,r,a) => panel(x,y,tow+z,w,h,d,c,r,a);
    panel(0,.38,(nose+tow+2.7)/2,.19,.19,nose-tow-2.7,gold);
    for (const z of [nose-.22,tow+2.86]) panel(0,.38,z,.44,.28,.42,steel,.07);
    wheels(0,tow+4.2,.35,.23);
    tug(0,.6,0,2.86,.65,5.7,tyre,.18);
    tug(0,1.04,0,2.91,.68,5.51,ivory,.17);
    tug(0,1.45,1.35,2.84,.24,2.36,teal,.1);
    tug(0,1.97,-1.1,2.32,1.36,2.03,tint,.21);
    tug(0,2.66,-1.1,2.53,.14,2.18,ivory,.06);
    for(const side of [-1,1]){
      for(const z of [-2,-1.2,-.2]) tug(side*1.14,1.98,z,.09,1.31,.085,ivory);
      for(const z of [-2.8,2.8]) {
        tug(side*.99,.97,z,.52,.22,.09,z>0?0xff4b20:0xffefba);
        tug(side*.98,.58,z,.84,.24,.12,gold);
        for(const dx of [-.2,.15]) tug(side*.98+dx,.58,z*1.024,.15,.29,.025,tyre,0,-.48);
      }
      tug(side*1.454,1.12,0,.025,.17,5.15,teal);
      for(let i=0;i<7;i++) tug(side*1.46,1.27,.43+i*.155,.04,.12,.075,tyre);
    }
    for(const z of [-1.77,1.77]) wheels(0,tow+z,1.33,.62);
    tug(-.91,2.83,-.55,.22,.26,.22,0xff9608,.08);
    this.tug=batch(this.group);
    this.tug.visible=false;
    this.beacon=halo(this.tug,0xffad2f,2.8);
    this.beacon.position.set(-.91,2.94,tow-.55);
    this.flare=halo(this.tug,0xfff0bd,4);
    this.flare.position.set(0,1,tow-2.96);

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

    this.stairs=atStand();
    this.stairsOrigin=O;
    this.stairsAxis=R;
    this.stairsForward=F;
    // A curved inset follows the skin at the L1 door, including the upper
    // fuselage roll-off. It disappears as the stairs withdraw.
    const entry=canvasTex(128,256,g=>{
      const gradient=g.createLinearGradient(0,0,0,256);
      gradient.addColorStop(0,'#ffda90'); gradient.addColorStop(.23,'#ad7b50');
      gradient.addColorStop(.5,'#302e2c'); gradient.addColorStop(1,'#141e27');
      g.fillStyle=gradient;g.beginPath();g.roundRect(0,0,128,256,21);g.fill();
      g.strokeStyle='#354557';g.lineWidth=10;g.stroke();
      g.fillStyle='#ffefbe';g.fillRect(23,15,82,10);g.fillRect(14,238,100,6);
      g.fillStyle='#b39574';g.fillRect(20,40,4,175);g.fillRect(105,40,4,175);
    });
    const opening=new THREE.CylinderGeometry(2.025*sc,2.025*sc,1.04*sc,22,1,true,.17,-1.02);
    opening.rotateX(Math.PI/2);
    opening.rotateZ(-Math.PI/2);
    const pos=opening.attributes.position,uv=opening.attributes.uv;
    for(let i=0;i<pos.count;i++) uv.setXY(i,uv.getY(i),uv.getX(i));
    this.entry=add(opening,new THREE.MeshBasicMaterial({map:entry,transparent:true,side:THREE.DoubleSide}),0,3.4*sc,doorZ);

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
      return add(new THREE.PlaneGeometry(w,h),new THREE.MeshLambertMaterial({map}),x,y,z,angle);
    };
    for(const side of [-1,1]) decal('資安航空  SecTools Airlines',4.48,.62,bx+side*1.32,.98,bz+.84,side*Math.PI/2,'#fff','#036959');
    decal('A5  •  SHUTTLE',2.13,.41,bx,2.77,bz-6.213,Math.PI,'#ffbf49','#101f28');
    atStand();
    const busDoor = W(bx + 1.6, 0, bz - 2.2);
    // Painted passenger corridor and ramp safety hatching, aligned to the
    // actual stairs for each aircraft size. Leave a clear stop line at L1.
    const laneLength=Math.hypot(botX-.6-bx-1.6,4.3);
    const corridor=canvasTex(1024,256,(g,w,h)=>{
      g.fillStyle='#20354338';g.fillRect(0,46,w,164);
      g.fillStyle='#fafff4db';
      for(const y of [42,206]) g.fillRect(0,y,w,8);
      for(let i=0;i<17;i++) g.fillRect(18+i*59,67,25,122);
      for(const y of [19,227]){
        g.fillStyle='#d24e32df';g.fillRect(0,y,w,12);
        g.fillStyle='#f7f2e0df';
        for(let j=0;j<24;j++)g.fillRect(j*43,y,20,12);
      }
    });
    const bridge=flat(laneLength,4.15,new THREE.MeshLambertMaterial({map:corridor,transparent:true,depthWrite:false}),
      (bx+1.6+botX-.6)/2,doorZ+2.15,Math.atan2(4.3,botX-.6-bx-1.6));
    bridge.receiveShadow=true;
    const rampMark=canvasTex(512,196,(g,w,h)=>{
      g.fillStyle='#da5539';g.fillRect(0,0,w,h);
      g.fillStyle='#fff8e4';g.fillRect(6,6,w-12,h-12);
      g.fillStyle='#bf4835';g.fillRect(13,13,w-26,h-26);
      g.fillStyle='#fff8ed';g.textAlign='center';
      g.font='bold 89px Arial';g.fillText('A5',w/2,101);
      g.font='bold 48px Arial';g.fillText('KEEP CLEAR',w/2,162);
    });
    const marker=flat(5.2,2,new THREE.MeshLambertMaterial({map:rampMark}),-10*sc,-24*sc,Math.PI);
    marker.receiveShadow=true;
    for(const side of [-1,1]){
      const x=side*1.06;
      panel(bx+x,.9,bz-6.275,.4,.13,.042,0xffdf93);
    }
    this.stepLights=[];
    for (let i=0;i<=5;i++) {
      const s=i/5;
      const lamp=halo(this.stairs,0xffe3ae,1.3);
      lamp.position.set(botX+(topX-botX)*s,sill*s+.22,doorZ-1.04);
      this.stepLights.push(lamp);
    }
    // Safety cones at the edge of the crossing.
    for(const f of [.12,.53,.88]) for(const side of [-1,1]){
      const x=bx+1.6+f*(botX-.6-bx-1.6), z=doorZ+4.3*(1-f)+side*2.28;
      if (side>0 && f>.75) continue;
      panel(x,.04,z,.46,.08,.46,tyre,.03);
      piece(new THREE.CylinderGeometry(.04,.18,.57,8),0xf77121,x,.36,z);
      piece(new THREE.CylinderGeometry(.089,.122,.12,8),ivory,x,.4,z);
    }

    // ── 右側：行李輸送帶車、行李拖車隊、空廚車 ──
    const holdX = 2.1 * sc, holdZ = 8.5 * sc;
    const slope=Math.atan2(2.7*sc-.4,6.8), riseLen=Math.hypot(6.8,2.7*sc-.4);
    const centerY=(.4+2.7*sc)/2;
    panel(holdX+3.8,centerY-.14,holdZ,riseLen,.22,1.2,tyre,0,-slope);
    for(const side of [-1,1]){
      panel(holdX+3.8,centerY-.13,holdZ+side*.63,riseLen,.29,.075,gold,0,-slope);
      panel(holdX+3.8,centerY+.39,holdZ+side*.63,riseLen,.065,.075,chrome,0,-slope);
      for(let j=0;j<6;j++) panel(holdX+.4+j*1.36,2.7*sc-(2.7*sc-.4)*j/5+.14,holdZ+side*.63,.06,.56,.06,steel);
    }
    panel(holdX+4.2,.33,holdZ,4.73,.35,1.8,gold,.1);
    panel(holdX+2.36,.34+sc,holdZ,.48,1.5*sc,.74,chrome);
    this.beltBags = new THREE.InstancedMesh(rounded(.57,.36,.78,.08), lam(0xffffff), 7);
    const bagC = [0x2c3e50, 0xc0392b, 0x8e44ad, 0x16a085, 0x7f8c8d, 0xd35400, 0x34495e], cc = new THREE.Color();
    for (let i = 0; i < 7; i++) this.beltBags.setColorAt(i, cc.setHex(bagC[i]));
    this.beltBags.frustumCulled = false;
    this.apron.add(this.beltBags);
    this.beltA = W(holdX + 7.2, 0.4, holdZ); this.beltB = W(holdX + 0.4, 2.7 * sc, holdZ);
    atStand();
    const trainX=Math.max(11.6,14*sc);
    const tractorZ=8*sc-4;
    panel(trainX,.47,tractorZ,1.74,.53,2.85,teal,.13);
    panel(trainX,.88,tractorZ,1.68,.46,2.65,gold,.12);
    panel(trainX,1.55,tractorZ+.22,1.46,1.14,1.66,tint,.14);
    panel(trainX,2.17,tractorZ+.22,1.62,.15,1.81,ivory,.055);
    for (const side of [-1,1]){
      for (const dz of [-.53,.94]) panel(trainX+side*.72,1.53,tractorZ+dz,.08,1.14,.08,chrome);
      panel(trainX+side*.51,.8,tractorZ-1.34,.25,.15,.09,0xffeca3);
    }
    for(const z of [tractorZ-.87,tractorZ+.87]) wheels(trainX,z,.8,.32);
    for (let k = 0; k < 3; k++) {
      const z = 8 * sc + k * 4.2;
      panel(trainX,.54,z,1.85,.2,3.46,steel);
      panel(trainX,.51,z-2.04,.15,.15,1.02,tyre);
      for(const side of [-1,1]){
        wheels(trainX,z+side,.84,.26);
        panel(trainX+side*.9,.78,z,.06,.35,3.42,ivory);
        for(const dz of [-1.64,1.64]) panel(trainX+side*.88,1.08,z+dz,.09,1.05,.09,gold);
        panel(trainX,1.55,z+side*1.64,1.82,.09,.09,gold);
      }
      for(let j=0;j<6;j++){
        const x=trainX+(j%2-.5)*.81, q=z-1+Math.floor(j/2);
        panel(x,.94,q,.72,.62,.91,bagC[(k*5+j)%7],.09);
        panel(x,1.29,q,.28,.09,.08,tyre,.035);
      }
    }
    this.train=atStand();
    const cx = 2.1*sc+4.1, cz = -13.6*sc;
    const floor = Math.max(1.8,sill-.13);
    panel(cx,.63,cz-1.17,2.33,.44,7.4,tyre,.09);
    panel(cx,1.08,cz-4.12,2.48,1.44,2.2,ivory,.17);
    panel(cx,1.79,cz-4.16,2.38,1.07,1.93,tint,.16);
    panel(cx,2.34,cz-4.16,2.47,.18,2.02,ivory,.08);
    panel(cx,.45,cz-5.23,2.48,.22,.22,steel,.06);
    for(let i=0;i<4;i++) panel(cx,.73+.11*i,cz-5.24,1.15,.08,.07,tyre);
    for(const side of [-1,1]){
      panel(cx+side*.91,.86,cz-5.22,.44,.19,.09,0xffdf85);
      panel(cx+side*1.19,1.8,cz-4.64,.08,.93,.09,ivory);
      panel(cx+side*1.33,1.76,cz-4.86,.17,.41,.19,tyre,.055);
      panel(cx+side,1.89,cz-5.09,.1,.87,.09,ivory);
      // Scissor arms in the plane parallel to the side walls.
      for(const direction of [-1,1]){
        const arm=new THREE.BoxGeometry(.15,.16,Math.hypot(floor-.88,3.9));
        arm.rotateX(direction*Math.atan2(floor-.88,3.9));
        piece(arm,steel,cx+side*(.94+direction*.09),(.88+floor)/2,cz);
      }
      panel(cx+side*1.29,floor+1.29,cz,.065,2.63,5.14,chrome);
      panel(cx+side*1.33,floor+1.18,cz,.07,2.17,4.93,ivory);
      for(const dz of [-2.27,-1.92,1.92,2.27]) panel(cx+side*1.365,floor+1.23,cz+dz,.04,2.1,.08,chrome);
      panel(cx+side*1.38,floor+.34,cz,.04,.36,5.02,teal);
      panel(cx+side*1.38,floor+.61,cz,.04,.11,5.02,gold);
    }
    panel(cx,floor+1.3,cz,2.53,2.6,5.04,ivory,.11);
    panel(cx,floor,cz,2.67,.19,5.11,steel);
    panel(cx-2.69,floor,cz,2.75,.15,1.47,steel);
    for(const dz of [-.7,.7]) panel(cx-2.69,floor+.42,cz+dz,2.75,.75,.085,ivory);
    for(const z of [cz-4.16,cz+1.38]) wheels(cx,z,1.15,.43);
    this.catering=atStand();
    for(const side of [-1,1]) {
      const z=side*2.54;
      const label=decal('ST  •  CATERING',2.18,.52,cx,floor+1.48,cz+z,side>0?0:Math.PI,'#fff','#036959');
      this.catering.attach(label);
    }

    // ── 照明燈塔 ──
    this.lamps = [];
    for (const [x, z] of [[34, -36], [34, 44]]) {
      add(new THREE.CylinderGeometry(0.3, 0.45, 26, 8), grey, x, 13, z);
      add(new THREE.BoxGeometry(3, 0.8, 1.2), dark, x, 26, z);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff1c9, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      s.visible=false; s.material.opacity=.54; s.scale.setScalar(8); s.position.copy(W(x, 25.6, z)); this.apron.add(s); this.lamps.push(s);
    }

    // ── 引導員（揮紅色指揮棒）──
    this.marshal = [];
    const navy=0x25354c, vest=0xff6910, reflect=0xf5f3cc;
    for(const side of [-1,1]){
      const x=side*.134;
      panel(x,.48,0,.196,.86,.21,navy,.065,side*.086);
      panel(x*1.25,.085,.035,.2,.17,.32,tyre,.053);
      panel(x*1.18,.24,0,.201,.09,.216,reflect);
      panel(side*.128,1.21,0,.07,.54,.365,reflect);
    }
    panel(0,1.17,0,.5,.69,.35,vest,.09);
    panel(0,.96,0,.515,.075,.359,reflect,.036);
    panel(0,1.09,0,.515,.075,.359,reflect,.036);
    piece(new THREE.SphereGeometry(.154,12,9),0xe8b98a,0,1.64,0);
    piece(new THREE.SphereGeometry(.168,12,8,0,Math.PI*2,0,Math.PI*.5),gold,0,1.7,0);
    panel(0,1.7,.04,.41,.05,.43,gold,.023);
    for(const x of [-.15,.15]) panel(x,1.62,0,.089,.17,.15,tyre,.039);
    const marshal=batch();
    const assistant=marshal.clone();
    this.apron.add(assistant);
    for(const [index,p] of [marshal,assistant].entries()){
      p.position.copy(index===0?W(-4.6,0,-24*sc):W(botX-1.6,0,doorZ-2.45));
      p.rotation.y=this.yaw+(index===0?.5:-.53);
      const arms=[];
      for(const side of [-1,1]){
        const arm=new THREE.Group();
        arm.position.set(side*.27,1.43,0);
        panel(0,.28,0,.148,.68,.162,navy,.06);
        panel(0,.55,0,.15,.092,.17,reflect,.035);
        panel(0,.68,0,.14,.173,.15,tyre,.05);
        batch(arm);
        if(!index) {
          const wand=new THREE.Mesh(new THREE.CylinderGeometry(.043,.043,.48,8),new THREE.MeshBasicMaterial({color:0xff4529}));
          wand.position.y=.98;arm.add(wand);
          halo(arm,0xff3b30,.94).position.y=1;
          arms.push({arm,side});
        } else arm.rotation.z=side<0?2.96:-1.91;
        p.add(arm);
      }
      this.marshal.push(arms);
    }

    // ── 乘客路徑：巴士門 → 梯腳 → 梯頂 → 機門 ──
    this.path = [busDoor, W(botX - 0.6, 0, doorZ), W(topX, sill, doorZ), W(doorX - 0.2, sill, doorZ)];
    this.segLen = this.path.slice(1).map((p, i) => p.distanceTo(this.path[i]));
    this.totalLen = this.segLen.reduce((a, b) => a + b, 0);

    // ── 乘客（Instanced：軀幹、頭、頭髮、雙腿、雙臂、行李箱＋拉桿）──
    const box = (w, h, d, ty = 0) => { const g = rounded(w,h,d,Math.min(w,d)*.38); g.translate(0, ty, 0); return g; };
    const mk = (geo, color) => { const m = new THREE.InstancedMesh(geo, lam(color), WALKERS); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; this.apron.add(m); return m; };
    this.parts = {
      torso: mk(box(0.44, 0.62, 0.26, 0.31), 0xffffff),
      head: mk(new THREE.SphereGeometry(0.13, 10, 8), 0xe8b98a),
      hair: mk(new THREE.SphereGeometry(0.14, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), 0xffffff),
      legL: mk(box(0.17, 0.82, 0.2, -0.41), 0xffffff), legR: mk(box(0.17, 0.82, 0.2, -0.41), 0xffffff),
      armL: mk(box(0.11, 0.58, 0.11, -0.29), 0xffffff), armR: mk(box(0.11, 0.58, 0.11, -0.29), 0xffffff),
      pack: mk(box(.33,.41,.19),0xffffff),
      bag: mk(box(0.36, 0.5, 0.22, 0.25), 0xffffff), handle: mk(box(0.03, 0.5, 0.03, 0.25), 0x333333),
    };
    const shirts = [0xf1e3ca,0x5d86a4,0xc99655,0x517d76,0xb75b42,0xf8f1ec,0x354360,0xdb969c,0x9c6351,0x335f6f];
    const trousers = [0x2c3e50, 0x34495e, 0x5d4037, 0x1f2a44, 0x7f8c8d, 0xbdc3c7];
    const hairs = [0x1b1b1b, 0x3e2723, 0x5d4037, 0x9e9e9e, 0x212121, 0x795548];
    const bags = [0x222222, 0xc0392b, 0x2980b9, 0x8e44ad, 0xd4a017, 0x7f8c8d, 0xff8fb8];
    for (let i = 0; i < WALKERS; i++) {
      const sh = cc.setHex(shirts[i % shirts.length]).clone();
      this.parts.torso.setColorAt(i, sh); this.parts.armL.setColorAt(i, sh); this.parts.armR.setColorAt(i, sh);
      const tr = cc.setHex(trousers[(i * 5) % trousers.length]).clone();
      this.parts.legL.setColorAt(i, tr); this.parts.legR.setColorAt(i, tr);
      this.parts.hair.setColorAt(i, cc.setHex(hairs[(i * 5) % hairs.length]));
      this.parts.pack.setColorAt(i,cc.setHex(trousers[(i+2)%trousers.length]));
      this.parts.bag.setColorAt(i, cc.setHex(bags[(i * 3) % bags.length]));
    }
    this.walkers = Array.from({length:WALKERS},(_,i)=>({size:.88+((i*53)%20)/100}));
    this.beltRotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(0,this.yaw,-slope,'YXZ'));
    this.t = 0;
  }

  start(ac) {
    this.group.visible = true;
    this.t = 0;
    this.tug.visible=false;
    this.apron.visible=true;
    ac.pos.copy(this.standPos);
    ac.quat.copy(this.quat);
    ac.vel.set(0, 0, 0); ac.omega.set(0, 0, 0);
    ac.onGround = true; ac.throttle = 0; ac.brakes = true;
    ac.taxiing = true;
    ac.gearDown = true; ac.gearPos = 1; ac.flaps = 0; ac.flapPos = 0;
    this.update(0);
  }

  pushback(ac,dt,night=false) {
    this.group.visible = ac.type !== 'paper';
    this.apron.visible = false;
    this.tug.visible = this.group.visible;
    this.t += dt;
    this.tug.quaternion.copy(ac.quat);
    this.tug.position.copy(ac.pos).y -= GEAR_H;
    this.beacon.material.opacity=.1+.9*Math.max(0,Math.cos(this.t*8))**5;
    this.flare.visible=night;
  }

  stop() { this.group.visible = this.tug.visible = false; }

  update(dt, night = false, elapsed = null) {
    if (!this.group.visible || !this.apron.visible) return;
    this.t += dt;
    // In the looping preview, loading continues. During an actual turnaround
    // the last people board first, then the service equipment pulls away.
    const end=elapsed??0;
    const clear=ease((end-14.45)/2.4);
    const o=this.stairsOrigin, axis=this.stairsAxis;
    this.entry.visible=this.pax>1&&end<14.54;
    this.stairs.position.copy(o).addScaledVector(axis,-6*clear);
    this.catering.position.copy(o).addScaledVector(axis,6*ease((end-11)/4.2));
    this.train.position.copy(o).addScaledVector(axis,1.7*ease((end-11)/2.5))
      .addScaledVector(this.stairsForward,19*ease((end-11)/6));
    for(const l of this.stepLights)l.visible=night;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3();
    const local = new THREE.Matrix4(), part = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const P = this.parts;
    const count=Math.min(WALKERS,this.pax);
    const scale=new THREE.Vector3();
    this.walkers.forEach((w,i)=>{
      // Uniform separation avoids walkers overtaking on the narrow stairs.
      const u=(count-i-.6)/count;
      const f=elapsed===null?(u+this.t*1.38/this.totalLen)%1:u+end/14.45;
      if(i>=count || f>=1) { for(const k in P) P[k].setMatrixAt(i,zero); return; }
      let d=f*this.totalLen;
      let s = 0; while (s < this.segLen.length - 1 && d > this.segLen[s]) { d -= this.segLen[s]; s++; }
      const a = this.path[s], b = this.path[s + 1];
      p.copy(a).lerp(b, Math.min(1, d / this.segLen[s]));
      const yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z));
      q.setFromAxisAngle(up, yaw);
      const phase = f*this.totalLen*5.2;
      p.y += Math.abs(Math.sin(phase)) * 0.04;
      m.compose(p, q, scale.setScalar(w.size));
      const swing = Math.sin(phase) * 0.5;
      const set = (mesh, x, y, z, rx = 0) => { local.makeRotationX(rx).setPosition(x, y, z); part.multiplyMatrices(m, local); mesh.setMatrixAt(i, part); };
      set(P.legL, -0.11, 0.84, 0, swing); set(P.legR, 0.11, 0.84, 0, -swing);
      set(P.torso, 0, 0.84, 0); set(P.head, 0, 1.62, 0); set(P.hair, 0, 1.64, 0.01);
      set(P.armL, -0.29, 1.42, 0, -swing * 0.8); set(P.armR, 0.29, 1.42, 0, 0.35);          // 右手拉行李
      if(i%3===0){
        set(P.pack,0,1.16,.195);P.bag.setMatrixAt(i,zero);P.handle.setMatrixAt(i,zero);
      } else {
        P.pack.setMatrixAt(i,zero);
        const walking=s===0;
        set(P.bag,.384,walking?.01:.19,walking?.44:.05);
        set(P.handle,.378,walking?.47:.53,walking?.38:.105,walking?-.51:.27);
      }
    });
    for (const k in P) P[k].instanceMatrix.needsUpdate = true;
    // 輸送帶上的行李往上送
    for (let i = 0; i < 7; i++) {
      const f = elapsed===null ? (this.t*.18+i/7)%1 : end*.18+i/7;
      if (f>=2) { this.beltBags.setMatrixAt(i,zero); continue; }
      p.copy(this.beltA).lerp(this.beltB, f%1).y += 0.22;
      m.compose(p,this.beltRotation,scale.setScalar(1));
      this.beltBags.setMatrixAt(i, m);
    }
    this.beltBags.instanceMatrix.needsUpdate = true;
    // 引導員揮棒
    for (const arms of this.marshal) for (const { arm, side } of arms) arm.rotation.z = -side * (.97 + Math.sin(this.t * 2.9)*.35 - clear*.66);
    for (const l of this.lamps) l.visible = night;
  }

  get total() { return this.pax; }
}
