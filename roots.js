import {Vector3} from "../dice-so-nice/libs/three.module.min.js";

const tau=Math.PI*2;
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const mix=(a,b,t)=>a.clone().lerp(b,t);
const random=k=>{const x=Math.sin(k*67.79+.713)*37912.41;return x-Math.floor(x);};
const positionKey=p=>p.toArray().map(x=>Math.round(x*1000)).join(",");

function loft(path,width,normal,seed,face,{vertex,index},thickness=.58,steps=21){
  const sides=12;
  let previous=null,previousCenter=null,distance=0;
  for(let i=0;i<=steps;i++){
    const t=i/steps,center=path(t);
    const tangent=path(Math.min(1,t+.002)).sub(path(Math.max(0,t-.002))).normalize();
    const across=new Vector3().crossVectors(normal,tangent).normalize();
    const up=new Vector3().crossVectors(tangent,across).normalize();
    if(previousCenter)distance+=center.distanceTo(previousCenter);
    const w=width(t),ring=[],twist=.48*Math.sin(4.4*t+seed)+.52*t;
    for(let k=0;k<=sides;k++){
      const turn=k/sides,angle=tau*turn;
      const furrow=1+.076*Math.sin(5*angle+twist)+.042*Math.cos(8*angle-1.7*twist);
      const knot=Math.exp(-((t-.38-.13*Math.sin(seed))**2)/.014)*Math.max(0,Math.cos(angle-seed));
      const p=center.clone().addScaledVector(across,w*(furrow+.23*knot)*Math.cos(angle))
        .addScaledVector(up,w*thickness*(furrow+.30*knot)*Math.sin(angle));
      const age=.82+.17*random(seed)+.12*Math.sin(angle)*(.5+.5*Math.sin(t*4+seed));
      const shade=face?clamp(.82+(face.n.dot(p)-face.d)/Math.max(.05,w)*.31,.32,1.):.83+.17*Math.sin(angle);
      const tint=[age*shade,age*(.82+.13*random(seed+1))*shade,age*.70*shade];
      ring.push(vertex(p,tint,{u:turn+.085*twist+random(seed)*2,
        v:distance*.95+.025*Math.cos(angle+3*t)+random(seed+6)*3,face}));
      if(previous && k)index.push(previous[k-1],previous[k],ring[k-1],previous[k],ring[k],ring[k-1]);
    }
    previous=ring;previousCenter=center;
  }
}

function faceSpace(face){
  const {corners,center,n}=face;
  let reach=Infinity,longest=0,axis;
  for(let i=0;i<corners.length;i++){
    const a=corners[i],b=corners[(i+1)%corners.length],d=b.clone().sub(a);
    const length=d.length();
    reach=Math.min(reach,d.clone().cross(center.clone().sub(a)).length()/length);
    if(length>longest){longest=length;axis=d.divideScalar(length);}
  }
  return {reach,axis,n};
}

// Find the printed strokes in the actual DSN atlas. A d4 has three separate
// corner marks; a percentile die needs both digits within one flower.
function numberSites(frame,face,axis,texture,pixels,R){
  const side=face.n.clone().cross(axis),corners=face.corners;
  const groups=Array.from({length:frame.faces.length===4?3:1},()=>[]);
  for(let edge=0;edge<corners.length;edge++){
    const a=corners[edge],b=corners[(edge+1)%corners.length];
    for(let i=1;i<=31;i++)for(let j=0;j<i;j++){
      const p=mix(face.center,mix(a,b,(j+.5)/i),(i-.5)/31);
      const uv=frame.mark(p,face);
      const x=clamp(Math.floor(uv.x*pixels.width),0,pixels.width-1);
      const y=clamp(Math.floor((texture.flipY?1-uv.y:uv.y)*pixels.height),0,pixels.height-1);
      if(pixels.data[4*(x+y*pixels.width)+2]<75)continue;
      let group=0;
      if(groups.length===3)for(let k=1;k<3;k++){
        if(p.distanceToSquared(corners[k])<p.distanceToSquared(corners[group]))group=k;
      }
      const offset=p.sub(face.center);groups[group].push([offset.dot(axis),offset.dot(side)]);
    }
  }
  return groups.filter(g=>g.length).map(points=>{
    const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
    const left=Math.min(...xs),right=Math.max(...xs),bottom=Math.min(...ys),top=Math.max(...ys);
    const center=face.center.clone().addScaledVector(axis,(left+right)/2).addScaledVector(side,(bottom+top)/2);
    const inkRadius=Math.max(...points.map(([a,b])=>Math.hypot(a-(left+right)/2,b-(bottom+top)/2)))+.018*R;
    const corner=face.corners.reduce((a,b)=>center.distanceToSquared(a)<center.distanceToSquared(b)?a:b);
    const seat=groups.length===3?mix(face.center,corner,.51):face.center.clone();
    return {center:seat,inkCenter:center,inkRadius,axis,side,small:groups.length===3};
  });
}

export function weaveRoots(frame,mesh,atlas){
  const planted=[],edges=new Set();
  const image=atlas.image,pixels=image.getContext("2d").getImageData(0,0,image.width,image.height);
  for(const [i,f] of frame.faces.entries()){
    const {reach:R,axis,n}=faceSpace(f),seed=i*7.13+f.corners.length*.72;
    const marks=numberSites(frame,f,axis,atlas,pixels,R),pockets=[];
    const corners=f.corners;
    for(let j=0;j<corners.length;j++){
      const a=corners[j],b=corners[(j+1)%corners.length],prev=corners[(j+corners.length-1)%corners.length];
      const tangent=b.clone().sub(a).normalize(),length=a.distanceTo(b);
      const key=[positionKey(a),positionKey(b)].sort().join(":");
      if(!edges.has(key)){
        edges.add(key);
        const mid=mix(a,b,.5),up=mid.clone().normalize(),across=up.clone().cross(tangent).normalize();
        const phase=mid.dot(new Vector3(4.1,3.5,-2.6)),width=Math.min(.048*length,.127*R);
        const seam=t=>{
          const swell=Math.sin(Math.PI*t);
          return mix(a,b,t).addScaledVector(up,width*(-.36+.17*Math.cos(t*tau+phase)))
            .addScaledVector(across,width*swell*.64*Math.sin(t*tau+phase));
        };
        loft(seam,t=>width*(.84+.15*Math.cos(2*tau*t+phase)+.32*Math.cos(Math.PI*t)**4),up,seed+j,null,mesh,.92,20);
        // A secondary strand winds out of, and back into, the main bough.
        const vine=t=>{
          const angle=phase+tau*(t*1.23+.19*t*t),w=width*(.68+.15*Math.sin(Math.PI*t));
          return seam(t).addScaledVector(up,w*Math.sin(angle)).addScaledVector(across,w*Math.cos(angle));
        };
        loft(vine,t=>width*(.22+.12*Math.sin(Math.PI*t)),up,seed+j+6.2,null,mesh,.90,19);
      }
      // Each branch forks at a vertex to form an arched window into the face.
      const k=seed+j*2.37,left=mix(a,prev,.32+.10*random(k)),right=mix(a,b,.31+.10*random(k+7));
      const shoulder=mix(a,f.center,.42+.06*random(k+3));
      const arch=t=>mix(mix(left,shoulder,t),mix(shoulder,right,t),t)
        .addScaledVector(n,R*(-.074+.058*Math.sin(Math.PI*t)));
      loft(arch,t=>R*(.032+.042*Math.cos(Math.PI*t)**2+.011*Math.sin(t*tau+k)),n,k,f,mesh,.83,15);
      const root=arch(.48),p=mix(a,root,.70);
      pockets.push({p,root:{center:root,tangent},clearance:.103*R});
    }
    planted.push({f,R,pockets,marks,seed});
  }
  return planted;
}
