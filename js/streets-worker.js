// Convert the local OSM extract off the render thread. Flatten the geometry into
// a single indexed mesh. The last row of each range records the ground anchor.
const paintwork = [
  [194,177,144],[122,135,138],[145,112,96],[160,144,121],[203,192,170],
  [94,111,115],[166,136,106],[108,82,68],[168,168,158],[137,133,118],
];
const glasswork = [[36,84,105],[39,93,88],[81,92,113],[37,49,65],[108,144,152]];

function obstructs(x,z,pads,margin=0) {
  return pads.some(([a,b,u,v,length])=>{
    const longitudinal=Math.abs((x-a)*u+(z-b)*v);
    const lateral=Math.abs((z-b)*u-(x-a)*v-120);
    return (longitudinal<length+810+margin && lateral<659+margin) ||
      (longitudinal<length+2500+margin && lateral<340+margin);
  });
}

function reversed(points,first,end) {
  let area=0;
  for(let i=first;i<end;i++){
    const j=i===end-1?first:i+1;
    area+=points[2*i]*points[2*j+1]-points[2*i+1]*points[2*j];
  }
  return (area<0)!==(first>0);
}

export function extrude(rows, pads, budget) {
  let total=0, cores=0, triangles=0;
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
    triangles+=2*count+Math.max(row[4].length/3,count);
    // Keep small rooftop plant rooms inside the footprint, including concave
    // outlines. The centre must be on the same side of every directed edge.
    let core=null;
    if(!row[1] && !row[3].length && Math.abs(row[0])>=160 && (cores+1)*120<=budget){
      let r=16, longest=0, u=1, v=0, sign=0;
      for(let i=0;i<p.length && r>=6;i+=2){
        const next=i+2===p.length?0:i+2;
        const dx=p[next]-p[i],dz=p[next+1]-p[i+1],len=Math.hypot(dx,dz);
        if(!len) continue;
        const cross=(x-p[i]*.5)*dz-(z-p[i+1]*.5)*dx;
        if(!sign) sign=Math.sign(cross);
        r=Math.min(r,cross*sign/len);
        if(len>longest){longest=len;u=dx/len;v=dz/len;}
      }
      if(r>=6 && longest){
        core={r:Math.floor(r),u,v};
        cores++;
      }
    }
    selected.push({row,x,z,core});
  }
  // Five vertices per corner plus an apex or a twenty-vertex plant room.
  const max=total*5+selected.length+cores*20;
  const position=new Float32Array(max*3), uv=new Float32Array(max*2);
  const normal=new Int8Array(max*3), color=new Uint8Array(max*3), surface=new Uint8Array(max*4);
  const index=new Uint32Array(triangles*3+cores*30);
  const anchors=new Float32Array(selected.length*3);
  let n=0,j=0,anchor=0;
  for(const {row:[raw,base,points,holes,faces],x,z,core} of selected) {
    const height=Math.abs(raw)*.1, seed=(Math.imul(points[0],1777)^Math.imul(points[1],83))&255;
    const style=height>42 && seed<210 ? 3 : height>12 && seed>146 ? 6 : 0;
    const palette=style===3 ? glasswork : paintwork;
    const tint=palette[seed%palette.length];
    const peaked=height<=11 && points.length===8 && seed>50;
    // The mapped height includes the uppermost floor.
    const top=height-(peaked?Math.min(height*.26,2.4):core?Math.min(height*.10,3.8):0);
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
      const dx=a-x,dz=b-z;
      if(core) vertex(a,top,b,0,1,0,dx*core.u+dz*core.v,dz*core.u-dx*core.v,1,core.r);
      else if(peaked){
        const tilt=2*(height-top)/Math.max(9,dx*dx+dz*dz);
        const inv=1/Math.hypot(dx*tilt,1,dz*tilt);
        vertex(a,top,b,dx*tilt*inv,inv,dz*tilt*inv,dx,dz,5,1);
      }else vertex(a,top,b,0,1,0,dx,dz,1,0);
    }
    if(peaked) vertex(x,height,z,0,1,0,0,0,5,1);
    else for(let i=0;i<faces.length;i+=3) triangle(roof+faces[i+2],roof+faces[i+1],roof+faces[i]);

    // Courtyards have the opposite winding. Do not close them with a roof.
    let first=0;
    for(const end of [...holes,count]){
      const reverse=reversed(points,first,end);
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
    if(core){
      const {u,v,r}=core;
      const end=n;
      // Four walls and one cap, in the same batch as the rest of the block.
      for(let i=0;i<4;i++){
        const a=(i===1||i===2 ? .62 : -.62)*r,b=(i>=2 ? .38 : -.38)*r;
        vertex(x+a*u-b*v,height,z+a*v+b*u,0,1,0,a,b,7,1);
      }
      triangle(end,end+2,end+1);triangle(end,end+3,end+2);
      let nx=v,nz=-u;
      for(let i=0;i<4;i++){
        const a=3*(end+i),b=3*(end+(i+1)%4),k=n;
        vertex(position[a],top,position[a+2],nx,0,nz,0,0,7,0);
        vertex(position[a],height,position[a+2],nx,0,nz,0,1,7,1);
        vertex(position[b],height,position[b+2],nx,0,nz,1,1,7,1);
        vertex(position[b],top,position[b+2],nx,0,nz,1,0,7,0);
        triangle(k,k+1,k+2);triangle(k,k+2,k+3);
        const oldX=nx;nx=-nz;nz=oldX;
      }
    }
    anchors[anchor++]=x;anchors[anchor++]=z;anchors[anchor++]=n;
  }
  return {position:position.subarray(0,n*3),normal:normal.subarray(0,n*3),color:color.subarray(0,n*3),
    uv:uv.subarray(0,n*2),surface:surface.subarray(0,n*4),index:index.subarray(0,j),anchors};
}

function line(ctx,p) {
  ctx.moveTo(p[0]*.5,p[1]*.5);
  for(let i=2;i<p.length;i+=2) ctx.lineTo(p[i]*.5,p[i+1]*.5);
}

// Sweep the footprint away from the daytime sun. Facing strips and the cap
// must wind the same way to avoid cancellation in the canvas fill rule.
function shadow(ctx,p,holes,h){
  const dx=.50*h,dz=-.30*h;
  let first=0;
  ctx.beginPath();
  const ends=[...holes,p.length/2];
  const winding=ends.map((end,i)=>reversed(p,ends[i-1]||0,end));
  for(let k=0;k<ends.length;k++){
    const end=ends[k],reverse=winding[k];
    for(let i=first;i<end;i++){
      const a=reverse?end-1-i+first:i;
      if(i===first) ctx.moveTo(p[a*2]*.5,p[a*2+1]*.5);
      else ctx.lineTo(p[a*2]*.5,p[a*2+1]*.5);
    }
    ctx.closePath();
    first=end;
  }
  ctx.stroke();
  // The connecting strips start on the side facing away from the light.
  first=0;
  for(let k=0;k<ends.length;k++){
    const end=ends[k],reverse=winding[k];
    for(let i=first;i<end;i++){
      const j=i+1===end?first:i+1;
      const from=(reverse?j:i)*2,to=(reverse?i:j)*2;
      const x=p[from]*.5,z=p[from+1]*.5,a=p[to]*.5,b=p[to+1]*.5;
      if((b-z)*dx<=(a-x)*dz) continue;
      ctx.moveTo(x,z);ctx.lineTo(x+dx,z+dz);
      ctx.lineTo(a+dx,b+dz);ctx.lineTo(a,b);ctx.closePath();
    }
    first=end;
  }
  ctx.fill();
}

function planFor(data,size,pads){
  const {buildings,roads,cover,radius}=data;
  const canvas=new OffscreenCanvas(size,size);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const k=size/(2*radius);
  ctx.setTransform(k,0,0,k,size/2,size/2);
  // RGB carries pavement value, vegetation and emitted light. Transparent
  // areas reveal the animated sea underneath mapped coastlines and rivers.
  ctx.fillStyle=data.id.endsWith('-air')?'#729602':'#753305';
  ctx.fillRect(-radius,-radius,2*radius,2*radius);
  const fills=['#000000','#70d502','#44fe00','#88a600','#f38000','#620f07','#9b2408'];
  for(const [kind,loops] of cover) {
    if(!kind) ctx.globalCompositeOperation='destination-out';
    ctx.fillStyle=fills[kind];
    ctx.beginPath();
    for(const path of loops){line(ctx,path);ctx.closePath();}
    ctx.fill('evenodd');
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
    stroke(w,rail?'#4a0509':w<4?'#8a2e08':w<10?'#4a0017':'#400031');
    if(rail || w>=9){
      ctx.setLineDash(rail?[4,4]:[9,15]);stroke(rail?2.8:1.3,rail?'#890607':'#a41294');ctx.setLineDash([]);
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
  // Apply occlusion over the asphalt, before additive pools of lamplight.
  // Source-atop keeps rivers and the shoreline transparent.
  ctx.globalCompositeOperation='source-atop';
  ctx.strokeStyle='#18171259';ctx.fillStyle='#13220d78';ctx.lineWidth=7;
  for(const [h,base,p,holes] of buildings){
    if(!base) shadow(ctx,p,holes,Math.min(188,Math.abs(h)*.1));
  }
  // Only blue carries emission. Changing alpha here would add dark patches
  // to the water beside bridges. Reuse the same pixels for tree placement.
  const plan=ctx.getImageData(0,0,size,size),pixel=plan.data;
  const reach=k*10,falloff=1/(reach*reach);
  for(let i=0;i<lamps.length;i+=3){
    const x=lamps[i]*k+size/2-.5,z=lamps[i+1]*k+size/2-.5;
    for(let y=Math.max(0,Math.ceil(z-reach));y<=z+reach && y<size;y++){
      const row=(y-z)*(y-z);
      for(let a=Math.max(0,Math.ceil(x-reach));a<=x+reach && a<size;a++){
        const strength=1.-((a-x)*(a-x)+row)*falloff;
        const offset=(a+y*size)*4;
        if(strength>0 && pixel[offset+3]) pixel[offset+2]+=129*strength*strength;
      }
    }
  }
  ctx.putImageData(plan,0,0);
  let state=1987;
  const rand=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
  const trees=[];
  for(let i=0;i<avenues.length;i+=2){
    const x=avenues[i],z=avenues[i+1];
    if(x*x+z*z>radius*radius || obstructs(x,z,pads) || rand()<.18) continue;
    const at=(Math.floor(x*k+size/2)+size*Math.floor(z*k+size/2))*4;
    if(pixel[at+3]>235 && pixel[at]>104 && pixel[at+1]>26 && pixel[at+2]<22) trees.push(x,z,3.7+rand()*2.4);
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
    ctx.beginPath();ctx.arc(x+r*.52,z-r*.31,r*1.33,0,Math.PI*2);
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
