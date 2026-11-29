import { Quaternion, Vector3 } from "../dice-so-nice/libs/three.module.min.js";
import { hullDefinitions } from "./hulls.js";

const hulls=new Map(), bodies=new WeakMap();
const unit=(a,b)=>new Vector3().subVectors(a,b).normalize();
function coin() {
  const vertices=[],faces=[],bottom=[],top=[];
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4, j=(i+1)%8;
    vertices.push([-Math.sin(a),-.05,Math.cos(a)],[-Math.sin(a),.05,Math.cos(a)]);
    faces.push([2*i,2*i+1,2*j+1,2*j]); bottom.push(2*i); top.unshift(2*i+1);
  }
  faces.push(bottom,top);
  return {vertices,faces};
}
export function hullFor(shape) {
  if(hulls.has(shape))return hulls.get(shape);
  const raw=shape==="d2"?coin():hullDefinitions[shape];
  if(!raw)return null;
  const vertices=raw.vertices.map(p=>{
    const v=new Vector3(...p);return shape==="d2"?v:v.normalize();
  });
  const edges=[],normals=raw.faces.map(face=>{
    const [a,b,c]=face.map(i=>vertices[i]);
    const n=unit(b,a).cross(unit(c,a)).normalize();
    if(n.dot(a)<0)n.negate();
    for(let j=0;j<face.length;j++){
      const e=unit(vertices[face[j]],vertices[face[(j+1)%face.length]]);
      if(!edges.some(u=>Math.abs(e.dot(u))>.99999))edges.push(e);
    }
    return n;
  });
  const incident=vertices.map(()=>0);
  raw.faces.forEach((face,i)=>face.forEach(v=>incident[v]|=1<<i));
  const hull={vertices,normals,edges,incident};
  hulls.set(shape,hull);
  return hull;
}

function bodyFor(die,factory) {
  const hull=hullFor(die.shape);
  if(!hull || !die.parent)return null;
  let b=bodies.get(die);
  if(!b){
    b={die,hull,position:new Vector3(),rotation:new Quaternion(),
      vertices:hull.vertices.map(()=>new Vector3()),normals:hull.normals.map(()=>new Vector3()),
      edges:hull.edges.map(()=>new Vector3())};
    bodies.set(die,b);
  }
  const type=die.notation?.type ?? die.shape;
  b.radius=factory.baseScale*(factory.get(type)?.scale ?? 1);
  return b;
}
function pose(b,step) {
  const die=b.die, sim=die.sim;
  if(step!==null && sim && step>=0){
    if(step<(die.startAtIteration??0))return false;
    const k=sim.dead>1?Math.min(step,sim.dead-1):step;
    const q=sim.stepQuaternions,p=sim.stepPositions;
    if(q && p && k*4+3<q.length && Math.abs(q[k*4])+Math.abs(q[k*4+1])+Math.abs(q[k*4+2])+Math.abs(q[k*4+3])>.3){
      b.position.fromArray(p,k*3); b.rotation.fromArray(q,k*4).normalize(); return true;
    }
  }
  b.position.copy(die.parent.position); b.rotation.copy(die.parent.quaternion).normalize();
  return true;
}
function transform(b) {
  b.hull.vertices.forEach((v,i)=>b.vertices[i].copy(v).applyQuaternion(b.rotation).multiplyScalar(b.radius).add(b.position));
  b.hull.normals.forEach((v,i)=>b.normals[i].copy(v).applyQuaternion(b.rotation));
  b.hull.edges.forEach((v,i)=>b.edges[i].copy(v).applyQuaternion(b.rotation));
}

const axis=new Vector3(), contact=new Vector3(), local=new Vector3(), inv=new Quaternion();
const down=new Vector3(0,-1,0), east=new Vector3(1,0,0), west=new Vector3(-1,0,0);
const north=new Vector3(0,0,1),south=new Vector3(0,0,-1);

// The DSN sound events omit body IDs and contact normals. Reconstruct contacts
// from the worker's own hulls and replay poses. Edge-cross axes also reject
// near misses where projected face normals alone would overlap.
function pairDirection(a,b,tolerance) {
  let best=-Infinity;
  function separates(n) {
    let a0=Infinity,a1=-Infinity,b0=Infinity,b1=-Infinity;
    for(const p of a.vertices){const x=p.dot(n);a0=Math.min(a0,x);a1=Math.max(a1,x);}
    for(const p of b.vertices){const x=p.dot(n);b0=Math.min(b0,x);b1=Math.max(b1,x);}
    const ab=b0-a1,ba=a0-b1,gap=Math.max(ab,ba);
    if(gap>tolerance)return true;
    if(gap>best){best=gap;contact.copy(n).multiplyScalar(ab>=ba?1:-1);}
    return false;
  }
  if(a.normals.some(separates)||b.normals.some(separates))return null;
  for(const x of a.edges)for(const y of b.edges){
    axis.crossVectors(x,y);
    if(axis.lengthSq()>1e-8 && separates(axis.normalize()))return null;
  }
  return contact;
}

export class PlateHeat {
  constructor(onLanding=null){this.onLanding=onLanding;this.airborne=false;}
  heat=new Float32Array(20);
  lastHit=new Float64Array(20).fill(-Infinity);
  contacts=new Map();
  time=-Infinity;
  lastStep=-1;
  track=null;

  mark(key,dir,b,time){
    const before=this.contacts.get(key)??0;
    // DSN rotates the visual mesh inside its physics body to show the roll result.
    inv.copy(b.rotation).multiply(b.die.quaternion).invert();
    local.copy(dir).applyQuaternion(inv);
    // Intersect the face sets incident to the support vertices. A flat landing
    // heats one plate, a ridge heats two, a corner heats the plates meeting there.
    const {vertices,incident,normals}=b.hull;
    let support=-Infinity;
    for(const v of vertices)support=Math.max(support,v.dot(local));
    let enter=(1<<normals.length)-1,hold=enter;
    for(let i=0;i<vertices.length;i++){
      const gap=support-vertices[i].dot(local);
      if(gap<.025)enter&=incident[i];
      if(gap<.012)hold&=incident[i];
    }
    const mask=enter|(before&hold);
    for(let i=0;i<normals.length;i++)if((mask&~before)&(1<<i))this.lastHit[i]=time;
    this.contacts.set(key,mask);
  }

  scan(b,peers,display,step,time) {
    if(!pose(b,step))return;
    transform(b);
    const checkPlane=(key,dir,offset)=>{
      let near=-Infinity;
      for(const p of b.vertices)near=Math.max(near,p.dot(dir));
      if(key==="floor" && this.onLanding){
        const gap=offset-near;
        if(gap>b.radius*.10)this.airborne=true;
        if(this.airborne && gap<=b.radius*.032){
          const hit=new Vector3();let count=0;
          for(const v of b.vertices)if(near-v.dot(dir)<b.radius*.045){hit.add(v);count++;}
          hit.multiplyScalar(1/count);hit.y=0;
          this.onLanding(hit,b.radius,time);this.airborne=false;
        }
      }
      if(offset-near<=b.radius*(this.contacts.has(key)?0.075:0.032))this.mark(key,dir,b,time);
      else this.contacts.delete(key);
    };
    checkPlane("floor",down,0);
    if(this.onLanding)return;
    if(display?.containerWidth && display?.containerHeight){
      const m=display.containerMargin??{};
      checkPlane("right",east,.97*(display.containerWidth-2*(m.right??0)));
      checkPlane("left",west,.97*(display.containerWidth-2*(m.left??0)));
      checkPlane("far",north,.97*(display.containerHeight-2*(m.top??0)));
      checkPlane("near",south,.97*(display.containerHeight-2*(m.bottom??0)));
    }
    for(const other of peers){
      if(!pose(other,step))continue;
      const tolerance=Math.min(b.radius,other.radius)*(this.contacts.has(other.die.id)?0.08:0.035);
      if(b.position.distanceTo(other.position)>b.radius+other.radius+tolerance){
        this.contacts.delete(other.die.id);continue;
      }
      transform(other);
      const n=pairDirection(b,other,tolerance);
      if(n)this.mark(other.die.id,n,b,time);else this.contacts.delete(other.die.id);
    }
  }

  update(die,dice3d,time) {
    if(time===this.time)return;
    const box=dice3d.box,engine=box?.throwEngine,f=dice3d.DiceFactory;
    const b=bodyFor(die,f);
    if(!b)return;
    if(time<this.time){this.lastHit.fill(-Infinity);this.contacts.clear();this.lastStep=-1;this.airborne=false;}
    const peers=[];
    for(const list of this.onLanding?[]:[engine?.diceList,engine?.deadDiceList,box?.persistentDiceList]){
      for(const other of list??[]){
        if(other===die || !other.parent || other.userData?.constrained)continue;
        const body=bodyFor(other,f);
        if(body && !peers.includes(body))peers.push(body);
      }
    }
    const sim=die.sim?.stepPositions, end=engine?.iteration;
    if(engine?.rolling && sim && Number.isInteger(end)){
      const fresh=this.track!==sim || end<this.lastStep;
      const first=Math.max(die.startAtIteration??0,fresh?0:this.lastStep+1);
      if(fresh)this.contacts.clear();
      const elapsed=Math.min(Math.max(0,time-this.time),(end-first+1)/60);
      for(let k=first;k<=end;k++){
        const when=time-elapsed*(end-k)/Math.max(1,end-first+1);
        this.scan(b,peers,box.display,k,when);
      }
      this.lastStep=end; this.track=sim;
    }else{
      this.scan(b,peers,box?.display,null,time);
      this.track=null;this.lastStep=-1;
    }
    for(let i=0;i<b.hull.normals.length;i++)this.heat[i]=Math.exp(-(time-this.lastHit[i])/1.6);
    this.time=time;
  }
}
