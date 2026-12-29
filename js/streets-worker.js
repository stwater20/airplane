// Convert the local OSM extract off the render thread. Flatten the geometry into
// a single indexed mesh. The last row of each range records the ground anchor.
const paintwork = [
  [174,163,138],[138,138,131],[131,116,109],[148,135,111],[176,163,142],
  [109,115,115],[160,144,121],[116,99,89],[156,153,144],[139,136,124],
];
const glasswork = [[58,89,106],[54,92,97],[67,80,97],[52,66,86],[89,118,134]];

function obstructs(x,z,pads,margin=0) {
  return pads.some(([a,b,u,v,length])=>{
    const longitudinal=Math.abs((x-a)*u+(z-b)*v);
    const lateral=Math.abs((z-b)*u-(x-a)*v-120);
    return (longitudinal<length+810+margin && lateral<659+margin) ||
      (longitudinal<length+2500+margin && lateral<340+margin);
  });
}

export function extrude(rows, pads, budget) {
  let total=0;
  const selected=[];
  // Vary the cutoff by footprint size and position. A fixed radius creates
  // a conspicuous ring in dense districts such as Sumida.
  const ranked=rows.map(row=>{
    const p=row[2], jitter=((Math.imul(p[0],3391)^Math.imul(p[1],179))&255)/255;
    const importance=Math.min(3,Math.sqrt(Math.abs(row[0])/80)+p.length/60);
    return {row,rank:Math.hypot(p[0],p[1])*(.55+jitter*.83)/importance};
  });
  ranked.sort((a,b)=>a.rank-b.rank);
  for(const {row} of ranked) {
    const p=row[2], count=p.length/2;
    let x=0,z=0;
    for(let i=0;i<p.length;i+=2){ x+=p[i]; z+=p[i+1]; }
    x/=2*count; z/=2*count;
    if(pads.length){
      let hit=obstructs(x,z,pads,30);
      for(let i=0;i<p.length&&!hit;i+=2) hit=obstructs(p[i]/2,p[i+1]/2,pads,10);
      if(hit) continue;
    }
    if(total+count>budget) break;
    total+=count;
    selected.push({row,x,z});
  }
  // At most 5 vertices per corner. The optional hipped roof has one extra vertex.
  const max=total*5+selected.length;
  const position=new Float32Array(max*3), uv=new Float32Array(max*2);
  const normal=new Int8Array(max*3), color=new Uint8Array(max*3), surface=new Uint8Array(max*4);
  const index=new Uint32Array(total*12);
  const anchors=new Float32Array(selected.length*3);
  let n=0,j=0,anchor=0;
  for(const {row:[raw,base,points,holes,faces],x,z} of selected) {
    const height=Math.abs(raw)*.1, seed=(Math.imul(points[0],1777)^Math.imul(points[1],83))&255;
    const style=height>42 && seed<210 ? 3 : height>12 && seed>146 ? 6 : 0;
    const palette=style===3 ? glasswork : paintwork;
    const tint=palette[seed%palette.length];
    const peaked=height<=11 && points.length===8 && seed>50;
    const top=height-(peaked?Math.min(height*.26,2.4):0);
    const bottom=base>0 ? base*.1 : -4;
    const count=points.length/2;
    function vertex(a,y,b,nx,ny,nz,u,v,finish,level) {
      const k=n*3;
      position[k]=a; position[k+1]=y; position[k+2]=b;
      normal[k]=Math.round(nx*127);normal[k+1]=Math.round(ny*127);normal[k+2]=Math.round(nz*127);
      color[k]=tint[0];color[k+1]=tint[1];color[k+2]=tint[2];
      uv[n*2]=u;uv[n*2+1]=v;
      surface[4*n]=finish; surface[4*n+1]=seed;
      surface[4*n+2]=level; surface[4*n+3]=Math.min(255,Math.ceil(height));
      n++;
    }
    function triangle(a,b,c){index[j++]=a;index[j++]=b;index[j++]=c;}
    const roof=n;
    for(let i=0;i<count;i++){
      const a=points[2*i]*.5,b=points[2*i+1]*.5;
      vertex(a,top,b,0,1,0,a-x,b-z,peaked?5:1,1);
    }
    if(peaked) vertex(x,height,z,0,1,0,0,0,5,1);
    else for(let i=0;i<faces.length;i+=3) triangle(roof+faces[i+2],roof+faces[i+1],roof+faces[i]);

    // Courtyards have the opposite winding. Do not close them with a roof.
    let first=0;
    for(const end of [...holes,count]){
      let area=0;
      for(let i=first;i<end;i++){
        const b=i===end-1?first:i+1;
        area+=points[i*2]*points[b*2+1]-points[i*2+1]*points[b*2];
      }
      const reverse=(area<0)!==(first>0);
      for(let i=first;i<end;i++) {
        const other=i===end-1?first:i+1;
        const a=reverse?other:i, b=reverse?i:other;
        const x0=points[a*2]*.5,z0=points[a*2+1]*.5,x1=points[b*2]*.5,z1=points[b*2+1]*.5;
        const length=Math.hypot(x1-x0,z1-z0);
        if(length<.1) continue;
        if(peaked) triangle(roof+b,roof+a,roof+count);
        const nx=(z1-z0)/length,nz=(x0-x1)/length,v=n;
        vertex(x0,bottom,z0,nx,0,nz,0,bottom,style,0);
        vertex(x0,top,z0,nx,0,nz,0,top,style,1);
        vertex(x1,top,z1,nx,0,nz,length,top,style,1);
        vertex(x1,bottom,z1,nx,0,nz,length,bottom,style,0);
        triangle(v,v+1,v+2);triangle(v,v+2,v+3);
      }
      first=end;
    }
    anchors[anchor++]=x;anchors[anchor++]=z;anchors[anchor++]=n;
  }
  return {position:position.subarray(0,n*3),normal:normal.subarray(0,n*3),color:color.subarray(0,n*3),
    uv:uv.subarray(0,n*2),surface:surface.subarray(0,n*4),index:index.subarray(0,j),anchors};
}

function line(ctx,p,offset=0) {
  ctx.moveTo(p[0]*.5+offset*.67,p[1]*.5+offset);
  for(let i=2;i<p.length;i+=2) ctx.lineTo(p[i]*.5+offset*.67,p[i+1]*.5+offset);
}

function planFor(data,size,pads){
  const {buildings,roads,cover,radius}=data;
  const canvas=new OffscreenCanvas(size,size);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const k=size/(2*radius);
  ctx.setTransform(k,0,0,k,size/2,size/2);
  // RGB carries pavement value, vegetation and emitted light. Transparent
  // areas reveal the animated sea underneath mapped coastlines and rivers.
  ctx.fillStyle=data.id.endsWith('-air')?'#729602':'#7b3705';
  ctx.fillRect(-radius,-radius,2*radius,2*radius);
  const fills=['#000000','#70d502','#44fe00','#88a600','#f38000','#840a07','#ae2708'];
  for(const [kind,loops] of cover) {
    if(!kind) ctx.globalCompositeOperation='destination-out';
    ctx.fillStyle=fills[kind];
    ctx.beginPath();
    for(const path of loops){line(ctx,path);ctx.closePath();}
    ctx.fill('evenodd');
  }
  ctx.globalCompositeOperation='source-atop';
  // Ambient occlusion follows the true outline and includes setbacks.
  for(const [h,base,pts] of buildings) {
    if(base>0) continue;
    const stretch=Math.min(105,Math.abs(h)*.056);
    ctx.fillStyle='#1015194f';
    for(let step=1;step<=3;step++){
      ctx.beginPath();line(ctx,pts,stretch*step/3);ctx.fill();
    }
    ctx.fillStyle=h>0?'#533430':'#67391d';
    ctx.beginPath();line(ctx,pts);ctx.fill();
  }
  const lamps=[], bridges=[], cherry=[], avenues=[];
  // Trace the two banks of the Sumida on the land mask before roads cover the water.
  if(data.id==='Sumida'){
    const pixels=ctx.getImageData(0,0,size,size).data;
    for(let z=-610;z<1230;z+=15){
      const row=Math.floor(z*k+size/2)*size;
      let start=null;
      for(let x=-1990;x<0;x+=3){
        const wet=pixels[4*(row+Math.floor(x*k+size/2))+3]<127;
        if(wet && start===null) start=x;
        if(!wet && start!==null){
          if(x-start>105 && x-start<415) cherry.push(start-9,z,x+9,z);
          start=null;
        }
      }
    }
  }
  ctx.globalCompositeOperation='source-over';
  ctx.lineJoin='round';ctx.lineCap='round';
  function stroke(w,style){ctx.strokeStyle=style;ctx.lineWidth=w;ctx.stroke();}
  for(const [w,kind,pts] of roads){
    const rail=(kind&1)!==0, bridge=kind>=2;
    ctx.beginPath();line(ctx,pts);
    if(w>4) stroke(w+(bridge?5:3),bridge?'#8a0b23':'#a82710');
    stroke(w,rail?'#4a0509':w<4?'#8a2e08':w<10?'#420017':'#360031');
    if(rail || w>=9){
      ctx.setLineDash(rail?[4,4]:[9,15]);stroke(rail?2.8:1.5,rail?'#890607':'#ce1294');ctx.setLineDash([]);
    }
    if(w<7 && !bridge) continue;
    for(let i=2;i<pts.length;i+=2){
      const x=pts[i-2]*.5,z=pts[i-1]*.5,dx=pts[i]*.5-x,dz=pts[i+1]*.5-z;
      const length=Math.hypot(dx,dz);
      const gap=w>=13?47:83;
      if(bridge && w>=5 && length>2 && Math.hypot(x,z)<radius-50 &&
          !obstructs(x+dx*.5,z+dz*.5,pads,length*.5))
        bridges.push(x,z,dx,dz,w,kind);
      if(!bridge && !rail && w>=10 && length>26){
        for(let t=8;t<length;t+=24){
          const side=(t%48>24?1:-1)*(w*.5+4);
          avenues.push(x+(dx*t-dz*side)/length,z+(dz*t+dx*side)/length);
        }
      }
      if(rail || length<15) continue;
      for(let t=12;t<length;t+=gap) {
        const a=x+(dx*t-dz*w*.45)/length, b=z+(dz*t+dx*w*.45)/length;
        if(a*a+b*b<radius*radius && !obstructs(a,b,pads)) lamps.push(a,b,w);
      }
    }
  }
  ctx.globalCompositeOperation='lighter';
  for(let i=0;i<lamps.length;i+=3){
    const x=lamps[i],z=lamps[i+1];
    ctx.fillStyle='#1e0053';ctx.fillRect(x-4,z-4,8,8);
    ctx.fillStyle='#100018';ctx.fillRect(x-9,z-9,18,18);
  }
  ctx.globalCompositeOperation='source-over';
  let state=1987;
  const rand=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
  const pixel=ctx.getImageData(0,0,size,size).data;
  const trees=[];
  for(let i=0;i<avenues.length;i+=2){
    const x=avenues[i],z=avenues[i+1];
    if(x*x+z*z>radius*radius || obstructs(x,z,pads) || rand()<.18) continue;
    const at=(Math.floor(x*k+size/2)+size*Math.floor(z*k+size/2))*4;
    if(pixel[at+3]>235 && pixel[at+1]>26 && pixel[at+2]<22) trees.push(x,z,3.7+rand()*2.4);
  }
  for(let i=0;i<72000 && trees.length<30000;i++){
    const x=(rand()-.5)*2*radius,z=(rand()-.5)*2*radius;
    if(x*x+z*z>radius*radius || obstructs(x,z,pads)) continue;
    const at=(Math.floor(x*k+size/2)+size*Math.floor(z*k+size/2))*4;
    if(pixel[at+3]<230 || pixel[at+1]<185) continue;
    const r=3.5+rand()*6;
    trees.push(x,z,r);
  }
  for(let i=0;i<trees.length;i+=3){
    const x=trees[i],z=trees[i+1],r=trees[i+2];
    ctx.beginPath();ctx.arc(x+r*.28,z+r*.58,r*1.25,0,Math.PI*2);
    ctx.fillStyle='#143a018a';ctx.fill();
  }
  return {map:canvas.transferToImageBitmap(),trees:new Float32Array(trees),lamps:new Float32Array(lamps),
    cherry:new Float32Array(cherry), bridges:new Float32Array(bridges)};
}

if(typeof self!=='undefined' && typeof document==='undefined') self.onmessage=async({data:request})=>{
  const {id,mobile,pads}=request;
  try{
    const url=new URL('../tiles/streets/'+id+'.json?v=20261227',import.meta.url);
    const response=await fetch(url);
    if(!response.ok) throw Error('City extract '+response.status);
    const data=await response.json();
    if(data.id!==id || !data.radius || !data.roads.length) throw Error('Invalid extract');
    const mesh=extrude(data.buildings,pads,mobile?72000:132000);
    const plan=planFor(data,mobile?1536:2560,pads);
    const transfers=Object.values(mesh).map(a=>a.buffer);
    self.postMessage({id,mesh,...plan},[...transfers,plan.map,plan.trees.buffer,plan.lamps.buffer,plan.bridges.buffer,plan.cherry.buffer]);
  }catch(e){self.postMessage({id,error:String(e)});}
};
