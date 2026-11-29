import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Mesh,ShaderMaterial} from "../dice-so-nice/libs/three.module.min.js";
import {PlateHeat} from "./contacts.js";

const slots=4, off=-10000;
const states=new WeakMap(), geometryCache=new Map(),materials=new WeakMap();
function burstGeometry(fairy){
  if(geometryCache.has(fairy))return geometryCache.get(fairy);
  const positions=[],actors=[];
  function quad(slot,kind,index,start=0,end=1){
    for(const [x,y] of [[-1,start],[1,start],[1,end],[-1,start],[1,end],[-1,end]]){
      positions.push(x,y,0);actors.push(slot,kind,index);
    }
  }
  for(let s=0;s<slots;s++){
    if(fairy){for(let i=0;i<32;i++)quad(s,0,i);}
    else{
      for(let i=0;i<9;i++)for(let k=0;k<10;k++)quad(s,1,i,k/10,(k+1)/10);
      for(let i=0;i<4;i++)quad(s,2,i);
    }
  }
  const g=new BufferGeometry();
  g.setAttribute("position",new Float32BufferAttribute(positions,3));
  g.setAttribute("actor",new Float32BufferAttribute(actors,3));geometryCache.set(fairy,g);
  return g;
}
const vert=`
uniform vec4 hits[4];
uniform float clock,seed;
attribute vec3 actor;
varying vec2 tile;varying float visibility,species,variation,run;
#include <common>
#include <logdepthbuf_pars_vertex>
float rand(float i){return fract(sin(i*91.27+14.89)*43758.5);}
void main(){
  vec4 h=hits[int(actor.x)];float kind=actor.y;
  float k=actor.z+actor.x*63.+seed;
  float p=rand(k+3.),q=rand(k+6.);
  float ang=6.283185*(fract(actor.z*.61803+p*.18+rand(seed+actor.x)));
  vec2 dir=vec2(cos(ang),sin(ang)),side=vec2(-dir.y,dir.x);
  vec3 base=vec3(h.x,0.,h.y);
  float t=clock-h.z,life=kind<.5?(.65+1.0*p):kind<1.5?(.48+.58*q):(1.05+.74*p);
  species=kind;variation=p;run=0.;tile=vec2(position.x,2.*position.y-1.);
  visibility=smoothstep(0.,.045,t)*(1.-smoothstep(life*.60,life,t));
  vec3 pt=vec3(0);
  if(t<0. || t>life){gl_Position=vec4(2.,2.,2.,1.);visibility=0.;return;}
  if(kind<.5){
    float travel=(1.-exp(-2.6*t))*(.42+2.05*q);
    vec2 drift=dir*travel+side*.23*t*sin(2.8*t+k);
    float rise=.045+t*(.36+1.35*p)+.10*sin(4.*t+k)*t;
    pt=vec3(drift.x,rise,drift.y);
    float size=(.025+.064*pow(rand(k+8.),2.))*(1.+.22*sin(k+t*5.));
    vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
    vec3 up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
    pt+=size*(tile.x*right+tile.y*up);
  }else if(kind<1.5){
    float u=position.y;
    float strand=(.36+.84*q)*(1.-exp(-7.*t));
    float dist=(.20+1.30*p)*(1.-exp(-3.*t))+u*strand;
    vec2 path=dir*dist+side*(.15*sin(6.*u+k+3.*t)+.13*sin(3.2*u+k))*sin(3.14159*u);
    path+=side*position.x*(.011+.010*p)*sin(.12+2.90*u);
    float y=max(.022,.10+.52*(.4+p)*sin(3.14159*u)+(.45+.7*q)*t-2.1*t*t);
    pt=vec3(path.x,y,path.y);
  }else{
    float dt=max(0.,t-.045-.12*q);run=dt*(23.+9.*p)+k;
    float dist=(1.7+.86*q)*dt+.10;
    float swerve=.21*sin(dt*4.+k)-.21*sin(k);
    vec2 where=dir*dist+side*swerve;
    vec2 heading=normalize(dir*(1.7+.86*q)+side*.84*cos(dt*4.+k));
    vec2 crossHeading=vec2(-heading.y,heading.x);
    vec2 onFloor=where+(.12+.055*p)*(tile.x*crossHeading+tile.y*heading);
    pt=vec3(onFloor.x,.025+.009*sin(run*2.),onFloor.y);
  }
  gl_Position=projectionMatrix*viewMatrix*vec4(base+pt*h.w,1.);
  #include <logdepthbuf_vertex>
}`;
const frag=`
uniform float bloom,fade;varying vec2 tile;varying float visibility,species,variation,run;
#include <common>
#include <logdepthbuf_pars_fragment>
float segment(vec2 p,vec2 a,vec2 b){vec2 d=b-a;return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));}
void main(){
  #include <logdepthbuf_fragment>
  vec3 col;float a;
  if(species<.5){
    float r=length(tile),crossLight=exp(-20.*min(abs(tile.x),abs(tile.y)))*exp(-3.8*r);
    a=visibility*(.67*exp(-4.*r*r)+.57*crossLight)*(1.-smoothstep(.78,1.,r));
    col=mix(vec3(.58,1.12,.30),vec3(1.8,.78,.20),variation)+1.65*exp(-16.*r*r);
    if(bloom>.5)col*=.8;
  }else if(species<1.5){a=visibility*(1.-smoothstep(.29,1.,abs(tile.x)));col=vec3(.50,.54,.56);}
  else{
    vec2 p=tile;
    float abdomen=length((p-vec2(0,-.21))/vec2(.26,.39));
    float head=length((p-vec2(0,.19))/vec2(.19,.19));
    float silhouette=min(abdomen,head)-1.;
    float legs=2.;
    for(int i=0;i<4;i++)for(int s=0;s<2;s++){
      float j=float(i),signX=2.*float(s)-1.,phase=sin(run+3.14159*mod(j+float(s),2.));
      vec2 hip=vec2(.11*signX,.17-.095*j);
      vec2 knee=vec2((.44+.08*sin(j))*signX,.49-.32*j+.08*phase);
      vec2 tip=vec2((.79+.09*cos(j))*signX,.72-.48*j+.16*phase);
      legs=min(legs,min(segment(p,hip,knee),segment(p,knee,tip)));
    }
    a=max(1.-smoothstep(-.19,.18,silhouette),1.-smoothstep(.037,.10,legs))*visibility;
    col=mix(vec3(.020,.012,.028),vec3(.22,.19,.24),.45*smoothstep(-.75,.05,silhouette)+.31*exp(-18.*dot(p-vec2(-.10,-.16),p-vec2(-.10,-.16))));
  }
  if(species>.5 && bloom>.5)col=vec3(0.);
  if(a*fade<.006)discard;gl_FragColor=vec4(col,clamp(a*fade,0.,1.));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
class Bursts{
  hits=new Float32Array(4*slots);next=0;time=-Infinity;last=off;
  constructor(){
    this.clear();
    this.contacts=new PlateHeat((p,r,t)=>{
      if(t-this.last<.09)return;
      this.hits.set([p.x,p.z,t,r],4*this.next);this.next=(this.next+1)%slots;this.last=t;
    });
  }
  clear(){for(let i=0;i<slots;i++)this.hits[4*i+2]=off;this.last=off;this.next=0;}
  update(die,d,time){
    if(time<this.time)this.clear();
    if(die.sim || die.userData?.persistent)this.contacts.update(die,d,time);
    this.time=time;
  }
}
export function addBroodOrPollen(die,base,dice3d,fairy){
  let mat=materials.get(base);
  if(!mat){
    mat=new ShaderMaterial({vertexShader:vert,fragmentShader:frag,side:DoubleSide,forceSinglePass:true,
      transparent:true,depthWrite:false,uniforms:{hits:{value:null},clock:{value:0},seed:{value:0},bloom:{value:0},fade:{value:1}}});
    mat.emissive=new Color(fairy?0xf2bc45:0);
    mat.onBeforeRender=function(renderer,scene,camera,g,node){
      const owner=node.parent,t=dice3d.uniforms.time.value;
      let state=states.get(owner);if(!state)states.set(owner,state=new Bursts());
      state.update(owner,dice3d,t);
      this.uniforms.hits.value=state.hits;this.uniforms.clock.value=t;this.uniforms.seed.value=owner.id%673;
      this.uniforms.bloom.value=dice3d.DiceFactory.realisticLighting?dice3d.uniforms.globalBloom.value:0;
      this.uniforms.fade.value=owner.material.opacity;this.uniformsNeedUpdate=true;
    };
    base.addEventListener("dispose",()=>{mat.dispose();materials.delete(base);});materials.set(base,mat);
  }
  const fx=new Mesh(burstGeometry(fairy),mat);fx.name=fairy?"Pollen at landing":"Silk and spiderlings";
  fx.frustumCulled=false;fx.raycast=()=>{};fx.renderOrder=1;fx.layers.enable(1);die.add(fx);
}
