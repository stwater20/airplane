// Keep the live geometry limited to a single sightseeing or airport area.
// The original procedural district remains in view until its replacement is complete.
import * as THREE from 'three';
import { toWorld } from './geo.js?v=20261230234456';
import { cladding } from './architecture.js?v=20261230234456';
import { snowy, halo } from './snow.js?v=20261230234456';
import { runways } from './world.js?v=20261230234456';

const base='/tiles/streets/';
const mobile=matchMedia('(pointer: coarse)').matches;
export const coverage={value:new THREE.Vector3()};

// Rib spacing follows the curvature of the dome. The two roof styles share a
// shader, a single draw and the same elevation anchor as the original shell.
function stadium(site,night) {
  const taipei=site.id==='Taipei';
  if(!taipei && site.id!=='FUK') return null;
  const roof=new THREE.SphereGeometry(1,72,16,0,Math.PI*2,0,Math.PI*.5);
  const metal=new THREE.MeshPhongMaterial({
    color:taipei?0xbfcdd2:0xb99d84,specular:0x768089,shininess:27,
  });
  metal.onBeforeCompile=shader=>{
    shader.uniforms.night=night;
    shader.uniforms.retractable={value:taipei?0:1};
    const shared='varying vec3 shell;\n';
    shader.vertexShader=shared+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      shell=vec3(uv,position.y);`);
    shader.fragmentShader=shared+'uniform float night, retractable;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 courses=vec2(shell.x*36.,shell.y*13.);
      vec2 width=fwidth(courses);
      vec2 edge=abs(fract(courses+.5)-.5);
      vec2 seams=(1.-smoothstep(vec2(.015),vec2(.112)+.46*width,edge))*
                 (1.-smoothstep(vec2(.26),vec2(.84),width));
      float rail=abs(fract(shell.x*3.+.5)-.5);
      float roofSplit=retractable*(1.-smoothstep(.006,.018+width.x*.028,rail));
      float rib=seams.x*(1.-smoothstep(.76,1.,shell.y));
      float belt=1.-smoothstep(.14,.21,shell.z);
      diffuseColor.rgb*=1.-.30*rib-.17*seams.y-.57*roofSplit;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.026,.069,.10),belt);
      float rim=1.-smoothstep(.014,.071,abs(shell.z-.125));
      totalEmissiveRadiance+=night*(vec3(.038,.076,.13)*(.9+rib*1.3)+
        vec3(1.,.61,.28)*rim*(1.-.69*seams.x)+vec3(.051,.27,.47)*belt);
    `);
  };
  const dome=new THREE.Mesh(roof,snowy(metal));
  if(taipei){
    dome.position.set(-477,0,-926);
    dome.scale.set(105,34,86);
    dome.rotation.y=.16;
  }else{
    dome.position.set(1023,0,-256);
    dome.scale.set(115,35,112);
  }
  return dome;
}

function realize(data, site, material, heightAt, night){
  const group=new THREE.Group();
  group.position.set(site.x,0,site.z);
  group.name='OpenStreetMap / '+site.id;
  const ground=(x,z)=>heightAt(site.x+x,site.z+z)+.7;
  const geo=new THREE.BufferGeometry(),{mesh,trees,cherry,bridges,lamps}=data;
  for(const [name,size] of [['position',3],['normal',3],['uv',2],['color',3],['surface',4]])
    geo.setAttribute(name,new THREE.BufferAttribute(mesh[name],size,name==='normal'||name==='color'));
  geo.setIndex(new THREE.BufferAttribute(mesh.index,1));
  const city=new THREE.Mesh(geo,material);
  group.add(city);
  const dome=stadium(site,night);
  if(dome) group.add(dome);
  const texture=new THREE.Texture(data.map);
  texture.flipY=false;
  texture.anisotropy=4;
  texture.needsUpdate=true;
  const m=new THREE.Matrix4(),color=new THREE.Color();
  const treesCount=trees.length/3;
  const crown=new THREE.IcosahedronGeometry(1,0);
  const tints=[];
  const vertices=crown.attributes.position;
  for(let i=0;i<vertices.count;i++){
    const t=vertices.getY(i)*.5+.5;
    tints.push(.41+.78*t,.49+.62*t,.57+.41*t);
  }
  crown.setAttribute('color',new THREE.Float32BufferAttribute(tints,3));
  const foliage=new THREE.InstancedMesh(crown,
    snowy(new THREE.MeshLambertMaterial({vertexColors:true}),.79,true),treesCount+cherry.length/2);
  const deck=new THREE.InstancedMesh(new THREE.BoxGeometry(),
    snowy(new THREE.MeshLambertMaterial(),.58),bridges.length/6);
  const shades=[0x426847,0x5f753f,0x2e533e,0x66834c,0x7a894b,0x405d48,0x50734b];
  group.add(foliage,deck);
  const lights=[];
  for(let i=0;i<lamps.length;i+=3){
    const [x,z]=[lamps[i],lamps[i+1]];
    if(lamps[i+2]>=10 || i%12===0)
      lights.push([x,ground(x,z)+7,z,i%9?0xffbf72:0xffebc2,12+lamps[i+2]*.46]);
  }
  const glow=lights.length?halo(lights):null;
  if(glow) group.add(glow);
  const {anchors,position}=mesh, elevations=new Float32Array(anchors.length/3);
  function settle(){
    if(dome) dome.position.y=ground(dome.position.x,dome.position.z)+31.5;
    let start=0;
    for(let i=0;i<anchors.length;i+=3){
      const h=ground(anchors[i],anchors[i+1]), end=anchors[i+2];
      const dy=h-elevations[i/3];
      if(dy) for(let j=start*3+1;j<end*3;j+=3) position[j]+=dy;
      elevations[i/3]=h;
      start=end;
    }
    geo.attributes.position.needsUpdate=true;
    geo.computeBoundingSphere();
    for(let i=0;i<foliage.count;i++){
      const sakura=i>=treesCount, k=sakura?(i-treesCount)*2:i*3;
      const source=sakura?cherry:trees, x=source[k],z=source[k+1],r=sakura?9.3:source[k+2];
      const aspect=sakura?1.03:1.13+(i%9)*.054;
      m.makeScale(r*(1.08+(i%5)*.063),r*aspect,r*1.1).setPosition(x,ground(x,z)+r*aspect*.68,z);
      foliage.setMatrixAt(i,m);
      foliage.setColorAt(i,color.set(sakura?(i%3?0xffbacd:0xf68ba9):shades[i%shades.length]));
    }
    for(let i=0;i<bridges.length;i+=6){
      const x=bridges[i],z=bridges[i+1],dx=bridges[i+2],dz=bridges[i+3],w=bridges[i+4];
      const h=(ground(x,z)+ground(x+dx,z+dz))*.5+5;
      m.makeRotationY(-Math.atan2(dz,dx)).scale(new THREE.Vector3(Math.hypot(dx,dz)+.95,1.9,w))
        .setPosition(x+dx/2,h,z+dz/2);
      deck.setMatrixAt(i/6,m);
      deck.setColorAt(i/6,color.set(bridges[i+5]===3?0x5d5149:0x737979));
    }
    for(const batch of [foliage,deck]){
      batch.instanceMatrix.needsUpdate=true;
      if(batch.instanceColor) batch.instanceColor.needsUpdate=true;
      batch.computeBoundingSphere();
    }
    if(glow){
      const positions=glow.geometry.attributes.position;
      lights.forEach(([x,,z],i)=>positions.setY(i,ground(x,z)+7-glow.position.y));
      positions.needsUpdate=true;
    }
  }
  settle();
  function dispose(){
    group.removeFromParent();
    for(const part of group.children){
      part.geometry.dispose();
      if(part.isInstancedMesh) part.dispose();
      if(part!==city){part.material.map?.dispose();part.material.dispose();}
    }
    texture.dispose();
    data.map.close();
  }
  return {site,group,texture,settle,dispose,glow};
}

export function streetScenes(scene,night){
  let areas=[],requested=null,worker=null,ready=null,live=null;
  const mat=cladding(night,true);
  const retryAt=new Map();
  if(typeof Worker!=='undefined' && typeof OffscreenCanvas!=='undefined'){
    fetch(base+'areas.json?v=20261227').then(r=>r.json()).then(entries=>{
      areas=Object.entries(entries).map(([id,[lon,lat,radius]])=>({id,radius,...toWorld(lon,lat)}));
    }).catch(()=>console.warn('Street catalog unavailable. Using local scenery.'));
  }
  function load(site){
    if(requested===site || performance.now()<retryAt.get(site.id)) return;
    worker?.terminate();
    ready?.map.close();
    ready=null;
    requested=site;
    const pads=runways.filter(r=>Math.abs(r.cx-site.x)<9000 && Math.abs(r.cz-site.z)<9000)
      .map(r=>[r.cx-site.x,r.cz-site.z,r.dirX,r.dirZ,r.halfLen]);
    function fallback(reason){
      retryAt.set(site.id,performance.now()+30000);
      if(requested===site) requested=null;
      console.warn('City fallback',site.id,reason);
    }
    try{
      const task=new Worker(new URL('./streets-worker.js?v=20261230234456',import.meta.url),{type:'module'});
      worker=task;
      task.onerror=e=>{e.preventDefault();fallback(e.message);task.terminate();if(task===worker) worker=null;};
      task.onmessage=({data})=>{
        task.terminate();
        if(task===worker) worker=null;
        if(data.error) fallback(data.error);
        else if(requested===site && data.id===site.id) ready=data;
        else data.map?.close();
      };
      task.postMessage({id:site.id,pads,mobile});
    }catch(e){fallback(e);}
  }
  function nearest(pos){
    let site=null, dist=Infinity;
    for(const entry of areas){
      const d=(entry.x-pos.x)**2+(entry.z-pos.z)**2;
      if(d<dist && d<(entry.radius+5500)**2){site=entry;dist=d;}
    }
    return site;
  }
  // Prepare the next photographic stop during the previous leg. Only one
  // pending result is retained, and an unplanned jump supersedes it.
  return function update(pos,terrain,heightAt,ahead){
    const site=nearest(pos);
    if(site && site!==live?.site) load(site);
    if(ready && requested===site){
      try{
        const next=realize(ready,site,mat,heightAt,night);
        live?.dispose();live=next;
        scene.add(live.group);
      }catch(e){ready.map.close();retryAt.set(site.id,performance.now()+30000);console.warn('City fallback',e);}
      ready=null;
      requested=null;
    }
    if(ahead && (!site || live?.site===site) && !worker){
      const next=nearest(toWorld(ahead.lon,ahead.lat));
      if(next && next!==live?.site) load(next);
    }
    if(!live) return null;
    live.group.visible=site===live.site;
    if(!live.group.visible) return null;
    if(!live.detailed && terrain.detailedAt(site.x,site.z)){
      live.settle();live.detailed=true;
    }
    if(live.glow){
      live.glow.visible=night.value>.1;
      live.glow.material.opacity=night.value*.72;
    }
    return live;
  };
}
