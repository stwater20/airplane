// 速度感特效：氣流線（劃過鏡頭的空氣）＋高空凝結尾
import * as THREE from 'three';

const N = 140;
const ENGINES = [-1,1].map(side=>new THREE.Vector3(side*6,-1.9,.45));
const REAR = [-1,1].map(side=>new THREE.Vector3(side*3.1,1,15.1));
const TRAIL_PTS = 140;

export class SpeedFX {
  constructor(scene) {
    // 氣流線：固定在世界座標，飛機前進時從鏡頭旁呼嘯而過
    this.pts = Array.from({ length: N }, () => new THREE.Vector3(Infinity, 0, 0));
    // 每條氣流線是一個面向鏡頭的細長四邊形（比 1px 線條明顯）
    this.streakGeo = new THREE.BufferGeometry();
    this.streakGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 12), 3));
    const col = new Float32Array(N * 16);
    for (let i = 0; i < N; i++) col.set([1, 1, 1, 0.85, 1, 1, 1, 0.85, 1, 1, 1, 0, 1, 1, 1, 0], i * 16);   // 頭亮尾淡
    this.streakGeo.setAttribute('color', new THREE.BufferAttribute(col, 4));
    const sidx = [];
    for (let i = 0; i < N; i++) { const a = i * 4; sidx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.streakGeo.setIndex(sidx);
    this.streakMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, fog: false, side: THREE.DoubleSide });
    this.streaks = new THREE.Mesh(this.streakGeo, this.streakMat);
    this.streaks.frustumCulled = false;
    scene.add(this.streaks);

    // 凝結尾：兩條面向鏡頭的帶狀網格
    this.trails = ENGINES.map(() => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_PTS * 6), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TRAIL_PTS * 8), 4));
      const idx = [];
      for (let i = 0; i < TRAIL_PTS - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      geo.setIndex(idx);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      mesh.frustumCulled = false;
      scene.add(mesh);
      return { mesh, geo, hist: [], acc: 0 };
    });
  }

  // 翼尖渦流：兩條從翼尖拉出的細白尾跡，轉彎、拉升或下雨時更濃
  initTips(scene) {
    const N = 48;
    this.tips = [-1, 1].map((side) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 8), 4));
      const idx = [];
      for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      geo.setIndex(idx);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true }));
      mesh.frustumCulled = false;
      scene.add(mesh);
      return { side, mesh, geo, hist: [], acc: 0, N };
    });
  }

  updateTips(ac, camera, simDt, timeScale, wet) {
    if (!this.tips) return;
    const speed = ac.vel.length();
    this.hue = ((this.hue || 0) + simDt * 0.25) % 1;
    const on = (speed > 55 || (this.rainbow && speed > 20)) && timeScale <= 4 && !ac.onGround;
    const s = ac.mesh.scale.x;
    const strength = Math.min(1, 0.22 + Math.max(0, ac.gLoad - 1) * 1.4 + (wet ? 0.3 : 0));
    const camDir = new THREE.Vector3();
    for (const t of this.tips) {
      const source = ac.mesh.userData.tip;
      const tip = source ? source.clone() : new THREE.Vector3(15,2.3,16);
      tip.x *= t.side;
      tip.multiplyScalar(s).applyQuaternion(ac.quat).add(ac.mesh.position);
      t.acc += simDt;
      if (on && t.acc > 0.04) { t.acc = 0; t.hist.unshift(tip.clone()); if (t.hist.length > t.N) t.hist.pop(); }
      if (!on && t.hist.length && t.acc > 0.04) { t.acc = 0; t.hist.pop(); }
      const n = t.hist.length;
      t.mesh.visible = n > 2;
      if (!t.mesh.visible) continue;
      const pos = t.geo.attributes.position.array, col = t.geo.attributes.color.array;
      for (let i = 0; i < t.N; i++) {
        const p = i === 0 ? tip : t.hist[Math.min(i, n - 1)];
        const q = t.hist[Math.min(i + 1, n - 1)] || p;
        const seg = q.clone().sub(p);
        if (seg.lengthSq() < 1e-6) seg.set(0, 0, 1);
        camDir.copy(p).sub(camera.position).normalize();
        const side = seg.cross(camDir).normalize();
        const f = i / t.N, w = (0.12 + f * 0.9) * s;
        const a = i >= n ? 0 : Math.min(1, i / 3) * (1 - f) * strength * 0.85;
        pos.set([p.x + side.x * w, p.y + side.y * w, p.z + side.z * w, p.x - side.x * w, p.y - side.y * w, p.z - side.z * w], i * 6);
        if (this.rainbow) {
          // 彩虹煙霧：沿尾跡變換色相，比一般尾跡更濃更寬
          const c = new THREE.Color().setHSL((f * 1.5 + this.hue) % 1, 0.9, 0.6);
          const ra = i >= n ? 0 : Math.min(1, i / 3) * (1 - f) * 0.9;
          col.set([c.r, c.g, c.b, ra, c.r, c.g, c.b, ra], i * 8);
          pos.set([p.x + side.x * w * 3, p.y + side.y * w * 3, p.z + side.z * w * 3, p.x - side.x * w * 3, p.y - side.y * w * 3, p.z - side.z * w * 3], i * 6);
        } else col.set([1, 1, 1, a, 1, 1, 1, a], i * 8);
      }
      t.geo.attributes.position.needsUpdate = true; t.geo.attributes.color.needsUpdate = true;
    }
  }

  // 雨絲：固定在空氣中往下落，飛機前進時迎面打來
  initRain(scene) {
    const N = 900;
    this.rainPts = Array.from({ length: N }, () => new THREE.Vector3((Math.random() - 0.5) * 80, (Math.random() - 0.5) * 50, (Math.random() - 0.5) * 80));
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
    this.rain = new THREE.LineSegments(this.rainGeo, new THREE.LineBasicMaterial({ color: 0xc8d6e6, transparent: true, opacity: 0.45, depthWrite: false, fog: false }));
    this.rain.frustumCulled = false; this.rain.visible = false;
    scene.add(this.rain);
  }

  updateRain(ac, camera, dtReal, timeScale, on) {
    if (!this.rain) return;
    this.rain.visible = on && timeScale <= 4;
    if (!this.rain.visible) return;
    const rel = new THREE.Vector3(0, -9, 0).sub(ac.vel);              // 雨滴相對鏡頭的速度
    const pos = this.rainGeo.attributes.position.array, cam = camera.position;
    const len = Math.min(6, 0.6 + rel.length() * 0.025);
    const d = rel.clone().normalize();
    this.rainPts.forEach((p, i) => {
      p.addScaledVector(rel, dtReal * timeScale * 0.2);
      for (const ax of ['x', 'y', 'z']) { const half = ax === 'y' ? 25 : 40; if (p[ax] < -half) p[ax] += half * 2; else if (p[ax] > half) p[ax] -= half * 2; }
      const x = cam.x + p.x, y = cam.y + p.y, z = cam.z + p.z;
      pos.set([x, y, z, x - d.x * len, y - d.y * len, z - d.z * len], i * 6);
    });
    this.rainGeo.attributes.position.needsUpdate = true;
  }

  // 雪花：面向鏡頭的柔邊方片。停在地面時緩緩飄落，飛行時順著氣流拉長。
  initSnow(scene) {
    const N = 620, c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.45, 'rgba(255,255,255,.75)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 32, 32);
    this.flakes = Array.from({ length: N }, () => ({ p: new THREE.Vector3((Math.random() - .5) * 90, (Math.random() - .5) * 56, (Math.random() - .5) * 90), size: .05 + Math.random() * .085, sway: Math.random() * 6.3 }));
    this.snowGeo = new THREE.BufferGeometry();
    this.snowGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 12), 3));
    const uv = [], index = [];
    for (let i = 0; i < N; i++) { uv.push(0, 0, 1, 0, 0, 1, 1, 1); const a = i * 4; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.snowGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.snowGeo.setIndex(index);
    this.snow = new THREE.Mesh(this.snowGeo, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    this.snow.frustumCulled = false; this.snow.visible = false;
    scene.add(this.snow);
  }

  // level：雪勢 0–1。爬到雲層以上（約 3,200 公尺）就停。
  updateSnow(ac, camera, dt, timeScale, level, night) {
    if (!this.snow) return;
    const amount = level * Math.min(1, Math.max(0, (3200 - camera.position.y) / 900));
    this.snow.visible = amount > .02 && timeScale <= 4;
    if (!this.snow.visible) return;
    this.snow.material.opacity = amount * (night ? .72 : .92);
    const cam = camera.position, pos = this.snowGeo.attributes.position.array;
    const flow = new THREE.Vector3(.7, -1.7, .4).sub(ac.vel), speed = flow.length(), dir = flow.clone().divideScalar(speed);
    const move = dt * timeScale * (speed > 25 ? .2 : 1), stretch = Math.min(2.6, Math.max(0, speed - 12) * .016);
    const t = this.snowT = (this.snowT || 0) + dt;
    const side = new THREE.Vector3(), along = new THREE.Vector3(), view = new THREE.Vector3();
    this.flakes.forEach(({ p, size, sway }, i) => {
      p.addScaledVector(flow, move);
      if (speed < 25) { p.x += Math.sin(t * 1.4 + sway) * dt * .6; p.z += Math.cos(t * 1.1 + sway) * dt * .5; }
      for (const ax of ['x', 'y', 'z']) { const half = ax === 'y' ? 28 : 45; if (p[ax] < -half) p[ax] += half * 2; else if (p[ax] > half) p[ax] -= half * 2; }
      const far = p.length(), near = Math.min(1, Math.max(0, (far - 5) / 6));   // 太靠近鏡頭的雪花縮小，避免變成大片白斑
      view.copy(p).divideScalar(far || 1);
      side.crossVectors(dir, view).normalize().multiplyScalar(size * near);
      if (stretch) along.copy(dir); else along.crossVectors(view, side).normalize();
      along.multiplyScalar((size + stretch / 2) * near);
      const x = cam.x + p.x, y = cam.y + p.y, z = cam.z + p.z;
      pos.set([x - side.x - along.x, y - side.y - along.y, z - side.z - along.z, x + side.x - along.x, y + side.y - along.y, z + side.z - along.z,
        x - side.x + along.x, y - side.y + along.y, z - side.z + along.z, x + side.x + along.x, y + side.y + along.y, z + side.z + along.z], i * 12);
    });
    this.snowGeo.attributes.position.needsUpdate = true;
  }

  reset() { for (const t of [...this.trails, ...this.tips]) t.hist.length = 0; for (const p of this.pts) p.x = Infinity; }

  update(ac, camera, dtReal, simDt, timeScale) {
    const speed = ac.vel.length();
    const dir = speed > 1 ? ac.vel.clone().divideScalar(speed) : new THREE.Vector3(0, 0, -1);
    const cam = camera.position;

    // ── 氣流線 ──
    const show = speed > 35 && timeScale <= 4;
    const target = show ? Math.min(0.13, (speed - 35) / 600) * (this.dim ?? 1) : 0;   // 平時很淡，加速環時才明顯
    this.streakMat.opacity += (target - this.streakMat.opacity) * Math.min(1, dtReal * 3);
    this.streaks.visible = this.streakMat.opacity > 0.01;
    if (this.streaks.visible) {
      const pos = this.streakGeo.attributes.position.array;
      const len = Math.min(32, Math.max(6, speed * 0.09 * timeScale));
      const up = Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      const s1 = new THREE.Vector3().crossVectors(dir, up).normalize(), s2 = new THREE.Vector3().crossVectors(dir, s1);
      const rel = new THREE.Vector3();
      this.pts.forEach((p, i) => {
        rel.copy(p).sub(cam);
        const along = rel.dot(dir);
        if (!isFinite(p.x) || along < -20 || rel.length() > 260) {
          // 在鏡頭前方隨機位置重生，避開飛機所在的中央區域
          const a = Math.random() * Math.PI * 2, r = 9 + Math.random() * 45;
          p.copy(cam).addScaledVector(dir, 15 + Math.random() * 140)
            .addScaledVector(s1, Math.cos(a) * r).addScaledVector(s2, Math.sin(a) * r);
          if (ac.onGround) p.y = Math.max(p.y, ac.pos.y - 2);
        }
        const side = new THREE.Vector3().crossVectors(dir, rel.copy(p).sub(cam)).normalize().multiplyScalar(0.09 + rel.length() * 0.0012);
        const tx = p.x - dir.x * len, ty = p.y - dir.y * len, tz = p.z - dir.z * len;
        pos.set([p.x + side.x, p.y + side.y, p.z + side.z, p.x - side.x, p.y - side.y, p.z - side.z,
          tx + side.x, ty + side.y, tz + side.z, tx - side.x, ty - side.y, tz - side.z], i * 12);
      });
      this.streakGeo.attributes.position.needsUpdate = true;
    }

    // ── 凝結尾（約 26,000 ft 以上）──
    const high = ac.type !== 'paper' && ac.pos.y > 8000;
    const engines = ac.type === 'biz' ? REAR : ENGINES;
    const camDir = new THREE.Vector3();
    this.trails.forEach((t, k) => {
      t.acc += simDt;
      if (high && t.acc > 0.12) {
        t.acc = 0;
        t.hist.unshift(engines[k].clone().multiplyScalar(ac.mesh.scale.x).applyQuaternion(ac.quat).add(ac.mesh.position));
        if (t.hist.length > TRAIL_PTS) t.hist.pop();
      }
      if (!high && t.hist.length && t.acc > 0.12) { t.acc = 0; t.hist.pop(); }
      const n = t.hist.length;
      t.mesh.visible = n > 2;
      if (!t.mesh.visible) return;
      const pos = t.geo.attributes.position.array, col = t.geo.attributes.color.array;
      const head = engines[k].clone().multiplyScalar(ac.mesh.scale.x).applyQuaternion(ac.quat).add(ac.mesh.position);
      for (let i = 0; i < TRAIL_PTS; i++) {
        const p = i === 0 ? head : t.hist[Math.min(i, n - 1)];
        const q = t.hist[Math.min(i + 1, n - 1)] || p;
        const seg = q.clone().sub(p);
        if (seg.lengthSq() < 1e-6) seg.copy(dir).negate();
        camDir.copy(p).sub(cam).normalize();
        const side = seg.cross(camDir).normalize();
        const f = i / TRAIL_PTS;
        const w = 0.6 + f * 9;                                  // 越後面越寬（擴散）
        const alpha = i >= n ? 0 : Math.min(1, i / 4) * (1 - f) * 0.75;
        pos.set([p.x + side.x * w, p.y + side.y * w, p.z + side.z * w, p.x - side.x * w, p.y - side.y * w, p.z - side.z * w], i * 6);
        col.set([1, 1, 1, alpha, 1, 1, 1, alpha], i * 8);
      }
      t.geo.attributes.position.needsUpdate = true;
      t.geo.attributes.color.needsUpdate = true;
    });
  }
}
