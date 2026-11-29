// Anatomical distance and occlusion are baked from the credited CT meshes.
// Rays and pigment are evaluated in the same solid, including the reflected path.
export const ossuary = /* glsl */ `
uniform highp sampler3D skullMap;
const float volumeWidth=1.86;
const float voxel=volumeWidth/169.;
vec3 boneSpace(vec3 p){
  p=p*dieBasis;
  vec3 q=vec3(p.x,-p.z,p.y);
  return vec3(.955*q.x-.296*q.z,q.y,.296*q.x+.955*q.z);
}
vec3 boneToWorld(vec3 p){
  vec3 q=vec3(.955*p.x+.296*p.z,p.y,-.296*p.x+.955*p.z);
  return dieBasis*vec3(q.x,q.z,-q.y);
}
float boneField(vec3 p){
  return (texture(skullMap,p/volumeWidth+.5).r*255.-128.)*(voxel/7.);
}
vec4 traceBone(vec3 start,vec3 dir,float limit,out float travel){
  travel=limit;
  vec3 p=boneSpace(start),d=normalize(boneSpace(dir));
  vec3 inv=sign(d+1e-9)/max(abs(d),vec3(1e-6));
  vec3 a=(-vec3(.925)-p)*inv,b=(vec3(.925)-p)*inv;
  vec3 nearT=min(a,b),farT=max(a,b);
  float t=max(0.,max(nearT.x,max(nearT.y,nearT.z)));
  float end=min(limit,min(farT.x,min(farT.y,farT.z)));
  for(int i=0;i<82;i++){
    if(t>=end)break;
    vec3 q=p+t*d;
    float dist=boneField(q);
    if(dist<.0015){
      vec2 e=vec2(voxel*.73,0);
      vec3 grad=vec3(boneField(q+e.xyy)-boneField(q-e.xyy),boneField(q+e.yxy)-boneField(q-e.yxy),boneField(q+e.yyx)-boneField(q-e.yyx));
      vec3 normal=normalize(boneToWorld(grad)+vec3(1e-7));
      float ao=texture(skullMap,q/volumeWidth+.5).g;
      vec2 socket=(vec2(abs(q.x),q.y)-vec2(.226,.086))/vec2(.155,.147);
      float recess=(1.-smoothstep(.67,1.24,length(socket)))*smoothstep(.035,.20,.535-q.z)*smoothstep(.08,.23,q.z);
      float cavity=pow(ao,1.7)*(1.-.74*recess);
      float light=.24+.76*max(0.,dot(normal,lamp));
      float bounce=.08+.15*max(0.,dot(normal,normalize(vec3(.64,-.21,.5))));
      vec2 grainUV=vec2(q.x+.59*q.z,q.y-.42*q.z);
      float grain=.63*noise(grainUV*22.)+.37*noise(grainUV*128.);
      float patina=smoothstep(.34,.81,ao)*(.68+.32*grain);
      vec3 bone=mix(vec3(.26,.113,.044),vec3(.93,.79,.56),patina);
      bone*=light*cavity+bounce*cavity;
      bone+=vec3(.19,.16,.12)*pow(max(0.,dot(reflect(-lamp,normal),-dir)),26.)*ao;
      travel=t;return vec4(bone,1.);
    }
    t+=max(voxel*.18,dist*.86);
  }
  return vec4(0.);
}
float wineDensity(vec3 p){
  // Oblique ribbons fold back inside the casting. Clear windows cut through
  // the dense garnet resin so ivory is visible at the centre of a face.
  float bend=.31*sin(3.7*p.y+2.2*p.z)+.15*sin(6.8*p.z-2.5*p.y);
  float sheet=p.x+.22*p.y-.32*p.z+bend;
  float curl=exp(-11.*abs(sheet-.51))+.78*exp(-9.*abs(sheet+.76));
  float pool=smoothstep(.22,.85,-p.y+.26*sin(3.*p.x+1.8*p.z));
  float wisps=.5+.5*sin(29.*sheet+3.*sin(3.3*p.z)+2.*p.y);
  return .036+1.13*pool+curl*(.83+.71*wisps);
}
vec4 winePath(vec3 start,vec3 dir,float travel,vec4 behind){
  vec3 stepD=boneSpace(dir)*travel/10.,p=boneSpace(start)+stepD*.5;
  float amount=0.;
  for(int i=0;i<10;i++){amount+=wineDensity(p);p+=stepD;}
  float depth=travel*amount*.10;
  vec3 trans=exp(-vec3(.88,5.55,4.21)*depth);
  vec3 scatter=(1.-trans)*vec3(.184,.002,.014)*(1.-.64*exp(-depth*2.5));
  float alpha=1.-exp(-2.05*depth)*(1.-behind.a);
  return vec4((scatter+trans*behind.rgb*behind.a)/max(alpha,.001),alpha);
}
vec4 reliquary(vec3 dir,vec3 n,out vec4 background){
  background=vec4(0.);
  vec3 a,b;
  if(!chamberRay(point,dir,a,b))return vec4(.22,.009,.035,.21);
  float travel;vec4 hit=traceBone(point,dir,length(b-point),travel);
  if(hit.a<.5){
    vec3 rear=nearestWall(b).xyz,outside=refract(dir,-rear,1.50);
    if(dot(outside,outside)>.1)hit=tabletop(b,outside,.96);
    else{
      vec3 bounce=reflect(dir,rear),start=b+.003*bounce,end;
      if(chamberRay(start,bounce,a,end)){
        float second;vec4 reflected=traceBone(start,bounce,length(end-start),second);
        if(reflected.a<.5)reflected=tabletop(end,refract(bounce,-nearestWall(end).xyz,1.50),.78);
        hit=winePath(start,bounce,second,reflected);
      }
    }
  }
  vec4 body=winePath(point,dir,travel,hit);
  vec3 view=normalize(eyePosition-point),ref=reflect(-view,n);
  float fr=fresnelAt(dot(n,view),1.50);
  float strip=exp(-23.*abs(dot(ref,normalize(vec3(.33,.76,-.55)))-.35));
  float shine=pow(max(0.,dot(ref,lamp)),48.);
  return over(vec4(vec3(.60,.43,.44)+.38*shine,clamp(.007+.44*fr+.105*strip+.32*shine,0.,.80)),body);
}`;
