// One indexed spider mesh is shared by the animals in the silk and the ones
// running across the table. Joints, raised knees and the underside are geometry.
import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,InstancedBufferAttribute,
  InstancedBufferGeometry,Mesh,ShaderMaterial,Vector3} from "../dice-so-nice/libs/three.module.min.js";

const tau=2*Math.PI,V=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const random=n=>{const x=Math.sin(n*63.91+9.7)*42173.7;return x-Math.floor(x);};
let anatomy,runnerGeometry;
const colonies=new WeakMap(),surfaceMaterials=new WeakMap(),runnerMaterials=new WeakMap();

function spiderMesh(){
  if(anatomy)return anatomy;
  const p=[],norm=[],anim=[],tri=[];
  function vertex(point,normal,part,phase=-1,weight=0){
    p.push(point.x,point.y,point.z);norm.push(normal.x,normal.y,normal.z);anim.push(part,phase,weight);return p.length/3-1;
  }
  function ellipsoid(center,r,part,rows,cols){
    const start=p.length/3;
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const a=Math.PI*j/rows,b=tau*i/cols,unit=V(Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b));
      const q=unit.clone().multiply(r).add(center);
      vertex(q,unit.clone().divide(r).normalize(),part);
      if(i&&j){const k=start+j*(cols+1)+i;tri.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);}
    }
  }
  function limb(points,radii,phase){
    let old,side;
    for(let j=0;j<points.length;j++){
      const direction=points[Math.min(points.length-1,j+1)].clone().sub(points[Math.max(0,j-1)]).normalize();
      side??=V().crossVectors(direction,V(0,1,0)).normalize();
      side.addScaledVector(direction,-side.dot(direction)).normalize();
      const up=V().crossVectors(direction,side),ring=[];
      for(let i=0;i<5;i++){
        const n=side.clone().multiplyScalar(Math.cos(tau*i/5)).addScaledVector(up,Math.sin(tau*i/5));
        ring.push(vertex(points[j].clone().addScaledVector(n,radii[j]),n,2,phase,(j/(points.length-1))**1.3));
      }
      if(old)for(let i=0;i<5;i++){const k=(i+1)%5;tri.push(old[i],old[k],ring[i],old[k],ring[k],ring[i]);}
      old=ring;
    }
  }
  // Contact shadow travels with the feet in both the silk and the floor pass.
  const shadow=[[-.57,-.70],[-.57,.64],[.57,.64],[.57,-.70]].map(([x,z])=>vertex(V(x,.011,z),V(0,1,0),3));
  tri.push(shadow[0],shadow[1],shadow[2],shadow[0],shadow[2],shadow[3]);
  ellipsoid(V(0,.325,-.185),V(.246,.235,.356),0,8,12);
  ellipsoid(V(0,.314,.187),V(.185,.148,.202),1,6,10);
  for(const s of [-1,1]){
    limb([V(s*.064,.28,.26),V(s*.134,.265,.373),V(s*.118,.18,.44)],[.034,.022,.009],-1);
    for(let i=0;i<4;i++){
      const phase=(i+(s>0?1:0))%2;
      const hip=V(s*.115,.29,.223-.08*i),knuckle=V(s*(.29+.044*Math.sin(i)),.39,.31-.17*i);
      const knee=V(s*(.43+.07*Math.sin(i)),.43-.021*i,.44-.273*i);
      const ankle=V(s*(.61+.076*Math.sin(i)),.09,.61-.392*i);
      const toe=V(s*(.66+.080*Math.sin(i)),.023,.68-.428*i);
      limb([hip,knuckle,knee,ankle,toe],[.037,.032,.028,.014,.0045],phase);
    }
  }
  anatomy=new BufferGeometry();
  anatomy.setIndex(tri);
  anatomy.setAttribute("position",new Float32BufferAttribute(p,3));
  anatomy.setAttribute("normal",new Float32BufferAttribute(norm,3));
  anatomy.setAttribute("joint",new Float32BufferAttribute(anim,3));
  return anatomy;
}

function instances(anchors,axes,params){
  const source=spiderMesh(),g=new InstancedBufferGeometry();
  g.index=source.index.clone();
  // Separate attribute objects let Three dispose an atlas-specific colony
  // without deleting a GPU buffer still in use by the other colonies.
  for(const [name,a] of Object.entries(source.attributes))g.setAttribute(name,a.clone());
  const add=(name,array,n)=>g.setAttribute(name,new InstancedBufferAttribute(new Float32Array(array),n));
  add("anchor",anchors,3);add("surface",axes,3);add("actor",params,4);
  g.instanceCount=params.length/4;
  return g;
}

function placeColony(frame,atlas){
  const cached=colonies.get(atlas);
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
    const area=edges.reduce((sum,e)=>sum+e.area,0),count=Math.ceil(area*14.5);
    for(let i=0;i<count*15 && sites.length<count;i++){
      const k=fi*251.+i*6.7;
      let pick=random(k+3)*area;
      const edge=edges.find(e=>(pick-=e.area)<=0)??edges[0];
      const p=f.center.clone().lerp(edge.a.clone().lerp(edge.b,random(k+1)),Math.sqrt(random(k+2)));
      const size=.087+.030*random(k+4);
      if(edges.some(e=>e.d.clone().cross(p.clone().sub(e.a)).length()/e.d.length()<size*.85))continue;
      if(sites.some(q=>q.distanceToSquared(p)<.035))continue;
      if([[0,0],[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>ink(p.clone().addScaledVector(x,a*size*.75).addScaledVector(y,b*size*.75),f)))continue;
      sites.push(p);anchors.push(...p.clone().addScaledVector(f.n,.004).toArray());axes.push(...f.n.toArray());
      params.push(size,tau*random(k+6),tau*random(k+7),random(k+8));
    }
  }
  const g=instances(anchors,axes,params);colonies.set(atlas,{frame,g});
  atlas.addEventListener("dispose",()=>{g.dispose();colonies.delete(atlas);});
  return g;
}

const vertex=`
attribute vec3 joint,anchor,surface;
attribute vec4 actor;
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
  #ifdef RUNNERS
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
    base=anchor+.037*(u*sin(walk)+v*cos(1.26*walk+.7));
    size=actor.x;phase=clock*(6.3+actor.w*3.8)+actor.z;coat=actor.w;
  #endif
  vec3 p=position;
  if(joint.y>=0.){
    float gait=phase+3.14159*joint.y;
    p.z+=cos(gait)*.102*joint.z;
    p.y+=max(0.,sin(gait))*.153*joint.z;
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
  float underside=smoothstep(.05,.44,body.y);
  vec3 col=chitin*(.34+.81*key)*(.58+.42*underside);
  col+=mix(vec3(.37,.34,.45),vec3(.59,.38,.27),coat)*(spec+.15*grazing)*(.57+.43*underside);
  float alpha=fade*opacity;
  if(kind>2.5){
    vec2 footprint=(body.xz-vec2(.03,-.04))/vec2(.52,.64);
    alpha*=.43*exp(-3.1*dot(footprint,footprint))*(1.-smoothstep(.71,1.,length(footprint)));
    if(alpha<.012)discard;
    col=vec3(.012,.006,.011);
  }
  gl_FragColor=vec4(bloom>.5?vec3(0.):col,alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
function appearance(base,cache,runner,dice3d){
  let mat=cache.get(base);
  if(mat)return mat;
  mat=new ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,defines:runner?{RUNNERS:1}:{},
    side:DoubleSide,forceSinglePass:true,transparent:true,
    uniforms:{clock:{value:0},seed:{value:0},hits:{value:null},fade:{value:1},bloom:{value:0}}});
  mat.emissive=new Color(0);mat.userData.system=base.userData.system;
  mat.onBeforeRender=function(renderer,scene,camera,g,node){
    const die=node.parent.parent,time=dice3d.uniforms.time.value,u=this.uniforms;
    u.clock.value=time;u.seed.value=die.id%673;u.fade.value=die.material.opacity;
    u.bloom.value=dice3d.DiceFactory.realisticLighting?dice3d.uniforms.globalBloom.value:0;
    if(runner)u.hits.value=node.userData.sample(time);
    this.uniformsNeedUpdate=true;
  };
  cache.set(base,mat);base.addEventListener("dispose",()=>{mat.dispose();cache.delete(base);});
  return mat;
}
export function addCrawlers(shell,frame,base,dice3d){
  const mesh=new Mesh(placeColony(frame,base.map),appearance(base,surfaceMaterials,false,dice3d));
  mesh.name="Spiders beneath the silk";mesh.frustumCulled=false;mesh.layers.enable(1);mesh.raycast=()=>{};
  shell.add(mesh);
}
export function addRunners(fx,base,dice3d,sample){
  if(!runnerGeometry){
    const anchors=[],axes=[],params=[];
    for(let slot=0;slot<4;slot++)for(let i=0;i<4;i++){anchors.push(0,0,0);axes.push(0,1,0);params.push(slot,i,0,0);}
    runnerGeometry=instances(anchors,axes,params);
  }
  const mesh=new Mesh(runnerGeometry,appearance(base,runnerMaterials,true,dice3d));
  mesh.name="Escaping spiderlings";mesh.frustumCulled=false;mesh.renderOrder=1;mesh.layers.enable(1);mesh.raycast=()=>{};
  mesh.userData.sample=sample;fx.add(mesh);
}
