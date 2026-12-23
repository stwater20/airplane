// 冬季限定「聖誕夜航」：前方的雪橇、禮物與跑道旁的聖誕樹。全部以程式建模，沒有外部素材。
import * as THREE from 'three';
import { halo } from './snow.js?v=20261223111858';
import { runways } from './world.js?v=20261223111858';
import { t as tr } from './terminal-text.js?v=20261223111858';

const PINE = 0x1f4d3b, SNOW = 0xeef3f6, RED = 0x96282c, CREAM = 0xf4e4c4, GOLD = 0xd0a858, WOOD = 0x56392a,
  FUR = 0x8b6344, ANTLER = 0xd2b78f, SKIN = 0xe9ba98, SACK = 0x7a5a3a;
const SIZE = 4.8;
const GAP = [620, 430, 270, 105];   // 連續穿過 0–3 環時，雪橇領先的距離（公尺）

// 把上色的零件合成一個幾何體，每個模型只需一次繪製。
// 零件：[幾何體, 顏色, x, y, z, 旋轉 x, y, z, 縮放 x, y, z]
function model(parts) {
  const position = [], normal = [], color = [], c = new THREE.Color();
  for (const [shape, tint, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx] of parts) {
    const g = shape.index ? shape.toNonIndexed() : shape.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
    c.set(tint);
    for (const v of g.attributes.position.array) position.push(v);
    for (const v of g.attributes.normal.array) normal.push(v);
    for (let i = 0; i < g.attributes.position.count; i++) color.push(c.r, c.g, c.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return geometry;
}

// 夜裡保留一點自身亮度，遠處仍看得出輪廓。
function paint(glow = .3) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(2)};`);
  };
  material.customProgramCacheKey = () => 'winter' + glow;
  return material;
}

const ball = new THREE.SphereGeometry(1, 14, 10), box = new THREE.BoxGeometry(1, 1, 1), rod = new THREE.CylinderGeometry(1, 1, 1, 7);

function reindeer(leader) {
  const parts = [
    [ball, FUR, 0, 1.2, 0, 0, 0, 0, .4, .43, .92], [ball, CREAM, 0, 1.3, .84, 0, 0, 0, .13, .17, .13],
    [new THREE.CylinderGeometry(.15, .24, .85, 8), FUR, 0, 1.62, -.78, -.55],
    [ball, FUR, 0, 2.02, -1.1, .25, 0, 0, .2, .2, .34], [ball, leader ? 0xd8372f : 0x35261d, 0, 1.96, -1.43, 0, 0, 0, leader ? .1 : .065],
    [new THREE.TorusGeometry(.25, .055, 6, 14), RED, 0, 1.45, -.68, 1.05],
  ];
  for (const s of [-1, 1]) parts.push(
    [ball, FUR, s * .22, 2.12, -.92, 0, 0, s * -.5, .13, .06, .06],
    [rod, ANTLER, s * .2, 2.44, -.92, .3, 0, s * -.42, .03, .62, .03], [rod, ANTLER, s * .4, 2.68, -1.02, -.6, 0, s * -.5, .025, .4, .025],
    [rod, ANTLER, s * .34, 2.8, -.76, .7, 0, s * -.2, .025, .36, .025]);
  return model(parts);
}

function sleigh() {
  const side = new THREE.Shape();
  side.moveTo(-1.45, .52);
  side.quadraticCurveTo(-2.05, .8, -1.8, 1.55);
  side.lineTo(-1.55, 1.45);
  side.quadraticCurveTo(-1.4, 1.02, -.6, 1);
  side.lineTo(.45, 1.05);
  side.quadraticCurveTo(.95, 1.2, 1.1, 2.05);
  side.quadraticCurveTo(1.62, 2, 1.5, 1.2);
  side.quadraticCurveTo(1.4, .55, .9, .5);
  side.closePath();
  const body = new THREE.ExtrudeGeometry(side, { depth: 1.3, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 1, curveSegments: 8 });
  body.translate(0, 0, -.65); body.rotateY(-Math.PI / 2);
  const parts = [
    [body, RED], [ball, SACK, 0, 1.62, .55, 0, 0, 0, .6, .66, .52],
    [box, CREAM, -.3, 2.24, .55, .2, .5, .1, .34], [box, PINE, .24, 2.3, .42, 0, .9, .2, .4], [box, GOLD, .1, 2.2, .82, .3, .2, 0, .3],
    // 駕駛：紅衣、白鬚與毛帽
    [ball, RED, 0, 1.6, -.35, 0, 0, 0, .44, .56, .4], [ball, SKIN, 0, 2.24, -.4, 0, 0, 0, .22],
    [ball, SNOW, 0, 2.1, -.55, 0, 0, 0, .23, .28, .15], [new THREE.ConeGeometry(.24, .6, 12), RED, 0, 2.62, -.32, .35],
    [new THREE.TorusGeometry(.21, .065, 6, 14), SNOW, 0, 2.38, -.4, Math.PI / 2], [ball, SNOW, 0, 2.86, -.18, 0, 0, 0, .09],
    [rod, RED, -.42, 1.72, -.6, 1.1, 0, .2, .11, .6, .11],
    [new THREE.CylinderGeometry(.012, .012, 4.6, 4), CREAM, -.45, 1.75, -3.1, Math.PI / 2 - .02], [new THREE.CylinderGeometry(.012, .012, 4.6, 4), CREAM, .45, 1.75, -3.1, Math.PI / 2 - .02],
  ];
  for (const s of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([[-2.35, .85], [-2.4, .45], [-1.95, .14], [-1, .08], [.4, .08], [1.75, .08]].map(([z, y]) => new THREE.Vector3(s * .58, y, z)));
    parts.push([new THREE.TubeGeometry(curve, 22, .055, 6), GOLD], [rod, GOLD, s * .58, .3, -.8, 0, 0, 0, .04, .46, .04], [rod, GOLD, s * .58, .3, .8, 0, 0, 0, .04, .46, .04],
      [box, GOLD, s * .71, 1.02, -.15, 0, 0, 0, .03, .07, 1.7]);
  }
  return model(parts);
}

const ribbonBox = (tint, ribbon) => model([
  [box, tint, 0, 0, 0, 0, 0, 0, 11, 9.5, 11], [box, ribbon, 0, 0, 0, 0, 0, 0, 2.1, 9.9, 11.4], [box, ribbon, 0, 0, 0, 0, 0, 0, 11.4, 9.9, 2.1],
  [new THREE.TorusGeometry(1.9, .6, 6, 12), ribbon, 1.8, 6.1, 0, 0, 0, -.5], [new THREE.TorusGeometry(1.9, .6, 6, 12), ribbon, -1.8, 6.1, 0, 0, 0, .5],
]);

// 高度為 1 的雪松，layers 層；枝葉上緣留一圈積雪。
function pine(layers) {
  const parts = [[new THREE.CylinderGeometry(.035, .05, .2, 7), WOOD, 0, .1, 0]];
  for (let i = 0; i < layers; i++) {
    const f = i / layers, r = .3 * (1 - f * .82), h = 1.05 / layers + .1, y = .16 + f * .72;
    parts.push([new THREE.ConeGeometry(r, h, 11), PINE, 0, y + h / 2, 0, 0, i * .4],
      [new THREE.ConeGeometry(r * .66, h * .68, 11), SNOW, 0, y + h * .69, 0, 0, i * .4]);
  }
  return model(parts);
}

function starShape() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? .42 : 1;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: .22, bevelEnabled: false });
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(255,240,210,.55)'); r.addColorStop(1, 'rgba(255,230,190,0)');
  g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

export class Winter {
  constructor(scene, sim) {
    this.scene = scene; this.sim = sim;
    this.active = false; this.state = 'off'; this.t = 0;
  }

  // 第一次選這班飛機時才建模，其他航班不多花記憶體。
  build() {
    const { scene } = this;
    const lit = paint();
    this.gifts = [[RED, CREAM], [PINE, GOLD], [CREAM, RED]].map(([a, b]) => ribbonBox(a, b));
    this.giftMat = paint(.26);

    this.team = new THREE.Group();
    this.team.add(new THREE.Mesh(sleigh(), lit));
    const herd = [reindeer(false), reindeer(true)];
    const legs = model([[rod, FUR, -.2, -.48, 0, 0, 0, 0, .075, .96, .075], [rod, FUR, .2, -.48, 0, 0, 0, 0, .075, .96, .075],
      [rod, 0x35261d, -.2, -.96, 0, 0, 0, 0, .09, .1, .09], [rod, 0x35261d, .2, -.96, 0, 0, 0, 0, .09, .1, .09]]);
    this.legs = [];
    for (let row = 0; row < 3; row++) for (const s of [-1, 1]) {
      const deer = new THREE.Group();
      deer.position.set(s * .8, .1, -4.3 - row * 2.6);
      deer.add(new THREE.Mesh(herd[row === 2 && s === 1 ? 1 : 0], lit));
      for (const z of [-.6, .6]) {
        const pair = new THREE.Mesh(legs, lit);
        pair.position.set(0, 1.02, z);
        deer.add(pair);
        this.legs.push({ pair, phase: row * .9 + (z > 0 ? 2.1 : 0) + (s > 0 ? .5 : 0) });
      }
      this.team.add(deer);
    }
    this.team.scale.setScalar(SIZE);
    this.team.visible = false;
    scene.add(this.team);

    // 雪橇後方的細碎光點
    const N = 110;
    this.sparks = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), age: 9 }));
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    this.sparkGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const glow = glowTexture();
    this.trail = new THREE.Points(this.sparkGeo, new THREE.PointsMaterial({ map: glow, size: 7, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.trail.frustumCulled = false; this.trail.visible = false;
    scene.add(this.trail);

    this.decor = new THREE.Group();
    scene.add(this.decor);
    const start = runways.find((r) => r.airport === 'TPE' && r.id.startsWith('05R'));
    this.dress(start, -start.halfLen * .45 + 560, lit);
    const end = runways.find((r) => r.airport === 'NRT' && r.ils) || runways.find((r) => r.airport === 'NRT');
    this.dress(end, -end.halfLen + 1150, lit);
  }

  // 在跑道兩側種一排雪松並點燈，big 是大聖誕樹沿跑道方向的位置。
  dress(rw, big, material) {
    const dir = new THREE.Vector3(rw.dirX, 0, rw.dirZ), right = new THREE.Vector3(-rw.dirZ, 0, rw.dirX);
    const at = (s, side, y = 0) => new THREE.Vector3(rw.cx, y, rw.cz).addScaledVector(dir, s).addScaledVector(right, side);
    const spots = [], bulbs = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const wobble = (n) => { const v = Math.sin(n * 91.7) * 4751.3; return v - Math.floor(v); };
    const string = (base, h, turns, count, size) => {
      for (let i = 0; i < count; i++) {
        const f = (i + .5) / count, a = f * turns * Math.PI * 2, r = h * .285 * (1 - f * .86);
        bulbs.push([base.x + Math.cos(a) * r, base.y + h * (.2 + f * .72), base.z + Math.sin(a) * r, size]);
      }
    };
    let n = 0;
    for (let s = -rw.halfLen + 50; s < rw.halfLen; s += 62) for (const side of [-1, 1]) {
      n++;
      // 讓出右側的滑行道與大聖誕樹
      if (side > 0 && ([-.36, 0, .36].some((f) => Math.abs(s - f * rw.halfLen * 2) < 42) || Math.abs(s - big) < 60)) continue;
      const base = at(s + wobble(n) * 14, side * (rw.halfWid + 58 + wobble(n + 7) * 12), 1), h = 10 + wobble(n + 3) * 6;
      spots.push([base, h, wobble(n + 5) * 6]);
      string(base, h, 3, 10, .3);
    }
    const trees = new THREE.InstancedMesh(pine(3), material, spots.length);
    spots.forEach(([p, h, a], i) => trees.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(up, a), new THREE.Vector3(h, h, h))));
    const H = 44, base = at(big, rw.halfWid + 92, 1);
    const tree = new THREE.Mesh(pine(6), material);
    tree.position.copy(base); tree.scale.setScalar(H);
    string(base, H, 8, 170, .6);
    const star = new THREE.Mesh(starShape(), new THREE.MeshBasicMaterial({ color: 0xffd98a, toneMapped: false, side: THREE.DoubleSide }));
    star.position.copy(base); star.position.y += H * 1.07; star.scale.setScalar(2.6);
    star.lookAt(star.position.clone().sub(dir));
    this.decor.add(trees, tree, star);
    for (let i = 0; i < 7; i++) {
      const gift = new THREE.Mesh(this.gifts[i % 3], this.giftMat), k = .32 + wobble(i) * .22;
      gift.position.copy(base).addScaledVector(dir, Math.cos(i * .9) * 15).addScaledVector(right, Math.sin(i * .9) * 15);
      gift.position.y = 1 + 4.75 * k; gift.scale.setScalar(k); gift.rotation.y = i;
      this.decor.add(gift);
    }
    const lights = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ toneMapped: false }), bulbs.length);
    const warm = new THREE.Color(0xffdf9e), red = new THREE.Color(0xe8564a);
    bulbs.forEach(([x, y, z, size], i) => { lights.setMatrixAt(i, m.makeScale(size, size, size).setPosition(x, y, z)); lights.setColorAt(i, i % 5 ? warm : red); });
    const shine = halo(bulbs.map(([x, y, z, size], i) => [x, y, z, i % 5 ? 0xffd68a : 0xe8564a, size * 9]));
    shine.visible = true; shine.material.opacity = .8;
    this.decor.add(lights, shine);
    for (const mesh of [trees, lights]) mesh.frustumCulled = false;
  }

  start(active) {
    this.active = active;
    if (active && !this.team) this.build();
    if (!this.team) return;
    this.decor.visible = active;
    this.hide(active ? 'wait' : 'off');
  }

  hide(state) {
    this.state = state;
    this.team.visible = this.trail.visible = false;
    for (const s of this.sparks) s.age = 9;
  }

  gift(k) {
    const mesh = new THREE.Mesh(this.gifts[k % 3], this.giftMat);
    mesh.userData.spin = 1.3;
    return mesh;
  }

  update(dt, ac, game) {
    if (!this.active || !dt) return;
    this.t += dt;
    const climbing = game.stage === 'climb';
    if (!climbing) { if (this.state !== 'wait' && this.state !== 'done') this.hide('done'); if (game.stage === 'takeoff') this.state = 'wait'; return; }
    if (this.state === 'done') return;
    let turn = 0;
    const flat = new THREE.Vector3(ac.vel.x, 0, ac.vel.z).normalize(), right = new THREE.Vector3(-flat.z, 0, flat.x);
    const spot = (d, side, high) => ac.pos.clone().addScaledVector(flat, d).addScaledVector(right, side).add(new THREE.Vector3(0, high, 0));
    if (this.state === 'wait') {
      if (game.spawned < 2) return;
      this.state = 'lead'; this.gap = 1100; this.timer = 0;
      this.team.position.copy(spot(1100, 130, 120));
      this.team.visible = this.trail.visible = true;
      game.explain(tr('前方有雪橇！連續穿過 3 環，就能追上他。', 'There is a sleigh ahead! Fly through 3 rings in a row to catch it.'), true);
      this.sim.audio?.bells();
    }
    const near = GAP[Math.min(3, game.combo)];
    let goal;
    if (this.state === 'lead') {
      this.gap += (near - this.gap) * Math.min(1, dt * .75);
      goal = spot(this.gap, 15 + this.gap * .1, 7 + this.gap * .075);
      if (game.combo >= 3 && this.gap < 135) {
        this.state = 'beside'; this.timer = 0;
        game.complete('sleigh');
        this.sim.audio?.jingle();
        this.onCaught?.();
      }
    } else {
      this.timer += dt;
      if (this.state === 'beside') {
        // 在機鼻前方左右滑行打招呼，轉彎時看得到雪橇與馴鹿的側面
        const wide = (this.sim.camera.aspect < 1 ? 19 : 38) * Math.min(1, this.timer), a = this.timer * .95;
        goal = spot(84, wide * Math.cos(a), 13 + 3 * Math.sin(a * 2));
        turn = Math.sin(a) * .62;
        if (this.timer > 9.9) { this.state = 'leave'; this.timer = 0; }
      }
      else {
        goal = spot(84 + this.timer ** 2 * 95, (this.sim.camera.aspect < 1 ? -19 : -38) - this.timer * 20, 13 + this.timer ** 2 * 52);
        if (this.timer > 5) { this.hide('done'); return; }
      }
    }
    // 雪橇有自己的慣性：先跟著飛機的速度前進，再慢慢靠向目標位置。
    const { team } = this;
    team.position.addScaledVector(ac.vel, dt).lerp(goal, 1 - Math.exp(-dt * (this.state === 'beside' ? 3.2 : 1.9)));
    team.position.y += Math.sin(this.t * 2.1) * 2.2 * dt;
    const climb = Math.atan2(ac.vel.y, Math.hypot(ac.vel.x, ac.vel.z)) + (this.state === 'leave' ? .3 : 0);
    this.turn = (this.turn || 0) + (turn - (this.turn || 0)) * Math.min(1, dt * 3);
    team.rotation.set(climb, Math.atan2(-flat.x, -flat.z) + this.turn, Math.sin(this.t * 1.3) * .05 + this.turn * .35, 'YXZ');
    for (const { pair, phase } of this.legs) pair.rotation.x = Math.sin(this.t * 9 + phase) * .75;

    this.puff = (this.puff || 0) + dt;
    const back = new THREE.Vector3(0, .5, 2).multiplyScalar(SIZE).applyQuaternion(team.quaternion).add(team.position);
    const pos = this.sparkGeo.attributes.position.array, col = this.sparkGeo.attributes.color.array;
    this.sparks.forEach((s, i) => {
      s.age += dt;
      if (s.age > 1.7 && this.puff > .015) {
        this.puff = 0; s.age = 0; s.p.copy(back);
        // 光點留在空中，相對雪橇往後飄
        s.v.copy(ac.vel).multiplyScalar(.72).add(new THREE.Vector3((Math.random() - .5) * 9, (Math.random() - .7) * 7, (Math.random() - .5) * 9));
      }
      s.p.addScaledVector(s.v, dt);
      const k = s.age > 1.7 ? 0 : (1 - s.age / 1.7) ** 1.5;
      pos.set([s.p.x, s.p.y, s.p.z], i * 3); col.set([k, k * .82, k * .5], i * 3);
    });
    this.sparkGeo.attributes.position.needsUpdate = this.sparkGeo.attributes.color.needsUpdate = true;
  }
}
