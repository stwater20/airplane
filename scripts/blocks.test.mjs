import assert from 'node:assert/strict';
import test from 'node:test';
import { centers, layout, restricted } from '../js/blocks.js';
import { AIRPORTS, toWorld } from '../js/geo.js';

const runways=Object.values(AIRPORTS).flatMap(a=>a.runways.map(r=>{
  const {x,z}=toWorld(r.lon,r.lat), yaw=r.heading*Math.PI/180;
  return {cx:x,cz:z,dirX:Math.sin(yaw),dirZ:-Math.cos(yaw),halfLen:r.length/2};
}));

test('街區可重現，每座城市保有多種建築與行道樹',()=>{
  for(const site of centers){
    const {lots,trees,lights}=layout(site,runways);
    assert.deepEqual(lots,layout(site,runways).lots);
    const kinds=new Set(lots.map(l=>l.kind));
    assert.ok(kinds.size>=7 && kinds.has('house') && kinds.has('arc'),site.id);
    assert.ok(trees.length>0 && lights.length>0);
    for(const lot of lots) {
      assert.ok([lot.x,lot.z,lot.h,lot.w,lot.d,lot.angle].every(Number.isFinite));
      assert.ok(lot.h>0 && lot.d>0 && lot.w>0);
      assert.ok(Math.hypot(lot.x,lot.z)>=139);
      assert.ok(!restricted(site.x+lot.x,site.z+lot.z,runways));
    }
  }
});

test('跑道、河岸、港池與大通公園保留淨空',()=>{
  for(const {cx,cz,dirX,dirZ,halfLen} of runways) for(const side of [-1,1]){
    const d=side*(halfLen+1500);
    assert.ok(restricted(cx+dirX*d,cz+dirZ*d,runways));
  }
  const bank=toWorld(139.799,35.712);
  for(const site of centers) for(const {x,z} of layout(site,runways).lots){
    if(site.id==='Bay') assert.ok(.531*x+.847*z<=-266);
    if(site.id==='FUK') assert.ok(z>=-108+40*Math.sin(x*.004));
    if(site.id==='CTS') assert.ok(x>=0 || Math.abs(z)>=86);
    if(site.id==='Sumida'){
      const along=site.z+z-bank.z;
      if(Math.abs(along)<2400) assert.ok(Math.abs(x+site.x-bank.x-170*Math.sin(along/500))>=222);
    }
  }
});
