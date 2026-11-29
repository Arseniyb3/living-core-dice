import {RepeatWrapping,SRGBColorSpace,TextureLoader,Vector3} from "../dice-so-nice/libs/three.module.min.js";

import {weaveRoots} from "./roots.js";

const tau=2*Math.PI, V=()=>new Vector3(), between=(a,b,t)=>a.clone().lerp(b,t);
const sample=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
const noise=i=>{const x=Math.sin(72.19*i+3.6)*21936.127;return x-Math.floor(x);};
const olive=[.082,.20,.043];
let maps;
export function woodlandMaps(){
  if(!maps){
    const loader=new TextureLoader();
    const files=["oak/Diffuse.jpg","oak/nor_gl.jpg","oak/relief.jpg","anemone/petal.png"];
    maps=Promise.all(files.map(async (file,i)=>{
      const texture=await loader.loadAsync(new URL("./assets/"+file,import.meta.url).href);
      if(i<3)texture.wrapS=texture.wrapT=RepeatWrapping;
      texture.anisotropy=4;
      if(i===0)texture.colorSpace=SRGBColorSpace;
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
  function woodlandLeaf(base,tip,n,width,seed){
    const dir=tip.clone().sub(base),across=dir.clone().cross(n).normalize();
    const length=dir.length();
    surface(10,6,(t,v)=>{
      const k=2*v-1,belly=Math.sin(Math.PI*t),w=width*belly**.82*(.81+.33*t);
      return between(base,tip,t).addScaledVector(across,k*w+.085*length*belly*Math.sin(seed))
        .addScaledVector(n,length*(.12*belly+.09*t*t)+w*(.29*(1-Math.abs(k))-.11*k*k));
    },(t,w)=>[.029+.042*t,.058+.082*t,.014+.026*t],(t,v)=>({leaf:true,u:t,v:2*v-1}));
  }
  function numberedBlossom(site,face,R,seed,stem){
    const {axis:x,side:y,center}=site,n=face.n;
    const size=(site.small?.50:1)*R,hub=center.clone().addScaledVector(n,(site.small?.10:.08)*R);
    const core=size*(site.small?.335:.285);
    const local=(a,r,h)=>hub.clone().addScaledVector(x,r*Math.cos(a)).addScaledVector(y,r*Math.sin(a)).addScaledVector(n,h);
    const calyx=hub.clone().addScaledVector(n,-.105*size);
    const foot=stem??center.clone().addScaledVector(x,-size*.65).addScaledVector(n,-.18*R);
    const stalk=t=>between(foot,calyx,t).addScaledVector(n,-.09*size*Math.sin(Math.PI*t));
    tube(sample(7,stalk),t=>size*(.023+.047*t*t),olive,6);
    const twist=noise(seed)*tau;
    // The face polygon bounds the petals even on a kite face or near a d4 tip.
    const stops=face.corners.map((a,j)=>{
      const b=face.corners[(j+1)%face.corners.length],inward=n.clone().cross(b.clone().sub(a)).normalize();
      if(inward.dot(face.center.clone().sub(a))<0)inward.negate();
      return {inward,d:inward.dot(center.clone().sub(a))};
    });
    function margin(dir){
      return Math.min(...stops.map(({inward,d})=>inward.dot(dir)<-.001?d/-inward.dot(dir):Infinity));
    }
    const petals=6;
    for(let j=0;j<petals;j++){
      const angle=twist+tau*j/petals+.052*Math.sin(j*1.9+seed),upper=j%2;
      const dir=x.clone().multiplyScalar(Math.cos(angle)).addScaledVector(y,Math.sin(angle));
      const hinge=n.clone().cross(dir).normalize();
      const start=core*.55,pivot=local(angle,start,(-.057+.024*upper)*size);
      const extent=Math.min(size*(1.16+.10*noise(j+seed)),margin(dir)*.94);
      const length=Math.max(.43*size,extent-start),half=length*(.49+.075*noise(seed+j+5));
      const curl=noise(j+seed+1.9),shade=.94+.065*noise(seed+2*j);
      surface(12,10,(t,w)=>{
        const k=2*w-1,belly=Math.sin(Math.PI*t);
        const spread=(.050+.94*Math.sin(Math.PI*(.025+.94*t))**.72)*(.68+.48*t);
        const forward=length*(t-(.16+.035*curl)*k*k*t*t+.022*Math.cos(3*k+.4)*t**5);
        const cross=-k*half*spread+length*(.068*Math.sin(angle+seed)*t*t-.055*t*belly);
        const lift=length*((.114+.075*upper)*belly+.088*t*t+(.14+.038*curl)*k*k*belly
          +.042*Math.sin(7*k+2.4*angle)*t**3+.060*k*t*t*(curl-.35));
        return pivot.clone().addScaledVector(dir,forward).addScaledVector(hinge,cross).addScaledVector(n,lift);
      },()=>[shade,upper,.4+.6*curl],(t,w)=>({u:t,v:2*w-1,hinge,pivot,weight:t*t*(.92+.075*curl)}));
    }
    // Reproject the original DSN numeral into the little receptacle. Its glyph
    // and reading direction still follow the native die (including d4 and 00).
    surface(5,32,(t,w)=>local(tau*w,core*t,(.042+.060*(1-t*t))*size),
      ()=>[.49,.23,.047],(t,w)=>{
        const a=tau*w,ink=t*site.inkRadius/.81;
        return {seedhead:true,face,u:t*Math.cos(a),v:t*Math.sin(a),markPoint:site.inkCenter.clone()
          .addScaledVector(x,ink*Math.cos(a)).addScaledVector(y,ink*Math.sin(a))};
      });
    surface(2,28,(t,w)=>local(tau*w,core*(.86+.14*t),(-.051+.093*t)*size),()=>[.39,.20,.047]);
    const stamens=site.small?15:24;
    for(let j=0;j<stamens;j++){
      const a=tau*(j+.21*noise(j+seed))/stamens,fan=core*(1.04+.27*noise(j+seed+2));
      const top=local(a,fan,(.087+.053*noise(j+seed))*size),root=local(a-.08,.91*core,.039*size);
      tube([root,top],.008*size,[.52,.28,.064],4);
      stone(top,(.021+.006*noise(j))*size,[.86,.46,.082]);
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
    // A folded whorl of bracts sits deep inside the branchwork. It gives the
    // cracks a green interior and screens the numerals on the far side.
    for(let j=0;j<f.corners.length;j++){
      const a=f.corners[j],b=f.corners[(j+1)%f.corners.length];
      surface(7,8,(t,w)=>{
        const k=2*w-1,mid=1-Math.abs(k);
        return between(f.center,between(a,b,w),t).addScaledVector(f.n,
          R*(-.38+.23*t+.055*Math.sin(4*t+j)*t+.090*mid*Math.sin(Math.PI*t)));
      },(t,w)=>[.017+.018*t,.033+.049*t,.009+.014*t],(t,w)=>({leaf:true,u:t,v:2*w-1}));
    }
    for(const [j,{p,root,clearance}] of pockets.entries()){
      const side=root.tangent,n=f.n;
      const size=Math.min(.32*R,clearance+.095*R);
      // The cushion touches the root wall and is recessed into the open slot.
      const foot=between(p,root.center,.18).addScaledVector(n,-.105*R);
      mossPocket(foot,n,side,size*.88,seed+4*j);
      const inward=f.center.clone().sub(foot);
      inward.addScaledVector(n,-inward.dot(n)).normalize();
      const lateral=inward.clone().cross(n);
      // Each pair sprouts behind the bloom, with its tips emerging between
      // the corolla and a fork in the wooden frame.
      const sprig=foot.clone().addScaledVector(inward,.61*R).addScaledVector(n,-.060*R);
      for(const sign of [-1,1]){
        const tip=foot.clone().addScaledVector(lateral,sign*.28*R).addScaledVector(inward,.04*R)
          .addScaledVector(n,.13*R);
        woodlandLeaf(sprig,tip,n,R*(sign===1?.154:.128),seed+j*2+sign);
      }
    }
    for(const [j,mark] of marks.entries()){
      const pocket=pockets[j%Math.max(1,pockets.length)];
      const stem=pocket?.p.clone().addScaledVector(f.n,-.07*R);
      numberedBlossom(mark,f,R,seed+j*2.31,stem);
    }
  }
}
