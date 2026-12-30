// 駕駛艙。窗框與遮光罩共用一份幾何，靜態面板與即時儀表各用一張貼圖。
import * as THREE from 'three';
import { GEAR_H, FLAP_NAMES, flightEmblem } from './aircraft.js?v=20261230132949';
import { COASTLINES, toWorld } from './geo.js?v=20261230132949';

const RAD = Math.PI / 180, KT = 1.94384;
const WHITE = '#ebf5ff', GREEN = '#70ffad', CYAN = '#65e0ff', GOLD = '#ffce66', MAG = '#ff79f5';
const W = 320, H = 246, STRIP = 46;
const coasts = Object.values(COASTLINES).map(ps => ps.map(p => toWorld(...p)));

function surface(width, height, live = false) {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  if (live) { map.generateMipmaps = false; map.minFilter = THREE.LinearFilter; }
  return { map, g: c.getContext('2d', { alpha:false }) };
}

function gradient(g, y, h, ...colors) {
  const fill = g.createLinearGradient(0, y, 0, y+h);
  colors.forEach((col, i) => fill.addColorStop(i/(colors.length-1), col));
  return fill;
}

function box(g, x, y, w, h, paint, r = 0) {
  g.fillStyle = paint;
  if (!r) { g.fillRect(x,y,w,h); return; }
  g.beginPath(); g.roundRect(x,y,w,h,r); g.fill();
}

function line(g, x, y, x1, y1, color, width = 2) {
  g.strokeStyle = color; g.lineWidth = width;
  g.beginPath(); g.moveTo(x,y); g.lineTo(x1,y1); g.stroke();
}

function label(g, text, x, y, size, color = WHITE, align = 'center', width = 400) {
  g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle';
  g.font = 'bold '+size+'px ui-monospace, Menlo, monospace';
  g.fillText(text,x,y,width);
}

function arc(g,x,y,r,a,b,color,w) {
  g.strokeStyle=color; g.lineWidth=w; g.beginPath(); g.arc(x,y,r,a*RAD,b*RAD); g.stroke();
}

// 以螢幕上的投影位置、距機長座的深度建立各曲面。切換視角或加速改變 FOV 時
// 只需縮放相機底下的 group，避免儀表跟著視角變寬而縮小、滑出畫面。
function batch(width,height,map,uvScale=1) {
  const xyz = [], attrs = [], index = [];
  function vertex(x,y,d,a,b) {
    xyz.push((2*x-width)*d/height,(height-2*y)*d/height,-d);
    if (map) attrs.push(uvScale*a/map.image.width,1-uvScale*b/map.image.height);
    else attrs.push(a.r,a.g,a.b);
  }
  function quad(a,b,c,d) {
    const n = xyz.length/3;
    vertex(...a); vertex(...b); vertex(...c); vertex(...d);
    index.push(n,n+1,n+2,n+2,n+3,n);
  }
  function tile(x,y,w,h,d,u,v,uw,vh) {
    quad([x,y,d,u,v],[x+w,y,d,u+uw,v],[x+w,y+h,d,u+uw,v+vh],[x,y+h,d,u,v+vh]);
  }
  // 沿截面放樣。截面節點依序為投影偏移、深度與表面顏色。
  function sweep(section, point, steps) {
    let prev;
    const colors = section.map(p => new THREE.Color(p[2]));
    for (let i=0;i<=steps;i++) {
      const row = section.map(([s,d],j) => [...point(i/steps,s),d,colors[j]]);
      if (i) for (let k=1;k<row.length;k++) quad(prev[k-1],prev[k],row[k],row[k-1]);
      prev = row;
    }
  }
  function mesh() {
    const geo = new THREE.BufferGeometry();
    geo.setIndex(index);
    geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    geo.setAttribute(map ? 'uv' : 'color',new THREE.Float32BufferAttribute(attrs,map ? 2 : 3));
    return new THREE.Mesh(geo,new THREE.MeshBasicMaterial({
      side:THREE.DoubleSide, toneMapped:false, fog:false, vertexColors:!map, map:map || null
    }));
  }
  return { sweep,tile,mesh };
}

function windshield(shell,w,h,y,lip) {
  const k = Math.min(h,w*.75), narrow = w<h;
  // 機長左側的斜窗、偏右的前窗中柱，包含內裝襯條與雙層橡膠封邊。
  const seal = [
    [-.57,1.28,0x09151f],[-.5,1.18,0x111922],[-.47,1.15,0x536272],
    [-.43,1.14,0x18212c],[-.34,1.11,0x141b21],[-.31,1.08,0x667788],
    [-.25,1.06,0x4d5c6b],[-.12,1.03,0x334352],[.17,1.03,0x232e3b],
    [.23,1.04,0x171f2c],[.25,1.06,0x687789],[.32,1.1,0x304052],
    [.39,1.14,0x0c131c],[.5,1.21,0x141d27],[.53,1.24,0x09131a]
  ];
  for (const side of [-1,1]) {
    const left = side<0, start = narrow ? (left ? .07 : .93) : (left ? .17 : .79);
    const end = narrow ? (left?-.04:1.025) : (left ? .04 : .846);
    const thick = k*(left ? .086 : .061);
    shell.sweep(seal,(t,s) => {
      const corner = Math.max(0,1.35-8*t)**2 + Math.max(0,7*t-5.88)**2;
      return [w*(start+(end-start)*t) - side*s*thick*(1+.22*t+.96*corner), t*(y+lip*1.16)];
    },32);
  }
  const crown = [
    [-1.3,.88,0x0b1019],[0,.88,0x101722],[.13,.89,0x293545],[.17,.9,0x536373],
    [.26,.91,0x273542],[.5,.94,0x364453],[.74,.97,0x24303d],[.86,.99,0x101821],
    [.95,1,0x0b121a],[1,1,0x41505d]
  ];
  shell.sweep(crown,(t,s)=>[w*t,k*(.016+.048*s+.037*(2*t-1)**2)],48);
  // 遮光罩頂面、圓弧前緣、下方遮光唇與一條細窄的金屬嵌條。
  const visor = [
    [0,.98,0x111c26],[.04,.966,0x384552],[.26,.888,0x46596a],[.38,.845,0x697a88],
    [.42,.82,0x87949c],[.45,.8,0x596877],[.5,.78,0x384655],[.59,.768,0x1e2936],
    [.65,.765,0x151e29],[.69,.76,0x152234],[.72,.758,0x987955],[.75,.76,0xefd49d],
    [.78,.763,0x52463d],[.81,.771,0x141c27],[.92,.79,0x0c111b],[1,.8,0x060c12]
  ];
  shell.sweep(visor,(t,s)=>{
    const x=t*2-1, shoulder=Math.max(0,(Math.abs(x)-.65)/.35);
    return [t*w,y+lip*(s+.26*x*x+.82*shoulder**2)];
  },64);
}

// 固定細節只在進入座艙、改變尺寸時烘焙。旋鈕以外圈刻度、滾花和陰影表現深度。
function knob(g,x,y,r,angle) {
  g.save(); g.translate(x,y); g.rotate(angle);
  const disc = (a,b,fill) => {
    g.fillStyle=fill; g.beginPath(); g.arc(0,b,a,0,Math.PI*2); g.fill();
  };
  g.scale(r,r);
  disc(1.04,.18,'#0b131c');
  disc(1,0,gradient(g,-1,2,'#c5d0d1','#7f8b94','#121a21'));
  for (let j=0;j<28;j++) {
    g.rotate(Math.PI/14); box(g,-.033,.76,.066,.22,'#1b2733');
  }
  disc(.81,0,gradient(g,-1,2,'#d0d7d6','#667682','#303e4d'));
  disc(.72,0,gradient(g,-1,2,'#889aa5','#525e6b','#233242'));
  box(g,-.086,-.78,.172,.67,'#fffceb',.04);
  g.restore();
}

function panel(g,w,h,screens,units,bar) {
  const scale = g.canvas.width/w;
  g.scale(scale,scale);
  box(g,0,0,w,h+1,gradient(g,0,h,'#03070d','#344253','#3f5062','#1b2634','#0c131d'));
  const m = units, { x:x0,y,w:sw,h:sh }=screens[0];
  const x1 = screens[2].x+sw;
  for (const {x} of screens) {
    g.save(); g.translate(x+sw/2,y+sh/2);
    g.scale(sw/W,sh/H);
    const rim = (b,paint)=>box(g,-W/2-b,-H/2-b,W+2*b,H+2*b,paint,5+b*.4);
    rim(19,gradient(g,-135,275,'#0b131c','#17202c','#9aa8ae'));
    rim(17,gradient(g,-135,275,'#8193a2','#141e29','#121822'));
    rim(14,gradient(g,-135,275,'#293747','#1a2633','#303d49'));
    rim(6,gradient(g,-130,260,'#070c13','#121921','#718693'));
    rim(4,'#04090e');
    for (const xx of [-170,170]) for (const yy of [-133,133]) {
      box(g,xx-4,yy-4,8,8,'#0e151f',4);
      box(g,xx-3,yy-3,6,6,'#758592',3);
      line(g,xx-2,yy+2,xx+2,yy-2,'#0f202b',1.6);
    }
    g.restore();
  }
  if (bar) {
    const {x,y,w:bw,h:bh}=bar;
    box(g,x-m*.07,y-m*.025,bw+m*.14,bh+.05*m,'#101821',m*.02);
    for (const side of [-1,1]) {
      const left=side<0;
      const a=left?x0:x1, b=left?x:x+bw;
      for (const t of [.28,.72]) knob(g,a+(b-a)*t,y+bh*.5,m*.077,side*t*1.8);
    }
  }
  // 屏幕下方的防撞包邊與深色座艙襯板。
  const edge=y+sh+m*.104;
  box(g,0,edge,w,m*.095,gradient(g,edge,m*.095,'#0d1723','#1f2d3c','#415161','#1e2b39','#0a121c'));
  box(g,0,edge+m*.095,w,h,gradient(g,edge,m*.31,'#0b1119','#273544','#141d29'));
  const free = Math.min(x0,w-x1);
  if (free<.63*m) return;
  for (const side of [-1,1]) {
    g.save();
    g.translate(side<0?x0-.36*m:x1+.36*m, y+.48*sh);
    g.scale(m/170,m/170);
    box(g,-43,-85,86,170,'#121e29',8);
    box(g,-42,-84,84,168,gradient(g,-84,168,'#354554','#455766','#2a3747'),8);
    label(g,side<0?'DISPLAY':'AUDIO',0,-72,10);
    for (const j of [-1,1]) {
      const yy=j*36+7;
      knob(g,0,yy,21,j*.97);
      arc(g,0,yy,28,155,385,'#afc0ca',1.4);
      for (let n=0;n<=8;n++) {
        const a=(155+n*28.75)*RAD;
        line(g,Math.cos(a)*26,yy+Math.sin(a)*26,Math.cos(a)*30,yy+Math.sin(a)*30,'#e8eff4',1.6);
      }
      label(g,side<0 ? (j<0?'PFD':'ND') : (j<0?'VHF 1':'VHF 2'),0,yy+29,10);
    }
    if (free>1.65*m) {
      g.translate(side*142,0);
      box(g,-76,-85,152,170,'#111e2c',8);
      box(g,-74,-83,148,166,gradient(g,-82,164,'#273848','#415160','#243342'),7);
      if (side<0) {
        box(g,-66,-68,132,50,'#072c31',5);
        g.drawImage(flightEmblem(),-61,-61,39,39);
        g.font='bold 16px Helvetica, sans-serif'; g.fillStyle='#eaf6f3'; g.fillText('SecTools',15,-49);
        label(g,'AIRLINES',14,-34,10,'#a5efdf');
        line(g,-64,-19,64,-19,'#d09a61',2);
      } else {
        label(g,'AUTO BRAKE',0,-67,12);
        for (let j=-1;j<=1;j++) {
          box(g,j*41-18,-52,36,37,'#0e1722',5);
          box(g,j*41-15,-49,30,31,gradient(g,-50,33,'#566676','#18212b'),3);
          label(g,['LO','MED','MAX'][j+1],j*41,-33,11);
        }
      }
      for (let j=0;j<9;j++) {
        box(g,-57,3+j*7,114,5,'#5a6875',2);
        box(g,-57,2+j*7,114,4,'#091621',2);
      }
    }
    g.restore();
    const shadow = g.createLinearGradient(side<0?0:w,0,side<0?free*.87:w-free*.87,0);
    shadow.addColorStop(0,'#01070e6c'); shadow.addColorStop(1,'#02091100');
    box(g,0,0,w,h,shadow);
  }
}

function pfd(g,ac,ap,att,small) {
  const cx=151, cy=126;
  const kt=Math.round(ac.ias*KT), ft=Math.round((ac.pos.y-GEAR_H-2)*3.28084);
  const vs=Math.round(ac.vel.y*196.85/10)*10;
  label(g,ap.athr?'A/THR':'MAN',49,16,small?27:18,GREEN,'center',94);
  label(g,ap.ap ? ap.vert==='GS'?'G/S':ap.vert : '—',151,16,small?27:18,GREEN);
  label(g,ap.ap?'AP '+ap.lat:ap.appArmed?'APP':'AP OFF',260,16,small?27:18,ap.ap?GREEN:WHITE,'center',108);
  for (const x of [103,201]) line(g,x,5,x,25,'#667783',1.5);
  g.save(); g.beginPath(); g.roundRect(58,32,186,188,35); g.clip();
  g.translate(cx,cy); g.rotate(-att.bank);
  const off = att.pitch/RAD*3.85;
  box(g,-180,-540+off,360,540,gradient(g,-135,140,'#064d9d','#348adb','#5cafe8'));
  box(g,-180,off,360,540,gradient(g,0,115,'#b67a3e','#924f2d','#673522'));
  line(g,-170,off,170,off,WHITE,3);
  for (let p=-30;p<=30;p+=2.5) {
    if (!p || (small && p%5)) continue;
    const y=off-p*3.85, len=p%10===0?34:p%5===0?16:8;
    line(g,-len,y,len,y,WHITE,p%5===0?2:1.5);
    if (p%10===0 && !small) label(g,Math.abs(p),-len-15,y,14);
  }
  g.restore();
  for (const a of [-60,-45,-30,-20,-10,0,10,20,30,45,60]) {
    const theta=(a-90)*RAD, c=Math.cos(theta), s=Math.sin(theta), r=a%30?82:76;
    line(g,cx+c*88,cy+s*88,cx+c*r,cy+s*r,WHITE,2.5);
  }
  for (const side of [-1,1]) {
    const x=cx+side*25;
    for (const [color,w] of [['#10131c',10],[GOLD,5]]) {
      line(g,cx+side*67,cy,x,cy,color,w);
      line(g,x,cy-w*.5,x,cy+12,color,w);
    }
  }
  box(g,cx-5,cy-5,10,10,'#0d1620'); box(g,cx-3,cy-3,6,6,GOLD);
  for (const speed of [true,false]) {
    const x=speed?1:246, w=speed?55:73, value=speed?kt:ft, step=speed?10:100;
    const edge=speed?x+w:x, sign=speed?-1:1;
    box(g,x,33,w,186,'#25394b');
    for (let i=-5;i<=5;i++) {
      const v=(Math.round(value/step)+i)*step, y=cy+(value-v)/step*19;
      if (y<39 || y>213 || (v<0 && speed)) continue;
      line(g,edge,y,edge+sign*9,y,WHITE);
      if (!small && Math.abs(y-cy)>28 && !(v%(2*step))) label(g,v,x+w/2+sign*4,y,16,WHITE,'center',w-12);
    }
    const rw=small?w+31:w+8, left=speed?x:x+w-rw;
    box(g,left,cy-20,rw,40,GOLD,3); box(g,left+2,cy-18,rw-4,36,'#061018',2);
    label(g,value,left+rw/2,cy,small?38:26,GREEN,'center',rw-6);
  }
  label(g,'KT',30,232,small?26:19,CYAN);
  label(g,'FT',284,232,small?26:19,CYAN);
  label(g,'VS '+(vs>0?'+':'')+vs,151,232,small?27:19,Math.abs(vs)>4000?GOLD:WHITE);
}

function navigation(g,ac,ap,att,small) {
  const cx=160, cy=193, hdg=att.heading*RAD, c=Math.cos(hdg),s=Math.sin(hdg);
  const wp=ap.route[ap.wp] || ap.route[ap.route.length-1];
  const nm=Math.hypot(wp.x-ac.pos.x,wp.z-ac.pos.z)/1852;
  const range=nm<20?40:nm<70?80:nm<135?160:320;
  const k=142/(range*1852);
  function project(p) {
    const x=(p.x-ac.pos.x)*k,z=(p.z-ac.pos.z)*k;
    return [cx+x*c+z*s, cy+z*c-x*s];
  }
  g.save(); g.beginPath(); g.rect(0,32,W,186); g.clip();
  for (const coast of coasts) {
    g.beginPath();
    coast.forEach((p,i) => i?g.lineTo(...project(p)):g.moveTo(...project(p)));
    g.closePath(); g.fillStyle='#123633'; g.fill();
    g.lineWidth=1.4; g.strokeStyle='#38766f'; g.stroke();
  }
  g.setLineDash([5,5]);
  for (const r of [47,94]) arc(g,cx,cy,r,185,355,'#90a5b0',1.7);
  g.setLineDash([]); arc(g,cx,cy,142,185,355,'#b9cedb',2);
  const angle=att.heading;
  for (let a=Math.floor(angle/5)*5-75;a<=angle+75;a+=5) {
    const rad=(a-angle-90)*RAD, co=Math.cos(rad), si=Math.sin(rad);
    const radius=a%10?136:131;
    line(g,cx+co*radius,cy+si*radius,cx+co*142,cy+si*142,WHITE,2);
    if (!(a%30)) label(g,String(((a+360)%360)/10).padStart(2,'0'),cx+co*119,cy+si*119,small?20:16);
  }
  line(g,cx,cy,cx,46,'#a2f7ff80',2);
  g.strokeStyle=MAG; g.lineWidth=3; g.beginPath();
  ap.route.forEach((p,i)=>i?g.lineTo(...project(p)):g.moveTo(...project(p)));
  g.stroke();
  const [wx,wy]=project(wp);
  g.setLineDash([7,4]); line(g,cx,cy,wx,wy,GREEN,3); g.setLineDash([]);
  for (const p of ap.route) {
    const [x,y]=project(p);
    if (x<4 || x>316 || y<45 || y>208 || Math.hypot(cx-x,cy-y)<16) continue;
    g.save(); g.translate(x,y); g.rotate(Math.PI/4);
    box(g,-5,-5,10,10,p===wp ? MAG:WHITE); box(g,-2,-2,4,4,'#0a161f'); g.restore();
  }
  line(g,cx-16,cy,cx+16,cy,GOLD,4); line(g,cx,cy-17,cx,cy+15,GOLD,5);
  line(g,cx-7,cy+12,cx+7,cy+12,GOLD,4);
  label(g,range+' NM',12,195,small?20:16,CYAN,'left');
  g.restore();
  const fs=small?28:20;
  label(g,wp.name,8,17,fs,MAG,'left',99);
  label(g,nm.toFixed(nm<10?1:0)+' NM',312,17,fs,GREEN,'right',99);
  box(g,118,0,84,35,'#203647',4);
  label(g,String(Math.round(angle)%360).padStart(3,'0')+'°',160,18,small?35:26,WHITE,'center',78);
  label(g,'GS '+Math.round(Math.hypot(ac.vel.x,ac.vel.z)*KT),8,231,fs,CYAN,'left');
  label(g,'TAS '+Math.round(ac.tas*KT),310,231,fs,WHITE,'right');
}

function engines(g,ac,small) {
  const n1=20+ac.throttle*78; // 模擬器以共同油門估算雙發 N1
  for (const x of [82,238]) {
    const y=87,a=146+248*n1/100;
    arc(g,x,y,57,146,394,'#475968',9);
    arc(g,x,y,57,146,a,GREEN,8);
    arc(g,x,y,57,390,398,'#ff765f',9);
    for (let t=146;t<=394;t+=31) {
      const c=Math.cos(t*RAD),s=Math.sin(t*RAD);
      line(g,x+c*63,y+s*63,x+c*69,y+s*69,WHITE,2);
    }
    line(g,x,y,x+Math.cos(a*RAD)*52,y+Math.sin(a*RAD)*52,GREEN,4);
    box(g,x-45,y-2,90,36,'#111e2b',4);
    label(g,n1.toFixed(1),x,y+16,small?36:28,GREEN);
  }
  label(g,'N1 %',160,20,small?29:18,CYAN);
  line(g,12,134,308,134,'#426071');
  const gear=ac.gearPos>.99?'DOWN':ac.gearPos<.01?'UP':'MOVE';
  const data=[
    ['FLAPS',FLAP_NAMES[ac.flaps],Math.abs(ac.flapPos-ac.flaps)>.01?GOLD:GREEN],
    ['GEAR',gear,gear==='MOVE'?GOLD:gear==='DOWN'?GREEN:WHITE],
    ['BRK',ac.brakes?'ON':'OFF',ac.brakes?GOLD:WHITE],
    ['SPLR',ac.spoilers?'ON':'OFF',ac.spoilers?GOLD:WHITE]
  ];
  data.forEach(([key,value,color],i)=>{
    if (small && i>=2) {
      const on=i===2?ac.brakes:ac.spoilers;
      label(g,key+' '+value,i===2?77:235,216,27,on?GOLD:WHITE,'center',145);
      return;
    }
    const x=i%2*156+12,y=162+48*Math.floor(i/2);
    label(g,small&&i===0?'FLP':key,x,y,small?28:20,CYAN,'left',70);
    label(g,value,x+138,y,small?27:23,color,'right',61);
  });
}

function flightData(g,ac,ap,att,small,bar) {
  box(g,0,0,W*3,H,gradient(g,0,H,'#142738','#060f18','#030a11'));
  for (let i=0;i<3;i++) {
    g.save(); g.translate(i*W,0);
    g.beginPath(); g.rect(0,0,W,H); g.clip();
    if (i===0) pfd(g,ac,ap,att,small);
    if (i===1) navigation(g,ac,ap,att,small);
    if (i===2) engines(g,ac,small);
    g.restore();
  }
  if (!bar) return;
  box(g,0,H,W*3,STRIP,'#0a1016');
  const data=[['THR',Math.round(ac.throttle*100)+'%'],['MACH',ac.mach.toFixed(2)],
              ['G',ac.gLoad.toFixed(2)],['AOA', (ac.alpha/RAD).toFixed(1)+'°']];
  data.forEach(([name,value],i)=>{
    if (small && i>1) return;
    const x=i*(small?480:240);
    if (small) { g.save(); g.translate(x,0); g.scale(1.72,1); }
    label(g,name,small?18:x+12,H+24,small?36:29,'#a9c8cf','left');
    label(g,value,small?254:x+220,H+24,39,'#ffd790','right');
    if (small) g.restore();
    if(i) line(g,x,H+7,x,H+38,'#46535d',3);
  });
}

export class Cockpit {
  constructor(camera) {
    this.group = new THREE.Group();
    this.group.visible = false;
    camera.add(this.group);
    this.timer = 0;
  }

  layout(w,h,pro,buttons) {
    // 留出輕鬆模式底部工具列，以及專業模式觸控搖桿的下緣。
    const small=w<680, short=h<510;
    const touch=matchMedia('(pointer: coarse)').matches;
    const inset=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sb')) || 0;
    const bottom=pro ? (w<990 ? 30 : 18) : (small?120:78)+inset;
    const space=Math.max(45,h*(short ? .43 : .4)-bottom);
    const touchLimit=pro && touch ? Math.max(short ? 60 : 105,(w-405)/4.56) : Infinity;
    const clearWidth=buttons ? Math.max(160,w-120) : w;
    const sh=Math.min(h*(pro ? .273 : .226),clearWidth*(small ? .244 : .187),space*.715,touchLimit);
    const sw=sh*(small?1.17:1.32);
    const unit=sh, lip=unit*.155;
    const top=Math.min(h-bottom-sh, h*(pro ? .97 : .925)-sh);
    const hasStrip=sh>=96 || small;
    const y0=top-(hasStrip ? .3 : .16)*unit;
    const screens=[-1,0,1].map(i=>({
      x:w/2+i*(sw+.19*unit)-sw/2,y:top-y0,w:sw,h:sh
    }));
    const barW=Math.min(w*(small ? .566 : .48),unit*3.04);
    const bar=hasStrip ? { x:(w-barW)/2,y:.044*unit,w:barW,h:.136*unit } : null;
    const shell=batch(w,h);
    windshield(shell,w,h,y0-lip*.98,lip);
    for (const mesh of this.group.children) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.group.clear();
    this.staticMap?.dispose();
    const resolution=Math.min(2,2048/w,Math.max(1,1280/w));
    const baked=surface(Math.ceil(w*resolution),Math.ceil((h-y0)*resolution));
    panel(baked.g,w,h-y0,screens,unit,bar);
    this.staticMap=baked.map;
    const base=batch(w,h,baked.map);
    base.tile(0,y0,w,h-y0,.94,0,0,baked.map.image.width,baked.map.image.height);
    // 依儀表實際像素限制每次更新的紋理傳輸，保留小字邊緣。
    const ratio=Math.min(1,Math.max(.5,Math.ceil(sw*devicePixelRatio*1.15/40)/8));
    if (ratio!==this.ratio) {
      this.live?.map.dispose();
      this.live=surface(W*3*ratio,Math.ceil((H+STRIP)*ratio),true);
      this.live.g.scale(ratio,ratio);
      this.ratio=ratio;
    }
    const glass=batch(w,h,this.live.map,ratio);
    screens.forEach(({x,y,w,h},i)=>glass.tile(x,y+y0,w,h,.93,i*W+.5,.5,W-1,H-1));
    if (bar) glass.tile(bar.x,y0+bar.y,bar.w,bar.h,.925,.5,H+.5,3*W-1,STRIP-1);
    this.group.add(shell.mesh(),base.mesh(),glass.mesh());
    this.small=sw<160; this.bar=bar;
    this.width=w; this.height=h; this.pro=pro; this.buttons=buttons;
    this.timer=0;
  }

  update(dt,ac,ap,camera,show,env) {
    if (!show) { this.group.visible=false; this.timer=0; return; }
    this.group.visible=true;
    const pro=document.body.classList.contains('pro');
    const buttons=!pro && innerWidth<600 && document.body.classList.contains('btnmode') &&
      ['approach','climb'].includes(document.body.dataset.stage);
    if (this.width!==innerWidth || this.height!==innerHeight || this.pro!==pro || this.buttons!==buttons)
      this.layout(innerWidth,innerHeight,pro,buttons);
    const scale=Math.tan(camera.fov*RAD*.5);
    this.group.scale.set(scale,scale,1);
    this.timer-=dt;
    if (this.timer>0) return;
    this.timer=.085;
    const mode=env?.mode, wet=env?.rainLevel || 0;
    const tint=mode==='night'?0x798fbb:mode==='sunset'?0xffba93:mode==='dawn'?0xe6c5c2:0xffffff;
    const [shell,base,glass]=this.group.children;
    shell.material.color.setHex(tint).multiplyScalar(1-.36*wet);
    base.material.color.copy(shell.material.color);
    glass.material.color.setScalar(mode==='night' ? .76 : 1);
    flightData(this.live.g,ac,ap,ac.attitude(),this.small,this.bar);
    this.live.map.needsUpdate=true;
  }
}
