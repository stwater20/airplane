// 彩蛋：地標（台北 101、東京晴空塔）、巨型資安航空扭蛋、夜晚 UFO
import { t as tr } from './terminal-text.js?v=20261223111858';
import * as THREE from 'three';
import { toWorld } from './geo.js?v=20261223111858';
import { runways, RUNWAY_Y } from './world.js?v=20261223111858';
import { GEAR_H } from './aircraft.js?v=20261223111858';

const lam = (c, extra = {}) => new THREE.MeshLambertMaterial({ color: c, ...extra });

function taipei101() {
  const g = new THREE.Group();
  const glass = lam(0x4f8a82), trim = lam(0xcfd8d4);
  const base = new THREE.Mesh(new THREE.BoxGeometry(70, 60, 70), glass); base.position.y = 30; g.add(base);
  const podium = new THREE.Mesh(new THREE.BoxGeometry(120, 20, 90), lam(0x9fb3ad)); podium.position.y = 10; g.add(podium);
  // 八節上寬下窄的「竹節」
  for (let i = 0; i < 8; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(33, 25, 36, 4, 1), glass);
    seg.rotation.y = Math.PI / 4; seg.position.y = 78 + i * 36; g.add(seg);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(34, 34, 2, 4, 1), trim);
    ring.rotation.y = Math.PI / 4; ring.position.y = 96 + i * 36; g.add(ring);
  }
  const top = new THREE.Mesh(new THREE.CylinderGeometry(14, 22, 40, 4), glass); top.rotation.y = Math.PI / 4; top.position.y = 388; g.add(top);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 3, 100, 6), trim); spire.position.y = 458; g.add(spire);
  return g;
}

function skytree() {
  const g = new THREE.Group();
  const white = lam(0xe8eef3, {emissive:0x4e6993}), deck = lam(0x8fb6d6, {emissive:0xe5aff2});
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(9, 34, 450, 3), white); shaft.position.y = 225; g.add(shaft);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(7, 22, 450, 12), lam(0xc9d6e0)); inner.position.y = 225; g.add(inner);
  for (const [y, r, h] of [[350, 22, 26], [450, 15, 14]]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24), deck); d.position.y = y; g.add(d); }
  const glow = new THREE.MeshBasicMaterial({ color:0xfcb8dc });
  for(let i=0;i<22;i++) {
    const led = new THREE.Mesh(new THREE.TorusGeometry(32-i,1.65,4,16),glow);
    led.position.y=20+i*20; led.rotation.x=Math.PI/2; g.add(led);
  }
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(2, 6, 180, 8), white); spire.position.y = 545; g.add(spire);
  return g;
}

function capsuleTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ff453a'; g.fillRect(0, 0, 512, 128);
  g.fillStyle = '#f5f5f7'; g.fillRect(0, 128, 512, 128);
  g.fillStyle = '#ffffff'; g.font = 'bold 72px -apple-system, "PingFang TC", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('資安航空扭蛋', 256, 66);
  g.fillStyle = '#ff453a'; g.font = 'bold 44px -apple-system, sans-serif'; g.fillText('gacha-sho.sectools.tw', 256, 190);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function ufo() {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 12), lam(0xb8c2cc, { emissive: 0x111822 })); hull.scale.set(1, 0.22, 1); g.add(hull);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(11, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9ff7ff, transparent: true, opacity: 0.8 })); dome.position.y = 4; g.add(dome);
  const lights = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const l = new THREE.Mesh(new THREE.SphereGeometry(1.8, 8, 6), new THREE.MeshBasicMaterial({ color: 0x7dffb0 }));
    l.position.set(Math.cos(a) * 26, -1.5, Math.sin(a) * 26); g.add(l); lights.push(l);
  }
  const beam = new THREE.Mesh(new THREE.ConeGeometry(28, 260, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x9fffd0, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = -130; g.add(beam);
  g.userData.lights = lights;
  return g;
}

export class EasterEggs {
  constructor(scene, sim, onFound) {
    this.scene = scene; this.sim = sim; this.onFound = onFound;
    this.t = 0;
    // 地標
    this.landmarks = [
      { id: 'tp101', name: '台北 101', lon: 121.5645, lat: 25.0340, mesh: taipei101(), h: 508 },
      { id: 'skytree', name: '東京晴空塔', lon: 139.8107, lat: 35.7101, mesh: skytree(), h: 634 },
    ];
    for (const L of this.landmarks) {
      const w = toWorld(L.lon, L.lat); L.x = w.x; L.z = w.z;
      L.mesh.position.set(w.x, 2, w.z); scene.add(L.mesh);
    }
    // 巨型扭蛋：爬升途中航線左側一顆、各目的地進場路上各一顆
    const tex = capsuleTex();
    const capMat = new THREE.MeshLambertMaterial({ map: tex, emissive: 0x330a08 });
    this.capsules = [];
    const tpe = runways.find((r) => r.airport === 'TPE' && r.id.startsWith('05R'));
    const F = new THREE.Vector3(tpe.dirX, 0, tpe.dirZ), Lf = new THREE.Vector3(tpe.dirZ, 0, -tpe.dirX);
    this.addCapsule('climb', new THREE.Vector3(tpe.cx, 0, tpe.cz).addScaledVector(F, 13000).addScaledVector(Lf, 1500).setY(750), capMat);
    for (const r of runways.filter((x) => x.ils)) {
      const d = 6 * 1852, thrX = r.cx - r.dirX * r.halfLen, thrZ = r.cz - r.dirZ * r.halfLen;
      const p = new THREE.Vector3(thrX - r.dirX * d, 0, thrZ - r.dirZ * d).addScaledVector(new THREE.Vector3(-r.dirZ, 0, r.dirX), 240);
      p.y = RUNWAY_Y + 15 + d * Math.tan(3 * Math.PI / 180) + GEAR_H + 30;
      this.addCapsule('app-' + r.airport, p, capMat);
    }
    // 彩帶粒子
    const N = 400;
    this.confGeo = new THREE.BufferGeometry();
    this.confGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const col = new Float32Array(N * 3), pal = [[1, 0.27, 0.23], [1, 0.84, 0.04], [0.04, 0.52, 1], [0.19, 0.82, 0.35], [0.75, 0.35, 0.95]];
    for (let i = 0; i < N; i++) col.set(pal[i % pal.length], i * 3);
    this.confGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.conf = new THREE.Points(this.confGeo, new THREE.PointsMaterial({ size: 3.2, vertexColors: true, transparent: true, depthWrite: false }));
    this.conf.visible = false; this.conf.frustumCulled = false; scene.add(this.conf);
    this.confV = Array.from({ length: N }, () => new THREE.Vector3());
    this.confT = 0;
    // UFO
    this.ufo = ufo(); this.ufo.visible = false; scene.add(this.ufo);
    this.ufoState = 'off';
  }

  addCapsule(id, pos, mat) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(45, 32, 20), mat);
    m.position.copy(pos);
    this.scene.add(m);
    this.capsules.push({ id, mesh: m, base: pos.clone(), popped: false });
  }

  burst(at) {
    const pos = this.confGeo.attributes.position.array;
    this.confV.forEach((v, i) => {
      v.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(30 + Math.random() * 60);
      pos.set([at.x, at.y, at.z], i * 3);
    });
    this.confGeo.attributes.position.needsUpdate = true;
    this.conf.visible = true; this.confT = 4;
  }

  resetFlight() {
    for (const c of this.capsules) { c.popped = false; c.mesh.visible = true; c.mesh.scale.setScalar(1); }
    this.ufoState = 'off'; this.ufo.visible = false;
  }

  update(dt, ac, env, stage) {
    this.t += dt;
    const p = ac.pos;
    // 地標：低空飛近
    for (const L of this.landmarks) {
      if (!L.found && Math.hypot(p.x - L.x, p.z - L.z) < 1800 && p.y < L.h + 900) { L.found = true; this.onFound(L.id, tr(`發現地標：${L.name}！`, `Landmark found: ${L.id === 'tp101' ? 'Taipei 101' : 'Tokyo Skytree'}!`)); }
    }
    // 扭蛋：上下漂浮、旋轉，撞到就爆開
    for (const c of this.capsules) {
      if (c.popped) { c.mesh.scale.multiplyScalar(Math.max(0, 1 - dt * 6)); if (c.mesh.scale.x < 0.02) c.mesh.visible = false; continue; }
      c.mesh.position.y = c.base.y + Math.sin(this.t * 0.8) * 6;
      c.mesh.rotation.y += dt * 0.5;
      if (c.mesh.position.distanceTo(p) < 120) {
        c.popped = true;
        this.burst(c.mesh.position);
        this.onFound('capsule', tr('撞破巨型扭蛋！+500 金幣・去 gacha-sho.sectools.tw 轉真的扭蛋', 'You popped the giant capsule! +500 coins. Try the real one at gacha-sho.sectools.tw'), { coins: 500 });
      }
    }
    // 彩帶
    if (this.confT > 0) {
      this.confT -= dt;
      const pos = this.confGeo.attributes.position.array;
      this.confV.forEach((v, i) => { v.y -= 9.8 * dt * 0.6; v.multiplyScalar(1 - dt * 0.4); pos[i * 3] += v.x * dt; pos[i * 3 + 1] += v.y * dt; pos[i * 3 + 2] += v.z * dt; });
      this.confGeo.attributes.position.needsUpdate = true;
      this.conf.material.opacity = Math.min(1, this.confT);
      if (this.confT <= 0) this.conf.visible = false;
    }
    // UFO：夜晚爬升時，約四成機率在前方右側出現；靠近就飛走
    if (env.mode === 'night' && stage === 'climb' && this.ufoState === 'off' && p.y > 600) {
      this.ufoState = Math.random() < 0.4 ? 'hover' : 'never';
      if (this.ufoState === 'hover') {
        const fwd = ac.vel.clone().setY(0).normalize(), right = new THREE.Vector3(-fwd.z, 0, fwd.x);
        this.ufo.position.copy(p).addScaledVector(fwd, 3500).addScaledVector(right, 700).setY(p.y + 250);
        this.ufo.visible = true;
      }
    }
    if (this.ufoState === 'hover' || this.ufoState === 'leave') {
      this.ufo.rotation.y += dt * 2;
      this.ufo.userData.lights.forEach((l, i) => { l.visible = Math.floor(this.t * 6 + i) % 2 === 0; });
      if (this.ufoState === 'hover') {
        this.ufo.position.y += Math.sin(this.t * 2) * 0.3;
        if (this.ufo.position.distanceTo(p) < 1400) { this.ufoState = 'leave'; this.leaveT = 0; this.onFound('ufo', tr('第三類接觸！UFO 一溜煙飛走了', 'Close encounter! The UFO shot away')); }
      } else {
        this.leaveT += dt;
        this.ufo.position.y += (40 + this.leaveT * 900) * dt;
        if (this.leaveT > 4) { this.ufo.visible = false; this.ufoState = 'gone'; }
      }
    }
  }
}
