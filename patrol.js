import {CatmullRomCurve3,Vector3} from "../dice-so-nice/libs/three.module.min.js";
import {broodSurface} from "./cocoon.js";

const V=()=>new Vector3();
export function footPosition(row,side){
  const feet=[[.53,.88],[.81,.44],[.84,-.19],[.62,-.81]];
  return new Vector3(side*feet[row][0],.018,feet[row][1]);
}

// A closed walk on the dual graph crosses shared edges on every die, including
// the narrow kite faces of d10/d100. Each die takes its own seeded route.
function route(faces,seed){
  let state=seed>>>0;
  const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  const corners=faces.map(f=>f.corners.map(p=>p.clone().normalize()));
  const neighbours=corners.map((a,i)=>faces.map((_,j)=>j).filter(j=>j!==i &&
    a.filter(v=>corners[j].some(w=>v.dot(w)>.99999)).length===2));
  const start=Math.floor(random()*faces.length),walk=[start];
  for(let i=0;i<2*faces.length+5;i++){
    const choices=neighbours[walk.at(-1)].filter(j=>j!==walk.at(-2));
    walk.push(choices[Math.floor(random()*choices.length)]);
  }
  // A shortest return closes the path without a jump at the end of the cycle.
  const previous=new Map([[start,null]]),queue=[start];
  for(let j=0;j<queue.length;j++)for(const k of neighbours[queue[j]]){
    if(!previous.has(k)){previous.set(k,queue[j]);queue.push(k);}
  }
  while(walk.at(-1)!==start)walk.push(previous.get(walk.at(-1)));
  walk.pop();
  const points=walk.flatMap((i,k)=>{
    const f=faces[i],next=walk[(k+1)%walk.length],corner=f.corners[Math.floor(random()*f.corners.length)];
    const edge=f.corners.filter(p=>corners[next].some(q=>q.dot(p.clone().normalize())>.99999));
    return [f.center.clone().lerp(corner,.18+.26*random()),edge[0].clone().lerp(edge[1],.31+.38*random())];
  });
  return new CatmullRomCurve3(points,true,"centripetal");
}

export function surfacePatrol(frame,seed){
  const curve=route(frame.faces,seed);
  const path=curve.getPoints(curve.points.length*12).map(p=>frame.project(p).p);
  const lengths=[0];
  for(let i=1;i<path.length;i++)lengths.push(lengths[i-1]+path[i].distanceTo(path[i-1]));
  const length=lengths.at(-1);
  const span=frame.faces[0].corners[0].distanceTo(frame.faces[0].corners[1]);
  const size=Math.min(.61,Math.max(.35,.45*span));
  const speed=.25+.085*((seed*71%113)/113),start=(seed*.61803398875%1)*length;
  const base=V(),up=V(),forward=V(),right=V(),point=V();
  const toes=Array.from({length:8},(_,i)=>footPosition(i%4,i<4?-1:1));
  const contacts=toes.map(V),pose={base,up,forward,right,contacts,size,phase:0,face:null};
  let last=-Infinity;
  function sample(distance){
    const d=(distance%length+length)%length;
    let lo=0,hi=lengths.length-1;
    while(hi-lo>1){const mid=(lo+hi)>>1;if(lengths[mid]>d)hi=mid;else lo=mid;}
    return frame.project(point.copy(path[lo]).lerp(path[hi],(d-lengths[lo])/Math.max(1e-8,lengths[hi]-lengths[lo])));
  }
  return time=>{
    if(time===last)return pose;
    last=time;
    const travel=speed*(time+.31*Math.sin(time*1.37+seed)+.14*Math.sin(time*2.13));
    const distance=start+travel,hit=sample(distance);
    const ahead=sample(distance+.15*size),behind=sample(distance-.15*size);
    const lead=broodSurface(ahead.p,ahead.face),trail=broodSurface(behind.p,behind.face);
    forward.subVectors(lead,trail).normalize();
    // A body spans two supporting faces while the individual feet find their
    // own planes. Blend those supports continuously across sharp d4 edges.
    up.set(0,0,0);
    for(const f of frame.faces)up.addScaledVector(f.n,Math.exp((f.n.dot(hit.p)-f.d)/(.23*size)));
    up.normalize();
    right.crossVectors(up,forward).normalize();forward.crossVectors(right,up).normalize();
    base.copy(broodSurface(hit.p,hit.face)).addScaledVector(up,.042);
    pose.face=hit.face;pose.phase=travel/size*21.;
    for(const [i,toe] of toes.entries()){
      const gait=pose.phase+Math.PI*((i%4+(i>=4?1:0))%2);
      point.copy(base).addScaledVector(right,size*toe.x)
        .addScaledVector(forward,size*(toe.z+.102*Math.cos(gait)));
      const ground=frame.project(point);
      const step=broodSurface(ground.p,ground.face).addScaledVector(ground.face.n,.029).sub(point).divideScalar(size);
      contacts[i].set(step.dot(right),step.dot(up),step.dot(forward));
    }
    return pose;
  };
}
