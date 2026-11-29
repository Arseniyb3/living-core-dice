import {AnimationMixer,BufferGeometry,Color,Float32BufferAttribute,ShaderMaterial,Vector2,Vector3} from "../dice-so-nice/libs/three.module.min.js";
import {hullFor,PlateHeat} from "./contacts.js";
import {engraving} from "./engraving.js";

const geometries=new WeakMap(),materials=new WeakMap(),states=new WeakMap();
const blend=(a,b,t)=>({p:a.p.clone().lerp(b.p,t),uv:a.uv.clone().lerp(b.uv,t)});

// Build a recessed core, a separate stepped plate on every numbered face,
// and domed rivets. Preserve the original DSN atlas coordinates on the plates.
function forge(source,shape) {
  if(geometries.has(source))return geometries.get(source);
  const faceNormals=hullFor(shape).normals;
  const polygons=faceNormals.map(()=>[]);
  const out={position:[],normal:[],uv:[],smith:[]};
  const norm=new Vector3(), edge=new Vector3();
  const vertex=i=>({p:new Vector3().fromBufferAttribute(source.attributes.position,i),
    uv:new Vector2().fromBufferAttribute(source.attributes.uv,i)});
  function tri(a,b,c,id,part,center,uvSize){
    norm.subVectors(b.p,a.p).cross(edge.subVectors(c.p,a.p)).normalize();
    for(const node of [a,b,c]){
      out.position.push(node.p.x,node.p.y,node.p.z);out.normal.push(norm.x,norm.y,norm.z);
      out.uv.push(node.uv.x,node.uv.y);
      out.smith.push(id,part,(node.uv.x-center.x)/uvSize,(node.uv.y-center.y)/uvSize);
    }
  }
  const zero=new Vector2();
  for(let i=0;i<(source.index?.count??source.attributes.position.count);i+=3){
    const t=[0,1,2].map(k=>vertex(source.index?source.index.getX(i+k):i+k));
    norm.subVectors(t[1].p,t[0].p).cross(edge.subVectors(t[2].p,t[0].p)).normalize();
    const id=faceNormals.findIndex(n=>n.dot(norm)>.99975);
    if(id>=0){
      for(const node of t)if(!polygons[id].some(v=>v.p.distanceToSquared(node.p)<1e-14))polygons[id].push(node);
    }
    const core=t.map(v=>({p:v.p.clone().multiplyScalar(.84),uv:v.uv}));
    tri(...core,Math.max(0,id),0,zero,1);
  }
  for(let id=0;id<polygons.length;id++){
    const raw=polygons[id], n=faceNormals[id];
    if(raw.length<3)throw Error("Living Core Dice: missing numbered plate "+shape+"/"+id);
    const center={p:new Vector3(),uv:new Vector2()};
    raw.forEach(v=>{center.p.add(v.p);center.uv.add(v.uv);});
    center.p.divideScalar(raw.length);center.uv.divideScalar(raw.length);
    const tangent=new Vector3().subVectors(raw[0].p,center.p).normalize();
    const bi=new Vector3().crossVectors(n,tangent).normalize();
    const angle=v=>{const d=v.p.clone().sub(center.p);return Math.atan2(d.dot(bi),d.dot(tangent));};
    raw.sort((a,b)=>angle(a)-angle(b));
    const size=Math.max(...raw.map(v=>v.p.distanceTo(center.p)));
    const uvSize=Math.max(...raw.map(v=>v.uv.distanceTo(center.uv)));
    const faceTri=(a,b,c,part)=>tri(a,b,c,id,part,center.uv,uvSize);
    const loop=[];
    for(let k=0;k<raw.length;k++){
      const v=raw[k];
      loop.push(blend(v,raw[(k+raw.length-1)%raw.length],.14),blend(v,raw[(k+1)%raw.length],.14));
    }
    function ring(s,h){
      return loop.map(v=>{
        const p=blend(center,v,s);
        p.p.addScaledVector(n,size*h);
        return p;
      });
    }
    function bridge(lower,upper,part){
      for(let k=0;k<lower.length;k++){
        const j=(k+1)%lower.length;
        faceTri(lower[k],lower[j],upper[j],part);faceTri(lower[k],upper[j],upper[k],part);
      }
    }
    let rim=ring(.90,-.14);
    for(const [s,h,part] of [[.985,-.080,1],[.985,-.054,2],[.925,-.008,3],
      [.887,-.014,1],[.860,.011,2],[.810,.028,3]]){
      const next=ring(s,h);bridge(rim,next,part);rim=next;
    }
    const crown={p:center.p.clone().addScaledVector(n,.075*size),uv:center.uv};
    for(let j=0;j<rim.length;j++)faceTri(rim[j],rim[(j+1)%rim.length],crown,4);
    // Overlapping transverse lames give each plate a pauldron profile. Clip
    // each strip against the numbered polygon and carry the original UV across it.
    const a=raw[0],b=raw[1],c=raw[2];
    const du=b.uv.clone().sub(a.uv),dv=c.uv.clone().sub(a.uv);
    const det=du.x*dv.y-du.y*dv.x;
    const dp=b.p.clone().sub(a.p),dq=c.p.clone().sub(a.p);
    const extentY=Math.max(...rim.map(v=>v.uv.y-center.uv.y));
    function slat(row,h){
      const y=center.uv.y+row*extentY, xs=[];
      for(let k=0;k<rim.length;k++){
        const v=rim[k].uv,w=rim[(k+1)%rim.length].uv;
        if((v.y>y)!==(w.y>y))xs.push(v.x+(w.x-v.x)*(y-v.y)/(w.y-v.y));
      }
      const lo=Math.min(...xs),hi=Math.max(...xs);
      return Array.from({length:9},(_,i)=>{
        const t=i/8, arch=4*t*(1-t);
        const uv=new Vector2(lo+(hi-lo)*(.06+.88*t),y+.064*extentY*arch);
        const x=uv.x-a.uv.x,z=uv.y-a.uv.y;
        const p=a.p.clone().addScaledVector(dp,(x*dv.y-z*dv.x)/det)
          .addScaledVector(dq,(du.x*z-du.y*x)/det).addScaledVector(n,size*(h+.017*arch));
        return {p,uv};
      });
    }
    function strip(start,end,part){
      for(let k=0;k<start.length-1;k++){
        const a=start[k],b=start[k+1],c=end[k+1],d=end[k];
        const orientation=norm.subVectors(b.p,a.p).cross(edge.subVectors(c.p,a.p)).dot(n);
        if(orientation>0){faceTri(a,b,c,part);faceTri(a,c,d,part);}
        else{faceTri(a,c,b,part);faceTri(a,d,c,part);}
      }
    }
    for(const y of [.31,.61]){
      const start=slat(y,.065),lip=slat(y+.045,.092);
      strip(start,lip,7);strip(lip,slat(y+.24,.057),6);
    }
    for(const corner of raw){
      const base=blend(center,corner,.67);
      base.p.addScaledVector(n,.042*size);
      const cap={p:base.p.clone().addScaledVector(n,.037*size),uv:base.uv};
      const rings=[0,1].map(level=>Array.from({length:8},(_,i)=>{
        const a=i*Math.PI/4, r=(level ? .031 : .048)*size;
        return {p:base.p.clone().addScaledVector(tangent,r*Math.cos(a)).addScaledVector(bi,r*Math.sin(a))
          .addScaledVector(n,level*.024*size),uv:base.uv};
      }));
      bridge(rings[0],rings[1],5);
      for(let j=0;j<8;j++)faceTri(rings[1][j],rings[1][(j+1)%8],cap,5);
    }
  }
  const result=new BufferGeometry();
  for(const [name,size] of [['position',3],['normal',3],['uv',2],['smith',4]]){
    result.setAttribute(name,new Float32BufferAttribute(out[name],size));
  }
  result.computeBoundingSphere();geometries.set(source,result);
  source.addEventListener("dispose",()=>{result.dispose();geometries.delete(source);});
  return result;
}

const vertex=`
attribute vec4 smith;
uniform float heat[20], modelRadius;
uniform vec3 panelNormals[20];
uniform int panels;
varying vec4 plate;
varying vec2 mark;
varying vec3 norm,localPos,viewDir,worldOffset;
varying float fire,reflectedFire;
#include <common>
#include <logdepthbuf_pars_vertex>
void main(){
  plate=smith;mark=uv;localPos=position/modelRadius;
  norm=normalize(mat3(modelMatrix)*normal);
  worldOffset=mat3(modelMatrix)*position/(modelRadius*length(modelMatrix[0].xyz));
  viewDir=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;
  fire=heat[int(smith.x+.1)];
  reflectedFire=0.;
  for(int i=0;i<20;i++){
    if(i>=panels)break;
    float proximity=0.5+0.5*dot(normalize(position),panelNormals[i]);
    reflectedFire=max(reflectedFire,heat[i]*proximity*proximity*proximity);
  }
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  #include <logdepthbuf_vertex>
}`;
const fragment=`
uniform sampler2D atlas;
uniform float bloomPass, fade;
varying vec4 plate;
varying vec2 mark;
varying vec3 norm,localPos,viewDir,worldOffset;
varying float fire,reflectedFire;
#include <common>
#include <logdepthbuf_pars_fragment>
float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
${engraving}
void main(){
  #include <logdepthbuf_fragment>
  vec3 n=normalize(norm),v=normalize(viewDir),r=reflect(-v,n);
  vec2 p=plate.zw;
  float broad=smoothstep(-.38,.74,dot(r,normalize(vec3(-.5,.72,-.49))));
  float card=exp(-9.0*abs(dot(r,normalize(vec3(.73,-.26,.63)))-.19));
  float wear=pow(1.0-max(dot(v,n),0.0),2.6);
  float band=plate.y, grain=hash(floor((localPos.xy+.61*localPos.z)*175.0));
  vec3 steel=mix(vec3(.006,.009,.016),vec3(.052,.070,.087),broad*broad);
  steel+=vec3(.25,.31,.35)*card + vec3(.08,.095,.12)*wear;
  steel*=.90+.15*grain;
  float flute=abs(abs(p.x)-(.18+.40*pow(abs(p.y+.42),1.45)));
  float stroke=1.0-smoothstep(.010,.026+min(.05,fwidth(flute)),flute);
  float groove=1.0-smoothstep(.024,.059+min(.045,fwidth(flute)),flute);
  vec3 col=steel; float chase=0.0;
  if(band<.5)col=vec3(.011,.009,.012)+.18*steel;
  else if(band<1.5)col=.27*steel;
  else if(band<2.5)col=mix(vec3(.115,.059,.027),vec3(.49,.31,.12),.28+.60*broad);
  else if(band<3.5)col=steel*1.5+vec3(.053,.062,.068);
  else if(band<4.5){
    chase=stroke*smoothstep(.08,.45,length(p));
    col=steel*(1.0-.64*groove)+vec3(.19,.23,.24)*chase*(.45+broad);
  }else if(band<5.5)col=mix(vec3(.095,.075,.049),vec3(.68,.54,.29),.12+.68*broad+.2*card);
  else if(band<6.5)col=steel*1.18+vec3(.008,.012,.017);
  else col=vec3(.10,.13,.16)+steel*1.8;
  vec4 glyph=engrave(atlas,mark,worldOffset,n,v,vec3(.48,.50,.51));
  float cut=texture2D(atlas,mark).b;
  float nick=clamp((dFdx(cut)-dFdy(cut))*.7,-1.,1.);
  glyph.rgb=mix(glyph.rgb*.54,vec3(.57,.59,.57),max(0.,nick)*.80);
  float ink=(band>2.5 && band<4.5 || band>5.5)?glyph.a:0.;
  col=mix(col,glyph.rgb,ink);
  float h=clamp(fire,0.,1.);
  vec3 ember=mix(vec3(.59,.033,.003),vec3(1.9,.47,.035),h*h);
  float rimHeat=smoothstep(.25,.84,length(p));
  float line=(band>1.5 && band<2.5?1.45:0.)+rimHeat*(.48*chase+(band>6.5?.64:0.));
  vec3 emission=band<.5?vec3(0):ember*h*(line+rimHeat*rimHeat*(.46+.14*grain));
  // Light from a hot plate catches the adjoining rolled metal seams.
  if((band>1.5 && band<2.5) || band>6.5)emission+=vec3(1.10,.17,.015)*reflectedFire*.88*(band<2.5?1.:rimHeat);
  emission*=1.-ink;
  col+=emission;
  gl_FragColor=vec4(bloomPass>.5?emission*.59:col,fade);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function applyArmor(mesh,dice3d){
  const base=mesh.material;
  mesh.geometry=forge(mesh.geometry,mesh.shape);
  let mat=materials.get(base);
  if(!mat){
    const normals=hullFor(mesh.shape).normals;
    const packed=new Float32Array(60);
    normals.forEach((n,i)=>n.toArray(packed,3*i));
    mat=new ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,transparent:true,
      uniforms:{atlas:{value:base.map},heat:{value:new Float32Array(20)},modelRadius:{value:1},
        panelNormals:{value:packed},panels:{value:normals.length},
        bloomPass:{value:0},fade:{value:1}}});
    mat.name="Living Core / blackened plate";
    mat.userData.system=base.userData.system;mat.emissive=new Color(0xff5121);mat.mixer=new AnimationMixer(mat);
    mat.onBeforeRender=function(renderer,scene,camera,geom,die){
      let state=states.get(die);if(!state)states.set(die,state=new PlateHeat());
      if(die.sim || die.userData?.persistent)state.update(die,dice3d,dice3d.uniforms.time.value);
      this.uniforms.heat.value=state.heat;
      this.uniforms.modelRadius.value=geom.boundingSphere.radius;
      this.uniforms.bloomPass.value=dice3d.DiceFactory.realisticLighting?dice3d.uniforms.globalBloom.value:0;
      this.uniforms.fade.value=this.opacity;this.uniformsNeedUpdate=true;
    };
    base.addEventListener("dispose",()=>{mat.dispose();materials.delete(base);});materials.set(base,mat);
  }
  mesh.material=mat;
}
