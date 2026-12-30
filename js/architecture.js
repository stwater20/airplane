// Shared architectural kit. The geometry is built once for each silhouette.
// Coordinates are local to the lot, with the origin at street level.
import * as THREE from 'three';
import { snowy } from './snow.js?v=20261230125216';
import { randomStream } from './blocks.js?v=20261230125216';

const cream = [0xd0c2a7,0xbab4a7,0x928d89,0xc6bdb3,0x977d6c,0xbda58e,0xacaeaa,0xcdc4ae];
const steel = [0x708a98,0x8197a6,0x507683,0x879b9e,0x4c626f,0x789995,0xb5c3c4,0x57647a];
const accent = [0xb98160,0x879591,0xb99982,0x82766b,0x9d9691,0xeee4d4];

export function finishFor(kind, random) {
  const palette = kind === 'house' ? accent : ['arc','crown','spire','sail','office'].includes(kind) ? steel : cream;
  return palette[Math.floor(random()*palette.length)];
}

function building(kind) {
  const positions=[], uv=[], codes=[], indices=[];
  const WALL=0, ROOF=1, EDGE=2, GLASS=3, BEACON=4, TILE=5, BALCONY=6;
  function vertex([x,y,z],u,side,finish) {
    positions.push(x,y,z);
    uv.push(u,y);
    codes.push(side,finish);
  }
  // A positive cut makes bevelled corners. A negative one specifies a round footprint.
  function ring(y,w,d,cut,x=0,z=0) {
    const a=w*.5,b=d*.5;
    if(cut<0) return Array.from({length:-cut},(_,i)=>{
      const t=-2*Math.PI*i/cut;
      return [x+a*Math.cos(t),y,z+b*Math.sin(t)];
    });
    const c=Math.min(a,b)*cut;
    const xy=c ? [[-a+c,-b],[a-c,-b],[a,-b+c],[a,b-c],[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c]]
               : [[-a,-b],[a,-b],[a,b],[-a,b]];
    return xy.map(([u,v])=>[x+u,y,z+v]);
  }
  function storey(bottom,top,finish,cap=ROOF) {
    const n=bottom.length;
    for(let i=0;i<n;i++) {
      const a=bottom[i], b=bottom[(i+1)%n], c=top[i], d=top[(i+1)%n];
      const dx=b[0]-a[0],dz=b[2]-a[2], span=Math.hypot(dx,dz);
      const j=positions.length/3, side=Math.abs(dz)/(span||1);
      vertex(a,0,side,finish); vertex(c,0,side,finish);
      vertex(d,span,side,finish); vertex(b,span,side,finish);
      indices.push(j,j+1,j+2,j,j+2,j+3);
    }
    const start=positions.length/3;
    for(const p of top) vertex(p,p[0],0,cap);
    for(let i=1;i<n-1;i++) indices.push(start,start+i+1,start+i);
  }
  function band(y0,y1,w,d,cut,finish,x=0,z=0) {
    storey(ring(y0,w,d,cut,x,z),ring(y1,w,d,cut,x,z),finish);
  }
  // Foundations extend below the ground to follow small changes in tile resolution.
  if(kind==='house'){
    band(-.44,.68,1,1,0,WALL);
    storey(ring(.68,1.12,1.14,0),ring(1,.56,.024,0),TILE,TILE);
  }else if(kind==='avenue'){
    band(-.26,.84,1,1,0,BALCONY);
    band(.84,1,.59,.74,0,WALL,-.17);
  }else if(kind==='loft'){
    band(-.35,.8,1,1,0,WALL);
    band(.8,.965,.53,.75,0,WALL,.16);
    band(.8,.9,.19,.42,0,EDGE,-.28,.13);
  }else if(kind==='garden'){
    band(-.31,.44,.99,.96,0,WALL);
    band(.44,.96,.985,.56,0,BALCONY,0,.14);
    band(.96,1,.36,.38,0,EDGE,.23,.12);
  }else if(kind==='arc'){
    band(-.18,.14,1,1,.22,WALL);
    storey(ring(.14,.95,.96,-12),ring(.95,.78,.78,-12),GLASS);
    band(.95,.98,.82,.82,-12,EDGE);
    band(.98,1,.48,.48,-8,GLASS);
  }else if(kind==='crown'){
    band(-.18,.24,1,1,.26,WALL);
    band(.24,.83,.86,.85,.32,GLASS);
    band(.83,.96,.71,.69,.35,GLASS);
    band(.96,1,.63,.61,.35,EDGE);
  }else if(kind==='spire'){
    band(-.12,.18,1,1,.18,WALL);
    storey(ring(.18,.83,.9,.24),ring(.89,.59,.57,.26),GLASS);
    band(.89,.92,.63,.61,.24,EDGE);
    band(.92,.98,.42,.4,.3,GLASS);
    band(.98,1.15,.035,.035,0,EDGE);
    band(1.15,1.166,.053,.053,0,BEACON);
  }else if(kind==='sail'){
    const top=ring(.88,.77,.95,.38);
    for(const p of top) p[1]+=.28*p[0];
    storey(ring(-.25,1,1,.33),top,GLASS);
    band(-.24,.56,.55,.43,.26,BALCONY,-.28,.32);
  }else if(kind==='office'){
    band(-.22,.91,1,1,.18,GLASS);
    band(.91,.94,1.02,1.02,.18,EDGE);
    band(.94,1,.38,.58,0,EDGE,.18,-.12);
  }else{
    // Simple stepped profile for the distant suburbs.
    band(-.35,.86,1,1,0,WALL);
    storey(ring(.86,1,1,0),ring(1,.7,.39,0),TILE);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('surface',new THREE.Float32BufferAttribute(codes,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// RGB stores pane coverage, warm light and cool light. Mipmaps integrate the
// windows at flight distances instead of letting single bright pixels flicker.
function windows() {
  const rand=randomStream(6209), n=512;
  const pixels=new Uint8Array(n*n*4);
  for(let j=0;j<32;j++) {
    const occupied=rand()**1.6;
    for(let i=0;i<32;i++){
      const lit=rand() < .13+occupied*.43;
      const cool=rand() < .19;
      const blind=rand()<.28 ? Math.floor(3+7*rand()) : 3;
      const gain=lit ? 49+rand()**2*139 : 0;
      const glass=125+rand()*115;
      for(let y=1;y<=13;y++) for(let x=1;x<=14;x++){
        const k=((j*16+y)*n+i*16+x)*4;
        const panel=y<blind ? .3 : x===7 ? .45 : 1;
        pixels[k]=glass*panel;
        pixels[k+1]=cool?0:gain*panel;
        pixels[k+2]=cool?gain*panel:0;
        pixels[k+3]=255;
      }
    }
  }
  const map=new THREE.DataTexture(pixels,n,n);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.generateMipmaps=true;
  map.anisotropy=4;
  map.needsUpdate=true;
  return map;
}

export function cladding(night,mapped=false,clip=null) {
  const panes=windows();
  const mat=new THREE.MeshLambertMaterial({vertexColors:mapped});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.panes={value:panes};
    shader.uniforms.night=night;
    if(clip) shader.uniforms.clipDistrict=clip;
    const shared='varying vec4 buildingInfo; varying vec3 facadeUV;\n';
    shader.vertexShader=shared+'attribute '+(mapped?'vec4':'vec2')+' surface;\n'+
      (clip?'uniform vec3 clipDistrict;\n':'')+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 scaleM=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        float hash=fract(dot(instanceMatrix[3].xz,vec2(.04391,.01271)));
        buildingInfo=vec4(surface.y,hash,position.y,scaleM.y);
        facadeUV=vec3(uv.x*mix(scaleM.x,scaleM.z,surface.x),uv.y*scaleM.y,0.);
        ${clip?'if(distance(modelMatrix[3].xz + instanceMatrix[3].xz,clipDistrict.xy)<clipDistrict.z) transformed=vec3(0.);':''}
      #else
        buildingInfo=vec4(surface.x,surface.y/255.,surface.z,surface.w);
        facadeUV=vec3(uv,0.);
      #endif
      facadeUV.z=dot(inverseTransformDirection(transformedNormal,viewMatrix),vec3(.76,0.,.62));`);
    shader.fragmentShader=shared+'uniform sampler2D panes; uniform float night;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float kind=buildingInfo.x, seed=buildingInfo.y, level=clamp(buildingInfo.z,0.,1.);
      float glass=1.-step(.4,abs(kind-3.));
      vec2 unit=facadeUV.xy/vec2(mix(3.9,2.55,glass),mix(3.3,4.2,glass));
      vec3 w=texture2D(panes,(unit+floor(vec2(32.,73.)*seed))/32.).rgb;
      vec2 footprint=fwidth(unit);
      float pixels=1.-smoothstep(.23,.92,footprint.y);
      float floors=1.-smoothstep(.04,.13,abs(fract(unit.y+.42)-.5));
      vec3 color=diffuseColor.rgb;
      if(kind>6.5){
        // Utility penthouses share a muted concrete finish, with a brighter cap.
        color=mix(color,vec3(.47,.49,.48),.65)*(.46+.54*level);
      } else if(kind<.5 || glass>.5 || kind>5.5) {
        vec3 sky=mix(vec3(.12,.25,.30),vec3(.48,.63,.72),level);
        float highlight=pow(max(0.,facadeUV.z),5.);
        vec3 glazing=mix(vec3(.035,.062,.083),sky,.12+glass*(.03+.39*level)+.14*highlight);
        float ratio=clamp(w.r*(1.06-.18*glass)+.34*glass,0.,1.);
        #ifndef USE_INSTANCING
          float day=clamp(1.-night,0.,1.);
          vec3 reflection=mix(vec3(.024,.058,.068),color*vec3(.82,1.03,1.16),level);
          glazing=mix(glazing,reflection,glass*day*.49);
          // Subpixel windows merge into their average tone over a city block.
          ratio=mix(ratio,mix(.36,.73,glass),day*.57*smoothstep(.38,1.4,max(footprint.x,footprint.y)));
        #endif
        color=mix(color,glazing,ratio);
        color*=mix(.38,1.09,smoothstep(-.02,.64,level));
        if(kind>5.5) color=mix(color,vec3(.68,.64,.55),floors*pixels*.85);
        if(glass>.5) color+=vec3(.32,.24,.14)*highlight*(.2+.8*level)*(1.-night);
        // The frame and slab spacing remains readable at medium range.
        vec2 spacing=vec2(.47,.5);
        vec2 dist=abs(fract(unit*spacing)-.5);
        vec2 width=footprint*spacing;
        vec2 lines=(1.-smoothstep(vec2(.025),vec2(.115,.095)+width*.35,dist))
                  *(1.-smoothstep(vec2(.06),vec2(.44),width));
        float ribs=lines.x,slab=lines.y;
        color*=1.-glass*mix(.33*ribs+.19*slab,.13*ribs+.38*slab,seed);
        float occupied=(.21+seed*seed*.76)*(1.-.70*slab)*(1.-.66*ribs);
        totalEmissiveRadiance+=night*occupied*(w.g*vec3(1.35,.775,.352)+w.b*vec3(.51,.87,1.3));
        totalEmissiveRadiance+=night*vec3(1.,.45,.13)*(1.-smoothstep(.02,.18,level))*.19;
        #ifndef USE_INSTANCING
          float cornice = smoothstep(.78,1.0,1.-(1.-level)*buildingInfo.w*.24);
          color=mix(color,vec3(.46,.49,.47),cornice*.44);
          totalEmissiveRadiance+=night*cornice*step(65.,buildingInfo.w)*mix(vec3(.055,.21,.33),vec3(.48,.24,.096),seed);
        #endif
      } else if(kind<1.5){
        color=mix(color,vec3(.25,.29,.30),.65)*(.64+.34*seed);
        #ifndef USE_INSTANCING
          vec3 finish=mix(vec3(.115,.166,.184),vec3(.48,.425,.346),seed);
          color=mix(color,finish,.48);
          // The roof carries its plant room radius in the otherwise unused
          // level channel. Soften the contact shade with distance.
          float radius=buildingInfo.z;
          vec2 edge=abs(facadeUV.xy)-radius*vec2(.62,.38);
          float fade=smoothstep(0.,2.3+footprint.x+footprint.y,max(edge.x,edge.y));
          color*=1.-.61*step(1.,radius)*(1.-fade);
          // A pair of vents beside some larger roof houses. The outlines
          // fade before the units become smaller than a pixel.
          vec2 vents=abs(vec2(abs(facadeUV.x),facadeUV.y)-radius*vec2(.25,.63));
          vec2 box=vents-radius*vec2(.18,.09);
          float aa=.37+footprint.x+footprint.y;
          float vent=1.-smoothstep(-aa,aa,max(box.x,box.y));
          color*=1.-.65*vent*step(8.,radius)*step(.28,seed)*(1.-smoothstep(.7,4.,aa));
        #endif
      } else if(kind<2.5){
        color=mix(color,vec3(.54,.57,.56),.72);
        totalEmissiveRadiance+=night*step(63.,buildingInfo.w)*step(.47,seed)*mix(vec3(.58,.28,.10),vec3(.11,.52,.78),step(.78,seed))*.51;
      } else if(kind<4.5){
        totalEmissiveRadiance+=vec3(1.6,.04,.014);
      } else {
        color=mix(vec3(.074,.12,.15),vec3(.26,.30,.32),seed);
        if(seed>.88) color=vec3(.31,.139,.084);
      }
      diffuseColor.rgb=color;`);
  };
  snowy(mat,.84);
  const key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+mapped+!!clip;
  return mat;
}

export function architecture(night,clip=null) {
  const material=cladding(night,false,clip);
  const kit=new Map();
  return function build(lots) {
    const group=new THREE.Group();
    const kinds=new Map();
    for (const lot of lots) {
      if(!kinds.has(lot.kind)) kinds.set(lot.kind,[]);
      kinds.get(lot.kind).push(lot);
    }
    const transform=new THREE.Object3D();
    for(const [kind,list] of kinds){
      if(!kit.has(kind)) kit.set(kind,building(kind));
      const mesh=new THREE.InstancedMesh(kit.get(kind),material,list.length);
      mesh.name='District / '+kind;
      list.forEach(({x,y,z,w,h,d,angle,color},i)=>{
        transform.position.set(x,y,z);
        transform.rotation.y=angle;
        transform.scale.set(w,h,d);
        transform.updateMatrix();
        mesh.setMatrixAt(i,transform.matrix);
        mesh.setColorAt(i,new THREE.Color(color));
      });
      mesh.castShadow=false;
      group.add(mesh);
    }
    return group;
  };
}
