// Purpose-built foreground landmarks. Batch static panels and structural steel
// by finish so a lattice with hundreds of braces takes a single draw call.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { snowy } from './snow.js?v=20261230234456';

// The same clock drives landmark lighting and the surrounding street façades.
export const landmarkNight={value:0};

// The coordinates on each sloped panel count floors and bays. Keep a little
// sky in shaded glass and fade the fine frames before they start to shimmer.
function officeGlass(){
  const material=new THREE.MeshPhongMaterial({vertexColors:true,flatShading:true,
    specular:0x698690,shininess:52});
  material.onBeforeCompile=shader=>{
    shader.uniforms.night=landmarkNight;
    const shared='varying vec4 towerPane;\n';
    shader.vertexShader=shared+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      // Interpolating the bay coordinate directly bends vertical frames
      // at the diagonal between the two triangles of a tapered panel.
      float radius=length(position.xz)*(1.-step(.8,abs(normal.y)));
      towerPane=vec4(uv.x*radius,uv.y,position.y,radius);`);
    shader.fragmentShader=shared+'uniform float night;\n'+
      shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      vec2 unit=vec2(towerPane.x/max(1.,towerPane.w),towerPane.y);
      vec2 cell=floor(unit), p=abs(fract(unit)-.5), size=fwidth(unit);
      vec2 visible=1.-smoothstep(vec2(.22),vec2(.98),size);
      vec2 frame=visible*smoothstep(vec2(.33,.23),vec2(.52,.47),p);
      float mullion=(1.-smoothstep(.015,.048,p.x))*(1.-smoothstep(.04,.18,size.x));
      float glass=step(1.,towerPane.w)*(1.-frame.x)*(1.-frame.y)*(1.-.73*mullion);
      float level=smoothstep(30.,435.,towerPane.z);
      float detail=visible.x*visible.y;
      vec3 seed=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
      seed+=dot(seed,seed.yzx+33.33);
      vec2 hash=fract((seed.xx+seed.yz)*seed.zy);
      float blind=smoothstep(.84,.99,hash.y)*smoothstep(.46,.58,fract(unit.y));
      glass*=1.-.72*detail*blind;
      float fresnel=1.-abs(dot(normal,normalize(vViewPosition)));
      vec3 sky=mix(vec3(.015,.044,.056),vec3(.062,.19,.24),level);
      diffuseColor.rgb*=.42+glass*(.60+detail*(hash.y-.5)*.56);
      totalEmissiveRadiance+=sky*(.16+glass*(.84+detail*(hash.x-.5)*.39))*(.39+1.16*fresnel)*(1.-night*.92);
      vec3 lamp=mix(vec3(1.,.61,.26),vec3(.47,.91,1.),smoothstep(.32,.55,hash.y));
      vec3 office=lamp*smoothstep(.56,.94,hash.x)*(.35+.54*hash.y);
      totalEmissiveRadiance+=night*glass*mix(vec3(.032,.057,.065),office,detail);
    `);
  };
  return material;
}

// Painted steel during daylight, floodlit beams and cornices after dusk.
// Using the same colours for the lights keeps the entire frame in one batch.
function illuminated(){
  const material=new THREE.MeshLambertMaterial({vertexColors:true});
  material.onBeforeCompile=shader=>{
    shader.uniforms.night=landmarkNight;
    shader.fragmentShader='uniform float night;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      totalEmissiveRadiance+=diffuseColor.rgb*(.065+night*.79);`);
  };
  return material;
}

const up=new THREE.Vector3(0,1,0);
function structure(landmark=false) {
  const batches={stone:[],glass:[],lit:[],windows:[]};
  function panel(geometry,color,finish){
    const count=geometry.attributes.position.count;
    const colors=new Float32Array(count*3);
    const c=new THREE.Color(color);
    for(let i=0;i<count;i++) c.toArray(colors,i*3);
    geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
    batches[finish].push(geometry);
  }
  function ring(y,h,base,top,sides,color,finish='stone'){
    const geom=new THREE.CylinderGeometry(top,base,h,sides);
    if(sides===4) geom.rotateY(Math.PI/4);
    panel(geom.translate(0,y+h/2,0),color,finish);
    return geom;
  }
  function glazing(y,h,base,top,sides,color,floors,bays){
    const uv=ring(y,h,base,top,sides,color,'windows').attributes.uv;
    for(let i=0;i<uv.count;i++)
      uv.setXY(i,uv.getX(i)*sides*bays,Math.round(y/4)+uv.getY(i)*floors);
  }
  function beam(a,b,w,color,finish='stone',depth=w){
    const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b);
    const dir=end.clone().sub(start);
    const geom=new THREE.BoxGeometry(w,dir.length()+.08,depth);
    geom.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up,dir.normalize()));
    const mid=start.lerp(end,.5);
    panel(geom.translate(mid.x,mid.y,mid.z),color,finish);
  }
  function build(){
    const group=new THREE.Group();
    for(const [finish,parts] of Object.entries(batches)){
      if(!parts.length) continue;
      const material=finish==='windows' ? officeGlass() :
        finish==='lit' && landmark ? illuminated() :
        finish==='lit' ? new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}) :
        finish==='glass' ? new THREE.MeshPhongMaterial({vertexColors:true,shininess:74,specular:0x99c9d4,flatShading:true,emissive:0x07151c}) :
        snowy(new THREE.MeshLambertMaterial({vertexColors:true}));
      const geo=mergeGeometries(parts);
      for(const p of parts) p.dispose();
      const mesh=new THREE.Mesh(geo,material);
      mesh.receiveShadow=finish!=='lit';
      group.add(mesh);
    }
    return group;
  }
  return {ring,beam,panel,glazing,build};
}

export function taipei101(){
  const {ring,beam,panel,glazing,build}=structure(true);
  const jade=0x337f78, trim=0x9dc6b9, gold=0xf5b666, bronze=0xb89359;
  // Retail podium, colonnade, and a stepped roof with four glazed entrances.
  ring(-2,13,108,106,8,0x938b7b);
  glazing(11,17,103,99,8,0x4d8589,4,21);
  ring(28,2.5,104,104,8,0xc2b8a2);
  ring(30.5,1,103,103,8,0xf7bd76,'lit');
  ring(31.5,3,100,93,8,0x758788);
  ring(34.5,3,81,81,8,0x436166);
  ring(37.5,3,74,71,8,0xadb5ae);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,x=Math.cos(a),z=Math.sin(a);
    beam([x*104,10,z*104],[x*101,29,z*101],4.5,0xc5beab);
    if(i%2) continue;
    const place=(geo,y,r)=>geo.translate(0,y,r).rotateY(a);
    panel(place(new THREE.BoxGeometry(43,3,16),18,94),0x8da5a0,'stone');
    panel(place(new THREE.BoxGeometry(35,1.2,17),16.5,94),gold,'lit');
    panel(place(new THREE.BoxGeometry(28,5,13),39,65),0x32747c,'stone');
    for(let j=-2;j<=2;j++)
      beam([x*58-z*j*6,42,z*58+x*j*6],[x*73-z*j*6,42,z*73+x*j*6],1.3,trim);

    // A bronze coin on each sloping face, including the square opening.
    const coin=geo=>geo.rotateX(-.17).translate(0,92,33.6).rotateY(a);
    panel(coin(new THREE.TorusGeometry(9.8,1.5,5,24)),bronze,'lit');
    panel(coin(new THREE.RingGeometry(3.85,9.7,24)),0xb3aa77,'stone');
    panel(coin(new THREE.RingGeometry(3.7,5.65,4,1,Math.PI/4).translate(0,0,.22)),gold,'lit');
  }
  glazing(34,74,59,41,4,0x397b77,16,24);
  for(const a of [-1,1]) for(const b of [-1,1]){
    beam([a*42,34,b*42],[a*29,108,b*29],3.4,trim);
    beam([a*42,34,b*24],[a*29,108,b*17],1.7,0x5fa197);
    beam([a*24,34,b*42],[a*17,108,b*29],1.7,0x5fa197);
  }
  ring(104,4,46,46,4,0x456d70);
  // Each of the eight bamboo sections has eight floors and an inset crown.
  for(let j=0;j<8;j++){
    const y=108+36*j;
    glazing(y,32,32,42,4,jade,8,16);
    ring(y+32,1.5,43,44,4,0x356864);
    ring(y+33.5,1.5,44,45,4,trim);
    ring(y+35,1,45,43,4,0x36bc9f,'lit');
    ring(y+35.8,.55,39,38,4,0x3c6461);
    for(const i of [-1,1]) for(const k of [-1,1]){
      beam([i*22.6,y,k*22.6],[i*31,y+35,k*31],2.6,trim);
      beam([i*22.7,y,k*13],[i*30,y+32,k*17],1.35,0x6ea598);
      beam([i*13,y,k*22.7],[i*17,y+32,k*30],1.35,0x6ea598);
      beam([i*29,y+34,k*29],[i*33,y+39,k*33],2.8,gold,'lit');
    }
  }
  glazing(396,25,24,27,4,jade,5,12);
  ring(421,3,28,29,4,trim,'lit');
  glazing(424,15,16,18,4,0x518f83,3,8);
  ring(439,3,19,17,4,gold,'lit');
  ring(442,21,11,6,8,0x73a9a6);
  ring(463,43,4.6,1.8,8,0x73afa7,'lit');
  for(let i=0;i<4;i++) ring(445+5*i,1,11-i,11-i,8,trim,'lit');
  ring(506,2,2.6,2,6,0xff3721,'lit');
  return build();
}

export function skytree(){
  const {ring,beam,glazing,build}=structure(true);
  const steel=0xb9d2ed, blue=0x6cabed, pink=0xf38cbd;
  ring(0,457,13,6,12,0x6f8bb2);
  function corner(level,index) {
    const a=(index+level*.023)*Math.PI/3;
    const r=10+30*(1-level/24)**2;
    return [r*Math.cos(a),level*19,r*Math.sin(a)];
  }
  for(let i=0;i<24;i++) for(let j=0;j<6;j++){
    const a=corner(i,j);
    beam(a,corner(i+1,j),2.55,j%2?steel:blue,j%2?'stone':'lit');
    beam(a,corner(i+1,(j+1)%6),1.48,i%3?steel:pink,'lit');
    beam(a,corner(i,(j+1)%6),1.28,steel);
    if(i<16) beam(a,corner(i+1,(j+5)%6),1.28,0x96afc9);
  }
  for(const [y,r] of [[333,29],[439,21]]){
    ring(y-9,10,11,r*.86,24,steel);
    glazing(y,19,r*.86,r,24,0x6f7494,4,2);
    ring(y+19,4,r,r*.94,24,steel);
    ring(y,2,r*.9,r*.91,24,pink,'lit');
    ring(y+17,2.2,r+1,r+1,24,blue,'lit');
    if(y===333) ring(y+8,2,r*.95,r*.96,24,pink,'lit');
  }
  // The upper observation gallery winds around the glazed deck.
  const gallery=i=>{
    const a=i*Math.PI/16,r=19.6+i*.06;
    return [r*Math.cos(a),441+.43*i,r*Math.sin(a)];
  };
  for(let i=0;i<32;i++) beam(gallery(i),gallery(i+1),1.8,pink,'lit');
  ring(462,82,8,6,12,0x476595,'lit');
  for(let i=0;i<5;i++) ring(470+i*16,2.3,9-i*.4,9-i*.4,12,steel,'lit');
  for(let i=0;i<11;i++) ring(544+i*8,8,5-i*.28,5-i*.28,8,i%2?steel:blue,'lit');
  ring(632,2,2.2,2.2,6,0xff4839,'lit');
  return build();
}

export function lattice(north){
  const {beam,ring,glazing,build}=structure(true);
  const height=north?111:246,foot=north?32:53;
  const count=north?10:15;
  const width=i=>5+(foot-5)*(1-i/count)**2;
  const point=(i,j)=>[(j===0||j===3?-1:1)*width(i),i*height/count,(j<2?-1:1)*width(i)];
  if(!north){
    // FootTown sits inside the four legs, under the lift shaft and arches.
    ring(-1,7,51,51,4,0x705548);
    glazing(6,12,49,49,4,0x4b6970,3,19);
    ring(18,2,52,52,4,0xd3c7b1);
    ring(20,2,47,47,4,0xa29281);
    ring(22,119,6,4,4,0x994126);
    for(let j=0;j<4;j++){
      const [x,,z]=point(0,j);
      beam([x,-1,z],[x,6,z],11,0xb09b83);
      const arch=t=>{
        const y=29+18*(1-t*t), a=width(y*count/height);
        return j%2?[Math.sign(x)*a,y,t*42]:[t*42,y,Math.sign(z)*a];
      };
      for(let i=-4;i<4;i++) beam(arch(i/4),arch((i+1)/4),2.6,0xfc6724,'lit');
    }
  }
  for(let i=0;i<count;i++) for(let j=0;j<4;j++){
    const k=(j+1)%4,a=point(i,j),b=point(i+1,j);
    const color=i/count>.55?0xff9139:0xf84317;
    const stripe=!north && (i===10 || i===13);
    beam(a,b,4.7-2*i/count,stripe?0xffdeb2:j%2?0xff8439:color,'lit');
    if(i>0) beam(a,point(i,k),1.85,color,'lit');
    beam(a,point(i+1,k),1.63,stripe?0xffc28d:color,'lit');
    beam(b,point(i,k),1.44,0xb12814,'lit');
  }
  for(const [y,r] of (north?[[86,19]]:[[145,29],[243,16]])){
    ring(y-11,5,r*.68,r,8,0xff9126,'lit');
    glazing(y-6,14,r,r,8,0x3f3844,3,6);
    for(const h of [-6,0,7]) ring(y+h,1.8,r+1,r+1,8,0xffdc96,'lit');
    ring(y+8.8,1,r+.8,r,8,0xc88142,'lit');
    for(let i=0;i<8;i++){
      const x=r*Math.cos(i*Math.PI/4),z=r*Math.sin(i*Math.PI/4);
      beam([x,y-6,z],[x,y+8,z],1.3,0x70605a);
    }
  }
  const step=((north?148:333)-height)/11;
  for(let i=0;i<11;i++) ring(height+i*step,step,5-i*.35,4.8-i*.35,8,i%2?0xfff2bb:0xff5128,'lit');
  return build();
}

export function controlTower(){
  const {ring,beam,build}=structure();
  ring(0,6,14,12,12,0x859499);
  ring(6,49,7,4.7,12,0xe0e1df);
  ring(55,6,5,11,12,0xb3c3c8);
  ring(61,2,12,12,12,0x607176);
  ring(63,7,10,12,12,0x285563,'glass');
  ring(70,1.6,13,13,12,0xe2ded0);
  ring(71.6,2,9,5,12,0x637f86);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6, x=Math.cos(a), z=Math.sin(a);
    beam([x*10,63,z*10],[x*12,70,z*12],.54,0xd5dbdd);
  }
  ring(73,10,.47,.24,6,0xd8d9cd);
  ring(83,1,.65,.65,6,0xff3421,'lit');
  return build();
}

// The canopy curves across the concourse. Each bay shares the same roof
// geometry and steel supports, including the continuous central skylight.
export function canopy(length){
  const {beam,build}=structure();
  const bays=Math.ceil(length/58), width=(length+14)/bays;
  const height=x=>12+14*(1-(x/76)**2);
  for(let i=-9;i<9;i++){
    const a=i*8,b=a+8;
    beam([a,height(a),0],[b,height(b),0],1.6,Math.abs(a+4)<12?0x568d9f:0xd6d9d4,
      Math.abs(a+4)<12?'glass':'stone',width+.12);
    const z=-width*.5;
    beam([a,height(a)+.95,z],[b,height(b)+.95,z],.78,0x8d9b9e,'stone',1.1);
  }
  for(const side of [-1,1]){
    for(const end of [-1,1]){
      beam([side*61,-9,0],[side*68,14,end*14],1.45,0xc1c5be);
    }
    beam([side*61,8,-width*.5],[side*61,8,width*.5],.65,0xffdca3,'lit');
  }
  const unit=build();
  const group=new THREE.Group();
  for(const part of unit.children){
    const mesh=new THREE.InstancedMesh(part.geometry,part.material,bays);
    for(let i=0;i<bays;i++)
      mesh.setMatrixAt(i,new THREE.Matrix4().makeTranslation(0,0,(i+.5-bays*.5)*width));
    group.add(mesh);
  }
  return group;
}

// Trestles, angled booms, suspended spreaders and promenade lights.
export function quayside(cranes,walk){
  const {beam,build}=structure();
  const paint=0xdb6041;
  for(const x of cranes){
    for(const side of [-1,1]){
      const left=x+side*20;
      beam([left,13,446],[left,74,466],5,paint);
      beam([left,13,509],[left,74,488],5,paint);
      beam([left,74,416],[left,74,632],5,paint);
      beam([left,74,474],[left,112,482],4,paint);
      beam([left,112,482],[left,77,613],1.8,0x9babae);
      beam([left,112,482],[left,77,416],1.8,0x9babae);
      beam([left,74,579],[left,43,579],1.4,0x586669);
    }
    beam([x-24,43,579],[x+24,43,579],5,0xdca348);
    beam([x-23,73,433],[x+23,73,433],12,0xeee7d9);
    beam([x-23,111,482],[x+23,111,482],3,0xffc582,'lit');
  }
  for(let i=-30;i<=30;i++){
    const x=i*30;
    beam([x,14,walk],[x,30,walk],1.2,0x637077);
    beam([x-4,30,walk],[x+4,30,walk],2.3,0xffcb8a,'lit');
  }
  return build();
}
