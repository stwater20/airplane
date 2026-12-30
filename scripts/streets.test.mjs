import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { AIRPORTS, TOURS, toWorld } from '../js/geo.js';
import { extrude } from '../js/streets-worker.js';

const file=name=>readFileSync(new URL('../tiles/streets/'+name,import.meta.url),'utf8');
const areas=JSON.parse(file('areas.json'));

test('Street extracts cover both departures, six arrivals and the urban sightseeing stops',()=>{
  for(const [code,airport] of Object.entries(AIRPORTS)){
    const [lon,lat,r]=areas[code+'-air'];
    const center=toWorld(lon,lat);
    for(const runway of airport.runways){
      const p=toWorld(runway.lon,runway.lat);
      assert.ok(Math.hypot(p.x-center.x,p.z-center.z)<r,code);
    }
  }
  const stops={Taipei:TOURS.NRT[0],Sumida:TOURS.NRT[2],HND:TOURS.HND[2],Bay:TOURS.HND[1],
    FUK:TOURS.FUK[2],CTS:TOURS.CTS[2],Hakodate:TOURS.CTS[1]};
  for(const [id,p] of Object.entries(stops)){
    const [lon,lat]=areas[id];
    const a=toWorld(lon,lat),b=toWorld(p.lon,p.lat);
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<200,id);
  }
  assert.ok(areas.Kobe);
});

test('Every roof triangle, hole, street and water polygon is decodable',()=>{
  const index=file('index.html');
  const validPath=p=>p.length%2===0 && p.every(Number.isFinite);
  for(const [id,[lon,lat,r]] of Object.entries(areas)){
    const data=JSON.parse(file(id+'.json'));
    assert.ok(index.includes('href="'+id+'.json"'));
    assert.equal(data.id,id);
    assert.deepEqual(data.center,[lon,lat]);
    assert.equal(data.radius,r);
    assert.ok(data.buildings.length>0 && data.roads.length>0);
    for(const [h,base,pts,holes,roof] of data.buildings){
      assert.ok(Math.abs(h)>base && base>=0 && Number.isFinite(h),id);
      assert.ok(validPath(pts) && pts.length>=6);
      assert.ok(holes.every((p,i)=>p>=(holes[i-1]||0)+3 && p<=pts.length/2-3));
      assert.ok(roof.length && roof.length%3===0 && roof.every(i=>Number.isInteger(i)&&i>=0&&i<pts.length/2));
    }
    assert.ok(data.roads.every(([w,kind,p])=>w>0 && kind>=0 && kind<=3 && validPath(p)));
    assert.ok(data.cover.every(([k,rings])=>k>=0 && k<=6 && rings.every(validPath)));
  }
});

test('The indexed mesh preserves courtyard walls, roof winding, setbacks, approach exclusions and the mobile budget',()=>{
  const plan=[200,50,[0,0,40,0,40,40,0,40,10,10,10,30,30,30,30,10],[4],
    [0,1,7,0,7,4,1,2,6,1,6,7,2,3,5,2,5,6,3,0,4,3,4,5]];
  const mesh=extrude([plan],[],8);
  assert.equal(mesh.index.length,24+8*6);
  assert.equal(mesh.position.length,40*3);
  assert.equal(mesh.position[1],20);
  assert.equal(mesh.position[8*3+1],5);
  assert.equal(mesh.normal[8*3+2],-127);
  assert.equal(mesh.normal[24*3],127);
  let area=0;
  for(let i=0;i<24;i+=3){
    const [a,b,c]=mesh.index.slice(i,i+3).map(t=>t*3);
    const p=mesh.position;
    const normalY=(p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2]);
    assert.ok(normalY>0);
    area+=normalY/2;
  }
  assert.equal(area,300);
  assert.equal(extrude([plan],[[0,0,1,0,1200]],8).index.length,0);
  assert.equal(extrude([plan],[],7).index.length,0);
});

test('Rooftop equipment stays inside the roof, below its mapped height and within its detail budget',()=>{
  const lot=[350,0,[0,-40,40,0,0,40,-40,0],[],[0,1,2,0,2,3]];
  const mesh=extrude([lot],[],120);
  assert.equal(mesh.anchors[2],40);
  assert.equal(mesh.index.length,60);
  assert.equal(Math.max(...mesh.index),39);
  for(let i=20;i<40;i++){
    const [x,y,z]=mesh.position.subarray(i*3,i*3+3);
    assert.ok(Math.abs(x)+Math.abs(z)<20);
    assert.ok(y>=mesh.position[1] && y<=35);
    assert.equal(mesh.surface[i*4],7);
  }
  assert.equal(mesh.position[61],35);
  assert.equal(extrude([lot,lot],[],120).anchors[5],60);
  const narrow=[350,0,[0,0,200,0,200,8,0,8],[],lot[4]];
  assert.equal(extrude([narrow],[],120).anchors[2],20);
  const concave=[350,0,[0,0,120,0,120,30,30,30,30,120,0,120],[],[0,1,3,1,2,3,0,3,5,3,4,5]];
  assert.equal(extrude([concave],[],120).anchors[2],30);
});

test('Both game languages expose the data licence and download page',()=>{
  for(const path of ['../index.html','../en/index.html']){
    const html=readFileSync(new URL(path,import.meta.url),'utf8');
    assert.match(html,/www.openstreetmap.org\/copyright/);
    assert.match(html,/href="\/tiles\/streets\/"/);
    assert.match(html,/ODbL 1\.0/);
  }
});
