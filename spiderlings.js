// One indexed spider mesh is shared by the animals in the silk and the ones
// running across the table. Joints, raised knees and the underside are geometry.
import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,InstancedBufferAttribute,
  InstancedBufferGeometry,Mesh,ShaderMaterial,SRGBColorSpace,TextureLoader,Vector3} from "../dice-so-nice/libs/three.module.min.js";
import {footPosition,surfacePatrol} from "./patrol.js";

const tau=2*Math.PI,V=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const random=n=>{const x=Math.sin(n*63.91+9.7)*42173.7;return x-Math.floor(x);};
let runnerGeometry,coatMap;
const anatomies=new Map(),colonies=new WeakMap(),broods=new WeakMap();
const surfaceMaterials=new WeakMap(),runnerMaterials=new WeakMap(),patrolMaterials=new WeakMap();

export function wolfCoat(){
  coatMap??=new TextureLoader().loadAsync(new URL("./assets/brood/wolf-coat.jpg",import.meta.url).href)
    .then(t=>{t.colorSpace=SRGBColorSpace;t.anisotropy=4;return t;})
    .catch(e=>{coatMap=null;throw e;});
  return coatMap;
}

function spiderMesh(level="standard"){
  if(anatomies.has(level))return anatomies.get(level);
  const small=level==="micro",large=level==="patrol";
  const p=[],norm=[],anim=[],tri=[];
  function vertex(point,normal,part,phase=-1,weight=0,leg=-1){
    p.push(point.x,point.y,point.z);norm.push(normal.x,normal.y,normal.z);anim.push(part,phase,weight,leg);return p.length/3-1;
  }
  function ellipsoid(center,r,part,rows,cols){
    const start=p.length/3;
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const a=Math.PI*j/rows,b=tau*i/cols,unit=V(Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b));
      const q=unit.clone().multiply(r).add(center);
      if(large && part===0){q.x*=1.+.16*unit.z;q.y-=.022*unit.z*unit.z;}
      vertex(q,unit.clone().divide(r).normalize(),part);
      if(i&&j){const k=start+j*(cols+1)+i;tri.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);}
    }
  }
  function limb(points,radii,phase,leg=-1,part=2){
    let old,side;
    const sides=small?3:large?7:5;
    for(let j=0;j<points.length;j++){
      const direction=points[Math.min(points.length-1,j+1)].clone().sub(points[Math.max(0,j-1)]).normalize();
      side??=V().crossVectors(direction,V(0,1,0)).normalize();
      side.addScaledVector(direction,-side.dot(direction)).normalize();
      const up=V().crossVectors(direction,side),ring=[];
      for(let i=0;i<sides;i++){
        const n=side.clone().multiplyScalar(Math.cos(tau*i/sides)).addScaledVector(up,Math.sin(tau*i/sides));
        ring.push(vertex(points[j].clone().addScaledVector(n,radii[j]),n,part,phase,(j/(points.length-1))**1.3,leg));
      }
      if(old)for(let i=0;i<sides;i++){const k=(i+1)%sides;tri.push(old[i],old[k],ring[i],old[k],ring[k],ring[i]);}
      old=ring;
    }
  }
  // Contact shadow travels with the feet in both the silk and the floor pass.
  if(!small && !large){
    const shadow=[[-.57,-.70],[-.57,.64],[.57,.64],[.57,-.70]].map(([x,z])=>vertex(V(x,.011,z),V(0,1,0),3));
    tri.push(shadow[0],shadow[1],shadow[2],shadow[0],shadow[2],shadow[3]);
  }
  ellipsoid(V(0,.325,-.185),V(.246,.235,large?.397:.356),0,small?4:large?16:8,small?6:large?22:12);
  ellipsoid(V(0,.314,.187),V(.185,.148,.202),1,small?3:large?12:6,small?5:large?16:10);
  for(const s of [-1,1]){
    if(!small)limb([V(s*.064,.28,.26),V(s*.134,.265,.373),V(s*.118,.18,.44)],[.034,.022,.009],-1);
    if(large){
      for(const [x,y,z,r] of [[.055,.413,.307,.017],[.112,.395,.301,.013],[.143,.367,.287,.009]])
        ellipsoid(V(s*x,y,z),V(r,r,r),4,5,8);
      ellipsoid(V(s*.057,.268,.355),V(.044,.068,.054),1,7,9);
      // Fine guard hairs break the outline of the abdomen in a grazing view.
      for(let j=0;j<38;j++){
        const a=(j+.4)*2.39996,y=.06+.92*random(j+2.1),w=Math.sqrt(1-y*y);
        const dir=V(s*Math.abs(w*Math.cos(a)),y,w*Math.sin(a));
        const root=V(.246*dir.x,.325+.235*y,-.185+.397*dir.z);
        const end=root.clone().addScaledVector(dir,.012+.019*random(j+11)).addScaledVector(V(0,0,-1),.017);
        limb([root,end],[.0026,.0004],-1,-1,5);
      }
    }
    for(let i=0;i<4;i++){
      const phase=(i+(s>0?1:0))%2;
      const hip=V(s*.115,.29,.223-.08*i),knuckle=V(s*(.29+.044*Math.sin(i)),.39,.31-.17*i);
      const knee=V(s*(.43+.07*Math.sin(i)),.43-.021*i,.44-.273*i);
      const ankle=V(s*(.61+.076*Math.sin(i)),.09,.61-.392*i);
      const toe=footPosition(i,s),leg=i+(s>0?4:0);
      if(small)limb([hip,knee,toe],[.040,.025,.004],phase,leg);
      else limb([hip,knuckle,knee,ankle,toe],[.037,.032,.028,.014,.0045],phase,leg);
      if(large)for(let h=0;h<7;h++){
        const root=knuckle.clone().lerp(knee,(h+.4)/7).addScaledVector(V(s,.25,0),.023);
        limb([root,root.clone().add(V(s*.017,.008,-.025-.012*random(i+h)))],[.0028,.0005],-1,-1,5);
      }
    }
  }
  const anatomy=new BufferGeometry();
  anatomy.setIndex(tri);
  anatomy.setAttribute("position",new Float32BufferAttribute(p,3));
  anatomy.setAttribute("normal",new Float32BufferAttribute(norm,3));
  anatomy.setAttribute("joint",new Float32BufferAttribute(anim,4));
  anatomies.set(level,anatomy);
  return anatomy;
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
    const area=edges.reduce((sum,e)=>sum+e.area,0),count=Math.ceil(area*(micro?96:15));
    for(let i=0;i<count*15 && sites.length<count;i++){
      const k=fi*251.+i*6.7+(micro?1621:0);
      let pick=random(k+3)*area;
      const edge=edges.find(e=>(pick-=e.area)<=0)??edges[0];
      const p=f.center.clone().lerp(edge.a.clone().lerp(edge.b,random(k+1)),Math.sqrt(random(k+2)));
      const size=micro?.065+.039*random(k+4):.093+.037*random(k+4);
      if(!micro && edges.some(e=>e.d.clone().cross(p.clone().sub(e.a)).length()/e.d.length()<size*.55))continue;
      if(sites.some(q=>q.distanceToSquared(p)<(micro?.0054:.022)))continue;
      if([[0,0],[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>ink(p.clone().addScaledVector(x,a*(.68*size+.012)).addScaledVector(y,b*(.68*size+.012)),f)))continue;
      sites.push(p);anchors.push(...p.clone().addScaledVector(f.n,micro?-.009:.023).toArray());axes.push(...f.n.toArray());
      params.push(size,tau*random(k+6),tau*random(k+7),random(k+8));
    }
  }
  const g=instances(anchors,axes,params,micro?"micro":"standard");cache.set(atlas,{frame,g});
  atlas.addEventListener("dispose",()=>{g.dispose();cache.delete(atlas);});
  return g;
}

const vertex=`
attribute vec4 joint;
#ifndef PATROL
attribute vec3 anchor,surface;
attribute vec4 actor;
#else
uniform vec3 patrolBase,patrolUp,patrolRight,patrolForward,contacts[8];
uniform float patrolSize,patrolPhase;
#endif
uniform float clock,seed;
#ifdef RUNNERS
uniform vec4 hits[4];
#endif
varying vec3 lightingNormal,view,body;
varying float kind,coat,opacity;
#include <common>
#include <logdepthbuf_pars_vertex>
float randomSpider(float v){return fract(sin(v*91.27+14.89)*43758.5);}
void main(){
  vec3 base,n,z,x;float size,phase;
  opacity=1.;kind=joint.x;body=position;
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
  vec3 oriented=normalize(x*normal.x+n*normal.y+z*normal.z);
  #ifdef RUNNERS
    vec3 world=here;lightingNormal=oriented;
  #else
    vec3 world=(modelMatrix*vec4(here,1.)).xyz;lightingNormal=normalize(mat3(modelMatrix)*oriented);
  #endif
  view=cameraPosition-world;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  #include <logdepthbuf_vertex>
}`;
const fragment=`
uniform float fade,bloom;
#ifdef PATROL
uniform sampler2D wolfFur;
#endif
varying vec3 lightingNormal,view,body;
varying float kind,coat,opacity;
#include <common>
#include <logdepthbuf_pars_fragment>
void main(){
  #include <logdepthbuf_fragment>
  if(opacity*fade<.008)discard;
  vec3 n=normalize(lightingNormal),v=normalize(view),l=normalize(vec3(-.44,.84,-.31));
  float key=max(0.,dot(n,l)),grazing=pow(1.-max(0.,dot(v,n)),3.);
  float spec=pow(max(0.,dot(n,normalize(l+v))),kind>1.5?16.:25.);
  vec3 chitin=mix(vec3(.024,.018,.034),vec3(.115,.047,.035),coat);
  float chevron=exp(-37.*abs(abs(body.x)+.55*body.z-.14*sin(18.*body.z)))*.26;
  if(kind<.5)chitin=mix(chitin,vec3(.23,.131,.093),chevron);
  if(kind>1.5)chitin=mix(chitin,vec3(.147,.083,.064),.45);
  #ifdef PATROL
    float lateral=abs(body.x);
    if(kind<1.5){
      bool belly=kind<.5;
      vec3 shell=belly?(body-vec3(0,.325,-.185))/vec3(.246,.235,.397):(body-vec3(0,.314,.187))/vec3(.185,.148,.202);
      float wrap=clamp(atan(shell.x,max(.009,shell.y))*0.63662,-1.,1.);
      vec2 uv=vec2(clamp(.5-.495*shell.z,.005,.995),(belly?.25:.75)+.243*wrap);
      vec3 fur=texture2D(wolfFur,uv).rgb;
      chitin=mix(vec3(.056,.027,.018),fur*1.82+.014,smoothstep(-.35,.57,shell.y));
      spec*=.23;
    }else if(kind<2.5){
      float band=smoothstep(.36,.40,lateral)*(1.-smoothstep(.45,.50,lateral));
      float rings=smoothstep(.51,.55,lateral)*(1.-smoothstep(.57,.61,lateral));
      float hair=.81+.19*sin(117.*lateral+7.*sin(43.*body.z));
      chitin=mix(vec3(.086,.041,.025),vec3(.46,.291,.164),band*.86+rings*.57)*hair;
      spec*=.48;
    }else if(kind>3.5){
      chitin=kind>4.5?vec3(.29,.16,.077):vec3(.011,.009,.011);
    }
  #endif
  float underside=smoothstep(.05,.44,body.y);
  vec3 col=chitin*(.34+.81*key)*(.58+.42*underside);
  col+=mix(vec3(.37,.34,.45),vec3(.59,.38,.27),coat)*(spec+.15*grazing)*(.57+.43*underside);
  float alpha=fade*opacity;
  if(kind>2.5 && kind<3.5){
    vec2 footprint=(body.xz-vec2(.03,-.04))/vec2(.52,.64);
    alpha*=.43*exp(-3.1*dot(footprint,footprint))*(1.-smoothstep(.71,1.,length(footprint)));
    if(alpha<.012)discard;
    col=vec3(.012,.006,.011);
  }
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
      patrolSize:{value:1},patrolPhase:{value:0},contacts:{value:null},wolfFur:{value:null}}});
  mat.emissive=new Color(0);mat.userData.system=base.userData.system;
  mat.onBeforeRender=function(renderer,scene,camera,g,node){
    const die=node.parent.parent,time=dice3d.uniforms.time.value,u=this.uniforms;
    u.clock.value=time;u.seed.value=die.id%673;u.fade.value=die.material.opacity;
    u.bloom.value=dice3d.DiceFactory.realisticLighting?dice3d.uniforms.globalBloom.value:0;
    if(runner)u.hits.value=node.userData.sample(time);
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
export function addCrawlers(shell,frame,base,dice3d,coat){
  const skin=appearance(base,surfaceMaterials,"colony",dice3d);
  const outer=new Mesh(placeColony(frame,base.map),skin),brood=new Mesh(placeColony(frame,base.map,true),skin);
  const hunter=new Mesh(spiderMesh("patrol"),appearance(base,patrolMaterials,"patrol",dice3d));
  hunter.material.uniforms.wolfFur.value=coat;
  outer.name="Spiders beneath the silk";brood.name="Living chitin";hunter.name="Wandering wolf spider";
  hunter.userData.sample=surfacePatrol(frame,shell.parent.id);
  for(const actor of [outer,brood,hunter]){
    actor.frustumCulled=false;actor.layers.enable(1);actor.raycast=()=>{};shell.add(actor);
  }
}
export function addRunners(fx,base,dice3d,sample){
  if(!runnerGeometry){
    const anchors=[],axes=[],params=[];
    for(let slot=0;slot<4;slot++)for(let i=0;i<4;i++){anchors.push(0,0,0);axes.push(0,1,0);params.push(slot,i,0,0);}
    runnerGeometry=instances(anchors,axes,params);
  }
  const mesh=new Mesh(runnerGeometry,appearance(base,runnerMaterials,"runners",dice3d));
  mesh.name="Escaping spiderlings";mesh.frustumCulled=false;mesh.renderOrder=1;mesh.layers.enable(1);mesh.raycast=()=>{};
  mesh.userData.sample=sample;fx.add(mesh);
}
