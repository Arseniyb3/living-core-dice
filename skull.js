// The inclusion is a signed-distance sculpture in die-local space. Cutting the
// sockets and nose out of the bone lets the rear wall show through at grazing angles.
export const ossuary = /* glsl */ `
float boneEll(vec3 p,vec3 r){
  float k0=length(p/r),k1=length(p/(r*r));
  return k0*(k0-1.)/max(k1,.0001);
}
float unionBone(float a,float b,float k){
  float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);
}
float boneBar(vec3 p,vec3 a,vec3 b,float ra,float rb){
  vec3 axis=b-a;float t=clamp(dot(p-a,axis)/dot(axis,axis),0.,1.);
  return length(p-a-t*axis)-mix(ra,rb,t);
}
vec3 skullSpace(vec3 p){
  vec3 q=p*dieBasis;
  return .91*vec3(q.x,-q.z,q.y);
}
float skullDistance(vec3 p){
  vec3 a=vec3(abs(p.x),p.yz);
  float dome=boneEll(p-vec3(0,.23,-.085),vec3(.54,.55,.475));
  float face=boneEll(p-vec3(0,-.085,.155),vec3(.415,.346,.31));
  float d=unionBone(dome,face,.084);
  float brow=boneEll(a-vec3(.238,.092,.352),vec3(.240,.099,.104));
  float cheek=boneBar(a,vec3(.30,-.18,.32),vec3(.467,-.052,.065),.082,.057);
  d=unionBone(d,min(brow,cheek),.064);
  float maxilla=boneEll(p-vec3(0,-.263,.269),vec3(.305,.129,.175));
  d=unionBone(d,maxilla,.042);
  float bridge=boneEll(p-vec3(0,-.066,.389),vec3(.080,.160,.127));
  d=unionBone(d,bridge,.034);
  vec3 orbit=a-vec3(.224,-.038,.438);
  orbit.y+=.19*orbit.x;
  d=max(d,-boneEll(orbit,vec3(.169,.149,.207)));
  vec3 nose=p-vec3(0,-.211,.443);
  nose.x/=clamp(1.-3.4*nose.y,.55,1.4);
  d=max(d,-boneEll(nose,vec3(.080,.097,.153)));
  vec3 temple=a-vec3(.485,-.112,.008);
  d=max(d,-boneEll(temple,vec3(.106,.135,.139)));
  float hinge=boneBar(a,vec3(.363,-.142,-.12),vec3(.317,-.461,-.024),.066,.068);
  float jaw=boneBar(a,vec3(.317,-.461,-.024),vec3(.199,-.504,.275),.068,.061);
  float chin=boneEll(p-vec3(0,-.516,.294),vec3(.228,.078,.084));
  d=unionBone(d,unionBone(hinge,unionBone(jaw,chin,.046),.032),.034);
  float k=clamp(floor(a.x/.078),0.,3.);
  float x=(k+.5)*.078,z=.392-.89*x*x;
  float upper=boneEll(vec3(a.x-x,p.y+.358+.007*k,p.z-z),vec3(.038,.064+.009*step(1.5,k),.048));
  float lower=boneEll(vec3(a.x-x,p.y+.453+.004*k,p.z-z+.026),vec3(.037,.050,.040));
  return min(d,min(upper,lower));
}
vec3 boneNormal(vec3 p){
  const vec2 e=vec2(.0035,0.);
  return normalize(vec3(skullDistance(p+e.xyy)-skullDistance(p-e.xyy),
    skullDistance(p+e.yxy)-skullDistance(p-e.yxy),skullDistance(p+e.yyx)-skullDistance(p-e.yyx)));
}
vec4 carvedSkull(vec3 start,vec3 end,vec3 dir){
  vec3 a=skullSpace(start),d=normalize(skullSpace(dir));
  float limit=length(skullSpace(end)-a),b=dot(a,d),disc=b*b-dot(a,a)+.86*.86;
  if(disc<=0.)return vec4(0.);
  float t=max(.0,-b-sqrt(disc)),last=min(limit,-b+sqrt(disc));
  for(int k=0;k<54;k++){
    if(t>last)break;
    vec3 p=a+d*t;float dist=skullDistance(p);
    if(dist<.0028){
      vec3 nl=boneNormal(p),n=normalize(dieBasis*vec3(nl.x,nl.z,-nl.y));
      vec2 socket=vec2(abs(p.x)-.224,p.y+.038);
      socket.y+=.19*socket.x;
      float orbitalShade=(1.-smoothstep(.77,1.12,length(socket/vec2(.169,.149))))*smoothstep(.01,.12,.445-p.z);
      float noseShade=(1.-smoothstep(.62,1.1,length((p.xy-vec2(0,-.207))/vec2(.096,.109))))*smoothstep(.03,.11,.46-p.z);
      float cavity=max(orbitalShade,noseShade)*smoothstep(.09,.20,p.z);
      float occlusion=clamp(1.-1.8*max(0.,.065-skullDistance(p+nl*.065))/.065*.41,.37,1.);
      float light=.32+.68*max(0.,dot(n,lamp));
      vec2 ridges=p.xy+vec2(.44*p.z,-.71*p.z);
      float grain=noise(ridges*88.)*.36+noise(ridges*15.)*.64;
      float suture=abs(p.x+.018*sin(52.*p.y)+.011*sin(120.*p.z)+.015*sin(24.*p.z));
      float seam=(1.-smoothstep(.003,.010,suture))*smoothstep(.28,.61,p.y);
      float teeth=step(p.y,-.318)*step(-.502,p.y)*smoothstep(.25,.36,p.z);
      vec3 bone=mix(vec3(.54,.40,.26),vec3(.88,.79,.60),.56+.36*grain);
      bone=mix(bone,vec3(.90,.80,.61),teeth);
      bone*=light*occlusion*(1.-.94*cavity)*(1.-.59*seam);
      bone+=vec3(.15,.13,.09)*pow(max(0.,dot(reflect(-lamp,n),-dir)),28.);
      return vec4(bone,1.);
    }
    t+=max(.0022,dist*.79);
  }
  return vec4(0.);
}
vec4 reliquary(vec3 dir,vec3 n,out vec4 background){
  vec3 a,b; background=vec4(0.);
  if(!chamberRay(point,dir,a,b))return vec4(.25,.11,.14,.15);
  vec4 bone=carvedSkull(point,b,dir);vec3 rear=nearestWall(b).xyz;
  vec3 outside=refract(dir,-rear,1.50);
  if(bone.a<.5 && dot(outside,outside)<.1){
    vec3 bounce=reflect(dir,rear),start=b+.002*bounce,end2;
    if(chamberRay(start,bounce,a,end2)){
      bone=carvedSkull(start,end2,bounce);bone.rgb*=vec3(.70,.54,.58);
      background=tabletop(end2,refract(bounce,-nearestWall(end2).xyz,1.50),.55);
    }
  }else background=tabletop(b,outside,.91);
  vec3 local=point*dieBasis;
  float inclusion=smoothstep(.94,1.47,length(local))*smoothstep(.37,.79,noise(local.xy*4.+local.z*2.7));
  float fr=fresnelAt(dot(n,-normalize(point-eyePosition)),1.50);
  vec3 stain=mix(vec3(.23,.115,.126),vec3(.28,.011,.038),inclusion);
  float spec=pow(max(0.,dot(reflect(-lamp,n),normalize(eyePosition-point))),32.);
  vec4 resin=vec4(stain+vec3(.58,.51,.44)*spec,.037+.24*inclusion+.45*fr);
  return over(resin,bone);
}`;
