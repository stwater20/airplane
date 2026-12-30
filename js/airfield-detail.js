// Local coordinates are metres to the right and metres along the published heading.
// Keep the vertices near their runway origin even on the far side of the map.
import * as THREE from 'three';
import { halo, snowy } from './snow.js?v=20261230132949';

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
  const fixtures = [], bulbs = [], glows = [];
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
  line(180,-last-17,180,last+17,34,pavement,-.12);
  line(180,29-last,180,last-29,.48,yellow,-.07);
  for (let s = -last; s <= last; s += 30) {
    light(180,s,-.045,green,.2,3,true);
    if (!stops.some(t => Math.abs(t-s)<25)) for (const x of [162,198]) light(x,s,.17,blue,.27,4);
  }
  for (let i = 0; i < stops.length; i++) {
    const s = stops[i];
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
    for (let x=43; x<150; x+=16) light(x,s,-.03,green,.24,3,true);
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
  // From the remote stand toward November. Leave the boarding crew's painted
  // stand and stop line unobstructed.
  const join = code === 'TSA' ? -.50*half : stops[1];
  const bend = -.468*half;
  line(180,join,230,bend,28,pavement,-.135);
  line(180,join,230,bend,.5,yellow,-.06);
  line(230,bend,324,-.475*half,.48,yellow,-.32);
  for (const s of [0,stops[3]]) {
    line(180,s,227,s,30,pavement,-.135);
    line(180,s,227,s,.5,yellow,-.06);
    line(227,s,415,s,.5,yellow,-.32);
  }

  // Service lane and hatched equipment pads behind the remote stand. The
  // access road runs beyond the boarding vehicles and the tail of the aircraft.
  const rim = -half*.5 - 43;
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
      if (side>0 && stops.some(t=>Math.abs(t-s)<18)) continue;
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
  // A single atlas for runway exits and the red hold-short signs facing the apron.
  const signs = texture(256, 512, (g,w) => {
    g.fillStyle='#17191c'; g.fillRect(0,0,w,512);
    g.textAlign='center'; g.font='bold 45px Arial';
    for (let i=0; i<5; i++) {
      g.fillStyle='#ffd027'; g.fillRect(3,64*i+3,w-6,58);
      g.fillStyle='#17191c'; g.fillText('N'+(i+1)+'  ↗',128,64*i+48);
    }
    g.fillStyle='#be2921'; g.fillRect(3,323,w-6,58);
    g.fillStyle='white'; g.fillText(labels.join('–'),128,368,232);
  });
  const panels = [], uv = [], index = [];
  function sign(x,s,row,angle) {
    const u=Math.cos(angle)*3.25, v=Math.sin(angle)*3.25;
    const n=panels.length/3;
    panels.push(x-u,.08,-s+v, x+u,.08,-s-v, x+u,1.72,-s-v, x-u,1.72,-s+v);
    const a=1-(row+1)/8;
    uv.push(0,a,1,a,1,a+.125,0,a+.125);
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
  instances(bulbs,new THREE.OctahedronGeometry(1,0),materials.bulbs);
  const glow = halo(glows);
  root.add(glow);
  return glow;
}
