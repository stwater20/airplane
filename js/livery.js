// All three skins use the same paint. Redraw only on a livery change.
// Body UVs run around the circumference (U) and from nose to tail (V).
import * as THREE from 'three';

function surface(w, h, color = true) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const map = new THREE.CanvasTexture(canvas);
  if (color) map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = false;
  map.anisotropy = 8;
  return map;
}

function gradient(g, x, y, x1, y1, stops) {
  const paint = g.createLinearGradient(x, y, x1, y1);
  for (const [t, color] of stops) paint.addColorStop(t, color);
  return paint;
}

function panel(g, x, y, w, h, r, fill, stroke, width) {
  g.beginPath(); g.roundRect(x, y, w, h, r);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); }
}

function stripe(g, path, color, width) {
  g.lineWidth = width; g.strokeStyle = color;
  g.stroke(new Path2D(path));
}

// Unwrap each side in metres. The top and bottom seams are at ±π.
function bodySide(map, side) {
  const { width, height } = map.image;
  const g = map.image.getContext('2d');
  g.save();
  g.setTransform(0, height / 40, -side * width / (4 * Math.PI), 0,
    (side > 0 ? .25 : .75) * width, 19.2 * height / 40);
  g.beginPath(); g.rect(-19.2, -Math.PI, 40, 2 * Math.PI); g.clip();
  return g;
}

function titles(g, side, z, y, h, text, color, max) {
  g.save();
  g.translate(z, y); g.scale(-side * h / 100, h / 100);
  g.font = 'bold 100px "Helvetica Neue", Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(text, 0, 0, max * 100 / h);
  g.restore();
}

function cabin(map, glow, side, type, base, dark, accent) {
  const g = bodySide(map, side), night = bodySide(glow, side);
  const biz = type === 'biz', wide = type === 'wide';
  g.fillStyle = gradient(g, 0,-3.14,0,3.14,[
    [0,'#fffef5'],[.36,'#fcfcf8'],[.6,'#e5edf1'],[.83,'#becdd6'],[1,'#98adb8']
  ]);
  g.fillRect(-20,-3.2,42,6.4);
  night.fillStyle = '#000'; night.fillRect(-20,-3.2,42,6.4);

  // The gold pinstripe opens into a mint ribbon at the rear passenger door.
  const ribbon = 'M-20 .42 C-16 1.19 -11 1.12 -5 1.12 C6 1.12 11.93 1.2 14.95 -3.3';
  g.fillStyle = gradient(g, 0,-2.5,0,3,[[0,accent],[.5,base],[1,dark]]);
  g.fill(new Path2D(ribbon+' H22 V4 H-20Z'));
  g.fillStyle = accent;
  g.fill(new Path2D('M1 1.05 Q12.6 1.95 15 -3.3 H19 Q13 1.68 1 1.05Z'));
  g.fillStyle = gradient(g,-18,0,14,0,[[0,'#cf8441'],[.45,'#ffdf9a'],[1,'#ff944d']]);
  g.fill(new Path2D(ribbon+' H14.07 C11.86 .92 6.3 .91 -5 .93 C-11 1 -16.4 1.01 -20 .38Z'));
  // Skin joints, cargo hatches and the dark seal of the radome.
  for (let z = -14.7; z <= 18; z += 3.6) {
    g.fillStyle = '#40586624'; g.fillRect(z,-3.2,.016,6.4);
  }
  stripe(g,'M-18.35 -3.2 Q-18 -.4 -17.25 3.2','#45576080',.035);
  if (side > 0) for (const z of [-11.5, 6.8]) {
    panel(g,z,.62,2.46,1.45,.13,null,'#30455490',.031);
    panel(g,z+1,.74,.46,.11,.04,'#4a5a64ad');
  }

  // The six panes follow the changing radius of the nose, converging on top.
  const glass = gradient(g,-17.5,-1.04,-15.7,-2.32,[
    [0,'#07182b'],[.47,'#163449'],[.7,'#46758a'],[1,'#112136']
  ]);
  g.lineJoin = 'round';
  for (const path of [
    'M-17.82 -3.2 L-17.36 -1.81 L-16.46 -2.05 L-16.73 -3.2Z',
    'M-17.28 -1.69 L-16.34 -1.08 L-15.91 -1.66 L-16.36 -1.99Z',
    'M-16.2 -1.03 L-15.21 -.83 L-15.12 -1.43 L-15.82 -1.63Z'
  ]) {
    const pane = new Path2D(path);
    g.strokeStyle = '#485e6c'; g.lineWidth = .055; g.stroke(pane);
    g.fillStyle = glass; g.fill(pane);
    night.fillStyle = '#090909'; night.fill(pane);
  }
  stripe(g,'M-17.76 -3.2 L-17.25 -1.86 M-17.11 -1.67 L-16.36 -1.18','#d3f9ff83',.048);
  stripe(g,'M-16.69 -3.15 L-17.82 -3.15','#ebf2f2',.066);
  panel(g,-16.75,-.38,.24,.18,.065,'#7893a5','#455d6c',.03);

  const doors = biz ? [-13.6] : wide ? [-13.6,-5.6,4.2,11.65] : [-13.6,-.41,.66,11.65];
  for (const z of doors) {
    const exit = Math.abs(z)<1;
    const top = exit ? -1.2 : -1.66, w = exit ? .8 : 1.02;
    panel(g,z-w/2,top,w,.4-top,.15,'#f4f7f5','#5f7882',.045);
    panel(g,z-.16,-.69,.32,.38,.13,'#263c4d','#9bafb1',.04);
    panel(g,z-.16,-.1,.32,.068,.025,'#455764');
    panel(g,z-.15,top+.12,.30,.053,.02,'#e36e36');
    panel(g,z-.3,.29,.6,.045,.01,'#a7b5be');
  }
  const seats = biz ? 11 : wide ? 43 : 35;
  const ww = biz ? .79 : wide ? .295 : .38, wh = biz ? .81 : wide ? .41 : .51;
  const reflection = gradient(g,0,-.75,0,-.16,[[0,'#89bace'],[.39,'#223b51'],[1,'#0d1a2d']]);
  for (let i = 0; i < seats; i++) {
    const z = -12.35 + (biz ? 20.4 : 23) * i / (seats-1);
    if (doors.some(d => Math.abs(z-d) < .83)) continue;
    const x = z-ww/2, y = -.46-wh/2;
    panel(g,x,y,ww,wh,ww*.45,reflection,'#a5b6bb',.052);
    panel(g,x+.035,y+.05,ww-.07,wh-.09,ww*.36,null,'#0c243b9c',.027);
    panel(night,x,y,ww,wh,ww*.45, i%9===1 ? '#262626' : i%5===3 ? '#999' : '#fff');
  }
  titles(g,side,wide ? -9.55 : -7.62,-1.38, wide ? .87 : 1.14,'SecTools Airlines','#004943',wide ? 6.1 : 10.02);
  titles(g,side,biz ? 6.86 : 9.72,-1.06,.36,wide ? 'ST-777' : biz ? 'ST-012' : 'ST-0123','#183846',1.82);
  g.restore(); night.restore();
}

function fin(map, logo, base, dark, accent) {
  // Surface coordinates are z = 10..23, y = 10..0 on both faces.
  const g = map.image.getContext('2d');
  g.setTransform(map.image.width / 13,0,0,map.image.height / 10,-10*map.image.width/13,0);
  g.fillStyle = gradient(g,16,1,19,8,[[0,accent],[.37,base],[1,dark]]);
  g.fillRect(10,0,13,10);
  g.fillStyle = gradient(g,17,0,22,0,[[0,'#cb7433'],[.62,'#ffdc91'],[1,'#ffa653']]);
  g.fill(new Path2D('M11 0 H23 V1.88 L18.42 1.76 L14.1 7.83 L12.1 7.4 L16 1.4Z'));
  stripe(g,'M19.96 1.3 L18.99 7.8 H14.5','#06293688',.047);
  stripe(g,'M20.02 1.32 L19.05 7.8','#d4f7eb55',.035);
  g.fillStyle = accent;
  g.fill(new Path2D('M13 9 Q18.5 7.1 22 5.63 V6.66 Q17.6 7.94 13 9Z'));
  g.drawImage(logo.image,16.8,3.09,3.32,3.48);
}

function wing(map, base, dark, wide) {
  // Span stations use arc length, including the upturned tip.
  const g = map.image.getContext('2d');
  g.setTransform(map.image.width/20,0,0,map.image.height/5,0,0);
  g.fillStyle = gradient(g,0,0,0,5,[
    [0,'#8ca1ac'],[.021,'#faffff'],[.068,'#b3c6d2'],[.074,'#768892'],
    [.084,'#e5edf0'],[.26,'#dde6ea'],[.29,'#bacbd4'],[.62,'#b4c6d0'],
    [.63,'#d5e0e6'],[.79,'#d7dfe3'],[.8,'#acbdc6'],[1,'#f5f7f2']
  ]);
  g.fillRect(0,0,20,5);
  for (const y of [.49,1.38,3.18,3.94,4.86]) {
    g.fillStyle = '#344856a0'; g.fillRect(0,y,20,.036);
    g.fillStyle = '#ffffffb0'; g.fillRect(0,y+.036,20,.024);
  }
  for (let i=0;i<15;i++) {
    const x = 1.55 + i*1.02;
    g.fillStyle = i%3===1 ? '#5d768388' : '#526c7a45';
    g.fillRect(x,.42,.022,i%3===1 ? 4.56 : 3.52);
    if (i % 2) panel(g,x-.69,2.89,.36,.16,.06,null,'#6f84926b',.019);
  }
  for (const x of [1.57,4.15,8.28,12.55]) {
    g.fillStyle = '#485c68'; g.fillRect(x,3.16,.044,1.84);
    g.fillStyle = '#fbf8e6'; g.fillRect(x+.044,3.16,.046,1.84);
  }
  for (const x of [3,8.32,13.1]) {
    titles(g,1,x,3.35,.15,'NO STEP','#354c59',1);
  }
  const tip = wide ? 17.75 : 16.7;
  g.fillStyle = gradient(g,tip,0,20,5,[[0,base],[1,dark]]);
  g.fillRect(tip,0,4,5);
  g.fillStyle = '#ffb05f';
  g.fillRect(tip,0,.22,5); g.fillRect(19.34,0,.66,5);
  g.fillStyle = '#fff5d5'; g.fillRect(tip-.06,0,.06,5);
  g.fillStyle = gradient(g,0,0,3.5,0,[[0,'#1832479c'],[1,'#18324700']]);
  g.fillRect(0,0,3.5,5);
}

export function skins(type, logo) {
  const body = surface(1024,2048), windows = surface(512,1024,false);
  const tail = surface(512,512), wingMap = surface(1024,512);
  let last;
  function repaint(color) {
    if (color === last) return;
    last = color;
    const paint = new THREE.Color(color);
    const base = paint.getStyle();
    const dark = paint.clone().multiplyScalar(.47).getStyle();
    const accent = paint.clone().lerp(new THREE.Color(0x9decd3),.29).getStyle();
    for (const side of [1,-1]) cabin(body,windows,side,type,base,dark,accent);
    fin(tail,logo,base,dark,accent);
    wing(wingMap,base,dark,type==='wide');
    for (const t of [body, windows, tail, wingMap]) t.needsUpdate = true;
  }
  return { body, windows, tail, wingMap, repaint };
}
