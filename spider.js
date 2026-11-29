import {AnimationMixer,BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Mesh,ShaderMaterial,Vector2,Vector3} from "../dice-so-nice/libs/three.module.min.js";
import {engraving} from "./engraving.js";
import {hullFor} from "./contacts.js";
import {hullDefinitions} from "./hulls.js";
import {addBroodOrPollen} from "./bursts.js";

import {growWoodland} from "./woodland.js";
import {silkMotion,broodShader} from "./silk.js";

const resources=new WeakMap(),forms=[new WeakMap(),new WeakMap()];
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
  function mark(point){
    const {p,face:f}=project(point);p.sub(f.a);
    const b=p.dot(f.ab),c=p.dot(f.ac);
    return f.u.clone().addScaledVector(f.ub,(b*f.cc-c*f.bc)/f.det).addScaledVector(f.uc,(c*f.bb-b*f.bc)/f.det);
  }
  return {faces,project,mark,radius};
}

function relief(source,shape,fairy){
  const cache=forms[Number(fairy)];if(cache.has(source))return cache.get(source);
  const frame=topology(source,shape);
  const pos=[],uv=[],tints=[],pins=[],index=[];
  let mobility=0;
  function vertex(p,color){
    pins.push(mobility);const m=frame.mark(p);pos.push(p.x,p.y,p.z);uv.push(m.x,m.y);tints.push(color[0],color[1],color[2]);
    return pos.length/3-1;
  }
  function tube(points,radius,color,sides=5,flex=null){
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
        vertex(p.clone().addScaledVector(side,Math.cos(a)*r).addScaledVector(up,Math.sin(a)*r),color);
        if(j){const h=start+(j-1)*sides+k,l=start+(j-1)*sides+(k+1)%sides;index.push(h,l,h+sides,l,l+sides,h+sides);}
      }
    }
  }
  const points=(count,fn)=>Array.from({length:count+1},(_,i)=>fn(i/count));
  function stone(center,size,color,flex=0){
    mobility=flex;
    const first=pos.length/3;
    for(let j=0;j<=4;j++)for(let k=0;k<8;k++){
      const a=Math.PI*j/4,b=tau*k/8;
      vertex(center.clone().add(new Vector3(Math.sin(a)*Math.cos(b),.90*Math.cos(a),Math.sin(a)*Math.sin(b)).multiplyScalar(size)),color);
      if(j){const o=first+(j-1)*8+k,p=first+(j-1)*8+(k+1)%8;index.push(o,o+8,p,p,o+8,p+8);}
    }
  }
  if(!fairy){
    // Bundles wind around the convex hull in differently inclined planes. Short
    // loose bridges between adjacent lashings give the cage a second silhouette.
    for(let i=0;i<39;i++){
      const axis=new Vector3(Math.sin(i*2.39),.25+1.7*sineRandom(9+i),Math.cos(i*2.39)).normalize();
      const u=v().crossVectors(axis,new Vector3(0,0,1)).normalize(),w=v().crossVectors(axis,u);
      const offset=(sineRandom(i+14)-.5)*1.32,count=i<11?4:1;
      for(let strand=0;strand<count;strand++){
        const curve=points(78,t=>{
          const a=t*tau+.1*i,p=u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w,Math.sin(a))
            .addScaledVector(axis,offset+.13*Math.sin(2*a+i)+.035*Math.sin(7*a+i)+strand*.018);
          return frame.project(p).p.multiplyScalar(1.014+.014*strand+.017*Math.pow(.5+.5*Math.cos(3*a+i),7.));
        });
        const e=.29+.48*sineRandom(i+strand*37);
        tube(curve,i<11?(strand===1?.009:.0044):.0038,[e*.76,e*.80,e*.77],4,t=>(.18+.18*sineRandom(i))*Math.sin(Math.PI*(3+i%4)*t)**2);
      }
    }
    for(const [i,f] of frame.faces.entries()){
      const a=mix(f.center,f.corners[0],.76),b=mix(f.center,f.corners[1],.84);
      const arch=t=>mix(a,b,t).addScaledVector(f.n,.092*Math.sin(t*Math.PI));
      tube(points(18,arch),.008,[.56,.57,.54],5,t=>Math.sin(Math.PI*t));
      for(let j=0;j<3;j++){
        const root=arch(.22+j*.24),end=mix(f.center,f.corners[(j+2)%f.corners.length],.45+.1*sineRandom(i+j));
        const flexAtRoot=Math.sin(Math.PI*(.22+j*.24));
        tube(points(12,t=>mix(root,end,t).addScaledVector(f.n,.025*Math.sin(Math.PI*t))),.0048,[.35,.39,.39],4,t=>flexAtRoot*(1-t)+.35*Math.sin(Math.PI*t));
      }
      if(i%2===0)stone(arch(.63),.020,[.58,.68,.70],Math.sin(Math.PI*.63));
    }
  }else{
    growWoodland(frame,{vertex,tube,stone,index});
  }
  const g=new BufferGeometry();
  g.setAttribute("position",new Float32BufferAttribute(pos,3));g.setAttribute("uv",new Float32BufferAttribute(uv,2));
  if(!fairy)g.setAttribute("mobility",new Float32BufferAttribute(pins,1));
  g.setAttribute("tint",new Float32BufferAttribute(tints,3));g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere();
  cache.set(source,g);source.addEventListener("dispose",()=>{g.dispose();cache.delete(source);});return g;
}

const vert=`
uniform float radius;
uniform vec3 silkOffset,silkTwist;
#if defined(RELIEF) && !defined(FAIRY)
attribute float mobility;
#endif
#ifdef RELIEF
attribute vec3 tint;
#endif
varying vec2 mark;varying vec3 local,p,N,V,shade,face,localLamp;
#include <common>
#include <logdepthbuf_pars_vertex>
void main(){
  vec3 deformed=position;
  #if defined(RELIEF) && !defined(FAIRY)
    vec3 outward=normalize(position);
    vec3 pull=silkOffset+cross(silkTwist,position);
    pull-=outward*min(0.,dot(outward,pull))*.83;
    deformed+=mobility*pull;
  #endif
  face=normal;localLamp=normalize(vec3(-.46,.81,-.36))*mat3(modelMatrix)/length(modelMatrix[0].xyz);
  mark=uv;local=deformed/radius;p=mat3(modelMatrix)*local/length(modelMatrix[0].xyz);
  N=normalize(mat3(modelMatrix)*normal);V=cameraPosition-(modelMatrix*vec4(deformed,1.)).xyz;
  #ifdef RELIEF
    shade=tint;
  #else
    shade=vec3(0.);
  #endif
  gl_Position=projectionMatrix*modelViewMatrix*vec4(deformed,1.);
  #include <logdepthbuf_vertex>
}`;
const frag=`
uniform sampler2D atlas;uniform float fade,bloom,clock;
uniform sampler2D oakColor,oakNormal;
varying vec2 mark;varying vec3 local,p,N,V,shade,face,localLamp;
#include <common>
#include <logdepthbuf_pars_fragment>
${engraving}
#if !defined(FAIRY) && !defined(RELIEF)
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
     float petal=smoothstep(.10,.45,shade.r)*smoothstep(.03,.25,shade.b);
     float fine=grain3(local*128.);
     col=shade*(.33+.68*light+.08*fine)+shade*rim*(.15+.27*petal);
     col+=vec3(.24,.20,.11)*spec*(.21+.33*petal);
     if(shade.r>1.55)glow=vec3(.91,.36,.038)*(.72+.28*sin(2.1*clock+dot(local,vec3(5,3,2))));
   #else
     if(texture2D(atlas,mark).r>.32)discard;
     col=shade*(.41+.54*light)+vec3(.22,.25,.28)*(spec+.48*rim);
   #endif
 #else
   #ifdef FAIRY
     vec3 wood=local*vec3(7.,3.2,7.);
     float burl=grain3(wood*.68),ridge=grain3(wood*2.4+3.*burl);
     vec3 flatN=normalize(cross(dFdx(local),dFdy(local)));
     if(dot(flatN,face)<0.)flatN=-flatN;
     vec3 axis=abs(flatN.y)<.86?vec3(0,1,0):vec3(1,0,0);
     vec3 tangent=normalize(cross(axis,flatN)),up=cross(flatN,tangent);
     vec2 coord=vec2(dot(local,tangent),dot(local,up)*.54)*.63+.042*vec2(burl,ridge);
     vec3 bark=texture2D(oakColor,coord).rgb;
     vec3 relief=texture2D(oakNormal,coord).xyz*2.-1.;
     float sideLight=max(0.,dot(normalize(tangent*relief.x+up*relief.y+flatN*relief.z),localLamp));
     float moss=smoothstep(.51,.80,burl*.58+ridge*.42+.13*local.y);
     float fleck=grain3(local*89.);
     vec3 lichen=mix(vec3(.015,.049,.013),vec3(.124,.22,.049),fleck);
     col=mix(bark,lichen,moss*.81)*(.50+.73*sideLight)+vec3(.040,.036,.020)*rim;
     vec3 inlay=vec3(.96,.78,.40);
   #else
     vec3 flatN=normalize(cross(dFdx(local),dFdy(local)));
     if(dot(flatN,face)<0.)flatN=-flatN;
     col=livingBrood(local,flatN,clock,localLamp)*(.66+.44*light)+vec3(.042,.030,.026)*rim;
     vec3 inlay=vec3(.81,.75,.61);
   #endif
   vec4 number=engrave(atlas,mark,p,n,v,inlay);col=mix(col,number.rgb,number.a);glow*=1.-number.a;
 #endif
 gl_FragColor=vec4(bloom>.5?glow:col+glow,fade);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
export function applySculpture(die,kind,dice3d,oak=[]){
  const fairy=kind==="fairy",base=die.material,decoration=relief(die.geometry,die.shape,fairy);
  let pair=resources.get(base);
  if(!pair){
    pair=[false,true].map(outer=>{
      const mat=new ShaderMaterial({vertexShader:vert,fragmentShader:frag,side:DoubleSide,transparent:true,forceSinglePass:true,
        defines:{...(fairy?{FAIRY:1}:{}),...(outer?{RELIEF:1}:{})},
        uniforms:{atlas:{value:base.map},oakColor:{value:oak[0]??null},oakNormal:{value:oak[1]??null},radius:{value:1},fade:{value:1},bloom:{value:0},clock:{value:0},silkOffset:{value:v()},silkTwist:{value:v()}}});
      mat.name=(fairy?"Court of Pollen":"Silkbound")+(outer?" relief":" gemstone");
      mat.userData.system=base.userData.system;mat.emissive=new Color(fairy?0x789563:0);
      mat.onBeforeRender=function(renderer,scene,camera,g,node){
        const u=this.uniforms;u.radius.value=outer?1:g.boundingSphere.radius;
        u.clock.value=dice3d.uniforms.time.value;
        if(outer&&!fairy){
          const state=silkMotion(node.parent,u.clock.value);
          u.silkOffset.value.copy(state.offset);u.silkTwist.value.copy(state.twist);
        }
        u.fade.value=outer?node.parent.material.opacity:this.opacity;
        u.bloom.value=dice3d.DiceFactory.realisticLighting?dice3d.uniforms.globalBloom.value:0;this.uniformsNeedUpdate=true;
      };
      return mat;
    });
    pair[0].mixer=new AnimationMixer(pair[0]);
    base.addEventListener("dispose",()=>{pair.forEach(m=>m.dispose());resources.delete(base);});resources.set(base,pair);
  }
  die.material=pair[0];
  const shell=new Mesh(decoration,pair[1]);shell.name=fairy?"Woodland flowers and roots":"Bound cocoon";
  shell.scale.setScalar(die.geometry.boundingSphere.radius);shell.layers.enable(1);shell.raycast=()=>{};die.add(shell);
  addBroodOrPollen(die,base,dice3d,fairy);
}
