import {Vector3} from "../dice-so-nice/libs/three.module.min.js";

const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const mix=(a,b,t)=>a.clone().lerp(b,t);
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

export function plantSites(frame,atlas){
  const image=atlas.image,pixels=image.getContext("2d").getImageData(0,0,image.width,image.height);
  return frame.faces.map((f,i)=>{
    const {reach:R,axis}=faceSpace(f),seed=i*7.13+f.corners.length*.72;
    const marks=numberSites(frame,f,axis,atlas,pixels,R);
    const pockets=f.corners.map((v,j)=>{
      const p=mix(v,f.center,.27),tangent=f.corners[(j+1)%f.corners.length].clone().sub(v).normalize();
      return {p,tangent};
    });
    return {f,R,pockets,marks,seed};
  });
}
