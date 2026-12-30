// Street layout in metres relative to each sightseeing landmark.
import { toWorld, TOURS } from './geo.js?v=20261229121528';

export function randomStream(seed) {
  return () => (seed = (Math.imul(1664525,seed) + 1013904223) >>> 0) / 4294967296;
}

function district(id,lon,lat,seed,angle,scale) {
  return {id,...toWorld(lon,lat),seed,angle,scale};
}
function atStop(id,seed,angle,scale) {
  const {lon,lat}=TOURS[id].at(-1);
  return district(id,lon,lat,seed,angle,scale);
}

export const centers=[
  district('Taipei',121.5645,25.034,101,-.048,1.13),
  district('Sumida',139.8107,35.7101,634,.21,.84),
  district('Bay',139.632,35.456,532,.56,1.10),
  atStop('HND',332,-.31,1.18),
  atStop('FUK',234,.046,.78),
  atStop('CTS',147,0,.68),
];

const river=toWorld(139.799,35.712);
const kobe=toWorld(135.187,34.68);
export function restricted(x,z,runways) {
  if(Math.abs(x-kobe.x)<2000 && Math.abs(z-kobe.z)<2000) return true;
  if(Math.abs(z-river.z)<2400 && Math.abs(x-river.x-170*Math.sin((z-river.z)/500))<222) return true;
  return runways.some(r=>{
    const dx=x-r.cx, dz=z-r.cz;
    return Math.abs(dx*r.dirX+dz*r.dirZ)<r.halfLen+3000 && Math.abs(dz*r.dirX-dx*r.dirZ)<1200;
  });
}

export function layout(site,runways) {
  const {angle,id,seed,scale}=site;
  const rand=randomStream(seed);
  const pick=a=>a[Math.floor(rand()*a.length)];
  const lots=[], trees=[], roads=[], greens=[], lights=[];
  const c=Math.cos(angle),s=Math.sin(angle);
  const park=id==='CTS', bay=id==='Bay', beach=id==='FUK';
  // Offset consecutive streets to bend around the hillside, keeping each lot on its street.
  const bend=v=>park || bay ? 0 : Math.sin(v/540)*113+Math.sin(v/272)*30;
  function local(u,v){
    const a=u+bend(v);
    return {x:c*a+s*v,z:c*v-s*a};
  }
  const water=(x,z)=> (beach && z < -108+40*Math.sin(x*.004)) || (bay && x*.531+z*.847 > -266);
  const clear=(x,z)=>!water(x,z) && !restricted(x+site.x,z+site.z,runways);
  const along=spacing=>{
    let edges=[-spacing*.53,spacing*.53];
    while(edges[0]>-3000) edges.unshift(edges[0]-spacing*(.70+.62*rand()));
    while(edges.at(-1)<3000) edges.push(edges.at(-1)+spacing*(.70+.62*rand()));
    return edges;
  };
  const columns=along(park ? 205 : 193), rows=along(park ? 185 : 159);
  for(const vertical of [false,true]) {
    const edges=vertical ? columns : rows;
    edges.forEach((edge,i)=>{
      const width=i%4===1 ? 30 : i%3===2 ? 18 : 12;
      const points=[];
      for(let a=-3220;a<=3220;a+=70){
        const p=vertical?local(edge,a):local(a,edge);
        points.push(p);
        if(Math.hypot(p.x,p.z)>2380 || !clear(p.x,p.z)) continue;
        if(width>=18 || rand()<.31) {
          if(rand()<.72) lights.push(p);
          const t=vertical?local(edge+width*.5+5,a):local(a,edge-width*.5-5);
          trees.push({...t,r:5+rand()*6});
        }
      }
      roads.push({points,width});
    });
  }

  function garden(p,w,d,yaw,n) {
    greens.push({...p,w,d,angle:yaw});
    for(let i=0;i<n;i++){
      const u=(rand()-.5)*w*.95, v=(rand()-.5)*d*.95;
      const x=p.x+u*Math.cos(yaw)+v*Math.sin(yaw), z=p.z+v*Math.cos(yaw)-u*Math.sin(yaw);
      if(Math.hypot(x,z)>93 && clear(x,z)) trees.push({x,z,r:6+rand()*11});
    }
  }
  for(let i=1;i<columns.length;i++) for(let j=1;j<rows.length;j++){
    const u=(columns[i]+columns[i-1])/2, v=(rows[j]+rows[j-1])/2;
    const w=columns[i]-columns[i-1]-29, d=rows[j]-rows[j-1]-29;
    const center=local(u,v);
    const radius=Math.hypot(center.x,center.z);
    if(radius>2490 || !clear(center.x,center.z)) continue;
    const yaw=angle+Math.atan((bend(v+30)-bend(v-30))/60);
    const greenBelt=park && u<0 && v===0 && u>-1350;
    if(radius<167 || greenBelt || rand()<(id==='HND' ? .11 : .071)){
      garden(center,w,d,yaw,greenBelt?46:26);
      continue;
    }
    const edge=Math.max(0,Math.min(1,(radius-1590)/860));
    const business=scale*(.31+.64*Math.exp(-((radius-665)**2)/1270000))*(1-.68*edge);
    const density=rand();
    const low=density>.76-edge*.29 && radius>580;
    const nx=low ? 4 : w<121 || rand()<.17 ? 2 : 3;
    const nz=low ? 3 : d<107 && rand()<.45 ? 1 : 2;
    const cw=w/nx, cd=d/nz;
    for(let ix=0;ix<nx;ix++) for(let iz=0;iz<nz;iz++){
      const a=u+(ix+.5-nx/2+(rand()-.5)*.12)*cw;
      const b=v+(iz+.5-nz/2+(rand()-.5)*.12)*cd;
      const p=local(a,b);
      const distance=Math.hypot(p.x,p.z);
      if(!clear(p.x,p.z) || distance<139 || (park && p.x<0 && Math.abs(p.z)<86)) continue;
      if(rand()<.08){ garden(p,cw*.9,cd*.9,yaw,6); continue; }
      const big=!low && density<.50 && cw>42 && cd>41 && rand()<business*.69 && distance>275;
      const kind=big ? pick(['arc','crown','spire','sail','office','office','crown']) :
        low && rand()<.72 ? 'house' : pick(['loft','garden','avenue','avenue','loft']);
      const h=big ? 48+(20+rand()**2*162)*business :
        kind==='house' ? 9+rand()*9 : 18+(9+rand()**2*61)*business*(low ? .53 : 1);
      const width=Math.min(83,cw*(.64+.27*rand()));
      const depth=Math.min(77,cd*(.56+.36*rand()));
      lots.push({...p,w:width,d:depth,h,kind,angle:yaw*.55+angle*.45});
    }
  }
  if(beach) for(let i=-60;i<60;i++){
    const x=i*25, z=-110+40*Math.sin(x*.004);
    trees.push({x,z,r:7+rand()*7});
    lights.push({x,z:z-12});
  }
  return {lots,trees,roads,greens,lights};
}
