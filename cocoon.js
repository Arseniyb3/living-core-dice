import {BufferGeometry,Float32BufferAttribute,Vector3} from "../dice-so-nice/libs/three.module.min.js";

const faces=new WeakMap(),V=()=>new Vector3();
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
function profile(f){
  if(faces.has(f))return faces.get(f);
  const walls=f.corners.map((p,i)=>{
    const inward=V().crossVectors(f.n,f.corners[(i+1)%f.corners.length].clone().sub(p)).normalize();
    if(inward.dot(f.center.clone().sub(p))<0)inward.negate();
    return {inward,at:inward.dot(p)};
  });
  const reach=Math.min(...walls.map(w=>w.inward.dot(f.center)-w.at));
  const value={walls,reach};faces.set(f,value);return value;
}
// Adjacent faces share a sagging rim. Within that rim the colony grows into
// a bowl, rising steeply along the web anchors and falling away at its centre.
export function broodSurface(p,f){
  const {walls,reach}=profile(f);
  const edge=Math.min(...walls.map(w=>w.inward.dot(p)-w.at));
  const corner=Math.sqrt(Math.min(...f.corners.map(a=>a.distanceToSquared(p))));
  const rim=smooth(corner/.38)*(.058+.016*Math.sin(p.x*5+p.y*9-p.z*3));
  const well=smooth(edge/(reach*.97));
  const relief=reach*(.38+.085*Math.sin(6*p.x+f.n.z*3)*Math.cos(7*p.z+2*p.y));
  return p.clone().multiplyScalar(1-rim-relief*well/f.d);
}
export function scaffold(frame){
  const pos=[],uv=[],idx=[],support=[],v=new Vector3();
  for(const f of frame.faces)for(let e=0;e<f.corners.length;e++){
    const a=f.corners[e],b=f.corners[(e+1)%f.corners.length],rows=[];
    for(let j=0;j<=5;j++){
      const row=[];
      for(let i=0;i<=j;i++){
        const p=f.center.clone().lerp(v.copy(a).lerp(b,j?i/j:0),j/5);
        const q=broodSurface(p,f),m=frame.mark(p,f);
        row.push(pos.length/3);pos.push(q.x,q.y,q.z);uv.push(m.x,m.y);support.push(f.n.x,f.n.y,f.n.z);
        if(j&&i)idx.push(rows[j-1][i-1],row[i-1],row[i]);
        if(i&&i<j)idx.push(rows[j-1][i-1],row[i],rows[j-1][i]);
      }
      rows.push(row);
    }
  }
  const g=new BufferGeometry();g.setAttribute("position",new Float32BufferAttribute(pos,3));
  g.setAttribute("uv",new Float32BufferAttribute(uv,2));g.setAttribute("support",new Float32BufferAttribute(support,3));
  g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();
  return g;
}
