// The course keeps its existing centre and trigger radii. The rim and medals
// use two small painted textures, shared by every checkpoint of a flight.
import * as THREE from 'three';

function surface(width,height,draw) {
  const canvas=document.createElement('canvas');
  canvas.width=width; canvas.height=height;
  draw(canvas.getContext('2d'));
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  return new THREE.MeshBasicMaterial({ map, fog:false, toneMapped:false });
}

function rim(boost) {
  return surface(1024,128,g=>{
    const shine=g.createLinearGradient(0,0,0,64);
    const colors=boost
      ? ['#1f89bd','#60eeff','#faffff','#49dfff','#2faff2','#19549a']
      : ['#e58522','#ffd14e','#fffbd1','#ffeb87','#ffb332','#cb6210'];
    colors.forEach((c,i)=>shine.addColorStop(i/5,c));
    for (let side=0; side<2; side++) {
      g.save(); g.translate(0,side*128); if (side) g.scale(1,-1);
      g.fillStyle=shine; g.fillRect(0,0,1024,64);
      for (let i=0; i<16; i++) {
        g.fillStyle = i%4===0 ? '#18434a' : '#fff6d2';
        g.fillRect(i*64-3,0,6,64);
        if (i%4===0) {
          g.fillStyle='#fff';
          g.fillRect(i*64+4,0,5,64);
          g.fillRect((i*64+1015)%1024,0,5,64);
        }
      }
      g.restore();
    }
  });
}

export function courseArt() {
  const coin=surface(256,256,g=>{
    const gradient=g.createLinearGradient(65,0,190,256);
    ['#fff7c4','#ffd951','#ffb02c','#ffe17c','#f3921c'].forEach((c,i)=>gradient.addColorStop(i/4,c));
    g.fillStyle=gradient; g.fillRect(0,0,256,256);
    for(const [r,c,w] of [[123,'#fffbaf',7],[103,'#ba6414',6],[97,'#fff4a6',4]]) {
      g.strokeStyle=c; g.lineWidth=w;
      g.beginPath(); g.arc(128,128,r,0,2*Math.PI); g.stroke();
    }
    g.translate(41,49); g.scale(2.73,2.73);
    g.fillStyle='#ad5514';
    g.beginPath(); g.arc(44,13,8,0,2*Math.PI); g.fill();
    g.fill(new Path2D('M1 17c14 0 24 4 29 11C39 23 51 19 64 19 50 24 42 31 35 38 27 48 20 53 7 54c10-5 14-11 14-17C20 30 11 22 1 17Z'));
  });
  const coinGeo=new THREE.CylinderGeometry(7,7,1.6,32);
  // Cylinder caps face the player at the start of a spin.
  coinGeo.rotateX(Math.PI/2);
  return { coinGeo, coinMat:coin, ringGeo:new THREE.TorusGeometry(60,4,16,96), ringMat:rim(false), boostMat:rim(true) };
}

// Intersection of the current velocity ray with the checkpoint plane.
// This cue is advisory. Actual scoring still uses the position on crossing.
export function intercept(ac,ring) {
  const rate=ac.vel.dot(ring.n);
  if (rate<=0) return null;
  const seconds=ring.c.clone().sub(ac.pos).dot(ring.n)/rate;
  if (seconds<=0 || seconds>22) return null;
  const point=ac.pos.clone().addScaledVector(ac.vel,seconds);
  return { point, offset:point.distanceTo(ring.c) };
}

export function aimCue(g,camera,x,y,radius,w,h,prediction,color) {
  g.save();
  g.lineCap='round';
  g.translate(x,y);
  const r=radius+8;
  for (let k=0;k<4;k++) {
    g.rotate(Math.PI/2);
    g.beginPath(); g.arc(0,0,r,-.21,.21);
    g.moveTo(r,0); g.lineTo(r+4,0);
    g.strokeStyle='rgba(6,38,50,.56)'; g.lineWidth=4; g.stroke();
    g.strokeStyle=color; g.lineWidth=2; g.stroke();
  }
  if (prediction) {
    const p=prediction.point.project(camera);
    const tx=(p.x+1)*w/2-x, ty=(1-p.y)*h/2-y;
    if (p.z<1 && Math.hypot(tx,ty)<Math.min(w,h)*.37) {
      // A flight path marker with two wings. It follows velocity, not pitch.
      g.translate(tx,ty);
      g.beginPath(); g.arc(0,0,4,0,Math.PI*2);
      g.moveTo(-12,0); g.lineTo(-4,0); g.moveTo(4,0); g.lineTo(12,0);
      g.moveTo(0,-4); g.lineTo(0,-9);
      g.strokeStyle='#113139bb'; g.lineWidth=4; g.stroke();
      g.strokeStyle=prediction.onTarget ? '#97ffe3' : '#fff'; g.lineWidth=2; g.stroke();
    }
  }
  g.restore();
}
