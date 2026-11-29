import {Quaternion,Vector3} from "../dice-so-nice/libs/three.module.min.js";

const motions=new WeakMap();
const position=new Vector3(),rotation=new Quaternion(),scale=new Vector3();
const delta=new Vector3(),force=new Vector3(),turn=new Quaternion(),spin=new Vector3();
const inverse=new Quaternion(),gravity=new Vector3();
export function silkMotion(die,time) {
  let s=motions.get(die);
  if(!s){
    s={time:-Infinity,pos:new Vector3(),rot:new Quaternion(),speed:new Vector3(),
      offset:new Vector3(),velocity:new Vector3(),twist:new Vector3(),angular:new Vector3()};
    motions.set(die,s);
  }
  if(s.time===time)return s;
  die.matrixWorld.decompose(position,rotation,scale);
  const dt=time-s.time, radius=Math.max(.00001,die.geometry.boundingSphere.radius*Math.abs(scale.x));
  if(dt<=0 || dt>.20){
    s.offset.set(0,0,0);s.velocity.set(0,0,0);s.twist.set(0,0,0);s.angular.set(0,0,0);s.speed.set(0,0,0);
  }else{
    inverse.copy(rotation).invert();
    delta.subVectors(position,s.pos).multiplyScalar(1/(dt*radius)).clampLength(0,38);
    force.subVectors(s.speed,delta).multiplyScalar(1/dt).applyQuaternion(inverse).clampLength(0,95);
    s.speed.copy(delta);
    turn.copy(s.rot).invert().multiply(rotation).normalize();
    const sign=turn.w<0?-1:1;
    spin.set(turn.x,turn.y,turn.z).multiplyScalar(-2*sign/dt).clampLength(0,19);
    gravity.set(0,-1.8,0).applyQuaternion(inverse);
    const steps=Math.ceil(dt*120),h=dt/steps;
    for(let i=0;i<steps;i++){
      s.velocity.addScaledVector(force,h*.72).addScaledVector(gravity,h).addScaledVector(s.offset,-112*h).multiplyScalar(Math.exp(-5.9*h));
      s.offset.addScaledVector(s.velocity,h).clampLength(0,.18);
      s.angular.addScaledVector(spin,h*2.8).addScaledVector(s.twist,-84*h).multiplyScalar(Math.exp(-5.2*h));
      s.twist.addScaledVector(s.angular,h).clampLength(0,.19);
    }
  }
  s.pos.copy(position);s.rot.copy(rotation);s.time=time;return s;
}

// Each cell carries an articulated animal, with a raised abdomen, carapace,
// knees and alternating tarsi. Two staggered layers pass over one another.
export const broodShader = `
float broodHash(vec2 p){return fract(sin(dot(p,vec2(42.13,27.73)))*4319.781);}
float legDist(vec2 p,vec2 a,vec2 b){
  vec2 d=b-a;return length(p-a-d*clamp(dot(p-a,d)/max(dot(d,d),.0001),0.,1.));
}
vec4 broodLayer(vec2 grid,float clock,float seed,vec2 lamp2){
  vec2 cell=floor(grid),sub=fract(grid)-.5;
  vec4 winner=vec4(0.);
  float aa=clamp(.49*length(fwidth(grid)),.016,.16);
  for(int j=0;j<4;j++){
    vec2 off=vec2((j==1||j==3)?sign(sub.x):0.,j>=2?sign(sub.y):0.);
    vec2 id=cell+off;
    float k=broodHash(id+seed),r=broodHash(id.yx+seed+18.);
    float phase=6.283*k+clock*(.58+.65*r);
    vec2 crawl=vec2(.22*sin(phase)+.075*cos(2.*phase+r),.23*cos(phase*.78+r*8.));
    vec2 q=sub-off-crawl-.15*vec2(k-.5,r-.5);
    if(dot(q,q)>.54)continue;
    float angle=6.283*r+.53*sin(phase);
    mat2 rot=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
    q=rot*q/(.94+.43*k);
    vec2 abdomen=(q-vec2(0,-.095))/vec2(.122,.171),head=(q-vec2(0,.091))/vec2(.094,.096);
    float body=min(length(abdomen),length(head));
    float leg=1.,gait=clock*(4.+k*2.)+k*52.;
    for(int limb=0;limb<4;limb++){
      float l=float(limb),side=q.x<0.?-1.:1.;
      float stepLeg=sin(gait+3.14159*mod(l+step(0.,q.x),2.));
      vec2 hip=vec2(.046,.083-l*.041),knee=vec2(.165+.042*sin(l),.21-.119*l+.028*stepLeg*side);
      vec2 toe=vec2(.22+.076*sin(l*1.21+.3),.31-.19*l+.041*stepLeg*side);
      vec2 qp=vec2(abs(q.x),q.y);leg=min(leg,min(legDist(qp,hip,knee),legDist(qp,knee,toe)));
    }
    float limbs=1.-smoothstep(.011,.021+aa*.69,leg);
    float mass=1.-smoothstep(.94,1.+5.1*aa,body);
    float fill=max(limbs*.91,mass);
    vec2 dome=length(abdomen)<length(head)?abdomen:head;
    vec3 bump=normalize(vec3(dome,sqrt(max(.02,1.-dot(dome,dome)))));
    float gloss=pow(max(0.,dot(bump,normalize(vec3(rot*lamp2,.81)))),6.);
    float stripe=(1.-smoothstep(.06,.22,abs(dome.x+.16*sin(5.*dome.y))))*.13;
    vec3 chitin=mix(vec3(.029,.021,.045),vec3(.115,.052,.042),k)*(.48+.51*bump.z);
    chitin+=mix(vec3(.34,.29,.43),vec3(.55,.29,.16),r)*(gloss+stripe)*mass;
    vec3 color=mix(vec3(.165,.083,.071),chitin,mass);
    if(fill>winner.a)winner=vec4(color,fill);
  }
  return winner;
}
// The lowest layer packs the rounded abdomens edge to edge. Each one has a
// separate moving centre, shell highlight and thorax tucked under its neighbour.
vec3 packedBrood(vec2 uv,float time,float seed,vec2 lamp2){
  vec2 grid=uv*13.2,cell=floor(grid),p=fract(grid)-.5,body=vec2(0);
  float first=8.,second=9.,key=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 off=vec2(float(x),float(y)),id=cell+off;
    float k=broodHash(id+seed),t=broodHash(id.yx+seed+3.)*6.283+time*(.39+.26*k);
    vec2 q=p-off-.24*vec2(sin(t),cos(t*1.13+k));
    float a=k*6.283;
    vec2 shell=mat2(cos(a),sin(a),-sin(a),cos(a))*q;
    float d=dot(shell*vec2(1.,.83),shell);
    if(d<first){second=first;first=d;body=shell;key=k;}
    else second=min(second,d);
  }
  vec2 a=(body-vec2(0.,-.11))/vec2(.34,.49),b=(body-vec2(0.,.32))/vec2(.23,.22);
  vec2 shell=dot(a,a)<dot(b,b)?a:b;
  float cap=sqrt(max(0.,1.-dot(shell,shell)));
  vec3 normal=normalize(vec3(shell,cap+.04)),keyLight=normalize(vec3(lamp2,.77));
  float gloss=pow(max(0.,dot(normal,keyLight)),12.);
  float occlusion=smoothstep(.002,.19,second-first)*smoothstep(.02,.35,cap);
  vec3 cuticle=mix(vec3(.071,.036,.039),vec3(.112,.062,.048),key);
  return mix(vec3(.020,.010,.014),cuticle*(.44+.52*cap)+vec3(.34,.25,.28)*gloss,occlusion);
}
vec3 livingBrood(vec3 local,vec3 face,float time,vec3 localLamp,vec3 eye){
  vec3 n=normalize(face),axis=abs(n.y)<.88?vec3(0,1,0):vec3(1,0,0);
  vec3 x=normalize(cross(axis,n)),y=cross(n,x);
  vec2 uv=vec2(dot(local,x),dot(local,y)),lamp2=vec2(dot(localLamp,x),dot(localLamp,y));
  float seed=dot(floor(n*24.+.5),vec3(5.,13.,7.));
  vec2 parallax=vec2(dot(eye,x),dot(eye,y))/max(.40,abs(dot(eye,n)));
  vec3 bed=packedBrood(uv-.032*parallax,time,seed,lamp2);
  vec4 under=broodLayer((uv-.014*parallax)*10.0+vec2(1.1,4.4),time*.80,seed+6.,lamp2);
  vec4 above=broodLayer(uv*7.2+vec2(.18,-2.77),time,seed,lamp2);
  bed=mix(bed,under.rgb*.78,under.a);
  return mix(bed,above.rgb,above.a);
}`;
