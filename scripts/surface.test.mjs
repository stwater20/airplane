import test from 'node:test';
import assert from 'node:assert/strict';
import { AIRPORTS, ORIGINS, DESTS } from '../js/geo.js';
import { advanceGround, arrivalPath, departurePaths, groundPosition } from '../js/surface.js';

function runway(airport) {
  const rw = AIRPORTS[airport].runways.find(r => ORIGINS[airport]
    ? r.id.startsWith(ORIGINS[airport].rwyId) : r.ils === DESTS[airport].rwyId);
  return { airport, halfLen:rw.length/2 };
}

function near(value, goal, tolerance=1e-6) {
  assert.ok(Math.abs(value-goal) <= tolerance, `${value} should be within ${tolerance} of ${goal}`);
}

function pose(p, s, x, yaw) {
  near(p.s,s);
  near(p.x,x);
  // Runway-relative headings can wrap at ±π.
  near(Math.cos(p.yaw),Math.cos(yaw));
  near(Math.sin(p.yaw),Math.sin(yaw));
}

function checkTangents(route) {
  const h = .001;
  for (const [i,leg] of route.legs.entries()) {
    assert.ok(leg.size>0);
    // A central difference across each seam catches both gaps and kinks.
    const samples = [leg.start+leg.size/2];
    if (i) samples.push(leg.start);
    for (const d of samples) {
      const a = groundPosition(route,d-h), b = groundPosition(route,d+h);
      const p = groundPosition(route,d);
      const sign = route.reverse ? -1 : 1;
      near((b.s-a.s)/(2*h),sign*Math.cos(p.yaw),.00002);
      near((b.x-a.x)/(2*h),sign*Math.sin(p.yaw),.00002);
      near(Math.cos(a.yaw),Math.cos(b.yaw),.0001);
      near(Math.sin(a.yaw),Math.sin(b.yaw),.0001);
    }
  }
}

function drive(route, cap, dt=1/120) {
  let peak = 0;
  for (let i=0; i<400/dt && route.distance<route.length; i++) {
    const { distance, speed } = route;
    const p = advanceGround(route,dt,cap);
    assert.ok(route.distance>distance && route.distance<=route.length);
    assert.ok(route.speed>=0 && route.speed<=cap);
    assert.ok(route.speed-speed <= (route.reverse ? .62 : 1.1)*dt+1e-8);
    if (route.distance<route.length) assert.ok(speed-route.speed <= 1.6*dt+1e-8);
    // v² / radius, with one integration step of braking tolerance.
    assert.ok(route.speed**2*Math.abs(p.turn) < 1.1);
    peak = Math.max(peak,route.speed);
  }
  assert.equal(route.distance,route.length);
  assert.equal(route.speed,0);
  near(peak,cap);
  const end = groundPosition(route);
  assert.deepEqual(advanceGround(route,dt,cap),end);
  assert.deepEqual(groundPosition(route,route.length+50),end);
  return end;
}

for (const airport of Object.keys(ORIGINS)) {
  test(`${airport} reverses off stand, holds clear, then turns onto the departure centreline`, () => {
    const rw = runway(airport);
    const { push, taxi, line } = departurePaths(rw);
    const gate = -.49*rw.halfLen, entry = -(airport==='TSA' ? .92 : .46)*rw.halfLen;
    for (const route of [push,taxi,line]) checkTangents(route);
    assert.ok(push.reverse && !taxi.reverse && !line.reverse);
    pose(groundPosition(push),gate,330,0);
    near(push.length,12+26*Math.PI/2);
    const q = Math.SQRT1_2;
    pose(groundPosition(push,12+26*Math.PI/4),gate-12-26*q,330+26*(1-q),-Math.PI/4);
    const turn = drive(push,2.45);
    pose(turn,gate-38,356,-Math.PI/2);
    pose(groundPosition(taxi),turn.s,turn.x,turn.yaw);
    const hold = drive(taxi,11.5);
    pose(hold,entry,124,-Math.PI/2);
    // Even the longest airframe stays behind the yellow runway holding line.
    assert.ok(hold.x-19.2*1.4 > 94.2);
    pose(groundPosition(line),hold.s,hold.x,hold.yaw);
    pose(drive(line,7),entry+32,0,0);
  });
}

for (const airport of Object.keys(DESTS)) {
  test(`${airport} selects the next usable left exit and stops on the arrival stand`, () => {
    const rw = runway(airport);
    const middle = rw.halfLen*.455, last = rw.halfLen*.92;
    for (const [s,x,exit] of [[-160,0,0],[-45,2,middle],[middle-20,-3,last]]) {
      const route = arrivalPath(rw,s,x,11);
      assert.equal(route.exit,exit);
      assert.equal(route.speed,11);
      assert.equal(route.reverse,false);
      pose(groundPosition(route),s,x,Math.atan2(-x,exit-s));
      checkTangents(route);
      pose(drive(route,11.5,1/30),0,-330,-Math.PI/2);
    }
    assert.equal(arrivalPath(rw,last-77,0,11),null);
    assert.equal(arrivalPath(rw,rw.halfLen,0,5),null);
  });
}
