import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TURN = 2 * Math.PI;
const ENAMEL = 0xdce4e4, STEEL = 0x899aa5, CHROME = 0xe7f2f6, GRAPHITE = 0x354653;

// Bake part colours into the vertices so the whole strut or wheel pair
// can be drawn with one material. Lathe vertices repeat in profile order.
function paint(geometry, ...palette) {
  const colors = palette.map(hex => new THREE.Color(hex));
  const count = geometry.attributes.position.count;
  const attr = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  for (let i = 0; i < count; i++) {
    const c = colors[i % colors.length];
    attr.setXYZ(i, c.r, c.g, c.b);
  }
  geometry.setAttribute('color', attr);
  return geometry;
}

function wheelPair() {
  // Unit radius, from the inboard brake pack over the tread to the hubcap.
  const rubber = 0x1b2128, tread = 0x30363c, groove = 0x090e13;
  const profile = [
    [0, -.32, GRAPHITE], [.35, -.32, GRAPHITE], [.47, -.35, STEEL],
    [.5, -.35, rubber], [.73, -.37, rubber], [.9, -.33, rubber],
    [.98, -.25, rubber], [1, -.19, tread],
    [1, -.146, tread], [.978, -.13, groove], [1, -.114, tread],
    [1, -.016, tread], [.978, 0, groove], [1, .016, tread],
    [1, .114, tread], [.978, .13, groove], [1, .146, tread],
    [1, .19, tread], [.98, .25, rubber], [.9, .33, rubber],
    [.76, .37, 0x272e36], [.62, .374, rubber], [.51, .35, groove],
    [.49, .36, STEEL], [.465, .372, CHROME], [.425, .37, ENAMEL],
    [.404, .30, STEEL], [.39, .287, ENAMEL], [.21, .287, ENAMEL],
    [.18, .324, STEEL], [.15, .36, CHROME], [.125, .37, GRAPHITE],
    [.085, .38, STEEL], [0, .38, STEEL]
  ];
  const tire = new THREE.LatheGeometry(profile.map(([r, x]) => new THREE.Vector2(r, x)), 32);
  const parts = [paint(tire.rotateZ(-Math.PI / 2), ...profile.map(p => p[2]))];
  // Ventilation holes, lug heads and a single valve mark that shows rotation.
  function disc(x, radius, angle, size, color) {
    const circle = new THREE.CircleGeometry(size, 8).rotateY(Math.PI / 2);
    parts.push(paint(circle.translate(x, radius * Math.cos(angle), radius * Math.sin(angle)), color));
  }
  for (let i = 0; i < 8; i++) {
    disc(.291, .314, i * TURN / 8, .064, GRAPHITE);
    disc(.292, .249, (i + .5) * TURN / 8, .022, STEEL);
  }
  disc(.375, .446, 0, .027, 0xe17338);
  const wheel = mergeGeometries(parts).translate(.65, 0, 0);
  return mergeGeometries([wheel, wheel.clone().rotateY(Math.PI)]);
}

function strut(length, radius, axles, nose, biz) {
  // Origin at axle height, local +Y towards the trunnion.
  const parts = [];
  const up = new THREE.Vector3(0, 1, 0);
  const gauge = radius * (biz ? .86 : axles.length > 1 ? 1.14 : 1);
  function tube(a, b, width, color, sides = 10) {
    const start = new THREE.Vector3(...a), delta = new THREE.Vector3(...b).sub(start);
    const mid = start.addScaledVector(delta, .5);
    const geo = new THREE.CylinderGeometry(width * gauge, width * gauge, delta.length(), sides);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, delta.normalize()));
    parts.push(paint(geo.translate(mid.x, mid.y, mid.z), color));
  }
  function sleeve(y0, y1, width, color) {
    tube([0, y0 * length, 0], [0, y1 * length, 0], width, color, 14);
  }

  for (const z of axles) tube([-.65 * radius, 0, z], [.65 * radius, 0, z], .21, GRAPHITE);
  if (axles.length > 1) {
    const span = axles[axles.length - 1];
    parts.push(paint(new THREE.BoxGeometry(.41 * gauge, .43 * gauge, span * 2), STEEL));
    for (const z of [-span, span]) tube([0, .16 * length, 0], [0, 0, z], .13, ENAMEL);
  }

  // Shock absorber, sliding piston and clamp bands.
  sleeve(-.035, .16, .233, STEEL);
  sleeve(.15, .405, .164, CHROME);
  sleeve(.373, .417, .249, GRAPHITE);
  sleeve(.406, 1, .227, ENAMEL);
  sleeve(.42, .475, .273, STEEL);
  sleeve(.49, .508, .234, 0xe3a33d);
  sleeve(.81, .869, .26, STEEL);

  // Drag brace and hinged torque links on opposite sides of the leg.
  const z = nose ? radius : -radius;
  tube([0, length * .454, 0], [0, length, z * 1.78], .115, ENAMEL);
  tube([0, length * .704, z * .815], [0, length * .83, 0], .071, STEEL);
  const knee = [0, length * .282, -z * .59];
  for (const y of [.126, .447]) tube([0, length * y, 0], knee, .074, STEEL, 8);
  tube([-.139 * gauge, knee[1], knee[2]], [.139 * gauge, knee[1], knee[2]], .096, GRAPHITE);
  for (const side of [-1, 1]) {
    const x = side * .249 * gauge;
    tube([x, .45 * length, 0], [x, .844 * length, 0], .028, GRAPHITE, 6);
  }
  return mergeGeometries(parts);
}

export function addGear(group, type) {
  const biz = type === 'biz', wide = type === 'wide';
  const wheels = wheelPair();
  const finish = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x657181, shininess: 52 });
  const rubber = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x252932, shininess: 32 });
  const legs = [];

  function mount(nose, radius, offsets, sides) {
    const hingeY = nose ? -1.46 : -1.02;
    const length = hingeY + 3.4 - radius;
    const frame = strut(length, radius, offsets, nose, biz);
    for (const side of sides) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 3, hingeY, nose ? -14 : .5);
      const leg = new THREE.Mesh(frame, finish);
      leg.position.y = -length;
      pivot.add(leg);
      group.add(pivot);
      const pairs = offsets.map(z => {
        const axle = new THREE.Mesh(wheels, rubber);
        axle.scale.setScalar(radius);
        axle.position.z = z;
        leg.add(axle);
        return axle;
      });
      legs.push({ side, pivot, pairs, radius });
    }
  }
  mount(true, biz ? .325 : wide ? .36 : .395, [0], [0]);
  mount(false, biz ? .46 : wide ? .484 : .575, wide ? [-1.08, 0, 1.08] : [0], [-1, 1]);

  let speed = 0;
  return function updateGear(extension, dt = 0, groundSpeed = 0, onGround = false) {
    group.visible = extension > 0;
    // Wheels coast briefly after liftoff. The parent scales the entire aircraft.
    speed = onGround ? groundSpeed : speed * Math.exp(-1.8 * dt);
    const travel = speed * dt / group.parent.scale.y;
    for (const { side, pivot, pairs, radius } of legs) {
      if (side) pivot.rotation.z = -side * Math.PI / 2 * (1 - THREE.MathUtils.smoothstep(extension, 0, .95));
      else pivot.rotation.x = -Math.PI / 2 * (1 - THREE.MathUtils.smoothstep(extension, .05, 1));
      for (const pair of pairs) pair.rotation.x = (pair.rotation.x - travel / radius) % TURN;
    }
  };
}
