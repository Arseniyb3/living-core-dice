import {RepeatWrapping,SRGBColorSpace,TextureLoader,Vector3} from "../dice-so-nice/libs/three.module.min.js";

import {weaveRoots} from "./roots.js";

const tau=2*Math.PI, V=()=>new Vector3(), between=(a,b,t)=>a.clone().lerp(b,t);
const sample=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
const noise=i=>{const x=Math.sin(72.19*i+3.6)*21936.127;return x-Math.floor(x);};
const olive=[.082,.20,.043];
let maps;
export function oakMaps(){
  if(!maps){
    const loader=new TextureLoader();
    maps=Promise.all(["Diffuse","nor_gl","relief"].map(async name=>{
      const texture=await loader.loadAsync(new URL("./assets/oak/"+name+".jpg",import.meta.url).href);
      texture.wrapS=texture.wrapT=RepeatWrapping;
      texture.anisotropy=4;
      if(name==="Diffuse")texture.colorSpace=SRGBColorSpace;
      return texture;
    })).catch(error=>{maps=null;throw error;});
  }
  return maps;
}

export function growWoodland(frame,{vertex,tube,stone,index},atlas) {
  function surface(rows,cols,point,color,attributes=null) {
    let previous=[];
    for(let y=0;y<=rows;y++){
      const line=[];
      for(let x=0;x<=cols;x++){
        const u=y/rows,v=x/cols;
        const id=vertex(point(u,v),color(u,v),attributes?.(u,v));line.push(id);
        if(x&&y)index.push(previous[x-1],previous[x],id,previous[x-1],id,line[x-1]);
      }
      previous=line;
    }
  }
  function axes(n,preferred){
    const u=preferred.clone().addScaledVector(n,-preferred.dot(n)).normalize();
    return [u,V().crossVectors(n,u).normalize()];
  }
  function blade(base,tip,side,n,width,col,rows=5){
    const widthAt=t=>width*Math.pow(Math.max(0,Math.sin(Math.PI*t)),.81)*(1.-.24*t);
    const point=(t,v)=>{
      const s=v*2-1,w=widthAt(t);
      return between(base,tip,t).addScaledVector(side,s*w).addScaledVector(n,w*(.42*(1.-Math.abs(s))+.17*s*s));
    };
    surface(rows,2,point,(t,v)=>col.map((k,i)=>k*(.68+.22*t+.20*(v<.6))+(i===1?.016:0)*t));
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
  function numberedBlossom(site,face,R,seed,stem){
    const {axis:x,side:y,center,u,v}=site,n=face.n;
    // Taller or wider seedheads follow the measured numeral, including "00".
    // The bed is nearly flat so both characters remain legible in a grazing view.
    const rx=u*1.34+.04*R,ry=v*1.34+.04*R,unit=Math.min(rx,ry);
    const hub=center.clone().addScaledVector(n,.166*R);
    const at=(a,rise,factor)=>hub.clone().addScaledVector(x,rx*factor*Math.cos(a))
      .addScaledVector(y,ry*factor*Math.sin(a)).addScaledVector(n,rise);
    const foot=stem??center.clone().addScaledVector(x,-rx).addScaledVector(n,-.09*R);
    const calyx=hub.clone().addScaledVector(n,-.102*R);
    const stalk=t=>between(foot,calyx,t).addScaledVector(n,-.045*R*Math.sin(Math.PI*t));
    tube(sample(8,stalk),t=>R*(.029+.038*t*t),[.080,.143,.039],6);
    const twist=noise(seed)*tau,palette=noise(seed+13);
    const petals=6+Math.floor(noise(seed+1)*3);
    for(let j=0;j<petals;j++){
      const angle=twist+tau*j/petals+.035*Math.sin(j+seed);
      const rad=x.clone().multiplyScalar(Math.cos(angle)).addScaledVector(y,Math.sin(angle));
      const hinge=n.clone().cross(rad).normalize(),pivot=at(angle,-.019*R,.82);
      const len=R*(.20+.096*noise(j+seed+3))+unit*.29;
      const half=Math.min(.48*R,unit*.48+.078*R);
      const base=palette<.38?[.32,.11,.18]:palette<.69?[.27,.185,.36]:[.40,.295,.19];
      const edge=palette<.38?[.86,.43,.54]:palette<.69?[.66,.53,.78]:[.96,.79,.56];
      surface(7,6,(t,w)=>{
        const k=2*w-1,sine=Math.sin(Math.PI*t);
        const width=half*Math.sin(Math.PI*(.10+.89*t))**.64;
        return pivot.clone().addScaledVector(rad,len*(.97*t-.19*k*k*t*t))
          .addScaledVector(hinge,k*width+.045*len*t*t*Math.sin(angle))
          .addScaledVector(n,len*(.33*sine+.055*t-.15*t*t+.18*k*k*sine+.038*Math.cos(k*7+angle)*t*t));
      },(t,w)=>{
        const vein=(.5+.5*Math.cos((w-.5)*27+1.8*t))**9;
        const blend=.17+.79*t+.045*Math.cos(w*7+angle)-.11*vein;
        return base.map((c,k)=>c+(edge[k]-c)*blend);
      },(t,w)=>({u:t,v:2*w-1,hinge,pivot,weight:t*t*(.89+.10*noise(j))}));
    }
    surface(6,32,(r,v)=>at(tau*v,(.065-.047*r*r)*R,r),
      ()=>[.14,.038,.049],(r,v)=>({seedhead:true,face,u:r*Math.cos(tau*v),v:r*Math.sin(tau*v)}));
    surface(2,32,(t,v)=>at(tau*v,(-.077+.095*t)*R,.87+.13*t),()=>[.18,.095,.045]);
    for(let j=0;j<18;j++){
      const a=tau*(j+.22*noise(j+seed))/18,root=at(a,.017*R,.92);
      const top=at(a,.055*R+.035*R*noise(j+seed),.988);
      tube([root,top],.008*R,[.43,.22,.039],3);stone(top,.018*R,[.70,.38,.091]);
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
  function mossPocket(p,n,along,r,seed){
    const [x,y]=axes(n,along);
    // Several overlapping lobes establish a low hummock. Small leaf rosettes
    // and spore stalks emerge from it at the lip of the wood.
    const pad=(c,rx,ry,h,k)=>{
      surface(4,11,(t,v)=>{
        const a=v*tau,edge=1+.095*Math.sin(3*a+k)+.095*Math.cos(5*a-k);
        return c.clone().addScaledVector(x,t*rx*edge*Math.cos(a)).addScaledVector(y,t*ry*edge*Math.sin(a))
          .addScaledVector(n,h*(1-t*t)+r*.045*Math.sin(5*a+k)*Math.sin(Math.PI*t));
      },(t,v)=>{
        const growth=(.65+.30*Math.cos(v*tau+k)*t)*(1-.46*t*t);
        return [.048+.072*growth,.104+.165*growth,.018+.039*growth];
      });
    };
    pad(p,r*1.07,r*.84,r*.46,seed);
    for(let j=0;j<3;j++){
      const a=j*2.399+seed,at=p.clone().addScaledVector(x,r*.60*Math.cos(a)).addScaledVector(y,r*.47*Math.sin(a));
      const lobe=r*(.37+.29*noise(j+seed));
      pad(at,lobe,lobe*.79,lobe*.53,j+seed);
    }
    for(let j=0;j<7;j++){
      const a=j*2.399+seed,d=r*.83*Math.sqrt((j+.4)/7);
      const at=p.clone().addScaledVector(x,d*Math.cos(a)).addScaledVector(y,d*.79*Math.sin(a))
        .addScaledVector(n,r*.39*(1-(d/r)**2));
      const length=r*(.15+.20*noise(j+seed+2)),dir=x.clone().multiplyScalar(Math.cos(2*a)).addScaledVector(y,Math.sin(2*a));
      for(let k=0;k<3;k++){
        dir.applyAxisAngle(n,2.09);
        const tip=at.clone().addScaledVector(dir,length*.78).addScaledVector(n,length);
        blade(at,tip,n.clone().cross(dir).normalize(),n,length*.30,[.112,.28,.048],2);
      }
      if(j%5===0){
        const bud=at.clone().addScaledVector(dir,length*.38).addScaledVector(n,length*1.75);
        tube([at,bud],length*.048,[.21,.18,.052],4);
        stone(bud,length*.125,[.47,.30,.087]);
      }
    }
  }
  const planting=weaveRoots(frame,{vertex,index},atlas);
  for(const [i,{f,R,pockets,marks,seed}] of planting.entries()){
    for(const [j,{p,root,clearance}] of pockets.entries()){
      const side=root.tangent,n=f.n,across=n.clone().cross(side).normalize();
      const size=Math.min(.32*R,clearance+.095*R);
      // The cushion touches the root wall and is recessed into the open slot.
      const foot=between(p,root.center,.18).addScaledVector(n,-.105*R);
      mossPocket(foot,n,side,size,seed+4*j);
      if(j!==0)continue;
      const start=foot.clone().addScaledVector(n,size*.30);
      const tip=start.clone().addScaledVector(side,.22*R).addScaledVector(n,.095*R);
      if(i%4===0)fern(start,tip,n,.105*R,seed);
      if(i%5===0)bluebells(start,n,side,.085*R,seed);
      else if(i%5===2)toadstool(start,n,side,.064*R,seed);
    }
    for(const [j,mark] of marks.entries()){
      const pocket=pockets[j%Math.max(1,pockets.length)];
      const stem=pocket?.p.clone().addScaledVector(f.n,-.07*R);
      numberedBlossom(mark,f,R,seed+j*2.31,stem);
    }
  }
}
