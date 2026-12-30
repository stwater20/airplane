import * as THREE from 'three';

// A two-pane cabin window. Draw in the same framebuffer as the flight so
// screenshots include the trim and droplets, without including the game UI.
// All dimensions use the short edge so the moulding keeps its thickness.
const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }`;

const trim = `
  varying vec2 vUv;
  uniform vec2 size;
  uniform vec3 lamp;
  uniform float sideLight, dusk, wet;
  float gloss(float d, float center, float width) {
    float x = (d-center) / width;
    return 1. / (1. + x*x);
  }
  float grain() {
    return fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584)))) - .5;
  }
  void main() {
    vec2 p = (vUv - .5) * size;
    vec2 r = size * .5 - vec2(.094,.055);
    // Rounded aircraft window profile, signed distance along the local normal.
    vec2 q = abs(p)/r;
    vec2 q2 = q*q;
    float f = dot(q,q2) - 1.;
    vec2 n = q2/r;
    float d = f / max(.01,3.*length(n));
    vec2 normal = n*sign(p) / max(.01,length(n));
    float light = dot(normal,normalize(vec2(sideLight,.94)));
    float skylight = .54 - .46*light;
    float warm = smoothstep(.2,1.,vUv.y) * dusk;
    vec3 cool = vec3(.67,.83,.99);
    vec3 pearl = vec3(.97,.94,.87);
    vec3 sky = mix(cool,vec3(.22,.36,.51),dusk);
    vec3 c;
    if (d < -.0015) {
      // Very faint reflected reading lights, plus a soft double reflection
      // from each pane. The centre stays clear, including on night flights.
      float rim = gloss(d,-.023,.0018) + .45 * gloss(d,-.028,.001);
      float frost = gloss(d,0.,.038);
      vec2 streak = vec2(p.x + .17*p.y, p.y-.32);
      float lampLine = smoothstep(.06,.46,abs(streak.x)) *
        (gloss(streak.y,0.,.008) + .45*gloss(streak.y,.023,.003));
      float a = (.08+wet*.08)*frost + .05*rim + lampLine*(.04+dusk*.07);
      vec3 tint = mix(cool,vec3(1.,.81,.59), clamp(1.8*lampLine,0.,1.));
      gl_FragColor = vec4(tint, a);
      return;
    }
    // Rubber gasket, aluminium lip, curved return and the outside liner.
    vec3 seal = mix(vec3(.021,.029,.047), sky*.43, skylight);
    c = seal * (.5 + .43*gloss(d,.004,.002));
    c += sky * (.39*gloss(d,.001,.0008) + .22*gloss(d,.007,.001));
    c = mix(c, sky*(.33 + .49*skylight), smoothstep(.009,.011,d));
    c += lamp*.49*gloss(d,.012,.001);
    c *= 1. - .73*gloss(d,.015,.001);
    vec3 inner = mix(sky,pearl*lamp,.64);
    vec3 lining = inner*(.37 + .48*skylight);
    lining += sky*.20 * gloss(d,.026,.015);
    lining += lamp * (.26 - .21*skylight) * smoothstep(.038,.062,d);
    lining *= .44+.56*smoothstep(.015,.025,d);
    lining += lamp*.126*gloss(d,.064,.005);
    c = mix(c,lining,smoothstep(.015,.017,d));
    c *= 1.-.68*gloss(d,.074,.0018);
    c += lamp*.11*gloss(d,.077,.001);
    vec3 wall = lamp*(.60+.12*light+.12*vUv.y) * (.76+.24*gloss(d,.08,.03));
    wall += vec3(.23,.125,.048)*warm;
    c = mix(c,wall,smoothstep(.077,.094,d));
    c += grain()*.031;
    gl_FragColor = vec4(c,smoothstep(-.0015,.001,d));
  }`;

// A single instanced draw for the rain. Surface tension holds small drops;
// larger beads slip aft as airspeed increases and fall when parked.
const beadVertex = `
  attribute vec4 seed;
  varying vec2 cell;
  varying float opacity;
  uniform vec2 size;
  uniform float travel, fall, wet, side;
  void main() {
    float mass = seed.z * seed.z;
    vec2 drift = vec2(travel*side, -fall) * (.025 + mass*.96);
    vec2 center = fract(seed.xy + drift/size) - .5;
    center.x += .003*sin(seed.w*80. + center.y*24.);
    vec2 halfSize = vec2(.0018 + mass*.0062);
    vec2 pos = (center + position.xy * halfSize/size)*2.;
    cell = position.xy;
    opacity = smoothstep(seed.w*.9,seed.w*.9+.1,wet) * (.4+.6*mass);
    gl_Position = vec4(pos,0.,1.);
  }`;
const beadFragment = `
  varying vec2 cell;
  varying float opacity;
  void main() {
    float d = dot(cell,cell);
    if (d > 1.) discard;
    float glint = 1.-smoothstep(.04,.19,distance(cell,vec2(-.31,.51)));
    float caustic = (1.-smoothstep(.0,.38,abs(d-.48)))*max(0.,-cell.y);
    float bright = glint + caustic;
    vec3 c = mix(vec3(.034,.092,.14), vec3(1.),smoothstep(.15,.51,bright));
    float a = (.09+.40*d*d+bright*.78)*opacity*(1.-smoothstep(.80,1.,d));
    gl_FragColor = vec4(c,a);
  }`;

const lights = {
  day: [1,1,.99], dawn: [1,.89,.79], sunset: [1,.78,.59], night: [.31,.35,.43],
};

export class CabinWindow {
  constructor(camera) {
    this.camera = camera;
    this.right = new THREE.Vector3();
  }

  create() {
    const uniforms = this.uniforms = {
      size: { value: new THREE.Vector2() }, lamp: { value: new THREE.Vector3() },
      wet: { value: 0 }, travel: { value: 0 }, fall: { value: 0 },
      dusk: { value: 0 }, sideLight: { value: 0 }, side: { value: -1 },
    };
    const layer = (geometry, vertexShader, fragmentShader, order) => {
      const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
        uniforms, vertexShader, fragmentShader, depthTest:false, depthWrite:false,
        transparent:true, toneMapped:false,
      }));
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      this.camera.add(mesh);
      return mesh;
    };
    const quad = new THREE.PlaneGeometry(2,2);
    this.frame = layer(quad,vertexShader,trim,102);
    const beads = new THREE.InstancedBufferGeometry();
    beads.index = quad.index;
    beads.attributes = { ...quad.attributes };
    const seeds = Float32Array.from({length:4*600},()=>Math.random());
    beads.setAttribute('seed',new THREE.InstancedBufferAttribute(seeds,4));
    beads.instanceCount = seeds.length/4;
    this.rain = layer(beads,beadVertex,beadFragment,101);
  }

  update(dt, ac, env, side) {
    if (!this.frame && !side) return;
    if (!this.frame) this.create();
    this.frame.visible = !!side;
    this.rain.visible = !!side && env.rainLevel > .02;
    if (!side) return;
    const u = this.uniforms;
    const a = this.camera.aspect;
    u.size.value.set(Math.max(a,1),Math.max(1/a,1));
    u.lamp.value.fromArray(lights[env.mode] || lights.day);
    u.dusk.value = env.mode === 'night' ? 1 : env.mode === 'sunset' ? .26 : 0;
    u.sideLight.value = env.sunDir.dot(this.right.set(1,0,0).applyQuaternion(this.camera.quaternion));
    u.wet.value = env.rainLevel;
    u.side.value = side;
    if (this.rain.visible) {
      const wind = Math.min(1,ac.vel.length()/120);
      u.travel.value += dt * .49 * wind;
      u.fall.value += dt * (.012 + .17*(1-wind));
    }
  }
}
