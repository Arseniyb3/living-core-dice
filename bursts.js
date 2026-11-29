import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Mesh,ShaderMaterial} from "../dice-so-nice/libs/three.module.min.js";
import {PlateHeat} from "./contacts.js";
import {addRunners} from "./spiderlings.js";
import {DiceSFX} from "../dice-so-nice/api.js";

const slots=4, off=-10000;
const states=new WeakMap(), geometryCache=new Map(),materials=new WeakMap();
// DSN keeps the roll canvas visible while a registered effect is playing.
// Use that same lifecycle for the last pollen grains, including automatic hiding.
export class SettlingPollen extends DiceSFX {
  static id="living-core-settling-pollen";
  static get specialEffectName(){return game.i18n.lang.startsWith("ru")?"Оседающая пыльца":"Settling pollen";}
  async play(){
    const last=states.get(this.dicemesh)?.last;
    if(last===undefined)return false;
    this.until=last+4.60;
    return game.dice3d.uniforms.time.value<this.until;
  }
  render(){this.destroyed=game.dice3d.uniforms.time.value>=this.until;}
}
function burstGeometry(fairy){
  if(geometryCache.has(fairy))return geometryCache.get(fairy);
  const positions=[],actors=[];
  function quad(slot,kind,index,start=0,end=1){
    for(const [x,y] of [[-1,start],[1,start],[1,end],[-1,start],[1,end],[-1,end]]){
      positions.push(x,y,0);actors.push(slot,kind,index);
    }
  }
  for(let s=0;s<slots;s++){
    if(fairy){for(let i=0;i<64;i++)quad(s,0,i);}
    else{
      for(let i=0;i<9;i++)for(let k=0;k<10;k++)quad(s,1,i,k/10,(k+1)/10);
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
  float t=clock-h.z,life=kind<.5?(3.25+1.35*p):(.48+.58*q);
  species=kind;variation=p;run=0.;tile=vec2(position.x,2.*position.y-1.);
  visibility=smoothstep(0.,.045,t)*(1.-smoothstep(life*.60,life,t));
  vec3 pt=vec3(0);
  if(t<0. || t>life){gl_Position=vec4(2.,2.,2.,1.);visibility=0.;return;}
  if(kind<.5){
    // Initial compression expels a fan of dust. Drag kills its launch velocity
    // and gravity then settles individual grains at different terminal speeds.
    float travel=(1.-exp(-4.2*t))*(.32+1.65*q);
    float loft=(.45+1.18*p)*(1.-exp(-3.8*t));
    float fall=t*(.20+.18*p);
    float suspended=smoothstep(0.,.38,loft-fall);
    vec2 wind=vec2(.16,.09)*t+side*.14*(sin(1.9*t+k)-sin(k));
    float corkscrew=(1.-exp(-2.8*t))*suspended;
    vec2 windcurl=vec2(cos(2.6*t+k),sin(2.6*t+k))*(.075+.09*q)*corkscrew;
    vec2 drift=dir*travel+wind*(1.-exp(-1.2*t))+windcurl;
    float rise=.024+max(0.,loft-fall)+suspended*.056*sin(2.8*t+k);
    pt=vec3(drift.x,rise,drift.y);
    float glint=pow(max(0.,cos(k+(.9+2.1*q)*t*2.6)),13.);
    run=glint;
    float size=(.027+.079*pow(rand(k+8.),2.))*(1.+.42*glint);
    vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
    vec3 up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
    pt+=size*(tile.x*right+tile.y*up);
  }else{
    float u=position.y;
    float strand=(.36+.84*q)*(1.-exp(-7.*t));
    float dist=(.20+1.30*p)*(1.-exp(-3.*t))+u*strand;
    vec2 path=dir*dist+side*(.15*sin(6.*u+k+3.*t)+.13*sin(3.2*u+k))*sin(3.14159*u);
    path+=side*position.x*(.011+.010*p)*sin(.12+2.90*u);
    float y=max(.022,.10+.52*(.4+p)*sin(3.14159*u)+(.45+.7*q)*t-2.1*t*t);
    pt=vec3(path.x,y,path.y);
  }
  gl_Position=projectionMatrix*viewMatrix*vec4(base+pt*h.w,1.);
  #include <logdepthbuf_vertex>
}`;
const frag=`
uniform float bloom,fade;varying vec2 tile;varying float visibility,species,variation,run;
#include <common>
#include <logdepthbuf_pars_fragment>
void main(){
  #include <logdepthbuf_fragment>
  vec3 col;float a;
  if(species<.5){
    float r=length(tile),grain=exp(-22.*r*r),halo=exp(-6.0*r*r);
    float angle=6.283*variation+.58*sin(2.*run+variation);
    vec2 star=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*tile;
    float tips=pow(.5+.5*cos(5.*atan(star.y,star.x+.00001)),3.);
    float floret=(1.-smoothstep(.22,.38,r-.25*tips))*smoothstep(.63,.81,variation);
    float rays=exp(-29.*min(abs(star.x),abs(star.y)))*exp(-3.4*r);
    a=visibility*(.16*halo+.59*grain+.32*floret+run*.27*rays)*(1.-smoothstep(.82,1.,r));
    vec3 dust=mix(vec3(.85,.52,.23),vec3(.41,.66,.48),smoothstep(.22,.55,variation));
    dust=mix(dust,vec3(.65,.40,.70),smoothstep(.59,.85,variation));
    col=mix(dust,dust*1.13+vec3(.095,.078,.046),grain*run);
    if(bloom>.5)col*=.34;
  }else{a=visibility*(1.-smoothstep(.29,1.,abs(tile.x)));col=vec3(.50,.54,.56);}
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
function burstState(owner,dice3d,time){
  let state=states.get(owner);
  if(!state)states.set(owner,state=new Bursts());
  state.update(owner,dice3d,time);
  return state;
}
export function addBroodOrPollen(die,base,dice3d,fairy,maps){
  let mat=materials.get(base);
  if(!mat){
    mat=new ShaderMaterial({vertexShader:vert,fragmentShader:frag,side:DoubleSide,forceSinglePass:true,
      transparent:true,depthWrite:false,uniforms:{hits:{value:null},clock:{value:0},seed:{value:0},bloom:{value:0},fade:{value:1}}});
    mat.emissive=new Color(fairy?0xf2bc45:0);
    mat.onBeforeRender=function(renderer,scene,camera,g,node){
      const owner=node.parent,t=dice3d.uniforms.time.value;
      const state=burstState(owner,dice3d,t);
      if(fairy && owner.sim && state.last!==off && state.scheduled!==owner.sim){
        const effects=owner.specialEffects??=[];
        if(!effects.some(effect=>effect.specialEffect===SettlingPollen.id))
          effects.push({specialEffect:SettlingPollen.id,options:{}});
        state.scheduled=owner.sim;
      }
      this.uniforms.hits.value=state.hits;this.uniforms.clock.value=t;this.uniforms.seed.value=owner.id%673;
      this.uniforms.bloom.value=dice3d.DiceFactory.realisticLighting?dice3d.uniforms.globalBloom.value:0;
      this.uniforms.fade.value=owner.material.opacity;this.uniformsNeedUpdate=true;
    };
    base.addEventListener("dispose",()=>{mat.dispose();materials.delete(base);});materials.set(base,mat);
  }
  const fx=new Mesh(burstGeometry(fairy),mat);fx.name=fairy?"Pollen at landing":"Silk and spiderlings";
  fx.frustumCulled=false;fx.raycast=()=>{};fx.renderOrder=1;fx.layers.enable(1);die.add(fx);
  if(!fairy)addRunners(fx,base,dice3d,t=>burstState(die,dice3d,t).hits,maps);
}
