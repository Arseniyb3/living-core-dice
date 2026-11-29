import { CAPSULE_RADIUS, EYE_RADIUS, GRID } from "./motion.js";
import { FLAKES } from "./pearls.js";
import { engraving } from "./engraving.js";
import { ossuary } from "./skull.js";

export const vertex = /* glsl */ `
uniform float coreRadius;
varying vec2 atlasUV;
varying vec3 point, eyePosition, faceNormal;
varying mat3 dieBasis;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  float r = coreRadius * length(modelMatrix[0].xyz);
  point = mat3(modelMatrix) * position / r;
  eyePosition = (cameraPosition - modelMatrix[3].xyz) / r;
  faceNormal = normalize(mat3(modelMatrix) * normal);
  dieBasis = mat3(modelMatrix) / length(modelMatrix[0].xyz);
  atlasUV = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`;

export const fragment = /* glsl */ `
uniform sampler2D faceAtlas;
uniform sampler2D boardMap;
uniform vec4 boardRegion,worldDie;
uniform mat4 worldToClip;
uniform float hasBoard;
uniform float fade, bloomPass, waterLevel, gridSpan;
uniform vec4 interiorRotation;
uniform float swirlPhase;
uniform vec4 fluidField[${GRID*GRID}];
varying vec2 atlasUV;
varying vec3 point, eyePosition, faceNormal;
varying mat3 dieBasis;
uniform vec4 planes[20];
uniform int planeCount;
#ifdef WATCHER
uniform vec3 eyeCenter;
uniform float veinHeat[20];
const float eyeRadius = ${EYE_RADIUS};
#endif
#include <common>
#include <logdepthbuf_pars_fragment>

const vec3 lamp = vec3(-0.47, 0.80, -0.37);
${engraving}
vec3 rotateBy(vec4 q, vec3 p) { return p + 2.0*cross(q.xyz,cross(q.xyz,p)+q.w*p); }

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}
// Straight-alpha layers, ribbon of front glass over a partially filled core.
vec4 over(vec4 top, vec4 bottom) {
  float a = top.a + bottom.a * (1.0 - top.a);
  return vec4((top.rgb * top.a + bottom.rgb * bottom.a * (1.0 - top.a)) / max(a, 0.0001), a);
}

vec4 tabletop(vec3 exitPoint,vec3 outgoing,float strength){
  if(hasBoard<.5 || strength<=.001 || outgoing.y>=-.02)return vec4(0.);
  float desk=-worldDie.y/worldDie.w;
  float distance=clamp((desk-exitPoint.y)/outgoing.y,0.,2.4);
  vec3 samplePoint=worldDie.xyz+worldDie.w*(exitPoint+distance*outgoing);
  vec4 clip=worldToClip*vec4(samplePoint,1.);
  vec2 uv=(vec2(.5)+vec2(.5,-.5)*clip.xy/clip.w)*boardRegion.xy+boardRegion.zw;
  if(any(lessThan(uv,vec2(0))) || any(greaterThan(uv,vec2(1))))return vec4(0.);
  vec4 bg=texture2D(boardMap,uv);
  return vec4(bg.rgb,bg.a*strength*.82);
}
float fresnelAt(float cosine,float ior){
  float r=(ior-1.)/(ior+1.);
  return r*r+(1.-r*r)*pow(1.-clamp(cosine,0.,1.),5.);
}

#ifdef WATCHER
vec4 eyeball(vec3 surface, out vec3 emission) {
  vec3 n = normalize(surface - eyeCenter);
  vec3 forward = normalize(eyePosition - eyeCenter);
  vec3 cameraUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 right = normalize(cross(cameraUp, forward));
  vec3 up = cross(forward, right);
  vec2 cornea = vec2(dot(n,right),dot(n,up));
  vec4 inverseTurn=vec4(-interiorRotation.xyz,interiorRotation.w);
  vec3 globe=rotateBy(inverseTurn,n);
  vec2 uv = vec2(dot(globe, right), dot(globe, up));
  float frontHemisphere = smoothstep(0.01,0.20,dot(globe,forward));
  float r = length(uv), a = atan(uv.y, uv.x);
  vec2 ring = uv / max(r, 0.001);
  float lid = smoothstep(-0.2, 1.0, dot(n, lamp));
  // Maroon vessels at the limbus and on the warm ivory sclera.
  float veins = abs(sin(13.0 * a + 11.0 * r + 5.5 * noise(uv * 4.0)));
  float branch = (1.0 - smoothstep(0.02, 0.20, veins)) * smoothstep(0.61, 0.97, r);
  vec3 sclera = mix(vec3(0.56,0.35,0.23), vec3(0.18,0.035,0.018), branch * 0.86);
  sclera *= (0.76 + 0.24 * noise(uv * 18.0)) * (0.32 + 0.68 * lid);

  float grain = noise(ring * 48.0 + vec2(r * 9.0, -r * 7.0) + 2.1 * noise(uv*14.0));
  float cords = noise(ring * 23.0 + 3.2 * noise(uv * 8.0) + r * 4.0);
  float fiber = smoothstep(0.18, 0.84, grain * 0.55 + cords * 0.45);
  float ruff = 0.4 + 0.6 * smoothstep(0.04, 0.22, abs(r - 0.46 - 0.06 * cords));
  vec3 iris = mix(vec3(0.20,0.028,0.003), vec3(1.00,0.48,0.038), fiber);
  iris *= ruff * (0.54 + 0.50 * lid);
  iris *= 1.0 - 0.87 * smoothstep(0.62, 0.77, r);
  vec3 col = mix(sclera,iris,frontHemisphere*(1.0-smoothstep(0.76,0.80,r)));

  float slit = abs(uv.x) / 0.125 + pow(abs(uv.y) / 0.63, 1.73);
  float aa = max(fwidth(slit), 0.018);
  float pupil = frontHemisphere*(1.0 - smoothstep(1.0-aa, 1.0+aa, slit));
  float fire = frontHemisphere*exp(-4.4 * abs(slit - 1.03)) * (1.0 - smoothstep(0.63,0.72,r));
  emission = vec3(1.10,0.27,0.015) * fire;
  col = mix(col, vec3(0.008,0.0025,0.004), pupil) + emission;
  // The corneal catchlight spans the iris and pupil.
  float glint = 1.0 - smoothstep(0.76,1.15,length((cornea - vec2(-0.235,0.31)) / vec2(0.112,0.074)));
  glint += 0.45 * (1.0 - smoothstep(0.45,1.0,length((cornea - vec2(-0.09,0.43)) / 0.043)));
  col += vec3(1.0,0.93,0.75) * glint;
  return vec4(col, 1.0);
}
#endif
vec4 nearestWall(vec3 p) {
  vec3 local = p * dieBasis;
  vec4 best = vec4(0.0,1.0,0.0,100.0);
  for (int i=0; i<20; i++) {
    if (i >= planeCount) break;
    float d = planes[i].w - dot(planes[i].xyz,local);
    if (d < best.w) best = vec4(planes[i].xyz,d);
  }
  return vec4(dieBasis*best.xyz,best.w);
}
bool chamberRay(vec3 origin, vec3 ray, out vec3 enter, out vec3 leave) {
  vec3 p = origin * dieBasis, d = ray * dieBasis;
  float nearT = 0.0, farT = 100.0;
  for (int i=0; i<20; i++) {
    if (i >= planeCount) break;
    float rate = dot(planes[i].xyz,d);
    float gap = planes[i].w - dot(planes[i].xyz,p);
    if (abs(rate) < 0.00001) { if (gap < 0.0) return false; }
    else if (rate < 0.0) nearT = max(nearT, gap/rate);
    else farT = min(farT, gap/rate);
  }
  enter = origin + nearT*ray;
  leave = origin + farT*ray;
  return nearT < farT;
}
// Elevation and the back-traced pigment coordinates share the physics grid.
// The grid is in world-horizontal space; the die rotates around the contents.
vec3 fieldAt(vec2 p) {
  vec2 g = clamp((p / gridSpan + 1.0) * ${(GRID-1)/2}.0, 0.0, ${GRID-1}.0-0.0001);
  ivec2 cell = ivec2(floor(g));
  int i = cell.y*${GRID}+cell.x;
  vec2 f = fract(g);
  return mix(mix(fluidField[i].xyz,fluidField[i+1].xyz,f.x),
             mix(fluidField[i+${GRID}].xyz,fluidField[i+${GRID+1}].xyz,f.x),f.y);
}
float above(vec3 p) { return p.y - waterLevel - fieldAt(p.xz).x; }
vec3 surfaceNormal(vec2 p) {
  float h = gridSpan * 0.055;
  float sx = fieldAt(p + vec2(h,0)).x - fieldAt(p - vec2(h,0)).x;
  float sz = fieldAt(p + vec2(0,h)).x - fieldAt(p - vec2(0,h)).x;
  return normalize(vec3(-sx,2.0*h,-sz));
}
#ifndef WATCHER
// Three depths see different folds of aligned mica. The inverse flow winds
// the sheets differentially around the vortex and carries their orientation.
vec3 nacre(vec3 p,vec3 ray) {
  vec3 local=rotateBy(vec4(-interiorRotation.xyz,interiorRotation.w),p);
  float radius=length(local.xz);
  float turn=1.75*sin(0.49*swirlPhase + 1.9*radius + local.y*1.8) + 1.4*local.y;
  float s=sin(turn),c=cos(turn);
  local.xz=mat2(c,-s,s,c)*local.xz + 0.78*fieldAt(p.xz).yz;
  vec2 map=vec2(local.x+0.42*local.y,local.z-0.58*local.y);
  float fold=2.8*map.y+2.1*sin(2.5*map.x+1.6*local.y)+1.55*noise(map*3.0)+0.75*sin(map.y*5.2);
  float lamina=0.5+0.5*cos(3.8*fold);
  float fibers=0.5+0.5*cos(17.0*fold+2.5*noise(map*12.0));
  vec3 flakeNormal=normalize(vec3(0.7*sin(fold+turn),0.62+0.43*cos(fold*1.6),0.68*cos(fold-turn)));
  float flash=pow(abs(dot(rotateBy(interiorRotation,flakeNormal),normalize(lamp-ray))),5.0);
  float sheen=(0.10+0.90*flash)*(0.28+0.72*lamina)*(0.68+0.32*fibers);
  return mix(vec3(0.10,0.56,0.51),vec3(0.60,0.83,1.0),lamina)*sheen;
}
vec3 flecks(vec3 a,vec3 ray,float depth){
  vec3 light=vec3(0);
  for(int i=0;i<${FLAKES};i++){
    int j=4*i;
    vec3 p=vec3(fluidField[j].w,fluidField[j+1].w,fluidField[j+2].w);
    float t=dot(p-a,ray);
    if(t<=0.0 || t>=depth)continue;
    float tilt=fluidField[j+3].w;
    vec3 delta=a+t*ray-p;
    float r=0.013+0.014*fract(float(i)*0.618);
    vec3 axis=vec3(cos(tilt),0.16,sin(tilt));
    float d=(dot(delta,delta)+2.0*pow(dot(delta,axis),2.0))/(r*r);
    float sparkle=pow(abs(cos(tilt+dot(ray,axis)*2.0)),10.0);
    light+=(1.0-smoothstep(0.23,1.22,d))*(0.13+1.9*sparkle)*vec3(0.77,0.97,1.0)*exp(-0.7*t);
  }
  return light;
}
// Liquid occupies the outer polyhedron. The shortest paths near the edges
// still sample the pigment at the skin, while long paths show overlapping folds.
vec4 phosphor(vec3 front,vec3 back,vec3 ray,vec3 n,out vec3 emission){
  float depth=length(back-front);
  vec3 nearPearl=nacre(mix(front,back,.08),ray);
  vec3 middle=nacre(mix(front,back,.36),ray);
  vec3 farPearl=nacre(mix(front,back,.72),ray);
  float density=1.-exp(-1.5*depth);
  vec3 veil=.62*nearPearl+.27*middle+.11*farPearl;
  vec3 base=mix(vec3(.017,.135,.150),vec3(.009,.046,.096),density);
  float facing=max(0.,dot(n,-ray)),lobe=pow(max(0.,dot(reflect(-lamp,n),-ray)),24.);
  vec3 sparkle=flecks(front,ray,depth);
  emission=veil*.56+sparkle;
  vec3 skin=base+veil*1.50+emission;
  skin*=.75+.25*max(0.,dot(n,lamp));
  skin+=vec3(.49,.79,.79)*(.50*lobe+.12*pow(1.-facing,2.5));
  // The carrier transmits the table through the full hull. Aligned mica sheets
  // scatter light locally, so a bright fold can cross a much clearer patch.
  float mica=smoothstep(.035,.29,dot(veil,vec3(.15,.62,.23)));
  float opticalDepth=depth*(.15+.59*mica);
  float scatter=1.-exp(-opticalDepth);
  float reflection=.034+.18*pow(1.-facing,3.)+.28*lobe;
  float opacity=1.-(1.-scatter)*(1.-reflection);
  opacity=mix(opacity,.95,clamp(sparkle.g,0.,1.));
  return vec4(skin,opacity);
}
#else
vec4 liquid(vec3 front, vec3 back, vec3 ray, out vec3 emission) {
  emission = vec3(0.0);
  float head = above(front), tail = above(back);
  vec3 wallNormal = normalize(front);
  float grazing = pow(1.0 - max(0.0, dot(wallNormal, -ray)), 2.7);
  vec4 glass = vec4(vec3(0.17,0.55,0.63), 0.025 + 0.35*grazing);
  if (head > 0.0 && tail > 0.0) return glass;
  vec3 hit = front, end = back;
  if ((head > 0.0) != (tail > 0.0)) {
    // Bracket the intersection of the view ray and the rippled free surface.
    vec3 lo = front, hi = back;
    for (int i = 0; i < 7; i++) {
      vec3 mid = (lo + hi) * 0.5;
      if ((above(mid) > 0.0) == (head > 0.0)) lo = mid; else hi = mid;
    }
    if (head > 0.0) hit = (lo + hi) * 0.5; else end = (lo + hi) * 0.5;
  }
  float depth = length(end - hit);
  float density = 1.0 - exp(-2.4 * depth);
  vec3 sn = head > 0.0 ? surfaceNormal(hit.xz) : wallNormal;
  vec3 mid = mix(hit,end,0.42);
  vec2 drift = fieldAt(mid.xz).yz;
  vec2 p = mid.xz + drift + 0.10 * sn.xz;
  float cloud = noise(p*1.65 + 1.2*noise(p*2.2+mid.y*0.32))*0.78 + noise(4.8*p)*0.22;
  float bend = 4.4*p.y + 1.75*sin(2.4*p.x + 2.0*cloud) + 4.2*cloud;
  float filament = pow(0.5+0.5*cos(bend*2.1),8.0) * (0.35+0.65*cloud);
  float rolloff = smoothstep(0.0, 0.38, depth);
  float rim = exp(-24.0 * abs(${CAPSULE_RADIUS}-length(hit)));
  // Only the surface/contact circle is a meniscus. The wet front wall has depth.
  rim *= head > 0.0 ? 1.0 : exp(-10.0 * abs(head));
    vec3 col = mix(vec3(0.028,0.045,0.11),vec3(0.055,0.29,0.25),cloud);
    emission = vec3(0.10,0.46,0.38)*(0.12*filament*rolloff+0.82*rim);
    float opacity = 0.075 + 0.47*(1.0-exp(-0.83*depth));
  col *= (0.64 + 0.36*density) * (head > 0.0 ? 1.0 : 0.52);
  float spec = pow(max(dot(reflect(-lamp,sn), -ray),0.0), 18.0);
  col += emission + vec3(0.70,0.95,1.0) * spec * 0.65;
  // Tiny trapped gas bubbles refract the pigment at several depths.
  for (int i = 0; i < 5; i++) {
    float k = float(i);
    vec3 center = vec3(0.66*sin(4.6*k+0.6), -0.36 - 0.16*cos(2.3*k), 0.65*cos(3.1*k+0.7));
    center.xz -= fieldAt(center.xz).yz * (0.26 + k*0.035);
    center.y += fieldAt(center.xz).x * 0.24;
    float along = dot(center-hit,ray);
    if (along < 0.0 || along > depth) continue;
    vec3 delta = hit + ray*along - center;
    float d = length(delta) / (0.033 + 0.007*k);
    float bubble = 1.0 - smoothstep(0.85,1.05,d);
    col = mix(col, col * 0.45 + vec3(0.25,0.82,0.75) * smoothstep(0.4,1.0,d), bubble * 0.82);
  }
  return over(glass, vec4(col, opacity));
}

// Intersect the same opaque globe from every facet, on the finite optical segment.
vec4 eyeImage(vec3 a,vec3 b,vec3 dir,out vec3 glow,out float distance){
  vec3 toEye=eyeCenter-a;
  float along=dot(toEye,dir);
  vec3 offset=toEye-along*dir;
  float disc=eyeRadius*eyeRadius-dot(offset,offset);
  distance=along-sqrt(max(disc,0.));
  glow=vec3(0.);
  if(disc<=0. || distance<-.001 || distance>length(b-a))return vec4(0.);
  vec4 eye=eyeball(a+dir*distance,glow);
  eye.a=smoothstep(0.,.014,disc);
  glow*=eye.a;
  return eye;
}
vec4 eyeSegment(vec3 a,vec3 b,vec3 direction,bool wet,out vec3 light){
  float t;vec3 glow;
  vec4 eye=eyeImage(a,b,direction,glow,t);
  light=glow;
  if(!wet)return eye;
  vec3 waterLight;
  vec4 water=liquid(a,eye.a>0.?a+direction*max(t,0.):b,direction,waterLight);
  light=waterLight+glow*(1.-water.a);
  return over(water,eye);
}
// A round inner capsule gives a curved second interface after the planar resin face.
bool capsuleRay(vec3 origin,vec3 ray,out vec3 enter,out vec3 leave){
  float h=dot(origin,ray),disc=h*h-dot(origin,origin)+${CAPSULE_RADIUS*CAPSULE_RADIUS};
  if(disc<=0.)return false;
  float root=sqrt(disc),farT=-h+root;
  enter=origin+max(0.,-h-root)*ray;leave=origin+farT*ray;
  return farT>.0001;
}
vec4 throughCapsule(vec3 start,vec3 resin,out vec3 light,out vec3 exitPoint,out vec3 exitDir){
  vec3 enter,end,unused;
  light=vec3(0.);exitPoint=start;exitDir=resin;
  if(!capsuleRay(start,resin,enter,end))return vec4(0.);
  vec3 innerNormal=normalize(enter);
  bool wet=above(enter)<=0.;
  float medium=wet?1.36:1.;
  vec3 dir=refract(resin,innerNormal,1.52/medium);
  if(dot(dir,dir)<.1){exitPoint=enter;exitDir=reflect(resin,innerNormal);return vec4(.045,.058,.075,.19);}
  if(!capsuleRay(enter+dir*.001,dir,unused,end))return vec4(0.);
  vec4 first=vec4(0.);vec3 firstLight=vec3(0.);
  if((above(end)<=0.)!=wet){
    vec3 lo=enter,hi=end;
    for(int i=0;i<7;i++){
      vec3 m=(lo+hi)*.5;
      if((above(m)<=0.)==wet)lo=m;else hi=m;
    }
    vec3 interfacePoint=(lo+hi)*.5;
    first=eyeSegment(enter,interfacePoint,dir,wet,firstLight);
    if(first.a>.995){light=firstLight;return first;}
    vec3 sn=surfaceNormal(interfacePoint.xz);
    if(dot(dir,sn)>0.)sn=-sn;
    float nextMedium=wet?1.:1.36;
    vec3 bent=refract(dir,sn,medium/nextMedium);
    if(dot(bent,bent)<.1)dir=reflect(dir,sn);
    else{dir=bent;medium=nextMedium;wet=!wet;}
    enter=interfacePoint+.002*dir;
    if(!capsuleRay(enter,dir,unused,end)){light=firstLight;return first;}
  }
  vec3 mainLight;
  vec4 mainImage=eyeSegment(enter,end,dir,wet,mainLight);
  light=firstLight+(1.-first.a)*mainLight;
  exitPoint=end;exitDir=refract(dir,-normalize(end),medium/1.52);
  return over(first,mainImage);
}
bool outerExit(vec3 a,vec3 dir,out vec3 end,out vec3 n){
  vec3 unused,scaled;
  if(!chamberRay(.88*(a+.001*dir),dir,unused,scaled))return false;
  end=scaled/.88;n=nearestWall(scaled).xyz;return true;
}
vec4 watcherCore(vec3 resin,out vec3 light,out vec4 background){
  background=vec4(0.);
  vec3 a,dir,end,wall;
  vec4 core=throughCapsule(point,resin,light,a,dir);
  if(core.a>.995 || !outerExit(a,dir,end,wall))return core;
  vec3 outgoing=refract(dir,-wall,1.52);
  float rear=dot(outgoing,outgoing)<.1?1.:fresnelAt(dot(dir,wall),1.52);
  background=tabletop(end,outgoing,1.-rear);
  if(rear>.04){
    vec3 bounce=reflect(dir,wall),secondaryLight,origin2,dir2;
    vec4 secondary=throughCapsule(end+.002*bounce,bounce,secondaryLight,origin2,dir2);
    if(secondary.a<.995){
      vec3 end2,n2;
      if(outerExit(origin2,dir2,end2,n2))secondary=over(secondary,tabletop(end2,refract(dir2,-n2,1.52),.82));
    }
    light+=secondaryLight*rear*(1.-core.a);
    secondary=over(secondary,vec4(.030,.038,.048,.22));
    secondary.a*=rear;secondary.rgb*=vec3(.84,.88,.90);
    core=over(core,secondary);
  }
  return core;
}
#endif

#ifdef OSSUARY
${ossuary}
#endif
void main() {
  #include <logdepthbuf_fragment>
  vec3 ray=normalize(point-eyePosition),n=normalize(faceNormal);
  // Resolve the planar optical normal separately from the beveled shading normal.
  #ifdef WATCHER
    vec3 facet=nearestWall(.88*point).xyz;
    float ior=1.52;
  #elif defined(OSSUARY)
    vec3 facet=nearestWall(point).xyz;
    float ior=1.50;
  #else
    vec3 facet=nearestWall(point).xyz;
    float ior=1.39;
  #endif
  if(dot(facet,-ray)<.013)facet=n;
  vec3 through=refract(ray,facet,1./ior);
  vec3 emission=vec3(0.);
  vec4 core=vec4(0.),background=vec4(0.);
  #ifdef WATCHER
    core=watcherCore(through,emission,background);
  #elif defined(OSSUARY)
    core=reliquary(through,n,background);
  #else
    vec3 enter,leave;
    bool inside=chamberRay(point,through,enter,leave);
    core=phosphor(point,inside?leave:point,through,n,emission);
    if(inside){
      vec3 exitN=nearestWall(leave).xyz;
      vec3 outgoing=refract(through,-exitN,ior);
      if(dot(outgoing,outgoing)>.1)background=tabletop(leave,outgoing,1.-fresnelAt(dot(through,exitN),ior));
      else{
        // Follow the reflected beam through the pigment to its next exit.
        vec3 bounce=reflect(through,exitN),start=leave+.002*bounce,end2;
        if(chamberRay(start,bounce,enter,end2)){
          vec3 rearGlow;vec4 rear=phosphor(start,end2,bounce,-exitN,rearGlow);
          emission+=rearGlow*.46*(1.-core.a);
          rear.a*=.73;core=over(core,rear);
          vec3 nextN=nearestWall(end2).xyz;
          background=tabletop(end2,refract(bounce,-nextN,ior),.58);
        }
      }
    }
  #endif
  core=over(core,background);

  vec3 atlas = texture2D(faceAtlas,atlasUV).rgb;
  float edge = smoothstep(0.12,0.80,atlas.g - atlas.r);
  float fresnel = pow(1.0 - max(0.0,dot(n,-ray)), 3.0);
  vec3 ref = reflect(ray,n);
  float softbox = smoothstep(0.87,0.99,dot(ref,normalize(vec3(-0.4,0.63,-0.67))));
  float strip = exp(-19.0 * abs(dot(ref,normalize(vec3(0.7,0.2,0.6))) - 0.35));
  float shine = 0.26*softbox + 0.13*strip + 0.28*fresnel;
  float lit = clamp(0.5 + 0.5*dot(n,lamp),0.0,1.0);
  #ifdef WATCHER
    vec3 tint = vec3(0.055,0.032,0.055);
    vec3 bevel = mix(vec3(0.13,0.045,0.018),vec3(0.90,0.56,0.22),lit*lit);
    vec3 gilding = vec3(1.0,0.83,0.52);
  float faceReflection=fresnelAt(dot(facet,-ray),1.52);
  vec3 shell=tint+vec3(.64,.77,.86)*shine;
  vec4 color=over(vec4(shell,.052+.75*faceReflection+.31*shine),core);
  vec3 stone=point*dieBasis;
  vec2 grain=vec2(stone.x+0.49*stone.z,stone.y-0.76*stone.z);
  // Concentrate inclusions along the shoulders. The central window stays clear.
  float seamA=100.0,seamB=100.0,heatA=0.0,heatB=0.0;
  for(int i=0;i<20;i++){
    if(i>=planeCount)break;
    float gap=planes[i].w-dot(stone*0.88,planes[i].xyz);
    if(gap<seamA){seamB=seamA;heatB=heatA;seamA=gap;heatA=veinHeat[i];}
    else if(gap<seamB){seamB=gap;heatB=veinHeat[i];}
  }
  float shoulder=1.0-smoothstep(0.03,0.40,seamB-seamA);
    float v=sin(6.8*grain.x+2.8*grain.y+6.5*noise(2.6*grain)+1.3*noise(8.0*grain));
    float split=1.0-smoothstep(0.018,0.068+min(0.23,fwidth(v)),abs(v));
    color=over(vec4(mix(vec3(0.24,0.069,0.015),vec3(1.0,0.62,0.21),lit),split*(0.18+0.65*shoulder)),color);
    color=over(vec4(vec3(0.25,0.070,0.024),0.18*shoulder*noise(grain*6.0)),color);
    float charge=max(heatA,heatB*shoulder*.84);
    float vein=split*(.48+.52*shoulder);
    float halo=exp(-4.8*abs(v))*(.18+.28*shoulder);
    vec3 gold=mix(vec3(.94,.21,.014),vec3(1.70,.86,.20),charge);
    vec3 veinLight=gold*charge*(1.32*vein+halo);
    emission+=veinLight;
    color.rgb+=veinLight;
    color.a=max(color.a,charge*min(1.,vein+halo));
    color=over(vec4(bevel,edge*(.24+.34*faceReflection)),color);
  #else
    #ifdef OSSUARY
      vec3 gilding=vec3(.40,.036,.065);
    #else
      vec3 gilding=vec3(.60,.97,.95);
    #endif
    vec4 color=core;
  #endif
  vec4 glyph=engrave(faceAtlas,atlasUV,point,n,-ray,gilding);
  color=over(glyph,color);
  if (bloomPass > 0.5) color = vec4(emission * (1.0-glyph.a) * 0.48, color.a);
  gl_FragColor = vec4(color.rgb, color.a * fade);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
