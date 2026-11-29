// Relief is built against each native polyhedron. Branches follow shared edges,
// with woodland flowers at the forks and cut fern fronds around the clear faces.
import {RepeatWrapping,SRGBColorSpace,TextureLoader,Vector3} from "../dice-so-nice/libs/three.module.min.js";

const tau=2*Math.PI, V=()=>new Vector3(), between=(a,b,t)=>a.clone().lerp(b,t);
const sample=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
const noise=i=>{const x=Math.sin(72.19*i+3.6)*21936.127;return x-Math.floor(x);};
const twig=[.145,.066,.027], birch=[.38,.209,.083], olive=[.082,.20,.043];
let maps;
export function oakMaps(){
  if(!maps){
    const loader=new TextureLoader();
    maps=Promise.all(["Diffuse","nor_gl"].map(async name=>{
      const texture=await loader.loadAsync(new URL("./assets/oak/"+name+".jpg",import.meta.url).href);
      texture.wrapS=texture.wrapT=RepeatWrapping;
      texture.anisotropy=4;
      if(name==="Diffuse")texture.colorSpace=SRGBColorSpace;
      return texture;
    })).catch(error=>{maps=null;throw error;});
  }
  return maps;
}

export function growWoodland(frame,{vertex,tube,stone,index}) {
  function surface(rows,cols,point,color) {
    let previous=[];
    for(let y=0;y<=rows;y++){
      const line=[];
      for(let x=0;x<=cols;x++){
        const u=y/rows,v=x/cols;
        const id=vertex(point(u,v),color(u,v));line.push(id);
        if(x&&y)index.push(previous[x-1],previous[x],id,previous[x-1],id,line[x-1]);
      }
      previous=line;
    }
  }
  function axes(n,preferred){
    const u=preferred.clone().addScaledVector(n,-preferred.dot(n)).normalize();
    return [u,V().crossVectors(n,u).normalize()];
  }
  function blade(base,tip,side,n,width,col){
    const widthAt=t=>width*Math.pow(Math.max(0,Math.sin(Math.PI*t)),.81)*(1.-.24*t);
    const point=(t,v)=>{
      const s=v*2-1,w=widthAt(t);
      return between(base,tip,t).addScaledVector(side,s*w).addScaledVector(n,w*(.42*(1.-Math.abs(s))+.17*s*s));
    };
    surface(5,2,point,(t,v)=>col.map((k,i)=>k*(.68+.22*t+.20*(v<.6))+(i===1?.016:0)*t));
  }
  function fern(start,tip,n,width,seed){
    const [side]=axes(n,V().subVectors(tip,start).cross(n));
    const stem=t=>between(start,tip,t).addScaledVector(side,width*.25*Math.sin(Math.PI*t+seed)*Math.sin(Math.PI*t))
      .addScaledVector(n,width*.32*Math.sin(Math.PI*t));
    tube(sample(15,stem),t=>width*(.049-.033*t),olive);
    for(let j=0;j<8;j++){
      const t=.10+j*.104;
      const span=width*Math.pow(Math.sin(Math.PI*(.08+.88*t)),.8)*(1.-.36*t);
      for(const s of [-1,1]){
        const leafBase=stem(t+.019*(s+1));
        const apex=stem(Math.min(.997,t+.13)).addScaledVector(side,s*span).addScaledVector(n,.07*span);
        const across=V().subVectors(apex,leafBase).cross(n).normalize();
        blade(leafBase,apex,across,n,span*.21,[.043+.04*t,.16+.13*t,.041+.028*t]);
      }
    }
  }
  function anemone(center,n,preferred,r,seed){
    const [x,y]=axes(n,preferred),phase=noise(seed)*tau;
    const blush=noise(seed+9)>.44;
    for(let petal=0;petal<7;petal++){
      const a=phase+petal*tau/7+.09*noise(petal+seed);
      const along=x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y,Math.sin(a));
      const side=V().crossVectors(n,along);
      const len=r*(.82+.20*noise(seed+petal*3));
      surface(9,6,(t,v)=>{
        const s=2*v-1;
        const w=Math.pow(Math.max(0,Math.sin(Math.PI*(.03+.92*t))),.69)*(.28+.27*t);
        return center.clone().addScaledVector(along,len*(.08+.92*t-.12*s*s*t*t))
          .addScaledVector(side,len*(s*w+.05*t*t*Math.sin(a)))
          .addScaledVector(n,len*(.04+.32*Math.sin(Math.PI*t)-.13*t*t+.18*s*s*w+.055*Math.cos(s*8.)*t*t));
      },(t,v)=>{
        const vein=Math.pow(.5+.5*Math.cos(24.*v+1.9*t),7),base=Math.pow(1-t,2);
        return blush?[.59+.33*t-.12*vein,.075+.39*t-.055*vein,.16+.40*t-.06*vein]:
          [.86-.27*base-.055*vein,.74-.42*base-.075*vein,.52-.27*base+.13*t-.055*vein];
      });
    }
    stone(center.clone().addScaledVector(n,.13*r),.19*r,[.21,.094,.026]);
    for(let j=0;j<18;j++){
      const a=j*2.39996,dist=r*(.11+.14*Math.sqrt(j/18));
      const start=center.clone().addScaledVector(x,dist*Math.cos(a)).addScaledVector(y,dist*Math.sin(a));
      const end=start.clone().addScaledVector(n,r*(.19+.10*noise(j+seed))).addScaledVector(x,.018*r*Math.cos(a));
      tube([start,end],.018*r,[.72,.39,.055],3);
      stone(end,.045*r,[.94,.57,.082]);
    }
  }
  function bluebells(start,n,along,r,seed){
    const [u,v]=axes(n,along);
    const arch=t=>start.clone().addScaledVector(u,r*(.2*t+1.72*t*t))
      .addScaledVector(v,r*.18*Math.sin(3*t+seed)*t).addScaledVector(n,r*(1.87*t-1.3*t*t));
    tube(sample(13,arch),t=>r*(.060-.031*t),olive);
    for(let j=0;j<4;j++){
      const t=.34+j*.19,s=j%2?1:-1,w=r*(.36+.075*j);
      const attach=arch(t),axis=n.clone().multiplyScalar(-.52).addScaledVector(v,s*.63).addScaledVector(u,.44).normalize();
      const top=attach.clone().addScaledVector(v,s*.26*r).addScaledVector(n,.05*r);
      tube([attach,top],.030*r,olive,4);
      const [a,b]=axes(axis,u);
      surface(8,24,(length,turn)=>{
        const angle=turn*tau,lip=.5+.5*Math.cos(5*angle);
        const width=w*(.12+.63*Math.sin(2.0*length)+.31*length**4+.18*lip*length**5);
        return top.clone().addScaledVector(axis,w*(1.55*length+.24*lip*length**5))
          .addScaledVector(a,width*Math.cos(angle)).addScaledVector(b,width*Math.sin(angle));
      },(length,turn)=>{
        const stripe=.5+.5*Math.cos(5*tau*turn);
        return [.16+.28*length+.10*stripe,.065+.13*length+.018*stripe,.28+.35*length+.09*stripe];
      });
      const throat=top.clone().addScaledVector(axis,1.26*w);
      tube([top,throat],.039*r,[.81,.50,.09],4);stone(throat,.085*r,[.92,.61,.15]);
    }
  }
  function toadstool(root,n,forward,r,seed){
    const [u,v]=axes(n,forward);
    const joint=root.clone().addScaledVector(n,1.2*r).addScaledVector(u,.18*r);
    const stem=t=>between(root,joint,t).addScaledVector(u,.14*r*Math.sin(Math.PI*t));
    tube(sample(8,stem),t=>r*(.13+.065*(1.-t)**3),[.64,.52,.32],8);
    const cap=(t,turn)=>{
      const a=tau*turn,w=r*t*(1.+.035*Math.cos(5*a+seed));
      return joint.clone().addScaledVector(u,w*Math.cos(a)).addScaledVector(v,w*Math.sin(a))
        .addScaledVector(n,r*(.51-.58*t*t+.055*t*t*Math.cos(3*a+seed)));
    };
    surface(8,22,cap,(t,turn)=>[.48+.18*(1.-t),.045+.053*t+.012*Math.sin(turn*tau*3),.020+.025*t]);
    surface(3,28,(t,turn)=>between(joint,cap(1,turn),t).addScaledVector(n,-.085*r*Math.sin(Math.PI*t)),
      (_,turn)=>Math.round(28*turn)%2?[.56,.44,.27]:[.29,.19,.10]);
    for(let i=0;i<13;i++){
      const t=.12+.75*Math.sqrt((i+.3)/13),a=noise(seed)*.2+i*.381966;
      stone(cap(t,a).addScaledVector(n,.008*r),(.033+.022*noise(i+seed))*r,[.80,.67,.40]);
    }
  }
  const corners=new Map(),edges=new Set();
  const key=p=>p.toArray().map(k=>Math.round(k*1000)).join('/');
  for(const [i,f] of frame.faces.entries()){
    for(let j=0;j<f.corners.length;j++){
      const a=f.corners[j],b=f.corners[(j+1)%f.corners.length];
      const ka=key(a),kb=key(b),id=[ka,kb].sort().join(':');
      corners.set(ka,a);
      if(edges.has(id))continue;
      edges.add(id);
      const span=a.distanceTo(b),dir=V().subVectors(b,a).normalize();
      const normal=between(a,b,.5).normalize(),side=V().crossVectors(normal,dir).normalize();
      const seed=edges.size*2.79;
      const branch=(t,k)=>{
        const angle=seed+9*t+k*2.094;
        const base=between(a,b,t),width=span*(.015+.011*Math.sin(Math.PI*t));
        return base.addScaledVector(normal,.009+width*.71*Math.sin(angle))
          .addScaledVector(side,width*Math.cos(angle)+.014*span*Math.sin(t*Math.PI)*Math.sin(5*t+seed));
      };
      for(let k=0;k<3;k++)tube(sample(18,t=>branch(t,k)),t=>span*(k===0?.022:.014)*(1.+.18*Math.sin(t*11.+seed)),k===1?birch:twig,6);
      if(edges.size%3===1){
        // The edge opens into a hollow root. Two unequal shoulders curl across
        // the adjoining plate and meet again around a single glowing seed.
        const inward=V().subVectors(f.center,between(a,b,.5)).normalize();
        const pocket=t=>Math.pow(Math.max(0,Math.sin(t*Math.PI)),1.35);
        for(const k of [-1,1]){
          const rib=t=>between(a,b,.08+.70*t).addScaledVector(inward,span*(.08+k*.072)*pocket(t))
            .addScaledVector(f.n,span*(.012+(.045+.022*k)*pocket(t)));
          tube(sample(19,rib),t=>span*(.012+.022*pocket(t)+.012*(1.-t)),k>0?twig:birch,7);
          const fork=rib(.44),tip=between(f.center,between(a,b,.81),.58);
          if(k>0)tube(sample(10,t=>between(fork,tip,t).addScaledVector(f.n,span*.018*Math.sin(t*Math.PI))),t=>span*(.017-.014*t),twig,5);
        }
        if(edges.size%2){
          const lantern=between(a,b,.43).addScaledVector(inward,span*.082).addScaledVector(f.n,span*.039);
          stone(lantern,Math.min(.041,span*.039),[2.1,.60,.082]);
        }
      }
      const attach=between(f.center,between(a,b,.24),.90);
      const end=between(f.center,between(a,b,.80),.78);
      fern(attach,end,f.n,span*(.105+.033*noise(seed)),seed);
    }
  }
  // An asymmetrical crown: flowers have different profiles as the solid turns.
  // Pick well-separated flower sites; bare faces and exposed wood frame the marks.
  const sites=[...corners.values()];
  const order=[sites[0]];
  while(order.length<sites.length){
    const other=sites.filter(s=>!order.includes(s));
    const spread=s=>Math.min(...order.map(p=>s.distanceToSquared(p)));
    order.push(other.reduce((a,b)=>spread(a)>spread(b)?a:b));
  }
  const count=Math.min(order.length,Math.max(4,Math.round(Math.sqrt(order.length)*2)));
  for(let i=0;i<count;i++){
    const corner=order[i],n=corner.clone().normalize();
    const face=frame.project(corner.clone().add(new Vector3(.004,-.003,.002))).face;
    const along=V().subVectors(face.center,corner);
    const r=Math.min(.235,face.center.distanceTo(corner)*.37);
    const root=corner.clone().addScaledVector(n,.016);
    if(i%3===2)bluebells(root,n,along,r*.90,i);
    else{
      const tilted=n.clone().addScaledVector(along,.29).normalize();
      anemone(root.clone().addScaledVector(n,.025),tilted,along,r*(1.+.12*Math.sin(i)),i+2);
      const [u,v]=axes(n,along);
      for(let j=0;j<3;j++){
        const a=i+2.25*j,tip=root.clone().addScaledVector(u,1.28*r*Math.cos(a)).addScaledVector(v,1.28*r*Math.sin(a)).addScaledVector(n,.065*r);
        blade(root,tip,V().subVectors(tip,root).cross(n).normalize(),n,.20*r,[.067,.24,.072]);
      }
    }
    if(i%4===1){
      const shelf=between(corner,face.center,.27).addScaledVector(face.n,.007);
      const [u,v]=axes(face.n,along);
      toadstool(shelf,face.n,u,r*.42,i);
      toadstool(shelf.clone().addScaledVector(v,.61*r),face.n,v,r*.27,i+8);
    }
  }
}
