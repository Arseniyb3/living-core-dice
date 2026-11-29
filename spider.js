import {AnimationMixer,BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Mesh,ShaderMaterial,Vector2,Vector3} from "../dice-so-nice/libs/three.module.min.js";
import {engraving} from "./engraving.js";
import {hullFor} from "./contacts.js";
import {hullDefinitions} from "./hulls.js";
import {addBroodOrPollen} from "./bursts.js";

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
  const pos=[],uv=[],tints=[],index=[];
  function vertex(p,color){
    const m=frame.mark(p);pos.push(p.x,p.y,p.z);uv.push(m.x,m.y);tints.push(color[0],color[1],color[2]);
    return pos.length/3-1;
  }
  function tube(points,radius,color,sides=5){
    const start=pos.length/3;
    let side;
    for(let j=0;j<points.length;j++){
      const t=j/(points.length-1),p=points[j];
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
  function stone(center,size,color){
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
        tube(curve,i<11?(strand===1?.009:.0044):.0038,[e*.90,e*.91,e*.83],4);
      }
    }
    for(const [i,f] of frame.faces.entries()){
      const a=mix(f.center,f.corners[0],.76),b=mix(f.center,f.corners[1],.84);
      const arch=t=>mix(a,b,t).addScaledVector(f.n,.092*Math.sin(t*Math.PI));
      tube(points(12,arch),.008,[.53,.54,.50]);
      for(let j=0;j<3;j++){
        const root=arch(.22+j*.24),end=mix(f.center,f.corners[(j+2)%f.corners.length],.45+.1*sineRandom(i+j));
        tube(points(8,t=>mix(root,end,t).addScaledVector(f.n,.025*Math.sin(Math.PI*t))),.0048,[.35,.39,.39],4);
      }
      if(i%2===0)stone(arch(.63),.020,[.58,.68,.70]);
    }
  }else{
    // A corolla of veined butterfly wings cups every face. Leaf membranes bow
    // away from the gemstone, with a raised midrib, branched veins and a curled tip.
    for(const [i,f] of frame.faces.entries()){
      const corners=f.corners, n=f.n;
      for(let j=0;j<corners.length;j++){
        const a=corners[j],b=corners[(j+1)%corners.length],c=f.center;
        const size=a.distanceTo(c),edge=mix(a,b,.50);
        const root=mix(c,edge,.83),tip=mix(c,b,1.035);
        const side=mix(c,edge,.65).sub(root).normalize();
        function leaf(t,s){
          const w=Math.pow(Math.max(0,Math.sin(Math.PI*t)),.72)*(1.+.17*Math.sin(4*Math.PI*t));
          return mix(root,tip,t).addScaledVector(side,size*(.28*Math.sin(Math.PI*t)+.165*s*w))
            .addScaledVector(n,size*(.013+.14*Math.sin(Math.PI*t)+.11*t*t+.064*w*(1.-s*s)));
        }
        const start=pos.length/3;
        for(let k=0;k<=12;k++)for(let m=0;m<=6;m++){
          const t=k/12,s=m/3-1,shine=.5+.5*Math.cos(4.8*t+1.6*s+i*.43);
          vertex(leaf(t,s),[.15+.15*shine,.22+.10*(1.-shine),.37+.21*shine]);
          if(k && m){const a0=start+k*7+m;index.push(a0-8,a0-7,a0,a0-8,a0,a0-1);}
        }
        const bronze=[.50,.31,.105];
        tube(points(15,t=>leaf(t,0).addScaledVector(n,.005)),t=>size*(.013*(1.-t)+.0035),bronze);
        for(const s of [-1,1]){
          tube(points(15,t=>leaf(t,s)),t=>size*(.006+.003*Math.sin(Math.PI*t)),[.47,.37,.17],4);
          for(const k of [.32,.51,.70])tube(points(5,t=>leaf(k+.17*t,s*t).addScaledVector(n,.004)),size*.0048,[.55,.47,.26],4);
        }
        tube(points(12,t=>mix(a,b,t).multiplyScalar(.978).addScaledVector(n,.012)),size*.017,[.29,.20,.075],5);
        stone(root.clone().addScaledVector(n,.027),size*.047,[.82,.55,.13]);
      }
    }
  }
  if(fairy){
    // A single luna moth straddles a corner, its hindwing tails breaking the outline.
    const direction=new Vector3(.37,.96,.38);
    const perch=frame.project(direction).face;
    const corner=perch.corners.reduce((best,p)=>p.dot(direction)>best.dot(direction)?p:best);
    const crown=mix(perch.center,corner,.69);
    const normal=crown.clone().normalize();
    const across=v().crossVectors(normal,new Vector3(0,0,1)).normalize(),up=v().crossVectors(normal,across);
    const site=(x,y,z)=>crown.clone().addScaledVector(across,x).addScaledVector(up,y).addScaledVector(normal,z);
    const bezier=(a,b,c,d,t)=>{
      const k=1-t;return [0,1].map(i=>k*k*k*a[i]+3*k*k*t*b[i]+3*k*t*t*c[i]+t*t*t*d[i]);
    };
    const gold=[.55,.36,.14],rose=[.37,.19,.29];
    for(const s of [-1,1]){
      for(const fore of [true,false]){
        const root=[.018,fore?.080:-.015];
        const boundary=fore?
          [[root,[.12,.20],[.38,.32],[.53,.24]],[[.53,.24],[.48,.09],[.34,-.012],[.21,-.05]],[[.21,-.05],[.14,-.07],[.04,.01],root]]:
          [[root,[.14,-.045],[.29,-.036],[.36,-.12]],[[.36,-.12],[.38,-.24],[.26,-.26],[.27,-.49]],[[.27,-.49],[.17,-.43],[.15,-.24],[.10,-.22]],[[.10,-.22],[.045,-.18],[.018,-.08],root]];
        const outline=boundary.flatMap(seg=>Array.from({length:8},(_,j)=>bezier(...seg,j/8)));
        const wing=(x,y)=>site(s*x,y,.044+.29*x+.079*Math.sin(5.2*x)-.052*y*y);
        const hub=fore?[.14,.081]:[.11,-.11],center=wing(...hub);
        center.addScaledVector(normal,.033);
        const hubId=vertex(center,fore?[.22,.38,.34]:[.26,.21,.36]);
        const rim=outline.map(p=>wing(...p));
        const ids=rim.map((p,k)=>vertex(p,k%8<5?[.41,.48,.55]:[.53,.35,.58]));
        ids.forEach((id,k)=>index.push(hubId,id,ids[(k+1)%ids.length]));
        tube([...rim,rim[0]],.006,rose,4);
        for(let k=4;k<rim.length;k+=5)tube(points(7,t=>mix(center,rim[k],t).addScaledVector(normal,.006*Math.sin(t*Math.PI))),t=>.0075-.004*t,gold,4);
        const spot=fore?[.33,.165]:[.238,-.15];
        tube(points(16,t=>wing(spot[0]+.032*Math.cos(t*tau),spot[1]+.044*Math.sin(t*tau)).addScaledVector(normal,.014)),.006,gold,4);
      }
      tube(points(12,t=>site(s*(.013+.080*t+.055*t*t),.15+.13*t-.036*t*t,.082+.085*t)),t=>.008-.004*t,gold);
    }
    tube(points(10,t=>site(0,-.22+.37*t,.074+.016*Math.sin(t*Math.PI))),t=>.014+.025*Math.sin(Math.PI*t),[.23,.17,.115],8);
    stone(site(0,.15,.085),.044,[.63,.49,.24]);
  }
  const g=new BufferGeometry();
  g.setAttribute("position",new Float32BufferAttribute(pos,3));g.setAttribute("uv",new Float32BufferAttribute(uv,2));
  g.setAttribute("tint",new Float32BufferAttribute(tints,3));g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere();
  cache.set(source,g);source.addEventListener("dispose",()=>{g.dispose();cache.delete(source);});return g;
}

const vert=`
uniform float radius;
#ifdef RELIEF
attribute vec3 tint;
#endif
varying vec2 mark;varying vec3 local,p,N,V,shade;
#include <common>
#include <logdepthbuf_pars_vertex>
void main(){
  mark=uv;local=position/radius;p=mat3(modelMatrix)*local/length(modelMatrix[0].xyz);
  N=normalize(mat3(modelMatrix)*normal);V=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;
  #ifdef RELIEF
    shade=tint;
  #else
    shade=vec3(0.);
  #endif
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  #include <logdepthbuf_vertex>
}`;
const frag=`
uniform sampler2D atlas;uniform float fade,bloom;
varying vec2 mark;varying vec3 local,p,N,V,shade;
#include <common>
#include <logdepthbuf_pars_fragment>
${engraving}
void main(){
 #include <logdepthbuf_fragment>
 vec3 n=normalize(N),v=normalize(V),l=normalize(vec3(-.46,.81,-.36));if(!gl_FrontFacing)n=-n;
 float light=.36+.64*max(0.,dot(n,l)),rim=pow(1.-abs(dot(n,v)),2.7);
 float spec=pow(max(0.,dot(n,normalize(l+v))),24.);
 vec3 col,glow=vec3(0);
 #ifdef RELIEF
   if(texture2D(atlas,mark).r>.28)discard;
   #ifdef FAIRY
     float iridescence=.5+.5*sin(6.*dot(n,v)+3.*local.z);
     col=shade*light+vec3(.41,.40,.32)*spec+shade*rim*.63;
     if(shade.b>shade.r){col*=mix(vec3(.76,.94,1.2),vec3(1.18,.78,1.1),iridescence);glow=.11*shade*(.35+rim);}
   #else
     col=shade*(.41+.54*light)+vec3(.22,.25,.28)*(spec+.48*rim);
   #endif
 #else
   #ifdef FAIRY
     vec3 reflected=reflect(-v,n);
     float ribbon=.5+.5*cos(9.*local.y+3.*sin(3.*local.z)+2.*local.x);
     col=mix(vec3(.012,.085,.093),vec3(.042,.35,.24),ribbon*.63+.24*light)*light;
     col+=vec3(.17,.36,.32)*exp(-8.*abs(reflected.z+.31)) + vec3(.19,.34,.36)*(rim+.6*spec);
     glow=vec3(.018,.11,.085)*ribbon;
     vec3 inlay=vec3(.96,.76,.34);
   #else
     vec3 d=normalize(local);float u=local.x+.47*local.y+.27*sin(3.*local.z);
     float v0=local.z-.68*local.y+.23*sin(4.*local.x);
     float belt=pow(.5+.5*cos(11.*u+2.*sin(3.*v0)),2.3);
     float fiber=.5+.5*cos(165.*u+8.*v0+1.6*sin(20.*v0));
     fiber=mix(fiber,.5,smoothstep(.002,.022,fwidth(u)));
     float crossBand=pow(.5+.5*cos(17.*v0-3.*sin(6.*u)),5.);
     float weft=.5+.5*cos(135.*v0+3.*sin(16.*u));
     weft=mix(weft,.5,smoothstep(.002,.023,fwidth(v0)));
     float felt=clamp(belt*(.40+.52*fiber)+crossBand*(.24+.40*weft),0.,1.);
     col=mix(vec3(.036,.018,.046),vec3(.43,.40,.38),felt)*light;
     col+=vec3(.15,.13,.18)*rim+vec3(.10,.072,.11)*spec;
     vec3 inlay=vec3(.81,.75,.61);
   #endif
   vec4 number=engrave(atlas,mark,p,n,v,inlay);col=mix(col,number.rgb,number.a);glow*=1.-number.a;
 #endif
 gl_FragColor=vec4(bloom>.5?glow:col+glow,fade);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
export function applySculpture(die,kind,dice3d){
  const fairy=kind==="fairy",base=die.material,decoration=relief(die.geometry,die.shape,fairy);
  let pair=resources.get(base);
  if(!pair){
    pair=[false,true].map(outer=>{
      const mat=new ShaderMaterial({vertexShader:vert,fragmentShader:frag,side:DoubleSide,transparent:true,forceSinglePass:true,
        defines:{...(fairy?{FAIRY:1}:{}),...(outer?{RELIEF:1}:{})},
        uniforms:{atlas:{value:base.map},radius:{value:1},fade:{value:1},bloom:{value:0}}});
      mat.name=(fairy?"Court of Pollen":"Silkbound")+(outer?" relief":" gemstone");
      mat.userData.system=base.userData.system;mat.emissive=new Color(fairy?0x789563:0);
      mat.onBeforeRender=function(renderer,scene,camera,g,node){
        const u=this.uniforms;u.radius.value=outer?1:g.boundingSphere.radius;
        u.fade.value=outer?node.parent.material.opacity:this.opacity;
        u.bloom.value=dice3d.DiceFactory.realisticLighting?dice3d.uniforms.globalBloom.value:0;this.uniformsNeedUpdate=true;
      };
      return mat;
    });
    pair[0].mixer=new AnimationMixer(pair[0]);
    base.addEventListener("dispose",()=>{pair.forEach(m=>m.dispose());resources.delete(base);});resources.set(base,pair);
  }
  die.material=pair[0];
  const shell=new Mesh(decoration,pair[1]);shell.name=fairy?"Faerie wing corolla":"Bound cocoon";
  shell.scale.setScalar(die.geometry.boundingSphere.radius);shell.layers.enable(1);shell.raycast=()=>{};die.add(shell);
  addBroodOrPollen(die,base,dice3d,fairy);
}
