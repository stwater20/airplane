// Detailed player aircraft. Units are metres in the unscaled airframe.
// +X starboard, -Z forward. The flight model and collision envelope stay separate.
import * as THREE from 'three';
import { skins } from './livery.js?v=20261230234456';
import { addEngines } from './turbofans.js?v=20261230234456';
import { addGear } from './undercarriage.js?v=20261230234456';

const { clamp, damp } = THREE.MathUtils;
const metal = new THREE.MeshPhongMaterial({ color: 0xd5e0e6, shininess: 56, specular: 0x617282 });

// A lowered radome, raised cockpit crown, constant cabin and tapered APU housing.
function fuselage() {
  const profile = [
    [-19.2,0,-.46],[-19.15,.27,-.46],[-19.01,.52,-.45],[-18.8,.73,-.44],
    [-18.53,.92,-.42],[-18.05,1.16,-.36],[-17.8,1.25,-.33],[-17.45,1.42,-.23],
    [-16.78,1.7,-.09],[-16.24,1.84,-.037],[-15.45,1.95,-.012],[-14.35,2,0],
    [10,2,0],[11.5,1.99,.01],[12.6,1.944,.056],[13.6,1.86,.14],[14.6,1.73,.27],
    [16.1,1.45,.51],[17.75,1.04,.83],[19.25,.66,1.13],[20.24,.4,1.32],[20.8,.263,1.42]
  ];
  const geo = new THREE.LatheGeometry(profile.map(([z,r]) => new THREE.Vector2(r,z)),64);
  geo.rotateX(Math.PI/2);
  const { position:p, uv } = geo.attributes;
  for (let i=0; i<p.count; i++) {
    const [z,,y] = profile[i%profile.length];
    p.setY(i,p.getY(i)+y);
    uv.setY(i,(z+19.2)/40);
  }
  geo.computeVertexNormals();
  // Duplicate UVs at the belly seam, but keep normals continuous.
  for (let i=0; i<profile.length; i++) {
    const n = geo.attributes.normal, j = p.count-profile.length+i;
    const dir = new THREE.Vector3().fromBufferAttribute(n,i).add(new THREE.Vector3().fromBufferAttribute(n,j)).normalize();
    n.setXYZ(i,dir.x,dir.y,dir.z); n.setXYZ(j,dir.x,dir.y,dir.z);
  }
  return geo;
}

// Loft sections [span, height, leading edge, trailing edge, half thickness].
// Tip sections tilt into a winglet. Trailing edges share a skin at the hinge,
// so extending the flaps cannot open a seam through the wing.
function foil(rows, kind, material) {
  const position=[], uv=[], index=[], flap=[], aileron=[], flex=[];
  const fin = kind === 'fin', main = kind === 'wing';
  const chord = [0,.009,.03,.08,.16,.29,.46,.63,.765,.79,.95,1];
  const loop = [...chord,...chord.slice(1,-1).reverse()];
  const count = loop.length, last = rows.length-1;
  const spans = [0];
  for (let i=1; i<=last; i++) spans.push(spans[i-1] + Math.hypot(rows[i][0]-rows[i-1][0],rows[i][1]-rows[i-1][1]));
  for (let i=0; i<=last; i++) {
    const [x,y,le,te,r] = rows[i];
    const prev = rows[Math.max(i-1,0)], next = rows[Math.min(last,i+1)];
    const angle = Math.atan2(next[1]-prev[1],next[0]-prev[0]);
    const span = spans[i]/spans[last];
    for (let j=0; j<count; j++) {
      const t=loop[j], z=le+t*(te-le);
      const section = 5*(.2969*Math.sqrt(t)-.126*t-.3516*t*t+.2843*t**3-.1036*t**4);
      const h = r * (section * (j<chord.length ? 2 : -2) + (main ? .16*Math.sin(Math.PI*t) : 0));
      position.push(x-h*Math.sin(angle),y+h*Math.cos(angle),z);
      if (fin) uv.push((z-10)/13,1-y/10);
      else uv.push(main ? span : .16+span*.6,t);
      if (main) {
        const aft = Math.max(0,t-.765)*(te-le);
        const amount = clamp((x-2.15)*2,0,1) * clamp((13.5-x)*3,0,1);
        flap.push(0,-.61*aft*amount,.135*aft*amount);
        aileron.push(0,.46*aft*clamp((x-13.5)*3,0,1)*clamp((17.2-x)*3,0,1),0);
        flex.push(0,Math.max(0,(x-4)/15)**2,0);
      }
      if (i) {
        const a=(i-1)*count+j, b=(i-1)*count+(j+1)%count;
        index.push(a,b,a+count,b,b+count,a+count);
      }
    }
  }
  for (let j=1; j<count-1; j++) {
    const base=last*count;
    index.push(0,j+1,j,base,base+j,base+j+1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  if (main) {
    // WebGL morph targets keep aerodynamic motion on the GPU.
    geo.morphTargetsRelative = true;
    geo.morphAttributes.position = [flap,aileron,flex].map(v=>new THREE.Float32BufferAttribute(v,3));
    geo.morphAttributes.normal = geo.morphAttributes.position.map((delta)=>{
      const deformed = new THREE.BufferGeometry();
      deformed.setIndex(geo.index);
      const p = geo.attributes.position.clone();
      for (let i=0; i<p.array.length; i++) p.array[i] += delta.array[i];
      deformed.setAttribute('position',p);
      deformed.computeVertexNormals();
      const normal=deformed.attributes.normal;
      for (let i=0; i<normal.array.length; i++) normal.array[i] -= geo.attributes.normal.array[i];
      return normal;
    });
  }
  return new THREE.Mesh(geo,material);
}

function surfaces(group, type, maps) {
  const biz = type==='biz', wide=type==='wide';
  const wingMaterial = new THREE.MeshPhongMaterial({ map:maps.wingMap, specular:0x405164, shininess:57 });
  const plan = [
    [1.26,-.95,-4.58,2.94,.52],[2.1,-.91,-4.2,2.98,.49],[2.7,-.87,-3.91,3,.45],
    [4.8,-.73,-2.88,3.07,.37],[6,-.65,-2.29,3.13,.33],[8.7,-.46,-1.01,3.35,.275],
    [11.4,-.26,.25,3.59,.21],[13.23,-.10,1.12,3.75,.174],[13.52,-.08,1.25,3.78,.168],
    [13.85,-.05,1.41,3.81,.16],[16.85,.23,2.81,4.08,.114],[17.18,.27,2.96,4.11,.106]
  ];
  if (wide) plan.push([18.42,.45,3.65,4.38,.087],[19.45,.7,4.54,4.92,.044],[19.77,.82,4.94,5.02,.02]);
  else plan.push([17.57,.38,3.13,4.19,.098],[17.84,.58,3.28,4.28,.089],
    [18.04,.87,3.46,4.4,.078],[18.34,1.62,3.92,4.7,.059],[18.69,2.58,4.53,5.1,.04],
    [18.71,2.65,4.6,5.1,.026]);
  const wing = foil(plan,'wing',wingMaterial);
  const tail = foil(biz
    ? [[0,8.39,17.18,20.42,.21],[1.35,8.44,17.77,20.5,.185],[6.57,8.68,20.4,21.31,.064],[6.8,8.72,20.77,21.31,.032]]
    : [[0,1.12,15.28,19.83,.264],[1.38,1.28,16,19.95,.223],[6.84,2.07,19.47,20.84,.091],[7.12,2.13,19.73,20.86,.046]],
    'tail',wingMaterial);
  const rudder = new THREE.MeshPhongMaterial({ map:maps.tail, specular:0x40505a, shininess:40, emissiveMap:maps.tail, emissive:0xffeedc });
  group.add(foil([[0,1.34,11,19.83,.33],[0,1.95,11.36,19.94,.34],[0,2.25,12.9,19.98,.335],
    [0,2.6,13.84,20.05,.307],[0,3.4,14.57,20.18,.267],[0,6.9,17.1,20.82,.173],
    [0,8.48,18.19,21.13,.114],[0,8.68,18.39,21.12,.082],[0,8.71,18.5,21.05,.062]],'fin',rudder));

  const track = new THREE.LatheGeometry([[0,-1.21],[.13,-.59],[.168,0],[.154,.51],[.091,1.32],[0,1.76]]
    .map(p=>new THREE.Vector2(...p)),12).rotateX(Math.PI/2);
  const wings=[], brakes=[], rails=[];
  for (const side of [-1,1]) {
    const half = new THREE.Group();
    half.scale.x=side; group.add(half);
    const w=wing.clone();
    wings.push(w); half.add(w,tail.clone());
    for (const [x,y,z,s] of [[4.8,-.97,2.69,1],[8.7,-.646,3,.85],[11.4,-.406,3.39,.63]]) {
      const rail = new THREE.Mesh(track,metal);
      rail.position.set(x,y,z); rail.scale.setScalar(s); half.add(rail);
      rails.push({ rail, height:y, lift:((x-4)/15)**2 });
    }
    // Flush spoiler panels ahead of the flaps, pivot around their leading edge.
    const spoilers = new THREE.Group();
    for (const i of [3,4,5,6]) {
      const [x,y,le,te,r]=plan[i], [x1,y1,le1,te1,r1]=plan[i+1];
      const width=x1-x-.07, length=(te-le+te1-le1)*.066;
      const board=new THREE.Mesh(new THREE.BoxGeometry(width,.04,length).translate(0,0,length/2),metal);
      board.position.set((x+x1)/2,(y+y1)*.5+(r+r1)*.423,(le+le1)*.18+(te+te1)*.32);
      board.rotation.order='ZYX';
      board.rotation.y=-.207; board.rotation.z=.041;
      board.userData.baseY=board.position.y;
      spoilers.add(board);
    }
    half.add(spoilers); brakes.push(spoilers);
  }
  let bend=0,brake=0,roll=0;
  const tip = new THREE.Vector3(...(wide ? [19.35,.685,4.78] : [17.96,.75,3.98]));
  group.userData.tip=tip;
  return (ac,dt,light)=>{
    rudder.emissiveIntensity=light*.66;
    const goal = ac.onGround ? 0 : clamp(ac.gLoad,.15,2)*(wide ? .88 : .49);
    bend = dt ? damp(bend,goal,3,dt) : goal;
    brake = dt ? damp(brake,ac.spoilers ? 1 : 0,7,dt) : Number(ac.spoilers);
    roll = dt ? damp(roll,ac.input.roll,8,dt) : ac.input.roll;
    for (let i=0; i<2; i++) {
      const weights=wings[i].morphTargetInfluences;
      weights[0]=ac.flapPos/4; weights[1]=i ? roll : -roll; weights[2]=bend;
      const panels=brakes[i];
      panels.visible=brake>.01;
      for (const panel of panels.children) {
        panel.rotation.x=-brake*.87;
        panel.position.y=panel.userData.baseY+bend*((panel.position.x-4)/15)**2;
      }
    }
    for (const { rail,height,lift } of rails) {
      rail.position.y=height+lift*bend;
      rail.rotation.x=.116*ac.flapPos;
    }
    tip.y = (wide ? .685 : .75) + bend*((tip.x-4)/15)**2;
  };
}

export function addAirframe(group,type,color,logo) {
  const maps=skins(type,logo);
  maps.repaint(color);
  const shell = new THREE.MeshPhongMaterial({
    map:maps.body, shininess:59, specular:0x26313a,
    emissiveMap:maps.windows, emissive:0xffbc68, emissiveIntensity:0
  });
  const paint = new THREE.MeshPhongMaterial({ color, specular:0x5b666a, shininess:78 });
  paint.userData.livery=true;
  group.add(new THREE.Mesh(fuselage(),shell));
  const fairing=new THREE.Mesh(new THREE.SphereGeometry(1,32,16),paint);
  fairing.position.set(0,-1.42,.02); fairing.scale.set(2.39,.87,5.64); group.add(fairing);
  const exhaust=new THREE.Mesh(new THREE.LatheGeometry([[0,20.51],[.15,20.51],[.18,20.89],[.22,20.89],[.27,20.76]]
    .map(p=>new THREE.Vector2(...p)),24).rotateX(Math.PI/2),new THREE.MeshPhongMaterial({ color:0x394554, side:THREE.DoubleSide }));
  exhaust.position.y=1.42; group.add(exhaust);
  const aerial = new THREE.ConeGeometry(.25,.48,6).scale(.21,1,1);
  for (const z of [-7.83,7.37]) {
    const mast=new THREE.Mesh(aerial,metal);
    mast.rotation.x=.56; mast.position.set(0,2.14,z); group.add(mast);
  }
  const wings=surfaces(group,type,maps);
  const fans=addEngines(group,type,paint,logo);
  const gear=new THREE.Group();
  group.add(gear);
  const wheels=addGear(gear,type);
  Object.assign(group.userData,{
    gear, repaint:maps.repaint,
    animate(ac,dt,mode) {
      const light=mode==='night' ? 1 : mode==='day' ? 0 : .29;
      shell.emissiveIntensity=1.33*light;
      wings(ac,dt,light);
      fans(dt,ac.throttle,ac.taxiing && ac.brakes && ac.throttle===0);
      wheels(ac.gearPos,dt,ac.vel.length(),ac.onGround);
    }
  });
}
