// Loft live roots over polygon chords. A crossing alternates height in both
// families, leaving an open lattice with space for growth between the roots.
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

function family(face,dir,levels){
  const side=new Vector3().crossVectors(face.n,dir).normalize();
  const offsets=face.corners.map(p=>p.clone().sub(face.center).dot(side));
  const lo=Math.min(...offsets),hi=Math.max(...offsets);
  const lanes=levels.map(l=>l*(l<0?-lo:hi));
  function chord(height){
    const ends=[];
    for(let i=0;i<offsets.length;i++){
      const j=(i+1)%offsets.length;
      if((offsets[i]<=height)===(offsets[j]<=height))continue;
      ends.push(mix(face.corners[i],face.corners[j],(height-offsets[i])/(offsets[j]-offsets[i])));
    }
    ends.sort((a,b)=>a.dot(dir)-b.dot(dir));
    return ends;
  }
  function phase(p){
    const offset=p.clone().sub(face.center).dot(side);
    const i=offset<lanes[1]?0:1;
    return i+(offset-lanes[i])/(lanes[i+1]-lanes[i]);
  }
  return {side,lanes,chord,phase};
}

function rootPockets(face, R, paths, seed, marks){
  const candidates=[];
  for(let e=0;e<face.corners.length;e++){
    const a=face.corners[e],b=face.corners[(e+1)%face.corners.length];
    for(let i=1;i<=8;i++)for(let j=0;j<i;j++){
      const p=mix(face.center,mix(a,b,(j+.3+.35*random(seed+i+j))/i),i/9);
      if(shelter(p,marks,R)>.36)continue;
      let nearest=Infinity,root=null;
      for(const sample of paths){
        const gap=p.distanceTo(sample.center)-sample.width;
        if(gap<nearest){nearest=gap;root=sample;}
      }
      if(nearest>.035*R)candidates.push({p,root,clearance:nearest});
    }
  }
  candidates.sort((a,b)=>b.clearance-a.clearance);
  const chosen=[];
  for(const c of candidates){
    if(chosen.every(k=>k.p.distanceTo(c.p)>R*.74)){
      chosen.push(c);if(chosen.length===2)break;
    }
  }
  return chosen;
}

// Find the printed strokes in the actual DSN atlas. A d4 has three separate
// corner marks; a percentile die needs a single piece of timber under two digits.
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
    return {center,axis,side,u:(right-left)/2+.057*R,v:(top-bottom)/2+.057*R};
  });
}

function shelter(p,sites,R){
  let weight=0;
  for(const site of sites){
    const delta=p.clone().sub(site.center);
    const distance=Math.max(Math.abs(delta.dot(site.axis))-site.u,Math.abs(delta.dot(site.side))-site.v);
    weight=Math.max(weight,clamp(1-distance/(R*.23),0,1));
  }
  return weight;
}

export function weaveRoots(frame,mesh,atlas){
  const planted=[],edges=new Set();
  const image=atlas.image,pixels=image.getContext("2d").getImageData(0,0,image.width,image.height);
  for(const [i,f] of frame.faces.entries()){
    const {reach:R,axis,n}=faceSpace(f),seed=i*7.13+f.corners.length*.72;
    const turn=(seed+random(i))*.37;
    const first=axis.clone().applyAxisAngle(n,turn);
    const second=first.clone().applyAxisAngle(n,1.20+.26*random(seed));
    const marks=numberSites(frame,f,first,atlas,pixels,R);
    const families=[family(f,first,[-.57,-.015,.54]),family(f,second,[-.60,.090,.63])];
    const samples=[];
    for(let g=0;g<2;g++){
      const network=families[g],crossing=families[1-g];
      for(let j=0;j<3;j++){
        const [a,b]=network.chord(network.lanes[j]);
        if(!a||!b)continue;
        const k=seed+g*5.28+j*2.34,central=g===0&&j===1;
        const baseWidth=R*(central?.335:(j===1?.204:.159))*(.93+.17*random(k));
        const bend=t=>R*Math.sin(Math.PI*t)*(.13*Math.sin(t*5.7+k)+.095*Math.cos(2.7*t+k));
        const onFace=t=>mix(a,b,t).addScaledVector(network.side,bend(t));
        const path=t=>{
          const p=onFace(t),fade=Math.sin(Math.PI*t)**.72;
          const wave=Math.cos(Math.PI*crossing.phase(p))*(j%2?-1:1)*(g?-1:1);
          return p.addScaledVector(n,R*(-.047+fade*(.128*wave+.036*Math.sin(6*t+k))-.24*shelter(p,marks,R)));
        };
        const width=t=>baseWidth*(.62+.48*Math.sin(Math.PI*t)**.64+.13*Math.sin(7*t+k));
        loft(path,width,n,k,f,mesh,central?.48:.59);
        for(let h=0;h<=24;h++){const t=h/24;samples.push({center:onFace(t),width:width(t),tangent:b.clone().sub(a).normalize()});}
        if((g+j+i)%3===0){
          // The cambium divides around a hollow knot and fuses back downstream.
          const fork=t=>{
            const v=.22+.60*t,w=width(v),bow=Math.sin(Math.PI*t);
            return path(v).addScaledVector(network.side,(.38+1.04*bow)*w).addScaledVector(n,.14*w*bow);
          };
          const forkWidth=t=>baseWidth*(.12+.24*Math.sin(Math.PI*t));
          loft(fork,forkWidth,n,k+11,f,mesh,.68,17);
          for(let h=0;h<=12;h++){
            const t=h/12,p=fork(t);p.addScaledVector(n,f.d-n.dot(p));
            samples.push({center:p,width:forkWidth(t),tangent:b.clone().sub(a).normalize()});
          }
        }
      }
    }
    // Adjacent faces physically share a gnarled seam. Face roots sink into it.
    for(let j=0;j<f.corners.length;j++){
      const a=f.corners[j],b=f.corners[(j+1)%f.corners.length];
      const id=[positionKey(a),positionKey(b)].sort().join(":");if(edges.has(id))continue;
      edges.add(id);
      const mid=mix(a,b,.5),up=mid.clone().normalize(),length=a.distanceTo(b);
      const across=up.clone().cross(b.clone().sub(a)).normalize(),s=edges.size*.71;
      const seam=t=>mix(a,b,t).addScaledVector(up,length*(-.028+.017*Math.sin(5*t+s)))
        .addScaledVector(across,length*.024*Math.sin(t*Math.PI)*Math.sin(5*t+s));
      loft(seam,t=>length*(.048+.014*Math.sin(6*t+s)+.015*Math.cos(Math.PI*t)**4),up,s,null,mesh,.86,18);
    }
    const pockets=rootPockets(f,R,samples,seed,marks);
    planted.push({f,R,pockets,marks,seed});
  }
  return planted;
}
