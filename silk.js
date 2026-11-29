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

// Two staggered cohorts cling to the recessed silk bed. Their pigment and
// normals are baked from the same Blender animal that walks over the top.
export const broodShader = `
uniform sampler2D deepTint,deepRelief;
float broodHash(vec2 p){return fract(sin(dot(p,vec2(42.13,27.73)))*4319.781);}
vec4 clutch(vec2 grid,float time,float seed,vec2 lamp){
  vec2 cell=floor(grid),sub=fract(grid)-.5;
  vec4 result=vec4(0.);
  for(int j=0;j<4;j++){
    vec2 offset=vec2((j==1||j==3)?sign(sub.x):0.,j>=2?sign(sub.y):0.);
    vec2 id=cell+offset;
    float k=broodHash(id+seed),h=broodHash(id.yx+seed+12.);
    float phase=k*6.283+time*(.45+.31*h),rot=h*6.283+.29*sin(phase);
    mat2 basis=mat2(cos(rot),sin(rot),-sin(rot),cos(rot));
    vec2 q=.5+basis*(sub-offset-.19*vec2(sin(phase),cos(1.17*phase+h*7.)))/(.92+.35*k);
    if(any(greaterThan(abs(q-.5),vec2(.50))))continue;
    vec4 relief=texture2D(deepRelief,q);
    if(relief.a<.14)continue;
    vec2 side=relief.rg*2.-1.;vec3 n=normalize(vec3(side,sqrt(max(.015,1.-dot(side,side)))));
    float diffuse=max(0.,dot(n,normalize(vec3(basis*lamp,.67))));
    vec3 pigment=texture2D(deepTint,q).rgb;
    vec3 col=(vec3(.030,.016,.011)+pigment*1.37)*(.43+.74*diffuse)*(.68+.32*relief.b);
    float alpha=smoothstep(.14,.83,relief.a);
    result=vec4(mix(result.rgb,col,alpha),max(result.a,alpha));
  }
  return result;
}
vec3 livingBrood(vec3 local,vec3 face,float time,vec3 localLamp,vec3 eye){
  vec3 n=normalize(face),axis=abs(n.y)<.88?vec3(0,1,0):vec3(1,0,0);
  vec3 x=normalize(cross(axis,n)),y=cross(n,x);
  vec2 uv=vec2(dot(local,x),dot(local,y)),lamp=vec2(dot(localLamp,x),dot(localLamp,y));
  float seed=dot(floor(n*24.+.5),vec3(5.,13.,7.));
  vec2 slope=vec2(dot(eye,x),dot(eye,y))/max(.4,abs(dot(eye,n)));
  vec2 wave=uv*vec2(46.,54.)+vec2(sin(uv.y*12.+seed),cos(uv.x*19.-seed))*.43;
  float fiber=pow(.5+.5*cos(6.283*(wave.x+wave.y)),10.)*.40+pow(.5+.5*cos(6.283*(wave.y-wave.x*.21)),12.)*.27;
  vec3 bed=mix(vec3(.010,.006,.004),vec3(.068,.042,.028),fiber);
  vec4 lower=clutch((uv-.036*slope)*12.4+.73,time*.69,seed+4.,lamp);
  vec4 upper=clutch((uv-.012*slope)*7.5-1.36,time,seed-7.,lamp);
  return mix(mix(bed,lower.rgb*.74,lower.a),upper.rgb,upper.a);
}`;
