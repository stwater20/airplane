import * as THREE from 'three';

const TURN = Math.PI * 2;

// Local engine coordinates: looking down +Z from the intake. Each cross-section
// runs along the exposed surface, including the return inside each nozzle.
function turned(profile, segments = 48) {
  const geometry = new THREE.LatheGeometry(
    profile.map(([r, z]) => new THREE.Vector2(r, z)), segments
  );
  geometry.rotateX(Math.PI / 2);
  if (profile[0][2] !== undefined) {
    const colors = [];
    const row = profile.flatMap(([, , color]) => new THREE.Color(color).toArray());
    for (let i = 0; i <= segments; i++) colors.push(...row);
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  }
  return geometry;
}

function fanBlades() {
  const positions = [], colors = [], indices = [];
  const blades = 22;
  const shades = [0x718b9a, 0x435c70, 0x192e41, 0x0b1724].map(c => new THREE.Color(c));
  for (let blade = 0; blade < blades; blade++) {
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      const radius = 0.19 + t * 0.796;
      const sweep = blade * TURN / blades + 0.46 * t - 0.66 * t * t;
      for (let j = 0; j <= 3; j++) {
        const u = j / 3;
        const a = sweep + u * (0.37 - 0.08 * t);
        const z = -1.65 + u * (0.16 - 0.06 * t) + 0.04 * t * t;
        const n = positions.length / 3;
        positions.push(Math.cos(a) * radius, Math.sin(a) * radius, z);
        const shade = shades[j].clone().multiplyScalar(0.54 + 0.46 * Math.sin(t * Math.PI));
        colors.push(shade.r, shade.g, shade.b);
        if (i && j) indices.push(n - 5, n - 4, n, n - 5, n, n - 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function spinner() {
  // A painted spiral follows the curvature of the spinner via the lathe UVs.
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0d202b';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#fff0bf';
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  for (const x of [-256, 0]) {
    ctx.beginPath();
    ctx.moveTo(x, 128);
    ctx.lineTo(x + 320, 31);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  const profile = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    return [0.244 * Math.sin(t * Math.PI / 2), -2.07 + t * t * 0.63];
  });
  return new THREE.Mesh(turned(profile, 28), new THREE.MeshPhongMaterial({
    map: texture, shininess: 42
  }));
}

function pylon(biz) {
  // X on this profile is distance aft, Y points toward the wing or fuselage.
  const profile = new THREE.Shape();
  profile.moveTo(-1.35, 1.1);
  profile.quadraticCurveTo(-1.14, 1.31, -0.48, 1.35);
  if (biz) {
    profile.lineTo(-0.82, 3.6);
    profile.lineTo(1.7, 3.6);
    profile.lineTo(1.32, 1.03);
  } else {
    profile.lineTo(1.55, 1.4);
    profile.lineTo(3.76, 1.34);
    profile.lineTo(3.12, 1.05);
    profile.lineTo(1.48, 0.84);
  }
  profile.lineTo(-1.35, 1.1);
  const geometry = new THREE.ExtrudeGeometry(profile, {
    depth: 0.21, bevelThickness: 0.052, bevelSize: 0.052, bevelSegments: 3
  });
  geometry.translate(0, 0, -0.105);
  geometry.rotateY(-Math.PI / 2);
  return new THREE.Mesh(geometry, new THREE.MeshPhongMaterial({
    color: 0xc2cfd1, specular: 0x667781, shininess: 38
  }));
}

function badge(logo) {
  const geometry = new THREE.PlaneGeometry(1.35, 1.35, 1, 12);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const angle = pos.getY(i) / 1.22;
    pos.setXYZ(i, 1.227 * Math.cos(angle), 1.227 * Math.sin(angle), -pos.getX(i) - 0.22);
  }
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshPhongMaterial({
    map: logo, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1
  }));
}

export function addEngines(group, type, paint, logo) {
  const biz = type === 'biz';
  const scale = biz ? 0.73 : type === 'wide' ? 1.06 : 1;
  const metal = new THREE.MeshPhongMaterial({
    vertexColors: true, specular: 0x677680, shininess: 68
  });
  const housing = new THREE.Group();
  housing.scale.setScalar(scale);
  housing.add(new THREE.Mesh(turned([
    [1.168, -2.14], [1.19, -1.94], [1.22, -1.07], [1.22, 0.51],
    [1.2, 0.92], [1.12, 1.4], [1.016, 1.77], [1.0, 1.8]
  ]), paint));

  // Dark fan backing, acoustic lining, rolled intake lip.
  housing.add(new THREE.Mesh(turned([
    [0, -1.38, 0x050912], [0.984, -1.38, 0x050912],
    [1.012, -1.44, 0x0b1827], [1.01, -1.93, 0x243b50],
    [1.003, -2.2, 0x486272], [1.009, -2.32, 0x788894],
    [1.03, -2.39, 0xcfdce0], [1.078, -2.414, 0xfff8de],
    [1.131, -2.385, 0xf3f7f4], [1.171, -2.295, 0x9eafb9],
    [1.19, -2.12, 0xb9c8ce], [1.19, -2.085, 0x51606c],
    [1.17, -2.082, 0x273445]
  ]), metal));

  // Copper band and two fine panel joints, joined underneath the paint.
  housing.add(new THREE.Mesh(turned([
    [1.19, -1.89, 0x593f29], [1.203, -1.89, 0xefa34b],
    [1.208, -1.854, 0xffde96], [1.209, -1.729, 0xffba61],
    [1.19, -1.72, 0xb86d35], [1.21, -1.07, 0x1a3540],
    [1.224, -1.07, 0x284047], [1.224, -1.044, 0x91afb1],
    [1.21, -1.044, 0x213641], [1.18, 0.874, 0x213641],
    [1.209, 0.874, 0x213641], [1.209, 0.907, 0x9db8ba],
    [1.18, 0.907, 0x213641]
  ]), metal));

  // Outer bypass duct, inner exhaust nozzle and pointed centre plug.
  housing.add(new THREE.Mesh(turned([
    [0.99, 1.74, 0x253542], [1.017, 1.782, 0xd1dcde],
    [0.946, 2.043, 0x859aa6], [0.928, 2.068, 0xdee0da],
    [0.898, 2.061, 0x273846], [0.886, 1.49, 0x070d15],
    [0.627, 1.49, 0x050910], [0.62, 1.95, 0x303d4a],
    [0.576, 2.18, 0x657584], [0.5, 2.62, 0xabb6bb],
    [0.48, 2.645, 0x4a5562], [0.447, 2.64, 0x232e3a],
    [0.434, 2.249, 0x060c14], [0.313, 2.249, 0x070f16],
    [0.293, 2.54, 0x344556], [0.246, 2.76, 0x6d777d],
    [0.08, 3.17, 0x4c5763], [0, 3.21, 0x333d4b]
  ]), metal));

  const strut = pylon(biz);
  const emblem = badge(logo);
  const rotor = new THREE.Mesh(fanBlades(), new THREE.MeshPhongMaterial({
    vertexColors: true, specular: 0x273947, shininess: 28, side: THREE.DoubleSide
  }));
  rotor.add(spinner());
  const fans = [];
  for (const side of [-1, 1]) {
    const engine = housing.clone();
    if (biz) engine.position.set(side * 3.1, 1, 12.5);
    else engine.position.set(side * 6, -1.9, -3.4);
    const mount = strut.clone();
    if (biz) mount.rotation.z = side * Math.PI / 2;
    const mark = emblem.clone();
    if (side < 0) mark.rotation.y = Math.PI;
    const fan = rotor.clone();
    fan.rotation.z = side * 0.65;
    fans.push(fan);
    engine.add(mount, mark, fan);
    group.add(engine);
  }

  let rate = 2;
  return function updateFans(dt, throttle, parked) {
    rate = THREE.MathUtils.damp(rate, parked ? 0 : 2 + 35 * throttle, 1.6, dt);
    for (const fan of fans) fan.rotation.z = (fan.rotation.z + dt * rate) % TURN;
  };
}
