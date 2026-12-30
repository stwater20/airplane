// Local coordinates are metres to the right and metres along the published heading.
// Keep the vertices near their runway origin even on the far side of the map.
import * as THREE from 'three';
import { halo, snowy } from './snow.js?v=20261230234456';

const sides = [-1, 1];
const exits = [-.92, -.455, 0, .455, .92];
const yellow = 0xffc526;
const white = 0xfff8dc;

function texture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

// Paint is laid out in metres. Longitudinal detail comes from a second, repeating
// grain map so that even a 4 km strip needs only a small unique texture.
function runwayTexture(length, width, labels) {
  return texture(256, 2048, (g, w, h) => {
    g.translate(w / 2, h);
    g.scale(w / width, -h / length);
    const edge = width / 2;
    const rect = (x, y, dx, dy, color) => {
      g.fillStyle = color;
      g.fillRect(x - dx / 2, y, dx, dy);
    };
    const paint = '#eeeae2';
    rect(0, 0, width, length, '#58585a');
    for (let i = -5; i < 5; i++) {
      const x = i * width / 10;
      rect(x + width / 20, 0, width / 10, length, i % 2 ? '#161b2614' : '#faf6ec04');
      rect(x, 0, .18, length, '#15192364');
    }
    for (const sign of sides) rect(sign * (edge - 1.15), 0, .95, length, paint);
    const count = Math.round((length - 300) / 60);
    for (let i = 0; i <= count; i++) rect(0, 133 + i * (length - 300) / count, 1, 34, paint);
    for (const [end, label] of labels.entries()) {
      g.save();
      if (end) { g.translate(0, length); g.rotate(Math.PI); }
      rect(0, 0, width, 2.5, paint);
      for (const sign of sides) {
        for (let i = 0; i < 8; i++) rect(sign * (2.5 + i * 3.35), 6, 1.78, 39, paint);
        rect(sign * 13.7, 395, 7.5, 58, paint);
        for (const [d, n] of [[150, 3], [300, 3], [600, 2], [750, 1], [900, 1]]) {
          for (let k = 0; k < n; k++) rect(sign * (10 + k * 3.4), d, 1.75, 24, paint);
        }
      }
      // Separate the side letter so both parallel runway numbers stay legible.
      g.save();
      g.scale(1, -1);
      g.font = '900 16px Arial, sans-serif';
      g.textAlign = 'center';
      g.scale(1, 2.7);
      g.fillStyle = paint;
      g.fillText(label.slice(0, 2), 0, -56 / 2.7);
      if (label[2]) g.fillText(label[2], 0, -95 / 2.7);
      g.restore();

      // Paired wheel tracks taper as each aircraft rolls out. Concentrate them
      // near the aiming point, with longer, lighter trails through the centre.
      for (let k = 0; k < 200; k++) {
        const d = 160 + Math.random() * 330 + Math.random() * 370;
        const track = 3 + Math.random() * 3.8;
        const offset = (Math.random() + Math.random() - 1) * 4.8;
        const run = 45 + Math.random() ** 2 * (length * .42 - 45);
        const fade = g.createLinearGradient(0, d, 0, d + run);
        fade.addColorStop(0, '#11151e00');
        fade.addColorStop(.07, '#11151e34');
        fade.addColorStop(.23, '#13151d18');
        fade.addColorStop(1, '#12151f00');
        for (const sign of sides) for (const gap of [-.34, .34]) {
          rect(offset + sign * track + gap, d, .39, run, fade);
        }
      }
      g.restore();
    }
  });
}

// One tile shared between all ten strips. Transverse seams, tar repairs and
// aggregate keep their physical scale as the runway length changes.
export function airfieldMaterials() {
  const rain = { value: 0 };
  const grain = texture(512, 512, (g, w, h) => {
    const pixels = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const value = 127 + 10 * Math.random();
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        pixels.data[i] = pixels.data[i+1] = pixels.data[i+2] = value + 60 * (Math.random() - .5);
        pixels.data[i+3] = 255;
      }
    }
    g.putImageData(pixels, 0, 0);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = '#11131883';
      g.fillRect(0, 128*i, w, 1.4);
      g.fillStyle = '#fff2';
      g.fillRect(0, 128*i + 1.5, w, 1);
    }
    for (let i = 0; i < 14; i++) {
      let x = Math.random() * w, y = Math.random() * h;
      g.beginPath(); g.moveTo(x, y);
      for (let j = 0; j < 10; j++) g.lineTo(x += Math.random()*7, y += Math.random()*9-4.5);
      g.strokeStyle = '#2b262755'; g.stroke();
    }
  });
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.colorSpace = THREE.NoColorSpace;
  const asphalt = (map = null) => {
    const mat = new THREE.MeshLambertMaterial({ map, vertexColors: !map });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.aggregate = { value: grain };
      shader.uniforms.wetness = rain;
      shader.vertexShader = 'varying vec2 roadUV;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        roadUV = vec2(position.x,position.y-position.z)/48.;`);
      shader.fragmentShader = 'varying vec2 roadUV; uniform sampler2D aggregate; uniform float wetness;\n' +
        shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          float grain = texture2D(aggregate, roadUV).r;
          diffuseColor.rgb *= (.32 + 1.34 * grain) * (1. - .28 * wetness);`)
        .replace('#include <opaque_fragment>', `
          float grazing = pow(clamp(1. - abs(dot(normalize(vViewPosition), normal)), 0., 1.), 5.);
          outgoingLight = mix(outgoingLight, fogColor, wetness * grain * grazing * .46);
          #include <opaque_fragment>`);
    };
    return snowy(mat, .10);
  };
  return { rain, asphalt, markings: asphalt(), fixtures: new THREE.MeshLambertMaterial(),
    bulbs: new THREE.MeshBasicMaterial({ toneMapped: false }) };
}

export function airfieldDetail(field, rw, labels, center, yaw, y, materials, code) {
  const half = rw.length / 2, edge = rw.width / 2;
  const root = new THREE.Group();
  root.position.set(center.x, y, center.z);
  root.rotation.y = yaw;
  field.add(root);
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(rw.width, rw.length),
    materials.asphalt(runwayTexture(rw.length, rw.width, labels)));
  strip.rotation.x = -Math.PI / 2;
  strip.receiveShadow = true;
  root.add(strip);

  // Batch the entire network of pavement, painted lines and bays into one mesh.
  const points = [], colors = [], indices = [], color = new THREE.Color();
  const fixtures = [], bulbs = [], glows = [], glazing = [];
  function line(x, s, x2, s2, width, tint, height) {
    const scale = width / (2 * Math.hypot(x2-x, s2-s));
    const a = (s2-s)*scale, b = (x2-x)*scale;
    const n = points.length / 3;
    points.push(x+a,height,b-s, x2+a,height,b-s2, x2-a,height,-s2-b, x-a,height,-s-b);
    indices.push(n,n+1,n+2, n,n+2,n+3);
    color.set(tint);
    for (let i=0; i<4; i++) colors.push(color.r, color.g, color.b);
  }
  function box(x, s, h, w, l, tall, tint) {
    fixtures.push([x,h,-s,w,tall,l,tint]);
  }
  function light(x, s, h, tint, radius, span = 5, flat = false) {
    bulbs.push([x,h,-s,radius,flat ? .045 : radius*.72,radius,tint]);
    glows.push([x,h,-s,tint,span]);
  }
  // Sealed shoulders and yellow chevrons beyond both thresholds.
  line(0,-half-78,0,half+78,rw.width+16,0x68686a,-.17);
  for (const end of sides) {
    for (const d of [10,33,56]) for (const sign of sides) {
      line(0,end*(half+d),sign*(edge-2),end*(half+d+18),1.45,yellow,-.14);
    }
  }

  const pavement = 0x4b4e53, blue = 0x3479ff, green = 0x27f59d, red = 0xff422e;
  const stops = exits.map(f => f * half);
  // The 05R departure cuts diagonally from -.468 to -.455. Centre the
  // pavement on its midpoint so the main gear clears the edge fixtures.
  if (code === 'TPE' && labels[0] === '05R') stops[1] = -.46*half;
  // The parallel taxiway joins every exit to the apron. The two departures use
  // different connectors in Casual.endBoarding (05R at TPE and 10 at TSA).
  const last = stops[stops.length - 1];
  const arrival = !!rw.ils;
  const arrivals = stops.slice(2);
  const paintLine = line, lamp = light, fixture = box;
  function taxiway(mirror, junctions, start) {
    // Build each side in the same right-handed x coordinates, then mirror it.
    const line = (x,s,end,t,...rest) => paintLine(mirror*x,s,mirror*end,t,...rest);
    const light = (x,...rest) => lamp(mirror*x,...rest);
    const box = (x,...rest) => fixture(mirror*x,...rest);
    line(180,start-17,180,last+17,34,pavement,-.12);
    line(180,start+29,180,last-29,.48,yellow,-.07);
    for(const side of sides) {
      let from=start;
      for(const s of junctions) {
        if (s-25 > from) for(const d of [15.2,15.95]) line(180+d*side,from,180+d*side,s-25,.27,yellow,-.074);
        from=s+25;
      }
    }
    for (let s = start; s <= last; s += 30) {
      light(180,s,-.045,green,.2,3,true);
      if (!junctions.some(t => Math.abs(t-s)<25)) for (const x of [162,198]) light(x,s,.17,blue,.27,4);
    }
    for (let i = 0; i < junctions.length; i++) {
      const s = junctions[i];
      line(edge,s,180,s,32,pavement,-.10);
      for (const side of sides) {
        for (const offset of [14,14.85]) line(edge+12,s+side*offset,162,s+side*offset,.29,yellow,-.06);
        for (let x=51; x<=157; x+=23) light(x,s+side*17,.15,blue,.27,4);
        // Lead-off curves on the runway and flared pavement at each junction.
        if (s*side < last) {
          line(148,s,180,s+side*32,25,pavement,-.11);
          let x=151, z=s;
          for (let k=1; k<=10; k++) {
            const angle=k*Math.PI/20, u=151+29*Math.sin(angle), v=s+side*29*(1-Math.cos(angle));
            line(x,z,u,v,.5,yellow,-.06);
            x=u; z=v;
          }
          x=25; z=s;
          for (let k=1; k<=12; k++) {
            const angle=k*Math.PI/24, u=25-25*Math.sin(angle), v=s+side*25*(1-Math.cos(angle));
            line(x,z,u,v,.50,yellow,.035);
            x=u; z=v;
          }
        }
      }
      line(25,s,edge,s,.5,yellow,.035);
      line(edge,s,151,s,.5,yellow,-.06);
      for (let x=43; x<150; x+=16) {
        light(x,s,-.03,green,.24,3,true);
        for (const d of sides) line(x-4,s+4*d,x+9,s+4*d,1.35,0x44474c,-.085);
      }
      // The enhanced centreline terminates just behind the hold markings.
      for(const d of sides) for(let x=97;x<148;x+=4.5) line(x,s+d*.85,x+2.9,s+d*.85,.31,yellow,-.039);
      // Paired solid / dashed holding lines and guard lamps.
      for (const x of [93,94.2]) {
        line(x,s-14,x,s+14,.45,yellow,-.04);
        for (let k=-14; k<14; k+=2) line(x-2.4,s+k,x-2.4,s+k+1.1,.45,yellow,-.04);
      }
      for (const side of sides) {
        box(94,s+side*17,.17,1.5,2.8,1.55,0x292a2c);
        for (const k of [-.6,.6]) light(94.8,s+17*side+k,.48,0xffbf22,.36,4);
      }
    }
  }
  taxiway(1,stops,-last);
  if (arrival) taxiway(-1,arrivals,-50);

  // From the remote stand toward November. Leave the boarding crew's painted
  // stand and stop line unobstructed.
  const join = code === 'TSA' ? -.50*half : stops[1];
  const bend = -.468*half;
  line(180,join,230,bend,28,pavement,-.135);
  line(180,join,230,bend,.5,yellow,-.06);
  const departing = code === 'TSA' || (code === 'TPE' && labels[0] === '05R');
  const push = -.49*half - 38;
  if (departing) {
    // The tug reverses past the stand before turning the aircraft onto November.
    line(219,push-54,525,push-54,108,0x8d9093,-.405);
    line(230,bend,356,push,.92,0x4e5052,-.34);
    line(230,bend,356,push,.47,yellow,-.31);
    for(let x=240;x<=349;x+=16) light(x,bend+(push-bend)*(x-230)/126,-.295,green,.22,3,true);
  } else line(230,bend,324,-.475*half,.48,yellow,-.32);
  for (const s of [0,stops[3]]) {
    line(180,s,227,s,30,pavement,-.135);
    line(180,s,227,s,.5,yellow,-.06);
    line(227,s,415,s,.5,yellow,-.32);
  }

  // Service lane and hatched equipment pads behind the remote stand. The
  // access road runs beyond the boarding vehicles and the tail of the aircraft.
  const rim = departing ? push-84 : -half*.5-43;
  line(222,rim,525,rim,13,0x78797a,-.37);
  for (const sign of sides) line(222,rim+6*sign,525,rim+6*sign,.3,white,-.34);
  for (let x=224; x<519; x+=11) line(x,rim,x+5,rim,.26,white,-.34);
  for (const x of [278,373]) {
    const s = rim+9;
    line(x,s,x,s+25,.25,0xca3a32,-.33);
    line(x+14,s,x+14,s+25,.25,0xca3a32,-.33);
    line(x,s,x+14,s,.25,0xca3a32,-.33);
    line(x,s+25,x+14,s+25,.25,0xca3a32,-.33);
    for (let i=0; i<=16; i+=2) line(x,s+i,x+14,s+i+9,.3,0xca3a32,-.33);
  }

  // Match the apron vehicles, bridges and parked aircraft in traffic.js.
  const limit = half * .42;
  function lane(x,s,x2,s2) {
    line(x,s,x2,s2,9,0x77797a,-.37);
    const dx = Math.sign(x2-x), ds = Math.sign(s2-s);
    for (const sign of sides) {
      const a=4*ds*sign, b=4*dx*sign;
      line(x+a,s+b,x2+a,s2+b,.22,white,-.35);
    }
    for (let k=5; k<Math.hypot(x2-x,s2-s)-7; k+=10) {
      line(x+dx*k,s+ds*k,x+dx*(k+4),s+ds*(k+4),.2,white,-.35);
    }
  }
  for (const x of [260,420]) lane(x,-limit,x,limit);
  for (const s of [-limit,limit]) lane(260,s,420,s);
  for (let k=0; k<Math.floor(half*.9/85); k++) {
    const s = -half*.45 + k*85;
    line(431,s,499,s,.42,yellow,-.33);
    for (const x of [490,495,499]) line(x,s-2.5,x,s+2.5,.36,yellow,-.33);
    for (const sign of sides) line(438,s+30*sign,505,s+30*sign,.34,0xc44940,-.35);
    // Floodlight masts between stands.
    if (k%2) {
      box(448,s+37,10,.65,.65,21,0x657080);
      box(448,s+37,21,1.2,6,1.3,0x373e49);
      for (const dz of [-2,0,2]) light(447.4,s+37+dz,21,0xffefcf,.8,12);
    }
  }

  // Centreline and edge lighting, coloured for the active heading. Recess all
  // fixtures inside the strip, including the rows of touchdown zone lights.
  const n = Math.round(rw.length/15);
  for (let j=1; j<n; j++) {
    const s = j*rw.length/n-half, remain = half-s;
    light(.72,s,.06,remain<300 || (remain<900 && j%2) ? red : white,.22,3.6,true);
    if (j%4===0) for (const side of sides) {
      const x = side*(edge+2);
      if ((side>0 ? stops : arrival ? arrivals : []).some(t=>Math.abs(t-s)<18)) continue;
      box(x,s,.02,.38,.38,.44,0xffad21);
      light(x,s,.43,remain<600 ? 0xffbf43 : white,.41,7);
    }
  }
  for (const end of sides) {
    for (let x=-edge; x<=edge; x+=3) light(x,end*half,.12,end<0?green:red,.4,6,true);
    for (let d=60; d<=900; d+=60) for (const sign of sides) {
      for (let k=0; k<3; k++) light(sign*(10+k*1.5),end*(half-d),.08,white,.27,3,true);
    }
    // Approach crossbars with raised fixtures and a red inner side row.
    for (let d=30; d<=900; d+=30) {
      const s = end*(half+d);
      const reach = d===300 ? 8 : d===150 ? 5 : 1;
      box(0,s,.63,2*reach*2.1+.8,.4,.35,0xb8b8b1);
      box(0,s,-.32,.44,.44,2,0xf66929);
      for (let j=-reach; j<=reach; j++) light(j*2.1,s,1,white,.47,7);
      if (d<300) for (const side of sides) {
        box(side*12,s,.07,3,.52,1.4,0x9c9790);
        for (const dx of [-1,1]) light(side*12+dx,s,1,red,.44,6);
      }
    }
  }
  // Four directional approach indicators. Compute the angle at the viewing
  // camera so the lamps also respond when viewed from a passenger window.
  if (arrival) {
    const s=337-half, lenses=[];
    for (let i=0;i<4;i++) {
      const x=-edge-16-i*9;
      box(x,s,-.38,3.3,2.2,.5,0x8a8682);
      box(x,s,.19,1.1,.9,1.1,0xad5a2a);
      box(x,s,.93,2,.95,.81,0xf2eee6);
      box(x,s-.49,.96,1.9,.18,.51,0x302f33);
      lenses.push([x,.96,.62-s,white,10]);
    }
    const lamps = halo(lenses);
    const eye = new THREE.Vector3(), colors = lamps.geometry.getAttribute('color');
    const pale = new THREE.Color(white), scarlet = new THREE.Color(0xff1003);
    lamps.visible = true;
    lamps.frustumCulled = true;
    lamps.onBeforeRender = (_renderer,_scene,camera) => {
      eye.copy(camera.position);
      root.worldToLocal(eye);
      const dist = eye.z+s;
      // Only the illuminated face of the fixture is visible from final.
      lamps.material.opacity = dist>0 && Math.abs(eye.x+60)<dist*.42 ? 1 : 0;
      if (!lamps.material.opacity) return;
      const angle = Math.atan2(eye.y-.96,dist)*180/Math.PI;
      for (let i=0;i<4;i++) {
        const tint = angle>3.5-i/3 ? pale : scarlet;
        colors.setXYZ(i,tint.r,tint.g,tint.b);
      }
      colors.needsUpdate = true;
    };
    root.add(lamps);
  }

  // The arrival satellite is on the left, reached by the south-side exits.
  // S2 stays clear for the active aircraft. Its centre is (-330, 0) and the
  // nose points along -x. Keep even the wide body's wing sweep free of lamps.
  function satellite() {
    const navy = 0x233748, whiteMetal = 0xc5caca, silver = 0x88939b, apron = 0x969798;
    const steel = 0x535f6c, safety = 0xbb3834;
    const pane = (x,s,y,w,l,h,tint) => glazing.push([x,y,-s,w,h,l,tint]);
    line(-315,-164,-315,164,236,apron,-.12);
    // Slabs, expansion joints, protected service lanes and stand boxes.
    for(let x=-428;x<=-207;x+=9) line(x,-164,x,164,.09,0x63666b,-.097);
    for(let s=-162;s<=162;s+=9) line(-431,s,-197,s,.095,0x63666b,-.097);
    for(const x of [-391,-253]) {
      line(x,-161,x,161,10,0x646770,-.085);
      for(const d of [-4.6,4.6]) line(x+d,-161,x+d,161,.23,white,-.047);
      for(let s=-160;s<158;s+=10) line(x,s,x,s+4,.22,white,-.049);
    }
    // Continuous ribbon windows with two levels, spandrels and lit counters.
    box(-450,0,11,80,313,23,steel);
    box(-411,0,4,7,313,8,navy);
    for(let i=-15;i<=15;i++) {
      const s=i*10;
      box(-407,s,4,1,9.7,6,0x35404a);
      if (i%3) {
        box(-405.94,s,3.5,.4,7.45,5.3,navy);
        for (const d of sides) {
          pane(-405.71,s+1.84*d,3.7,.1,3.41,4,0x3e5960);
          pane(-405.51,s+1.84*d,3.35,.33,3.41,.26,0xdda444);
        }
        pane(-405.4,s,5.7,.32,7.6,.18,0xffdb9f);
      }
      box(-406.4,s,4,1,8.9,5,0x747c81);
      for(const h of [10,16]) {
        pane(-409,s,h,3,9.82,5, [0x253c4c,0x325466,0x3e6171,0x24384c][(i+15+(h===10?1:0))%4]);
        // Alternating depths of glass and reflected ceiling strips.
        pane(-407.47,s,h+1.53,.18,9.4,.24,0xc2e6f3);
        box(-407.45,s,h,.3,.21,5,silver);
        if((i+16+h)%3) pane(-407.32,s-2,h-.8,.26,4.35,1.85, (i+h)%2?0xcda372:0xf0d6a3);
      }
      box(-407.1,s-5,13.4,2,.48,13.7,whiteMetal);
    }
    for(const h of [7.3,13,19.1]) box(-407,0,h,6,313,.7,whiteMetal);
    // Glazed roof ridges and overhanging eaves vary in height over the gates.
    for(let k=-7;k<=7;k++) {
      const s=21*k, roof=23.3+Math.cos(k*.9)*1.6;
      box(-445,s,roof,106,20.92,1.25,whiteMetal);
      box(-436,s,roof+.82,54,7.2,.54,0x3c6477);
      box(-392.1,s,roof-.4,1,20.9,1.9,0xe2e7e8);
      box(-400,s,roof-1.45,16,1.3,.82,steel);
      box(-396,s,.5+roof/2,1.05,1.05,roof,whiteMetal);
      pane(-392.4,s,roof-1.35,.32,18.9,.13,0xffdb9e);
      box(-463,s-7,roof+1.2,15,4,1.62,silver);
      for (let i=-1;i<=1;i++) box(-463+4.4*i,s-7,roof+2,3,3,.32,steel);
    }
    // Raise the airport name above the eaves even from the cockpit eye point.
    box(-393,0,30.8,4,86,10.5,navy);
    sign(-390.9,0,6,Math.PI/2,84,10,25.75);
    for(const s of [-42,42]) light(-393,s,36.2,red,.51,9);
    for(let s=-40;s<=40;s+=8) box(-393,s,24.3,1.2,.7,3.9,silver);
    // Fixed contact shadows under the canopy and the low service equipment.
    line(-401,-156,-401,156,13,0x596169,-.091);
    line(-395,-156,-395,156,5,0x767b80,-.09);
    // Enclosed glass passenger bridges, paired bogies and docking guidance.
    for (let k=-1;k<=1;k++) {
      const s = k*94;
      for(const dir of sides) {
        line(-376,s+dir*41,-278,s+dir*41,.39,safety,-.04);
        line(-376,s+dir*41,-376,s+dir*28,.36,safety,-.04);
        line(-376,s+dir*27,-367,s+dir*27,.29,safety,-.04);
        for(let j=0;j<7;j++) line(-376+j*2,s+dir*41,-369+j*2,s+dir*34,.33,safety,-.04);
      }
      line(-375,s,-261,s,.93,0x4c5153,-.035);
      line(-375,s,-261,s,.44,yellow,-.01);
      for(const x of [-345,-350,-355]) line(x,s-3.5,x,s+3.5,.49,yellow,.006);
      for (let x=-273;x>-336;x-=12) light(x,s,-.002,green,.24,3,true);
      for(let j=0;j<7;j++) line(-393+1.1*j,s+15,-393+1.1*j,s+21,.64,white,-.016);
      const b=s-13;
      line(-405,b,-365,b,6.7,0x646768,-.056);
      line(-405,b,-365,b,4.7,0x54595c,-.053);
      box(-386.5,b,6.5,41,5,4,steel);
      box(-386.5,b,6.7,40,5.2,2.6,0x23394a);
      box(-386.5,b,8.6,41.7,5.5,.48,whiteMetal);
      box(-386.5,b,5,41.7,5.5,.4,whiteMetal);
      for(let j=0;j<10;j++) {
        box(-367.7-j*4,b,6.6,.22,5.44,3.7,whiteMetal);
        pane(-369.4-j*4,b,7.4,3.1,5.28,.21,0xf5dea5);
      }
      for (const x of [-399,-377]) box(x,b,2.4,1.5,1.6,5,silver);
      box(-369,b,5.8,6.7,6.7,5.4,whiteMetal);
      box(-369,b,6.3,6.9,6.95,2,navy);
      box(-369,b+4,5.5,5.7,2.5,4.45,0x353c40);
      for (let j=0;j<5;j++) box(-369,b+3.17+j*.48,5.5,5.99,.21,4.7,0x252c30);
      pane(-365.42,b,6.9,.25,5.7,.19,0xffdeaa);
      box(-365.42,b,4.6,.18,6.68,.53,0xe7a52d);
      for(let j=-3;j<=3;j++) box(-365.24,b+j,4.61,.15,.36,.55,navy);
      box(-369,b,2.15,1.9,2.1,4.15,steel);
      for(const dx of [-1,1]) box(-369+dx,b,.69,1.1,3.8,1.55,0x303235);
      box(-373,s,4,1.1,.41,8,steel);
      box(-373,s,3.85,1.3,3,2,0x16252d);
      for(const d of [-.64,0,.64]) pane(-372.32,s+d,3.79,.11,.31,1.19,green);
      box(-373,s,7,1.3,8.4,3.8,0x172526);
      sign(-372.3,s,7+k+1,Math.PI/2,8.1,3.4,5.26);
      for (const x of [-376,-352,-330,-304]) for (const dir of sides) {
        box(x,s+dir*40,.18,.86,.86,.4,0x3a3b3b);
        box(x,s+dir*40,.72,.43,.43,.98,0xff761f);
        box(x,s+dir*40,.92,.445,.445,.19,white);
      }
    }
    // Equipment and apron service traffic sit outside the 82 metre stand.
    for (const s of [-141,-47,47,141]) {
      box(-312,s,15,.72,.72,30,silver);
      box(-312,s,30,2,10,1.6,navy);
      for(let j=-4;j<=4;j+=2) light(-311.2,s+j,30,0xffefd3,1.05,15);
      const paint = s>0 ? 0xd79e30 : 0x278086;
      line(-344,s,-328,s,4.1,0x606166,-.044);
      line(-367,s,-351,s,2.7,0x606166,-.044);
      box(-336,s,1.9,13,3.1,3.25,whiteMetal);
      box(-336,s,2.4,13.17,3.18,1.69,navy);
      box(-336,s,.91,13.21,3.21,.69,paint);
      for(let j=-5;j<=5;j+=2) box(-336+j,s,2.4,.28,3.22,1.81,whiteMetal);
      for(const x of [-340,-332]) box(x,s,.55,1.48,3.35,1.33,0x1d2022);
      for(let j=0;j<4;j++) {
        box(-353-j*4,s,.5,3.8,2,.79,steel);
        box(-353-j*4,s,1.58,3,1.95,1.44,j%2 ? silver : whiteMetal);
        box(-353-j*4,s,1.77,3.1,2,.32,paint);
      }
    }
    // Two lead-ins are arced where they meet the parallel taxiway.
    line(-177,0,-222,0,34,pavement,-.105);
    line(-213,0,-262,0,.48,yellow,-.021);
    for (const side of sides) {
      line(-181,side*33,-213,0,29,pavement,-.111);
      let x=-180, z=side*32;
      for(let k=1;k<=12;k++) {
        const a=k*Math.PI/24, u=-212+32*Math.cos(a), v=side*32*(1-Math.sin(a));
        line(x,z,u,v,.47,yellow,-.037);
        if (!(k%4)) light(u,v,-.013,green,.27,3,true);
        x=u; z=v;
      }
    }
    for(const x of [-224,-240]) light(x,0,-.012,green,.27,3,true);
  }

  // A single atlas for runway exits and the red hold-short signs facing the apron.
  const signs = texture(512, 1024, (g,w) => {
    g.scale(2,1);
    w/=2;
    g.fillStyle='#17191c'; g.fillRect(0,0,w,1024);
    g.textAlign='center'; g.font='bold 45px Arial';
    for (let i=0; i<5; i++) {
      g.fillStyle='#ffd027'; g.fillRect(3,64*i+3,w-6,58);
      g.fillStyle='#17191c'; g.fillText('N'+(i+1)+'  ↗',128,64*i+48);
    }
    g.fillStyle='#be2921'; g.fillRect(3,323,w-6,58);
    g.fillStyle='white'; g.fillText(labels.join('–'),128,368,232);
    if (arrival) {
      const name = {HND:'TOKYO HANEDA', NRT:'TOKYO NARITA', KIX:'OSAKA KANSAI',
        FUK:'FUKUOKA', CTS:'NEW CHITOSE', OKA:'OKINAWA NAHA'}[code];
      g.save();
      g.fillStyle='#123d4a'; g.fillRect(0,384,w,64);
      g.fillStyle='#ffcb60'; g.fillRect(6,390,53,52);
      g.scale(.52,1);
      g.fillStyle='#17353b'; g.font='800 40px Arial'; g.fillText(code,62,430,92);
      g.fillStyle='#f5f2e5'; g.font='600 39px Arial'; g.fillText(name,302,430,341);
      g.restore();
      for(let k=0;k<3;k++) {
        const y=448+64*k;
        g.fillStyle='#ffcc33';g.fillRect(3,y+2,w-6,60);
        g.save();g.scale(1.55,1);g.font='bold 44px Arial'; g.fillStyle='#192029'; g.fillText('S'+(k+1),82,y+48); g.restore();
        g.fillStyle='#ffcd24';g.fillRect(3,y+194,w-6,60);
        g.fillStyle='#192029';g.fillText('↖  S'+(k+1),127,y+240);
      }
    }
  });
  const panels = [], uv = [], index = [];
  function sign(x,s,row,angle,width=6.5,height=1.64,base=.08) {
    const u=Math.cos(angle)*width/2, v=Math.sin(angle)*width/2;
    const n=panels.length/3;
    panels.push(x-u,base,-s+v, x+u,base,-s-v, x+u,base+height,-s-v, x-u,base+height,-s+v);
    const a=1-(row+1)/16;
    uv.push(0,a,1,a,1,a+.0625,0,a+.0625);
    index.push(n,n+1,n+2,n,n+2,n+3);
  }
  for (const [i,s] of stops.entries()) {
    sign(48,s-24,i,-.47);
    sign(96,s+23,5,Math.PI/2);
    box(95.87,s+23,.90,.24,6.5,1.64,0x48494b);
    for (const dx of [-2,2]) {
      box(48+dx*.89,s-24-dx*.45,-.26,.18,.18,.8,0x4a4a43);
      box(96,s+23+dx,-.26,.18,.18,.8,0x4a4a43);
    }
  }
  if (arrival) {
    satellite();
    for (const [i,s] of arrivals.entries()) {
      sign(-48,s-24,10+i,.47);
      sign(-96,s+23,5,-Math.PI/2);
      box(-95.87,s+23,.9,.24,6.5,1.64,0x48494b);
      for (const dx of [-2,2]) {
        box(-48+dx*.89,s-24+dx*.45,-.26,.18,.18,.8,0x4a4a43);
        box(-96,s+23+dx,-.26,.18,.18,.8,0x4a4a43);
      }
    }
  }
  // Painted runway IDs either side of the lead-in, facing the incoming crew.
  for (const [mirror, junctions] of [[1,stops],[-1,arrival ? arrivals : []]]) {
    for (const s of junctions) for (const side of sides) {
      const x=99*mirror, a=s+side*8, n=panels.length/3;
      panels.push(x+2.1*mirror,-.027,-a+5*mirror, x+2.1*mirror,-.027,-a-5*mirror,
        x-2.1*mirror,-.027,-a-5*mirror, x-2.1*mirror,-.027,-a+5*mirror);
      uv.push(0,10/16,1,10/16,1,11/16,0,11/16);
      index.push(n,n+1,n+2,n,n+2,n+3);
    }
  }
  function batch(vertices, attribute, data, size, ids, material) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geo.setAttribute(attribute,new THREE.Float32BufferAttribute(data,size));
    geo.setIndex(ids);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo,material);
    mesh.receiveShadow=true;
    root.add(mesh);
  }
  batch(points,'color',colors,3,indices,materials.markings);
  batch(panels,'uv',uv,2,index,new THREE.MeshBasicMaterial({map:signs,toneMapped:false}));
  function instances(list,geometry,material) {
    const mesh = new THREE.InstancedMesh(geometry,material,list.length);
    const m = new THREE.Matrix4();
    list.forEach(([x,y,z,w,h,l,tint],i)=>{
      mesh.setMatrixAt(i,m.makeScale(w,h,l).setPosition(x,y,z));
      mesh.setColorAt(i,color.set(tint));
    });
    root.add(mesh);
  }
  instances(fixtures,new THREE.BoxGeometry(),materials.fixtures);
  if (glazing.length) instances(glazing,new THREE.BoxGeometry(),materials.bulbs);
  instances(bulbs,new THREE.OctahedronGeometry(1,0),materials.bulbs);
  const glow = halo(glows);
  root.add(glow);
  return glow;
}
