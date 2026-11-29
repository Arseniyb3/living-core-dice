import {AnimationMixer,BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Mesh,ShaderMaterial,Vector2,Vector3} from "../dice-so-nice/libs/three.module.min.js";
import {engraving} from "./engraving.js";
import {hullFor} from "./contacts.js";
import {hullDefinitions} from "./hulls.js";
import {addBroodOrPollen} from "./bursts.js";

import {growWoodland} from "./woodland.js";
import {silkMotion,broodShader} from "./silk.js";
import {broodSurface,scaffold} from "./cocoon.js";
import {addCrawlers} from "./spiderlings.js";

const resources=new WeakMap(),forms=[new WeakMap(),new WeakMap()];
const silkFrames=new WeakMap();
const v=()=>new Vector3(),mix=(a,b,t)=>a.clone().lerp(b,t),tau=2*Math.PI;
const sineRandom=k=>{const x=Math.sin(k*71.39+5.52)*23412.231;return x-Math.floor(x);};

function topology(geometry,shape){
  if(!geometry.boundingSphere)geometry.computeBoundingSphere();
  const radius=geometry.boundingSphere.radius,hull=hullFor(shape),raw=hullDefinitions[shape];
  const faces=hull.normals.map((n,i)=>({n,area:0,corners:raw.faces[i].map(j=>hull.vertices[j].clone())}));
  const {position,uv}=geometry.attributes;
  for(let i=0;i<(geometry.index?.count??position.count);i+=3){
    const ids=[0,1,2].map(k=>geometry.index?geometry.index.getX(i+k):i+k);
    const [a,b,c]=ids.map(k=>v().fromBufferAttribute(position,k).divideScalar(radius));
    const ab=b.sub(a),ac=c.sub(a),cross=v().crossVectors(ab,ac),area=cross.length();
    if(area<.000001)continue;
    const n=cross.divideScalar(area),f=faces.find(f=>f.n.dot(n)>.9996);
    if(!f || area<=f.area)continue;
    const [u,ub,uc]=ids.map(k=>new Vector2().fromBufferAttribute(uv,k));
    Object.assign(f,{a,ab,ac,u,ub:ub.sub(u),uc:uc.sub(u),d:f.n.dot(a),area});
  }
  for(const f of faces){
    const scale=f.d/f.n.dot(f.corners[0]);
    f.corners.forEach(p=>p.multiplyScalar(scale));
    f.center=f.corners.reduce((s,p)=>s.add(p),v()).divideScalar(f.corners.length);
    f.bb=f.ab.dot(f.ab);f.bc=f.ab.dot(f.ac);f.cc=f.ac.dot(f.ac);f.det=f.bb*f.cc-f.bc*f.bc;
  }
  function project(dir){
    let face=faces[0],best=-Infinity;
    for(const f of faces){const k=f.n.dot(dir)/f.d;if(k>best){best=k;face=f;}}
    return {p:dir.clone().divideScalar(best),face};
  }
  function mark(point,f){
    let p;
    if(f) p=point.clone().addScaledVector(f.n,f.d-f.n.dot(point));
    else {const hit=project(point);p=hit.p;f=hit.face;}
    p.sub(f.a);
    const b=p.dot(f.ab),c=p.dot(f.ac);
    return f.u.clone().addScaledVector(f.ub,(b*f.cc-c*f.bc)/f.det).addScaledVector(f.uc,(c*f.bb-b*f.bc)/f.det);
  }
  return {faces,project,mark,radius};
}

function relief(source,shape,fairy,atlas,sculpts){
  let cache=forms[Number(fairy)],key=source;
  if(fairy){
    if(!cache.has(source))cache.set(source,new WeakMap());
    cache=cache.get(source);key=atlas;
  }
  if(cache.has(key))return cache.get(key);
  const frame=topology(source,shape);
  const pos=[],uv=[],tints=[],pins=[],grain=[],pivots=[],hinges=[],index=[];
  const silkUV=[];
  const bakedNormals=[];
  let mobility=0;
  function vertex(p,color,bark=null){
    if(fairy){
      grain.push(bark?.u??0,bark?.v??0,bark?.sculpt??(bark?.leaf?4:bark?.hinge?3:bark?.seedhead?2:bark?.u!==undefined?1:0));
      const hinge=bark?.hinge??bark?.axis,pivot=bark?.pivot;
      if(bark?.bakedNormal)bakedNormals.push([pos.length/3,bark.bakedNormal]);
      pivots.push(pivot?.x??0,pivot?.y??0,pivot?.z??0);
      hinges.push(hinge?.x??0,hinge?.y??0,hinge?.z??0,bark?.weight??0);
    }else silkUV.push(bark?.u??0,bark?.v??0,bark?.panel??0);
    pins.push(mobility);
    const m=(!fairy || bark?.seedhead)?frame.mark(bark?.markPoint??p,bark?.face):null;
    pos.push(p.x,p.y,p.z);uv.push(m?.x??0,m?.y??0);tints.push(color[0],color[1],color[2]);
    return pos.length/3-1;
  }
  function tube(points,radius,color,sides=5,flex=null,silkPhase=null){
    const start=pos.length/3;
    let side;
    for(let j=0;j<points.length;j++){
      const t=j/(points.length-1),p=points[j];
      mobility=flex?flex(t):0;
      const axis=v().subVectors(points[Math.min(j+1,points.length-1)],points[Math.max(0,j-1)]).normalize();
      side=side??v().crossVectors(axis,Math.abs(axis.y)<.88?new Vector3(0,1,0):new Vector3(1,0,0));
      side.addScaledVector(axis,-side.dot(axis)).normalize();const up=v().crossVectors(axis,side);
      const r=typeof radius==="number"?radius:radius(t);
      for(let k=0;k<sides;k++){
        const a=k*tau/sides;
        const weave=silkPhase===null?null:{u:t,v:k/sides,panel:-1-silkPhase};
        vertex(p.clone().addScaledVector(side,Math.cos(a)*r).addScaledVector(up,Math.sin(a)*r),color,weave);
        if(j){const h=start+(j-1)*sides+k,l=start+(j-1)*sides+(k+1)%sides;index.push(h,l,h+sides,l,l+sides,h+sides);}
      }
    }
  }
  const points=(count,fn)=>Array.from({length:count+1},(_,i)=>fn(i/count));
  function stone(center,size,color,flex=0){
    mobility=flex;
    const first=pos.length/3,small=fairy && size<.025;
    const rings=small?3:4,sides=small?6:8;
    for(let j=0;j<=rings;j++)for(let k=0;k<sides;k++){
      const a=Math.PI*j/rings,b=tau*k/sides;
      vertex(center.clone().add(new Vector3(Math.sin(a)*Math.cos(b),.90*Math.cos(a),Math.sin(a)*Math.sin(b)).multiplyScalar(size)),color);
      if(j){const o=first+(j-1)*sides+k,p=first+(j-1)*sides+(k+1)%sides;index.push(o,o+sides,p,p,o+sides,p+sides);}
    }
  }
  if(!fairy){
    // Spans rest close to the bed at their anchors and bridge the hollows
    // between them. A sister fibre occasionally splits out of a binding.
    for(let i=0;i<20;i++){
      const axis=new Vector3(Math.sin(i*2.39),.25+1.7*sineRandom(9+i),Math.cos(i*2.39)).normalize();
      const u=v().crossVectors(axis,new Vector3(0,0,1)).normalize(),w=v().crossVectors(axis,u);
      const offset=(sineRandom(i+14)-.5)*1.32,count=i%4===0?2:1;
      const phase=tau*sineRandom(i+31),spans=2+i%4,slack=sineRandom(i+41);
      const width=.0020+.0023*sineRandom(i+71);
      const warm=sineRandom(i+61),tint=.22+.23*sineRandom(i+91);
      for(let strand=0;strand<count;strand++){
        const curve=points(42,t=>{
          const a=t*tau+.1*i,drift=.035*Math.sin(3*a+phase)+.018*Math.sin(7*a-phase);
          const fork=strand*(.006+.047*(.5+.5*Math.sin(2*a+phase))**2);
          const p=u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w,Math.sin(a))
            .addScaledVector(axis,offset+(.06+.12*slack)*Math.sin(2*a+i)+drift+fork);
          const hit=frame.project(p),bed=broodSurface(hit.p,hit.face);
          const span=.5-.5*Math.cos(spans*a+phase);
          return bed.lerp(hit.p,.31+(.27+.28*slack)*span).addScaledVector(p.normalize(),.022+span*(.012+.021*slack)+strand*.004);
        });
        const taper=t=>width*(strand?.56:1)*(.82+.24*Math.cos(t*tau*spans+phase)+.08*Math.sin(3*t*tau-phase));
        const flex=t=>(.13+.31*slack)*(.5-.5*Math.cos(spans*(t*tau+.1*i)+phase));
        tube(curve,taper,[tint*(.87+.18*warm),tint*.97,tint*(1.08-.18*warm)],3,flex,phase/tau);
      }
    }
    // The same physical corner belongs to several faces. Give its tuft to
    // one face so five separate triangular sheets cannot pile up on a d20 tip.
    const cornerFaces=hullDefinitions[shape].faces,owners=new Map();
    cornerFaces.forEach((corners,i)=>corners.forEach((id,j)=>{
      const score=sineRandom(i*13+j*5+.3);
      if(score>(owners.get(id)?.score??.46))owners.set(id,{face:i,score});
    }));
    for(const [i,f] of frame.faces.entries()){
      // A triangular sheet spans each pocket between rim anchors. Silk bunches
      // into many fine strands near the attachment and parts towards the centre.
      for(const [corner,anchor] of f.corners.entries()){
        const next=f.corners[(corner+1)%f.corners.length],prev=f.corners[(corner+f.corners.length-1)%f.corners.length];
        const seed=sineRandom(i*13+corner*5+.3);
        if(owners.get(cornerFaces[i][corner])?.face!==i)continue;
        const left=mix(anchor,prev,.18+.16*seed),right=mix(anchor,next,.19+.17*sineRandom(i+corner));
        const gather=broodSurface(mix(anchor,f.center,.10),f).addScaledVector(f.n,.028);
        let previous=[];
        for(let row=0;row<=5;row++){
          const ids=[],t=row/5;
          for(let k=0;k<=row;k++){
            const w=row?k/row:.5,fringe=mix(left,right,w).lerp(f.center,.23*Math.sin(Math.PI*w));
            const hem=broodSurface(fringe,f).addScaledVector(f.n,.042+.026*Math.sin(Math.PI*w));
            const q=mix(gather,hem,t).addScaledVector(f.n,.030*Math.sin(Math.PI*t));
            mobility=.16*Math.sin(Math.PI*t)+.12*t*Math.sin(Math.PI*w);
            ids.push(vertex(q,[.45,.408,.354],{u:t,v:w*t,panel:1+seed}));
            if(k){index.push(previous[k-1],ids[k-1],ids[k]);if(k<row)index.push(previous[k-1],ids[k],previous[k]);}
          }
          previous=ids;
        }
      }
      const a=mix(f.center,f.corners[0],.76),b=mix(f.center,f.corners[1],.84);
      const arch=t=>mix(a,b,t).addScaledVector(f.n,.027+.046*Math.sin(t*Math.PI));
      tube(points(8,arch),.0025,[.17,.16,.15],3,t=>Math.sin(Math.PI*t));
      for(let j=0;j<2;j++){
        const root=arch(.22+j*.24),end=mix(f.center,f.corners[(j+2)%f.corners.length],.45+.1*sineRandom(i+j));
        const flexAtRoot=Math.sin(Math.PI*(.22+j*.24));
        tube(points(5,t=>mix(root,broodSurface(end,f),t).addScaledVector(f.n,.025*Math.sin(Math.PI*t))),.0019,[.16,.15,.14],3,t=>flexAtRoot*(1-t)+.35*Math.sin(Math.PI*t));
      }
      if(i%3===0)stone(arch(.63),.009,[.46,.49,.50],Math.sin(Math.PI*.63));
    }
  }else{
    growWoodland(frame,{vertex,tube,index},atlas,sculpts);
  }
  const g=new BufferGeometry();
  g.setAttribute("position",new Float32BufferAttribute(pos,3));g.setAttribute("uv",new Float32BufferAttribute(uv,2));
  if(!fairy){g.setAttribute("mobility",new Float32BufferAttribute(pins,1));g.setAttribute("silkWeave",new Float32BufferAttribute(silkUV,3));}
  else{
    g.setAttribute("grain",new Float32BufferAttribute(grain,3));
    g.setAttribute("pivot",new Float32BufferAttribute(pivots,3));
    g.setAttribute("hinge",new Float32BufferAttribute(hinges,4));
  }
  g.setAttribute("tint",new Float32BufferAttribute(tints,3));g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere();
  for(const [i,n] of bakedNormals)g.attributes.normal.setXYZ(i,n.x,n.y,n.z);
  if(!fairy){frame.substrate=scaffold(frame);silkFrames.set(g,frame);}
  cache.set(key,g);
  function release(){
    frame.substrate?.dispose();g.dispose();cache.delete(key);source.removeEventListener("dispose",release);
    if(fairy)atlas.removeEventListener("dispose",release);
  }
  source.addEventListener("dispose",release);
  if(fairy)atlas.addEventListener("dispose",release);
  return g;
}

const vert=`
uniform float radius;
#ifdef SCAFFOLD
attribute vec3 support;
#endif
uniform vec3 silkOffset,silkTwist;
#if defined(RELIEF) && !defined(FAIRY)
attribute float mobility;
attribute vec3 silkWeave;
varying vec3 veil;
#endif
#ifdef RELIEF
attribute vec3 tint;
#endif
#if defined(RELIEF) && defined(FAIRY)
attribute vec3 grain;
attribute vec3 pivot;
attribute vec4 hinge;
varying vec3 branch,bloomFacing;
#endif
varying vec2 mark;varying vec3 local,p,N,V,shade,face,localLamp;
#if !defined(RELIEF) && !defined(FAIRY)
varying vec3 broodView;
#endif
#include <common>
#include <logdepthbuf_pars_vertex>
void main(){
  vec3 deformed=position,oriented=normal;
  #if defined(RELIEF) && defined(FAIRY)
    if(hinge.w>0.){
      vec3 outward=normalize(pivot),reach=position-pivot;
      vec3 force=silkOffset+cross(silkTwist,pivot);
      vec3 radial=cross(hinge.xyz,outward);
      float angle=clamp(dot(force,outward)*2.6+dot(force,radial)*2.1,-.62,.62)*hinge.w;
      float c=cos(angle),s=sin(angle);
      deformed=pivot+c*reach+s*cross(hinge.xyz,reach)+(1.-c)*hinge.xyz*dot(hinge.xyz,reach);
      oriented=c*normal+s*cross(hinge.xyz,normal)+(1.-c)*hinge.xyz*dot(hinge.xyz,normal);
    }
  #endif
  #if defined(RELIEF) && !defined(FAIRY)
    veil=silkWeave;
    vec3 outward=normalize(position);
    vec3 pull=silkOffset+cross(silkTwist,position);
    pull-=outward*min(0.,dot(outward,pull))*.83;
    deformed+=mobility*pull;
  #endif
  face=normal;localLamp=normalize(vec3(-.46,.81,-.36))*mat3(modelMatrix)/length(modelMatrix[0].xyz);
  #ifdef SCAFFOLD
    face=support;
  #endif
  mark=uv;local=deformed/radius;p=mat3(modelMatrix)*local/length(modelMatrix[0].xyz);
  N=normalize(mat3(modelMatrix)*oriented);V=cameraPosition-(modelMatrix*vec4(deformed,1.)).xyz;
  #if !defined(RELIEF) && !defined(FAIRY)
    broodView=normalize(V*mat3(modelMatrix));
  #endif
  #ifdef RELIEF
    shade=tint;
    #ifdef FAIRY
      branch=grain;bloomFacing=mat3(modelMatrix)*hinge.xyz;
    #endif
  #else
    shade=vec3(0.);
  #endif
  gl_Position=projectionMatrix*modelViewMatrix*vec4(deformed,1.);
  #include <logdepthbuf_vertex>
}`;
const frag=`
uniform sampler2D atlas;uniform float fade,bloom,clock;
uniform sampler2D oakColor,oakNormal,oakRelief,petalMap,tepalTint,mossSpray,cambium;
#if defined(RELIEF) && !defined(FAIRY)
varying vec3 veil;
float strand(float coord,float width){
  float aa=min(.36,max(.016,fwidth(coord)*.56));
  return 1.-smoothstep(max(.001,width-aa),width+aa,abs(fract(coord+.5)-.5));
}
#endif
#if defined(RELIEF) && defined(FAIRY)
varying vec3 branch,bloomFacing;
#endif
varying vec2 mark;varying vec3 local,p,N,V,shade,face,localLamp;
#include <common>
#include <logdepthbuf_pars_fragment>
${engraving}
#if !defined(FAIRY) && !defined(RELIEF)
varying vec3 broodView;
${broodShader}
#endif
float grainHash(vec3 v){
 vec3 q=fract(v*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
}
float grain3(vec3 p){
 vec3 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 vec4 l=mix(vec4(grainHash(a),grainHash(a+vec3(0,1,0)),grainHash(a+vec3(0,0,1)),grainHash(a+vec3(0,1,1))),
            vec4(grainHash(a+vec3(1,0,0)),grainHash(a+vec3(1,1,0)),grainHash(a+vec3(1,0,1)),grainHash(a+vec3(1))),f.x);
 return mix(mix(l.x,l.y,f.y),mix(l.z,l.w,f.y),f.z);
}
void main(){
 #include <logdepthbuf_fragment>
 vec3 n=normalize(N),v=normalize(V),l=normalize(vec3(-.46,.81,-.36));if(!gl_FrontFacing)n=-n;
 float light=.36+.64*max(0.,dot(n,l)),rim=pow(1.-abs(dot(n,v)),2.7);
 float spec=pow(max(0.,dot(n,normalize(l+v))),24.);
 vec3 col,glow=vec3(0);
 #ifdef RELIEF
   #ifdef FAIRY
     if(branch.z>4.5){
       vec4 shoot=texture2D(mossSpray,branch.xy);
       if(shoot.a<.39) discard;
       float lightThrough=.66+.32*abs(dot(n,l))+.14*branch.y;
       col=shoot.rgb*vec3(shade.r,1.,.88)*shade.g*lightThrough;
     }else if(branch.z>3.5){
       float t=branch.x,w=branch.y;
       float midrib=1.-smoothstep(.003,.054+fwidth(w),abs(w));
       float forks=abs(fract(8.5*t-1.3*abs(w)-.46*w*w)-.5);
       float vein=(1.-smoothstep(.007,.052+fwidth(t)*4.,forks))*(1.-abs(w));
       col=shade*(.34+.74*light)*(.67+.32*grain3(local*79.)+.12*(1.-abs(w)));
       col+=vec3(.085,.092,.032)*(.82*midrib+.60*vein)+vec3(.024,.022,.010)*spec;
     }else if(branch.z>2.5){
       float t=branch.x,w=branch.y;
       vec3 paper=texture2D(petalMap,vec2(t,.5+.5*w)).rgb;
       vec2 pigmentUV=vec2(t,(2.-shade.b+.016+.968*(.5+.5*w))/3.);
       vec3 sampled=texture2D(tepalTint,pigmentUV).rgb;
       float edge=smoothstep(.58,.99,max(abs(w)*(.55+.48*t),t+.058*sin(4.*w+shade.b))+.065*(paper.g-.48));
       float blush=edge*(.46+.28*(1.-shade.g)) + (gl_FrontFacing?.035:.22);
       vec3 tissue=mix(sampled*vec3(1.13,1.13,1.09),vec3(.81,.65,.48),.23);
       tissue=mix(tissue,tissue*vec3(1.055,.66,.75)+vec3(.040,.011,.020),blush);
       tissue=mix(tissue,vec3(.56,.255,.051),.39*(1.-smoothstep(.08,.60,t)));
       float vein=paper.r-.52,wrap=.49+.48*max(0.,dot(n,l))+.17*max(0.,-dot(n,l));
       col=tissue*(wrap+.19*vein+.07*paper.g)*shade.r+vec3(.073,.052,.039)*(rim*.31+spec*.15);
     }else if(branch.z>1.5){
       float seeds=grain3(local*148.);
       float rad=length(branch.xy);
       vec3 velvet=mix(vec3(.68,.369,.100),vec3(.96,.684,.327),.44+.24*seeds+.18*(1.-rad));
       velvet*=.82+.18*light-.15*smoothstep(.75,1.,rad);
       vec4 glyph=texture2D(atlas,mark);
       float ink=smoothstep(.025,.58,glyph.b)*step(0.,dot(bloomFacing,v));
       col=mix(velvet,vec3(.035,.012,.005),ink);
     }else if(branch.z>.5){
       vec2 grainUV=branch.xy*vec2(.82,.76);
       vec3 bark=texture2D(oakColor,grainUV).rgb;
       vec3 detail=texture2D(oakNormal,grainUV).rgb*2.-1.;
       vec3 barkStrip=texture2D(cambium,branch.xy*vec2(1.,.61)).rgb;
       float relief=texture2D(oakRelief,grainUV).r;
       float moss=smoothstep(.33,.89,shade.r+.34*(grain3(local*119.)-.5));
       float wet=shade.b*(1.-moss)*smoothstep(.34,.78,relief);
       float swirl=branch.x*6.28318+ .12*sin(branch.y*16.+3.*sin(branch.x*6.28318));
       float flutes=sin(7.*swirl+.56*sin(4.*swirl+branch.y*5.)+.21*(relief-.5));
       float cleft=smoothstep(.02,.89,flutes);
       vec3 dp1=dFdx(p),dp2=dFdy(p);
       vec2 du1=dFdx(grainUV),du2=dFdy(grainUV);
       vec3 t=cross(dp2,n)*du1.x+cross(n,dp1)*du2.x,b=cross(dp2,n)*du1.y+cross(n,dp1)*du2.y;
       float strength=inversesqrt(max(max(dot(t,t),dot(b,b)),1e-12));
       vec3 barkN=normalize(n+.51*strength*(t*(detail.x+.16*cos(7.*swirl))+b*detail.y));
       vec3 timber=mix(bark*vec3(1.36,.98,.66),barkStrip*vec3(.92,.83,.72),.64);
       timber*=1.14-.16*cleft+.28*(relief-.5)-.14*wet;
       float pile=grain3(local*174.);
       vec3 lichen=mix(vec3(.042,.052,.010),vec3(.24,.265,.047),pile);
       col=mix(timber,lichen,moss)*shade.g*(.33+.86*max(0.,dot(barkN,l)));
       col+=vec3(.24,.164,.096)*pow(max(0.,dot(barkN,normalize(l+v))),25.)*(.075+wet*.79);
     }else{
       float petal=smoothstep(.10,.45,shade.r)*smoothstep(.03,.25,shade.b);
       float fine=grain3(local*152.);
       bool moss=shade.g>shade.r*1.7 && shade.b<shade.g*.48;
       float velvet=moss?(.67+.54*fine):(.98+.06*fine);
       col=shade*velvet*(.28+.78*light)+shade*rim*(.12+.22*petal);
       col+=vec3(.19,.16,.095)*spec*(moss?.06:.18+.22*petal);
     }
   #else
     if(texture2D(atlas,mark).r>.32)discard;
     col=shade*(.38+.44*light)+vec3(.085,.074,.064)*(spec+.22*rim);
     if(veil.z<-.5){
       float run=veil.x*6.2831853,phase=-1.-veil.z;
       float sheen=.5+.5*cos(run*5.+.7*sin(run*3.)+phase*6.283);
       col=shade*(.40+.43*light)*(.88+.12*sheen)+vec3(.13,.14,.15)*spec*(.28+.72*sheen);
     }else if(veil.z>.5){
       float t=veil.x,w=veil.y/max(t,.012),s=veil.z*17.;
       float run=w*(7.+5.*fract(s))+.58*sin(7.*t+w*5.+s)+.36*sin(w*18.+s)*t;
       float warp=strand(run,.079)+.38*strand(1.89*run+.61*sin(8.*t+s),.067);
       float tie=strand(t*(3.+fract(s*.7)*3.)+w*.85+.57*sin(w*6.+s),.042);
       float nap=(.7+.3*sin(run*2.+s))*(1.-smoothstep(.70,1.,t));
       float coverage=max(warp*.92,tie*(.31+.53*nap))+.21*(1.-smoothstep(.05,.49,t));
       if(coverage<.40+.24*t*t+.10*sin(12.*t+w*9.+s))discard;
       col=mix(vec3(.053,.047,.049),vec3(.28,.253,.237),clamp(coverage*.54+.09*nap,0.,1.))*(.61+.39*light);
     }
   #endif
 #else
   #ifdef FAIRY
     discard;
   #else
     vec3 flatN=normalize(face);
     col=livingBrood(local,flatN,clock,localLamp,normalize(broodView))*(.54+.65*light);
     vec4 thread=texture2D(atlas,mark);
     float fringe=grain3(local*121.);
     float gap=grain3(local*12.+flatN*.18)*.84+.16*grain3(local*45.);
     col*=1.-.35*smoothstep(.54,.82,gap);
     col=mix(col,col*.48,smoothstep(.12,.70,thread.r));
     vec3 silkInk=vec3(.61,.453,.296)*(.51+.46*light)*(.85+.15*fringe);
     col=mix(col,silkInk,smoothstep(.07,.72,thread.b));
   #endif
 #endif
 gl_FragColor=vec4(bloom>.5?glow:col+glow,fade);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
export function applySculpture(die,kind,dice3d,maps=[],sculpts=[]){
  const fairy=kind==="fairy",base=die.material,decoration=relief(die.geometry,die.shape,fairy,base.map,sculpts);
  let pair=resources.get(base);
  if(!pair){
    pair=[false,true].map(outer=>{
      const mat=new ShaderMaterial({vertexShader:vert,fragmentShader:frag,side:DoubleSide,transparent:true,forceSinglePass:true,
        defines:{...(fairy?{FAIRY:1}:{}),...(outer?{RELIEF:1}:{})},
        uniforms:{atlas:{value:base.map},oakColor:{value:maps[0]??null},oakNormal:{value:maps[1]??null},oakRelief:{value:maps[2]??null},petalMap:{value:maps[3]??null},tepalTint:{value:maps[4]??null},mossSpray:{value:maps[5]??null},cambium:{value:maps[6]??null},radius:{value:1},fade:{value:1},bloom:{value:0},clock:{value:0},silkOffset:{value:v()},silkTwist:{value:v()}}});
      mat.name=(fairy?"Court of Pollen":"Silkbound")+(outer?" relief":" gemstone");
      mat.userData.system=base.userData.system;mat.emissive=new Color(fairy?0x789563:0);
      mat.onBeforeRender=function(renderer,scene,camera,g,node){
        const u=this.uniforms;u.radius.value=outer?1:g.boundingSphere.radius;
        u.clock.value=dice3d.uniforms.time.value;
        if(outer){
          const state=silkMotion(node.parent,u.clock.value);
          u.silkOffset.value.copy(state.offset);u.silkTwist.value.copy(state.twist);
        }
        u.fade.value=outer?node.parent.material.opacity:this.opacity;
        u.bloom.value=dice3d.DiceFactory.realisticLighting?dice3d.uniforms.globalBloom.value:0;this.uniformsNeedUpdate=true;
      };
      return mat;
    });
    pair[0].mixer=new AnimationMixer(pair[0]);
    // DSN retains the native die for physics and selection. Only the woven
    // geometry casts a shadow or draws a colour pass.
    if(!fairy){
      const cave=pair[0].clone();cave.defines={SCAFFOLD:1};cave.emissive=new Color(0);
      cave.uniforms.deepTint={value:maps[0][1]};cave.uniforms.deepRelief={value:maps[0][2]};
      cave.onBeforeRender=function(renderer,scene,camera,g,node){
        this.uniforms.radius.value=1;this.uniforms.clock.value=dice3d.uniforms.time.value;
        this.uniforms.fade.value=node.parent.parent.material.opacity;
        this.uniforms.bloom.value=dice3d.DiceFactory.realisticLighting?dice3d.uniforms.globalBloom.value:0;
        this.uniformsNeedUpdate=true;
      };
      pair.push(cave);
    }
    pair[0].visible=false;
    base.addEventListener("dispose",()=>{pair.forEach(m=>m.dispose());resources.delete(base);});resources.set(base,pair);
  }
  die.material=pair[0];
  const shell=new Mesh(decoration,pair[1]);shell.name=fairy?"Woodland flowers and roots":"Bound cocoon";
  if(fairy){shell.castShadow=true;shell.receiveShadow=true;die.castShadow=false;}
  shell.scale.setScalar(die.geometry.boundingSphere.radius);shell.layers.enable(1);shell.raycast=()=>{};die.add(shell);
  if(!fairy){
    const frame=silkFrames.get(decoration);
    addCrawlers(shell,frame,base,dice3d,maps[0],sculpts[0]);
    const bowl=new Mesh(frame.substrate,pair[2]);bowl.name="Recessed silk scaffold";
    bowl.renderOrder=-1;bowl.raycast=()=>{};bowl.layers.enable(1);shell.add(bowl);
  }
  addBroodOrPollen(die,base,dice3d,fairy,maps[0]);
}
