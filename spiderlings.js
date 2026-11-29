import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,InstancedBufferAttribute,
  InstancedBufferGeometry,Mesh,ShaderMaterial,SRGBColorSpace,TextureLoader,Vector3} from "../dice-so-nice/libs/three.module.min.js";
import {broodSurface} from "./cocoon.js";
import {surfacePatrol} from "./patrol.js";

const tau=2*Math.PI,V=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const random=n=>{const x=Math.sin(n*63.91+9.7)*42173.7;return x-Math.floor(x);};
let runnerGeometry,coatMap;
const anatomies=new Map(),colonies=new WeakMap(),broods=new WeakMap();
const surfaceMaterials=new WeakMap(),runnerMaterials=new WeakMap(),patrolMaterials=new WeakMap();

export function wolfCoat(){
  const loader=new TextureLoader();
  coatMap??=Promise.all(["wolf-velvet.jpg","sculpt-albedo.png","sculpt-relief.png"].map(async(file,i)=>{
    const t=await loader.loadAsync(new URL("./assets/brood/"+file,import.meta.url).href);
    if(i!==2)t.colorSpace=SRGBColorSpace;
    t.anisotropy=4;return t;
  })).catch(e=>{coatMap=null;throw e;});
  return coatMap;
}

// A folded low-resolution surface carries the albedo, elevation and object
// normals baked from the Blender animal. The deeper tier costs eight triangles.
function spiderMesh(level){
  if(anatomies.has(level))return anatomies.get(level);
  const coarse=level==="micro",xs=coarse?[-1,0,1]:[-1,-.26,0,.26,1];
  const zs=coarse?[-1,0,1]:[-1,-.56,-.17,.28,.53,1];
  const vertices=[],joints=[],uv=[],idx=[];
  for(let j=0;j<zs.length;j++)for(let i=0;i<xs.length;i++){
    const x=xs[i]*.91,z=zs[j]*.94;
    const h=.012+.50*Math.exp(-((x/.20)**2)-((z+.15)/.46)**2)+.27*Math.exp(-((x/.18)**2)-((z-.32)/.14)**2);
    vertices.push(x,h,z);uv.push(.5+xs[i]*.5,.5+zs[j]*.5);
    const row=Math.min(3,Math.floor((1-zs[j])*2)),w=Math.min(1,Math.abs(x)/.67);
    joints.push(0,(row+(x>0?1:0))%2,w,-1);
    const k=j*xs.length+i;
    if(j&&i)idx.push(k-xs.length-1,k-1,k,k-xs.length-1,k,k-xs.length);
  }
  const g=new BufferGeometry();g.setIndex(idx);
  g.setAttribute("position",new Float32BufferAttribute(vertices,3));
  g.setAttribute("joint",new Float32BufferAttribute(joints,4));g.setAttribute("uv",new Float32BufferAttribute(uv,2));g.computeVertexNormals();
  anatomies.set(level,g);return g;
}

function instances(anchors,axes,params,level){
  const source=spiderMesh(level),g=new InstancedBufferGeometry();
  g.index=source.index.clone();
  // Separate attribute objects let Three dispose an atlas-specific colony
  // without deleting a GPU buffer still in use by the other colonies.
  for(const [name,a] of Object.entries(source.attributes))g.setAttribute(name,a.clone());
  const add=(name,array,n)=>g.setAttribute(name,new InstancedBufferAttribute(new Float32Array(array),n));
  add("anchor",anchors,3);add("surface",axes,3);add("actor",params,4);
  g.instanceCount=params.length/4;
  return g;
}

function placeColony(frame,atlas,micro=false){
  const cache=micro?broods:colonies,cached=cache.get(atlas);
  if(cached?.frame===frame)return cached.g;
  const image=atlas.image,pixels=image.getContext("2d").getImageData(0,0,image.width,image.height);
  const anchors=[],axes=[],params=[];
  function ink(p,f){
    const uv=frame.mark(p,f);
    const x=Math.min(image.width-1,Math.max(0,Math.floor(uv.x*image.width)));
    const y=Math.min(image.height-1,Math.max(0,Math.floor((atlas.flipY?1-uv.y:uv.y)*image.height)));
    return pixels.data[4*(y*image.width+x)+2]>34;
  }
  for(const [fi,f] of frame.faces.entries()){
    const sites=[],x=f.corners[0].clone().sub(f.center).normalize(),y=f.n.clone().cross(x);
    const edges=f.corners.map((a,i)=>{const b=f.corners[(i+1)%f.corners.length],d=b.clone().sub(a);return {a,b,d,area:d.clone().cross(f.center.clone().sub(a)).length()*.5};});
    const area=edges.reduce((sum,e)=>sum+e.area,0),count=Math.ceil(area*(micro?53:7.5));
    for(let i=0;i<count*15 && sites.length<count;i++){
      const k=fi*251.+i*6.7+(micro?1621:0);
      let pick=random(k+3)*area;
      const edge=edges.find(e=>(pick-=e.area)<=0)??edges[0];
      const p=f.center.clone().lerp(edge.a.clone().lerp(edge.b,random(k+1)),Math.sqrt(random(k+2)));
      const size=micro?.074+.040*random(k+4):.115+.066*random(k+4);
      const gap=Math.min(...edges.map(e=>e.d.clone().cross(p.clone().sub(e.a)).length()/e.d.length()));
      if(gap>.09 && random(k+17)<(micro?.80:.63))continue;
      if(sites.some(q=>q.distanceToSquared(p)<(micro?.0052:.021)))continue;
      if([[0,0],[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>ink(p.clone().addScaledVector(x,a*(.68*size+.012)).addScaledVector(y,b*(.68*size+.012)),f)))continue;
      const q=broodSurface(p,f),ax=broodSurface(p.clone().addScaledVector(x,.002),f).sub(q);
      const ay=broodSurface(p.clone().addScaledVector(y,.002),f).sub(q),surface=ax.cross(ay).normalize();
      sites.push(p);anchors.push(...q.addScaledVector(surface,micro?.005:.021).toArray());axes.push(...surface.toArray());
      params.push(size,tau*random(k+6),tau*random(k+7),random(k+8));
    }
  }
  const g=instances(anchors,axes,params,micro?"micro":"standard");cache.set(atlas,{frame,g});
  atlas.addEventListener("dispose",()=>{g.dispose();cache.delete(atlas);});
  return g;
}

const vertex=`
attribute vec4 joint;
#ifdef PATROL
attribute vec3 tint;
varying vec3 pigment;
varying vec3 legFrame;
#endif
#ifndef PATROL
attribute vec3 anchor,surface;
attribute vec4 actor;
#else
uniform vec3 patrolBase,patrolUp,patrolRight,patrolForward,contacts[8];
uniform float patrolSize,patrolPhase;
#endif
uniform float clock,seed;
#if !defined(PATROL) && !defined(RUNNERS)
uniform vec3 shadowAt,shadowRight,shadowForward;
uniform float shadowSize;
#endif
varying float ambient;
#ifdef RUNNERS
uniform vec4 hits[4];
#endif
varying vec3 lightingNormal,view,body;varying vec2 furUV;
#ifndef PATROL
varying vec3 across,sky,ahead;
#endif
varying float kind,coat,opacity;
#include <common>
#include <logdepthbuf_pars_vertex>
float randomSpider(float v){return fract(sin(v*91.27+14.89)*43758.5);}
void main(){
  vec3 base,n,z,x;float size,phase;
  opacity=1.;ambient=1.;kind=joint.x;body=position;furUV=uv;
  #ifdef PATROL
    pigment=tint;
    legFrame=vec3(cos(6.283185*uv.y),sin(6.283185*uv.y),joint.w);
  #endif
  #if defined(PATROL)
    base=patrolBase;n=patrolUp;x=patrolRight;z=patrolForward;
    size=patrolSize;phase=patrolPhase;coat=.72;
  #elif defined(RUNNERS)
    vec4 hit=hits[int(actor.x)];float k=actor.y+actor.x*63.+seed;
    float r=randomSpider(k+3.),q=randomSpider(k+6.),t=clock-hit.z,life=1.05+.74*r;
    if(t<0.||t>life){gl_Position=vec4(2.,2.,2.,1.);return;}
    float a=6.283185*fract(actor.y*.61803+r*.18+randomSpider(seed+actor.x));
    vec2 dir=vec2(cos(a),sin(a)),side=vec2(-dir.y,dir.x);
    float dt=max(0.,t-.045-.12*q),dist=(1.7+.86*q)*dt+.10;
    vec2 path=dir*dist+side*.21*(sin(dt*4.+k)-sin(k));
    vec2 forward=normalize(dir*(1.7+.86*q)+side*.84*cos(dt*4.+k));
    n=vec3(0,1,0);z=vec3(forward.x,0,forward.y);x=cross(n,z);
    base=vec3(hit.x,0.,hit.y)+hit.w*vec3(path.x,.012,path.y);
    size=hit.w*(.142+.061*r);phase=dt*(23.+9.*r)+k;coat=r;
    opacity=smoothstep(0.,.05,t)*(1.-smoothstep(.68*life,life,t));
  #else
    n=surface;
    vec3 u=normalize(cross(abs(n.y)<.88?vec3(0,1,0):vec3(1,0,0),n)),v=cross(n,u);
    float walk=clock*(.66+actor.w*.49)+actor.z;
    float heading=actor.y+.56*sin(walk*.8);
    z=u*cos(heading)+v*sin(heading);x=cross(n,z);
    base=anchor+actor.x*.24*(u*sin(walk)+v*cos(1.26*walk+.7));
    size=actor.x;phase=clock*(6.3+actor.w*3.8)+actor.z;coat=actor.w;
  #endif
  vec3 p=position;
  if(joint.y>=0.){
    float gait=phase+3.14159*joint.y;
    p.z+=cos(gait)*.102*joint.z;
    p.y+=max(0.,sin(gait))*.153*joint.z;
    #ifdef PATROL
      p+=contacts[int(joint.w+.5)]*joint.z*joint.z;
    #endif
  }
  vec3 here=base+size*(x*p.x+n*p.y+z*p.z);
  #if !defined(PATROL) && !defined(RUNNERS)
    vec3 delta=(here-shadowAt)/shadowSize;
    vec2 footprint=vec2(dot(delta,shadowRight)*2.65,dot(delta,shadowForward)*1.46+.16);
    ambient=1.-.58*exp(-1.6*dot(footprint,footprint))*exp(-.61*dot(delta,delta));
  #endif
  vec3 oriented=normalize(x*normal.x+n*normal.y+z*normal.z);
  #ifdef RUNNERS
    vec3 world=here;lightingNormal=oriented;
  #else
    vec3 world=(modelMatrix*vec4(here,1.)).xyz;lightingNormal=normalize(mat3(modelMatrix)*oriented);
  #endif
  #ifndef PATROL
    #ifdef RUNNERS
      across=x;sky=n;ahead=z;
    #else
      across=normalize(mat3(modelMatrix)*x);sky=normalize(mat3(modelMatrix)*n);ahead=normalize(mat3(modelMatrix)*z);
    #endif
  #endif
  view=cameraPosition-world;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  #include <logdepthbuf_vertex>
}`;
const fragment=`
uniform float fade,bloom;
varying float ambient;
#ifdef PATROL
uniform sampler2D wolfFur;
varying vec3 pigment,legFrame;
#else
uniform sampler2D broodTint,broodNormal;
#endif
varying vec3 lightingNormal,view,body;varying vec2 furUV;
#ifndef PATROL
varying vec3 across,sky,ahead;
#endif
varying float kind,coat,opacity;
#include <common>
#include <logdepthbuf_pars_fragment>
#ifdef PATROL
// The axial coordinate follows the bent limb. Interpolate the circumference
// as a direction so that hairs cross the closing edge of each tube.
float darkRing(float along,float center,float width,float footprint){
  return 1.-smoothstep(width*.25,width+footprint,abs(along-center));
}
vec3 legCoat(float along,vec3 frame,vec3 base){
  float angle=atan(frame.y,frame.x),phase=frame.z*.79;
  float axialPixel=min(fwidth(along),.055);
  float aroundPixel=length(fwidth(frame.xy));
  float shaft=along+.010*sin(3.*angle+phase)+.006*sin(angle+19.*along);
  float collar=max(darkRing(shaft,.075,.037,axialPixel),darkRing(shaft,.273,.026,axialPixel));
  collar=max(collar,darkRing(shaft,.514,.042,axialPixel));
  collar=max(collar,darkRing(shaft,.738,.028,axialPixel));
  float nap=2.*angle+.84*sin(15.*along+phase);
  float ribbonContrast=1.-smoothstep(1.6,4.8,6.*aroundPixel+26.*fwidth(along));
  float ribbons=.5+.5*ribbonContrast*cos(3.*nap+.95*sin(26.*along+phase));
  float broad=.5+.5*cos(nap);
  float warm=clamp(.56*broad+.44*ribbons,0.,1.);
  vec3 down=mix(vec3(.044,.024,.015),vec3(.49,.36,.29),warm*warm);
  float silver=max(darkRing(shaft,.243,.019,axialPixel),darkRing(shaft,.548,.025,axialPixel));
  silver=max(silver,darkRing(shaft,.776,.020,axialPixel));
  down=mix(down,vec3(.53,.43,.36),silver*.72);
  down=mix(down,vec3(.019,.009,.006),max(collar,.65*smoothstep(.89,1.,along)));
  float fleck=sin(112.*along+2.4*sin(5.*angle+phase)+1.5*sin(33.*along-3.*angle));
  float fleckContrast=1.-smoothstep(1.4,4.,112.*fwidth(along)+5.*aroundPixel);
  down*=vec3(1.02,.98,.94)*(1.+.25*fleck*fleckContrast);

  // Fine tapered strokes merge into soft underfur at tabletop resolution.
  float sweep=11.*angle+27.*along+2.3*sin(3.*angle+16.*along+phase)+phase;
  float strand=pow(.5+.5*cos(sweep),4.);
  float tips=.55+.45*sin(5.*angle-68.*along+phase);
  float visible=1.-smoothstep(1.6,4.8,11.*aroundPixel+27.*fwidth(along));
  float pile=mix(.12,strand*tips,visible)*(.82-.55*collar);
  return mix(base*.52,mix(down,vec3(.65,.51,.40),pile),.88);
}
#endif
void main(){
  #include <logdepthbuf_fragment>
  if(opacity*fade<.008)discard;
  vec3 n=normalize(lightingNormal),v=normalize(view),l=normalize(vec3(-.44,.84,-.31));
  float alpha=fade*opacity;
  vec3 albedo;float roughness,occlusion=1.,reflectance;
  #ifdef PATROL
    albedo=pigment;
    if(kind<1.5)albedo=mix(pigment,texture2D(wolfFur,furUV).rgb,.77);
    if(kind>1.5&&kind<2.5)albedo=legCoat(furUV.x,legFrame,pigment);
    bool eye=kind>3.5&&kind<4.5,guardHair=kind>4.5;
    roughness=eye?.21:guardHair?.98:kind<1.5?.92:.81;
    reflectance=eye?.36:guardHair?.004:.018;
    occlusion=.69+.31*smoothstep(.08,.40,body.y);
  #else
    vec4 baked=texture2D(broodNormal,furUV);if(baked.a<.26)discard;
    alpha*=smoothstep(.26,.75,baked.a);
    vec2 xz=baked.rg*2.-1.;
    n=normalize(across*xz.x+ahead*xz.y+sky*sqrt(max(.018,1.-dot(xz,xz))));
    vec3 cuticle=texture2D(broodTint,furUV).rgb;
    albedo=mix(vec3(.036,.021,.014),cuticle*1.95,mix(.46,.77,coat))*mix(.80,1.12,coat);
    occlusion=.66+.34*baked.b;roughness=.80+.12*coat;reflectance=.019;
  #endif
  vec3 halfVector=normalize(l+v);float nl=max(0.,dot(n,l)),nh=max(0.,dot(n,halfVector));
  float rough2=roughness*roughness,den=1.+nh*nh*(rough2*rough2-1.);
  float gloss=min(5.,rough2*rough2/(3.14159*den*den));
  float grazing=pow(1.-abs(dot(v,n)),3.);
  vec3 col=ambient*(albedo*occlusion*(.31+.88*nl)+vec3(.87,.70,.56)*reflectance*gloss*nl);
  col+=albedo*grazing*.10;
  gl_FragColor=vec4(bloom>.5?vec3(0.):col,alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
function appearance(base,cache,role,dice3d){
  let mat=cache.get(base);
  if(mat)return mat;
  const runner=role==="runners",patrol=role==="patrol";
  mat=new ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,defines:runner?{RUNNERS:1}:patrol?{PATROL:1}:{},
    side:DoubleSide,forceSinglePass:true,transparent:true,
    uniforms:{clock:{value:0},seed:{value:0},hits:{value:null},fade:{value:1},bloom:{value:0},
      patrolBase:{value:null},patrolUp:{value:null},patrolForward:{value:null},patrolRight:{value:null},
      patrolSize:{value:1},patrolPhase:{value:0},contacts:{value:null},wolfFur:{value:null},broodTint:{value:null},broodNormal:{value:null},
      shadowAt:{value:null},shadowRight:{value:null},shadowForward:{value:null},shadowSize:{value:1}}});
  mat.emissive=new Color(0);mat.userData.system=base.userData.system;
  mat.onBeforeRender=function(renderer,scene,camera,g,node){
    const die=node.parent.parent,time=dice3d.uniforms.time.value,u=this.uniforms;
    u.clock.value=time;u.seed.value=die.id%673;u.fade.value=die.material.opacity;
    u.bloom.value=dice3d.DiceFactory.realisticLighting?dice3d.uniforms.globalBloom.value:0;
    if(runner)u.hits.value=node.userData.sample(time);
    if(!runner&&!patrol){
      const pose=node.userData.sample(time);
      u.shadowAt.value=pose.base;u.shadowRight.value=pose.right;u.shadowForward.value=pose.forward;u.shadowSize.value=pose.size;
    }
    if(patrol){
      const pose=node.userData.sample(time);
      u.patrolBase.value=pose.base;u.patrolUp.value=pose.up;u.patrolRight.value=pose.right;u.patrolForward.value=pose.forward;
      u.patrolSize.value=pose.size;u.patrolPhase.value=pose.phase;u.contacts.value=pose.contacts;
    }
    this.uniformsNeedUpdate=true;
  };
  cache.set(base,mat);base.addEventListener("dispose",()=>{mat.dispose();cache.delete(base);});
  return mat;
}
export function addCrawlers(shell,frame,base,dice3d,coat,wolf){
  const skin=appearance(base,surfaceMaterials,"colony",dice3d);
  const outer=new Mesh(placeColony(frame,base.map),skin),brood=new Mesh(placeColony(frame,base.map,true),skin);
  const hunter=new Mesh(wolf,appearance(base,patrolMaterials,"patrol",dice3d));
  hunter.material.uniforms.wolfFur.value=coat[0];
  skin.uniforms.broodTint.value=coat[1];skin.uniforms.broodNormal.value=coat[2];
  outer.name="Spiders beneath the silk";brood.name="Living chitin";hunter.name="Wandering wolf spider";
  hunter.userData.sample=surfacePatrol(frame,shell.parent.id);
  outer.userData.sample=brood.userData.sample=hunter.userData.sample;
  for(const actor of [outer,brood,hunter]){
    actor.frustumCulled=false;actor.layers.enable(1);actor.raycast=()=>{};shell.add(actor);
  }
}
export function addRunners(fx,base,dice3d,sample,maps){
  if(!runnerGeometry){
    const anchors=[],axes=[],params=[];
    for(let slot=0;slot<4;slot++)for(let i=0;i<4;i++){anchors.push(0,0,0);axes.push(0,1,0);params.push(slot,i,0,0);}
    runnerGeometry=instances(anchors,axes,params);
  }
  const mesh=new Mesh(runnerGeometry,appearance(base,runnerMaterials,"runners",dice3d));
  mesh.material.uniforms.broodTint.value=maps[1];mesh.material.uniforms.broodNormal.value=maps[2];
  mesh.name="Escaping spiderlings";mesh.frustumCulled=false;mesh.renderOrder=1;mesh.layers.enable(1);mesh.raycast=()=>{};
  mesh.userData.sample=sample;fx.add(mesh);
}
