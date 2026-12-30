// 主線三個觀景點，支線四個。座標為遊戲取景中心。
import * as THREE from 'three';
import { toWorld, TOURS } from './geo.js?v=20261230111635';
import { airDensity } from './aircraft.js?v=20261230111635';

export const SCENIC_FOV = 50;
export const SHOT_SECONDS = 14;

export function flyPast(sim, index, stop = TOURS[sim.ap.dest][index]) {
  const { ac, ap } = sim;
  const { lon, lat, height, heading = 90, speed = 145, rate = 1 } = stop;
  // 依取景所需的水平寬度移動觀景航線，直式螢幕也能容納兩座橋塔。
  const viewWidth = 2 * Math.tan(SCENIC_FOV * Math.PI / 360) * (sim.camera?.aspect || 1);
  const range = Math.max(stop.range, (stop.span || 0) / viewWidth);
  const altitude = height + (stop.altitude - height) * range / stop.range;
  const { x, z } = toWorld(lon, lat);
  const horizon = stop.name === '沖繩西海岸' || stop.name === '明石海峽大橋';
  const target = new THREE.Vector3(x, horizon ? altitude + range*.012 : height, z);
  const angle = heading * Math.PI / 180;
  const forward = new THREE.Vector3(Math.sin(angle), 0, -Math.cos(angle));
  const side = new THREE.Vector3(-forward.z, 0, forward.x);
  ac.pos.copy(target).addScaledVector(side, range).addScaledVector(forward, -speed * rate * SHOT_SECONDS / 2);
  ac.pos.y = altitude;
  ac.quat.setFromEuler(new THREE.Euler(.035, -angle, 0, 'YXZ'));
  ac.vel.copy(forward).multiplyScalar(speed);
  ac.omega.set(0, 0, 0);
  Object.assign(ac, { onGround: false, touchdown: null, landed: null, crashed: false, brakes: false, gearPos: 0,
    gearDown: false, flaps: 0, flapPos: 0, spoilers: false, throttle: .45 });
  const spd = speed * Math.sqrt(airDensity(altitude) / 1.225) / .514444;
  Object.assign(ap, { ap: true, athr: true, lat: 'HDG', hdg: heading, vert: 'ALT', alt: altitude / .3048,
    assistGain: 0, appArmed: false, prevIas: null, guide: null, spd });
  sim.timeScale = rate;
  sim.resetCam = true;
  return { index, target, name: stop.name, elapsed: 0 };
}

// 以地標為背景跟拍。相機與飛機一起移動，保留地景視差，直式畫面退後取景。
export function scenicCamera(camera, ac, target) {
  const dir = target.clone().sub(ac.pos).normalize();
  const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
  const up = side.clone().cross(dir);
  const aspect = camera.aspect;
  const ocean = target.y >= ac.pos.y;
  const distance = (aspect < 1 ? 72 : 66) * ac.mesh.scale.x / Math.min(1, aspect);
  const spread = Math.min(.51, aspect * (aspect < 1 ? .18 : .31));
  camera.position.copy(ac.pos).addScaledVector(dir, -distance).addScaledVector(side, spread * distance)
    .addScaledVector(up, (ocean ? .38 : aspect < 1 ? .31 : .25) * distance);
  camera.up.set(0, 1, 0);
  camera.lookAt(ac.pos.clone().addScaledVector(dir, distance * .88));
}

// 療癒飛行使用真正的機外攝影機。以水平航向為基準，避免鏡頭跟著機身一起大幅滾轉。
export function filmCamera(camera, ac, game, elapsed, still) {
  const portrait = camera.aspect < 1;
  const scale = ac.mesh.scale.x;
  const turn = still ? 0 : elapsed;
  if (game.tour) {
    scenicCamera(camera,ac,game.tour.target);
    camera.fov = SCENIC_FOV + (still ? 0 : 5 * Math.cos(game.tour.elapsed * Math.PI / 7));
    return;
  }
  const forward = new THREE.Vector3(0,0,-1).applyQuaternion(ac.quat);
  forward.y = 0;
  forward.normalize();
  const side = new THREE.Vector3(-forward.z,0,forward.x);
  const high = ac.pos.y > 260;
  const cut = high ? Math.floor(turn / 13) % 4 : 0;
  camera.up.set(0,1,0);
  if (cut === 2) {
    const wing = (x,y,z) => new THREE.Vector3(x,y,z).multiplyScalar(scale).applyQuaternion(ac.quat).add(ac.mesh.position);
    camera.position.copy(wing(-2.45,1.4,-6));
    camera.lookAt(wing(-14,-1.8,3));
    camera.fov = 69;
    return;
  }
  const launch = game.stage === 'takeoff';
  const angle = launch ? 2.24 - 1.72 * THREE.MathUtils.smoothstep(turn,0,13) :
    !high ? .37 * Math.sin(turn * .07) : [0,1.35,0,-1.95][cut] + .36 * Math.sin(turn * .13);
  const framing = launch ? THREE.MathUtils.smoothstep(turn,0,13) : 1;
  const distance = (launch ? 48+17*framing : cut===1 || cut===3 ? 55 : 68) * scale / Math.min(1,camera.aspect/1.35);
  camera.position.copy(ac.pos).addScaledVector(forward,-distance * Math.cos(angle)).addScaledVector(side,distance * Math.sin(angle));
  camera.position.y += distance * (launch ? .08 : high ? .23 + .1*Math.cos(turn*.1) : .16);
  const center = ac.mesh.position.clone().addScaledVector(forward, (launch ? .02+.09*framing : portrait ? .035 : .07)*distance);
  center.y += distance * (high ? -.04 : .04);
  camera.lookAt(center);
  camera.fov = launch ? 39+8*framing : 47 + 3*Math.cos(turn*.14);
}
