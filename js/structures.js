// Purpose-built foreground landmarks. Batch static panels and structural steel
// by finish so a lattice with hundreds of braces takes a single draw call.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { snowy } from './snow.js?v=20261230103636';

const up=new THREE.Vector3(0,1,0);
function structure() {
  const batches={stone:[],glass:[],lit:[]};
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
      const material=finish==='lit' ? new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}) :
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
  return {ring,beam,build};
}

export function taipei101(){
  const {ring,beam,build}=structure();
  const jade=0x297a72, jadeLight=0x518f83, trim=0x97c2ad, gold=0xffcf85;
  ring(-2,21,108,100,8,0x847f72);
  ring(19,10,99,98,8,0x49867e,'glass');
  ring(29,5,100,89,8,0x78948b);
  ring(34,3,79,79,8,0x3b6867);
  ring(37,4,72,69,8,0x96a399);
  ring(34,74,59,41,4,0x317369,'glass');
  // Recessed bands and corner ribs run continuously up the flared podium.
  for(let i=1;i<13;i++){
    const r=60.3-i*1.38;
    ring(34+i*5.7,1.4,r,r,4,0x193d40);
  }
  for(const a of [-1,1]) for(const b of [-1,1]){
    beam([a*42,34,b*42],[a*29,108,b*29],3.4,trim);
    beam([a*42,34,b*24],[a*29,108,b*17],1.7,jadeLight);
    beam([a*24,34,b*42],[a*17,108,b*29],1.7,jadeLight);
  }
  ring(104,4,46,46,4,0x456d70);
  for(let j=0;j<8;j++){
    const y=108+36*j;
    ring(y,32,32,42,4,j%2?jade:jadeLight,'glass');
    for(let k=1;k<6;k++) ring(y+k*5,1.4,33+k*1.55,33+k*1.55,4,0x194d4a);
    ring(y+32,2.8,43,45,4,trim);
    ring(y+34.8,1.2,44,43,4,0x70c7bb,'lit');
    for(const i of [-1,1]) for(const k of [-1,1]){
      beam([i*22,y,k*22],[i*31,y+36,k*31],2.7,trim);
      beam([i*29,y+34,k*29],[i*33,y+39,k*33],2.8,gold,'lit');
    }
  }
  ring(396,25,24,27,4,jade,'glass');
  for(let i=1;i<=4;i++) ring(396+i*5,1.2,25+i*.6,25+i*.6,4,0x183b3e);
  ring(421,3,28,29,4,trim);
  ring(424,15,16,18,4,jadeLight,'glass');
  ring(439,3,19,17,4,gold,'lit');
  ring(442,21,11,6,8,0x73a9a6);
  ring(463,43,4.6,1.8,8,trim);
  ring(506,2,2.6,2,6,0xff5537,'lit');
  return build();
}

export function skytree(){
  const {ring,beam,build}=structure();
  const steel=0xb9d2ed, blue=0x98caff, pink=0xffc6ef;
  ring(0,454,13,6,12,0x779cca,'glass');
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
  }
  for(const [y,r] of [[333,29],[439,21]]){
    ring(y-9,10,11,r*.86,24,steel);
    ring(y,19,r*.9,r,24,0x847ca9,'glass');
    for(let i=0;i<3;i++) ring(y+i*8,3,r,r,24,i===2?blue:pink,'lit');
    ring(y+19,4,r,r*.94,24,steel);
  }
  ring(462,82,8,6,12,steel);
  for(let i=0;i<11;i++) ring(544+i*8,8,5-i*.28,5-i*.28,8,i%2?steel:blue,'lit');
  ring(632,2,2.2,2.2,6,0xff4839,'lit');
  return build();
}

export function lattice(north){
  const {beam,ring,build}=structure();
  const height=north?111:246,foot=north?32:53;
  const count=north?10:15;
  const width=i=>5+(foot-5)*(1-i/count)**2;
  const point=(i,j)=>[(j===0||j===3?-1:1)*width(i),i*height/count,(j<2?-1:1)*width(i)];
  for(let i=0;i<count;i++) for(let j=0;j<4;j++){
    const k=(j+1)%4,a=point(i,j),b=point(i+1,j);
    const color=i/count>.55?0xff9744:0xf84317;
    beam(a,b,4.7-2*i/count,j%2?0xffb549:color,'lit');
    if(i>0) beam(a,point(i,k),1.85,color,'lit');
    beam(a,point(i+1,k),1.63,color,'lit');
    beam(b,point(i,k),1.44,0xc02e12,'lit');
  }
  for(const [y,r] of (north?[[86,19]]:[[145,29],[243,16]])){
    ring(y-11,5,r*.68,r,8,0xff9126,'lit');
    ring(y-6,14,r,r,8,0x342a3b,'glass');
    for(const h of [-6,0,7])ring(y+h,2.6,r+1,r+1,8,0xffdf96,'lit');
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
