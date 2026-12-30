// Local coordinates in metres: s follows the runway, x points to its right.
// Rounding each intersection with a tangent arc keeps the nose aligned with
// the painted taxiway even at low frame rates or during accelerated playback.
function path(points, reverse = false, speed = 0) {
  const legs = [];
  let length = 0;
  let [s,x] = points[0];
  function straight(endS,endX) {
    const ds = endS-s, dx = endX-x;
    const size = Math.hypot(ds,dx);
    if (size < 1e-6) return;
    legs.push({s,x,start:length,angle:Math.atan2(dx,ds),size,curve:0});
    length += size;
    s=endS; x=endX;
  }
  for (let i=1; i<points.length-1; i++) {
    const [a,b,radius=28] = points[i];
    const [c,d] = points[i+1];
    const alpha=Math.atan2(b-x,a-s), beta=Math.atan2(d-b,c-a);
    const turn=Math.atan2(Math.sin(beta-alpha),Math.cos(beta-alpha));
    if (Math.abs(turn)<1e-5) continue;
    const factor=Math.tan(Math.abs(turn)/2);
    const cut=Math.min(radius*factor,Math.hypot(a-s,b-x),Math.hypot(c-a,d-b));
    const curve=Math.sign(turn)*factor/cut;
    straight(a-cut*Math.cos(alpha),b-cut*Math.sin(alpha));
    const size=turn/curve;
    legs.push({s,x,start:length,size,angle:alpha,curve});
    length += size;
    s=a+cut*Math.cos(beta); x=b+cut*Math.sin(beta);
  }
  straight(...points.at(-1));
  return { legs,length,distance:0,speed,reverse };
}

export function groundPosition(route, distance=route.distance) {
  const leg = route.legs.find(p=>distance<p.start+p.size) || route.legs.at(-1);
  const {angle,curve} = leg;
  const t = Math.max(0, Math.min(distance-leg.start,leg.size));
  const bearing=angle+t*curve;
  return {
    s:leg.s+(curve ? (Math.sin(bearing)-Math.sin(angle))/curve : t*Math.cos(angle)),
    x:leg.x+(curve ? (Math.cos(angle)-Math.cos(bearing))/curve : t*Math.sin(angle)),
    yaw:bearing+(route.reverse ? Math.PI : 0),
    turn:curve
  };
}

// Ease off before each bend and brake to a complete stop at the hold line.
export function advanceGround(route, dt, limit) {
  const left=route.length-route.distance;
  let target=Math.min(limit,Math.sqrt(2*1.35*left));
  for (const leg of route.legs) {
    if (!leg.curve || leg.start+leg.size < route.distance) continue;
    const bend=Math.sqrt(1.05/Math.abs(leg.curve));
    target=Math.min(target, Math.sqrt(bend*bend+2*1.35*Math.max(0,leg.start-route.distance)));
  }
  route.speed+=Math.max(-1.6*dt,Math.min((route.reverse ? .62:1.1)*dt,target-route.speed));
  route.distance+=route.speed*dt;
  if (route.distance>=route.length-.002) {
    route.distance=route.length;
    route.speed=0;
  }
  return groundPosition(route);
}

export function departurePaths(rw) {
  const H=rw.halfLen, gate=-.49*H;
  const entry=-(rw.airport==='TSA' ? .92 : .46)*H;
  const push=path([[gate,330],[gate-38,330,26],[gate-38,356]],true);
  const taxi=path([[gate-38,356],[gate-38,324,26],[-.468*H,230,38],
    ...(rw.airport==='TSA' ? [[-.5*H,180,29],[entry,180,29]] : [[entry,180,32]]),
    [entry,124]]);
  const line=path([[entry,124],[entry,0,25],[entry+32,0]]);
  return { push,taxi,line };
}

export function arrivalPath(rw, s, x, speed) {
  // Take the first accessible exit ahead. A late rollout stays on the
  // runway for the standard stop rather than turning on to the grass.
  const exit=[0,.455*rw.halfLen,.92*rw.halfLen].find(a=>a-s>78);
  if (exit===undefined) return null;
  const route=path([[s,x],[exit,0,28],
    ...(exit ? [[exit,-180,30],[0,-180,30]] : []), [0,-330]],false,speed);
  route.exit=exit;
  return route;
}
