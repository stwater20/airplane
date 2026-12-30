// Keep one ground texture for the nearest neighborhood. Streets and projected
// shadows follow the terrain itself, including when higher resolution tiles arrive.
import * as THREE from 'three';
import { streetScenes, coverage } from './streets.js?v=20261230132949';
import { architecture, finishFor } from './architecture.js?v=20261230132949';
import { centers, layout, restricted, randomStream } from './blocks.js?v=20261230132949';
import { AIRPORTS, EXTRA_CITIES, toWorld } from './geo.js?v=20261230132949';
import { snowy, halo } from './snow.js?v=20261230132949';
import { runways } from './world.js?v=20261230132949';

export const cityPlan={value:null}, planOrigin={value:new THREE.Vector4()};
let fallbackTexture;
const span=5500;
function paint(plan) {
  if(!fallbackTexture) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=matchMedia('(pointer: coarse)').matches ? 1280 : 2048;
    const tex=new THREE.CanvasTexture(canvas);
    tex.flipY=false;
    tex.anisotropy=4;
    fallbackTexture=tex;
  }
  cityPlan.value=fallbackTexture;
  const canvas=cityPlan.value.image, ctx=canvas.getContext('2d');
  // Linear channels: pavement brightness, tree cover, light pools.
  const k=canvas.width/span;
  ctx.setTransform(k,0,0,k,canvas.width*.5,canvas.height*.5);
  ctx.fillStyle='#9a1804';
  ctx.fillRect(-span/2,-span/2,span,span);
  function box(p,margin,color,offset=0) {
    ctx.save();
    ctx.translate(p.x+offset*.73,p.z+offset);
    ctx.rotate(-p.angle);
    ctx.fillStyle=color;
    ctx.fillRect(-p.w/2-margin,-p.d/2-margin,p.w+2*margin,p.d+2*margin);
    ctx.restore();
  }
  for(const p of plan.greens){
    box(p,5,'#92ad01');
    box(p,-5,'#65e702');
    box({...p,d:6},0,'#bf450e');
  }
  for(const {points,width} of plan.roads){
    ctx.beginPath();
    for(const p of points) ctx.lineTo(p.x,p.z);
    function stroke(w,color){ctx.lineWidth=w;ctx.strokeStyle=color;ctx.stroke();}
    stroke(width+9,'#be2720');
    stroke(width,width>20?'#460048':'#5d0018');
    if(width>15){
      ctx.setLineDash([12,16]);
      stroke(3,'#dc0095');
      ctx.setLineDash([]);
    }
  }
  for(const p of plan.lots){
    box(p,6,'#36231350',Math.min(57,p.h*.38));
    box(p,10,'#17160e3c');
    box(p,3,'#0c100d68');
  }
  for(const {x,z,r} of plan.trees){
    ctx.beginPath();
    ctx.arc(x+r*.30,z+r*.61,r*1.27,0,Math.PI*2);
    ctx.fillStyle='#143f01ad';
    ctx.fill();
  }
  ctx.globalCompositeOperation='lighter';
  for(const {x,z} of plan.lights){
    ctx.fillStyle='#150084';
    ctx.fillRect(x-6,z-6,12,12);
    ctx.fillStyle='#09002e';
    ctx.fillRect(x-13,z-13,26,26);
  }
  ctx.globalCompositeOperation='source-over';
  cityPlan.value.needsUpdate=true;
}

// Bake small rooftops and lanes for the middle distance. The terrain shader
// bends the map over gentle hills and blends it out in the countryside.
export function suburbMap(){
  const c=document.createElement('canvas');
  c.width=c.height=768;
  const ctx=c.getContext('2d'), rand=randomStream(971);
  const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
  rect(0,0,768,768,'#652700');
  for(let y=0;y<768;y+=48) for(let x=0;x<768;x+=48) {
    if(rand()<.17){rect(x+1,y+1,46,46,'#6bd901');continue;}
    rect(x+1,y+1,46,46,rand()>.3?'#99581a':'#ac3b08');
    const nx=2+Math.floor(rand()*4),ny=2+Math.floor(rand()*4);
    for(let j=0;j<ny;j++) for(let i=0;i<nx;i++){
      const a=x+2+i*44/nx, b=y+2+j*44/ny;
      const w=(.37+rand()*.53)*44/nx,h=(.42+rand()*.42)*44/ny;
      rect(a+2,b+2,w,h,'#322907');
      rect(a,b,w,h,'rgb('+Math.round(76+rand()*131)+',21,'+Math.round(rand()**3*95)+')');
      if(rand()<.33) rect(a-1,b+h,2,2,'#af3db0');
    }
    if(rand()<.62) rect(x,y,48,1.35,'#390065');
    if(rand()<.44) rect(x,y,1.35,48,'#390082');
  }
  for(let j=0;j<3;j++){
    ctx.beginPath();
    for(let i=0;i<=768;i+=4){
      const y=51+j*255+37*Math.sin(i*Math.PI/192+j)+26*Math.cos(i*Math.PI/384);
      ctx.lineTo(i,y);
    }
    ctx.strokeStyle='#5100a1';ctx.lineWidth=4;ctx.stroke();
    ctx.strokeStyle='#390020';ctx.lineWidth=2;ctx.stroke();
  }
  const tex=new THREE.CanvasTexture(c);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.anisotropy=4;
  return tex;
}

// Airports with flattened land report zero elevation even well beyond the apron.
const flatLand=Object.values(AIRPORTS).filter(a=>!a.flat)
  .map(a=>toWorld(a.runways[0].lon,a.runways[0].lat));
function outskirts(scene,build,cy,heightAt) {
  const {x,z}=cy;
  const rand=randomStream(Math.round(x*.41+z));
  const lots=[];
  // Small groups share a street bearing, with gaps for green corridors.
  for(let i=0;i<cy.count;i+=6) {
    const theta=rand()*2*Math.PI, r=cy.radius*Math.sqrt(rand());
    if(cy.inner && r<2440) continue;
    const a=r*Math.cos(theta), b=r*Math.sin(theta), angle=rand()*.81-.4;
    for(let j=0;j<6;j++){
      const u=(j%3-1)*74, v=j<3 ? -42 : 42;
      const dx=a+u*Math.cos(angle)+v*Math.sin(angle), dz=b-u*Math.sin(angle)+v*Math.cos(angle);
      const X=x+dx,Z=z+dz;
      if(restricted(X,Z,runways) || centers.some(c=>(c.x-X)**2+(c.z-Z)**2<2500**2)) continue;
      const ground=heightAt(X,Z);
      if(ground>165 || (ground<=0 && !flatLand.some(p=>(p.x-X)**2+(p.z-Z)**2<3910**2))) continue;
      lots.push({x:dx,z:dz,y:ground,w:29+rand()*33,d:30+rand()*32,
        h:11+26*rand()+rand()**3*86*(1-r/cy.radius),angle,kind:rand()<.19?'loft':'far',color:finishFor('far',rand)});
    }
  }
  const group=build(lots);
  group.position.set(x,0,z);
  group.visible=false;
  scene.add(group);
  return {group,range:cy.radius+21500};
}

export function neighborhoods(scene,night,build) {
  const survey=streetScenes(scene,night);
  const suburbsKit=architecture(night,coverage);
  const canopy=new THREE.IcosahedronGeometry(1,0);
  const leaves=snowy(new THREE.MeshLambertMaterial({flatShading:true}),.83,true);
  const groves=[0x568245,0x547447,0x375b38,0x376443,0x426e4d,0x77954e,0x245641,0x759253];
  const suburbs=[], cache=new Map();
  const regions=[...Object.values(AIRPORTS).map(a=>a.city),...EXTRA_CITIES,
    ...centers.map(s=>({...s,inner:true,radius:5800,count:4950})),
    ...flatLand.map(p=>({...p,radius:3940,count:2120}))]
    .map(cy=>({...cy,...(cy.lon===undefined ? {} : toWorld(cy.lon,cy.lat))}));
  let active=null, heightAt;
  // Plant in clusters around the outer fence. Keep thresholds and the
  // extended centreline open, including the other runway at twin strips.
  function perimeter(r) {
    const rand=randomStream(Math.floor(r.cx));
    const group=new THREE.Group(), shrubs=[], lots=[];
    const inland=!AIRPORTS[r.airport].flat;
    const parallel=runways.filter(o=>o!==r && o.airport===r.airport);
    for(let i=0;i<(inland?145:38);i++){
      const side=rand()<.5?1:-1;
      const along=(rand()-.5)*(r.halfLen*2+(inland?2840:1040));
      const edge=side>0?805:-565;
      const offset=edge+side*(inland?rand()*463:rand()*100);
      for(let j=0;j<14;j++){
        const a=along+(rand()-.5)*155,b=offset+(rand()-.5)*56;
        const x=r.dirX*a-r.dirZ*b, z=r.dirZ*a+r.dirX*b;
        if(parallel.some(other=>Math.abs((x+r.cx-other.cx)*other.dirZ-(z+r.cz-other.cz)*other.dirX)<782)) continue;
        if(r.airport==='TPE' && b < -535 && b > -790 && Math.abs(a)<775) continue;
        const radius=4+rand()*6;
        shrubs.push({x,z,r:radius,y:heightAt(r.cx+x,r.cz+z)});
      }
      if(!inland || Math.abs(along)<r.halfLen+740 || rand()<.38) continue;
      const beyond=side*(1250+rand()*200);
      const x=r.dirX*along-r.dirZ*beyond,z=r.dirZ*along+r.dirX*beyond;
      if(restricted(r.cx+x,r.cz+z,runways)) continue;
      lots.push({x,z,y:heightAt(x+r.cx,z+r.cz),angle:-r.heading*Math.PI/180,
        w:62+rand()*31,d:74,h:13+rand()*23,color:finishFor('loft',rand),kind:rand()<.45?'loft':'house'});
    }
    const grove=new THREE.InstancedMesh(canopy,leaves,shrubs.length);
    const transform=new THREE.Matrix4();
    shrubs.forEach(({x,z,r,y},i)=>{
      grove.setMatrixAt(i,transform.makeScale(r*1.24,r*1.48,r).setPosition(x,y+r*.8,z));
      grove.setColorAt(i,new THREE.Color(groves[Math.floor(rand()*groves.length)]));
    });
    group.add(grove,build(lots));
    group.position.set(r.cx,0,r.cz);
    scene.add(group);
    suburbs.push({group,range:10200});
  }
  function create(site) {
    const plan=layout(site,runways);
    const rand=randomStream(518+site.seed);
    const ground=p=>heightAt(site.x+p.x,site.z+p.z);
    plan.lots=plan.lots.filter(p=>ground(p)<180);
    for(const p of plan.lots){
      p.y=ground(p);
      p.color=finishFor(p.kind,rand);
    }
    const group=build(plan.lots);
    const trees=new THREE.InstancedMesh(canopy,leaves,plan.trees.length);
    const o=new THREE.Object3D();
    plan.trees.forEach((p,i)=>{
      o.position.set(p.x,ground(p)+p.r*.78,p.z);
      o.scale.set(p.r,p.r*(1.16+rand()*.71),p.r*.97);
      o.rotation.y=rand()*6.28;
      o.updateMatrix();
      trees.setMatrixAt(i,o.matrix);
      trees.setColorAt(i,new THREE.Color(groves[Math.floor(rand()*groves.length)]));
    });
    const lights=halo(plan.lights.map(p=>[p.x,ground(p)+7,p.z,rand()>.18?0xffb058:0xffebc9,14+rand()*12]));
    group.add(trees,lights);
    group.position.set(site.x,0,site.z);
    scene.add(group);
    // Re-seat the props once the high-resolution elevation tile arrives.
    function settle(){
      for(const mesh of group.children){
        if(!mesh.isInstancedMesh) continue;
        const values=mesh.instanceMatrix.array;
        for(let offset=0;offset<values.length;offset+=16){
          const x=values[offset+12], z=values[offset+14];
          const lift=mesh===trees ? plan.trees[offset/16].r*.78 : 0;
          values[offset+13]=heightAt(site.x+x,site.z+z)+lift;
        }
        mesh.instanceMatrix.needsUpdate=true;
        mesh.computeBoundingSphere();
      }
      const positions=lights.geometry.attributes.position;
      plan.lights.forEach((p,i)=>positions.setY(i,ground(p)+7-lights.position.y));
      positions.needsUpdate=true;
    }
    return {group,lights,plan,trees,settle};
  }
  return {
    populate(fn) {
      heightAt=fn;
      for(const r of runways) perimeter(r);
    },
    update(camera,terrain,target,ahead) {
      if(!heightAt) return;
      const pos=camera.position;
      const mapped=survey(target||pos,terrain,heightAt,ahead);
      scene.userData.streetSource=mapped?.site.id || null;
      if(mapped){
        const {x,z,radius}=mapped.site;
        coverage.value.set(x,z,radius);
      } else coverage.value.z=0;
      for(const cy of regions){
        if(cy.built || (cy.x-pos.x)**2+(cy.z-pos.z)**2 > (cy.radius+21500)**2) continue;
        cy.built=true;
        suburbs.push(outskirts(scene,suburbsKit,cy,heightAt));
      }
      for(const {group,range} of suburbs)
        group.visible=pos.distanceToSquared(group.position)<range*range;
      let nearest=null, min=Infinity;
      for(const site of centers){
        const dist=(site.x-pos.x)**2+(site.z-pos.z)**2+pos.y**2;
        const replaced=mapped && Math.hypot(site.x-mapped.site.x,site.z-mapped.site.z)<mapped.site.radius+2080;
        if(!replaced && dist<min && dist<16700**2) {nearest=site; min=dist;}
        if(!replaced && dist<16700**2 && !cache.has(site)) cache.set(site,create(site));
        const city=cache.get(site);
        if(!city) continue;
        city.group.visible=!replaced && dist<16700**2;
        if(city.group.visible && !city.settled && terrain.detailedAt(site.x,site.z)){
          city.settle();
          city.settled=true;
        }
        city.lights.visible=night.value>.1 && dist<7900**2;
        city.lights.material.opacity=night.value*.89;
        city.trees.visible=dist<8200**2;
      }
      if(mapped){
        const {x,z,radius,id}=mapped.site;
        active=mapped;
        cityPlan.value=mapped.texture;
        planOrigin.value.set(x,z,2*radius,1);
        return id;
      }
      if(active!==nearest){
        active=nearest;
        if(active){
          paint(cache.get(active).plan);
          planOrigin.value.set(active.x,active.z,span,0);
        } else {planOrigin.value.set(0,0,0,0); cityPlan.value=fallbackTexture||null;}
      }
    },
  };
}
