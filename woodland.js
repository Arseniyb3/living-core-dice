import {RepeatWrapping,SRGBColorSpace,TextureLoader,Vector3} from "../dice-so-nice/libs/three.module.min.js";

import {plantSites} from "./roots.js";

const tau=2*Math.PI, V=()=>new Vector3(), between=(a,b,t)=>a.clone().lerp(b,t);
const sample=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
const noise=i=>{const x=Math.sin(72.19*i+3.6)*21936.127;return x-Math.floor(x);};
const olive=[.082,.20,.043];
let maps;
export function woodlandMaps(){
  if(!maps){
    const loader=new TextureLoader();
    const files=["oak/Diffuse.jpg","oak/nor_gl.jpg","oak/relief.jpg","anemone/petal.png","anemone/tepal-pigments.jpg","anemone/moss-cushion.png","anemone/cambium.jpg"];
    maps=Promise.all(files.map(async (file,i)=>{
      const texture=await loader.loadAsync(new URL("./assets/"+file,import.meta.url).href);
      if(i<3||i===6)texture.wrapS=texture.wrapT=RepeatWrapping;
      texture.anisotropy=4;
      if(i===0||i>=4)texture.colorSpace=SRGBColorSpace;
      return texture;
    })).catch(error=>{maps=null;throw error;});
  }
  return maps;
}

export function growWoodland(frame,{vertex,tube,index},atlas,sculpts) {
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
  function woodlandLeaf(base,tip,n,width,seed,deep=false){
    const dir=tip.clone().sub(base),across=dir.clone().cross(n).normalize();
    const length=dir.length();
    surface(deep?3:4,deep?2:4,(t,v)=>{
      const k=2*v-1,belly=Math.sin(Math.PI*t),w=width*belly**.76*(.91+.14*t);
      return between(base,tip,t).addScaledVector(across,k*w+.10*length*belly*Math.sin(seed))
        .addScaledVector(n,length*(.15*belly+.045*t*t)+w*(.42*(1-Math.abs(k))-.17*k*k+.24*k*Math.sin(seed+2*t)));
    },(t,w)=>[.038+.050*t,.042+.050*t+.025*noise(seed),.012+.016*t],(t,v)=>({leaf:true,u:t,v:2*v-1}));
  }
  function numberedBlossom(site,face,R,seed,stem){
    const {axis:x,side:y,center}=site,n=face.n;
    const size=(site.small?.475:.85)*R,hub=center.clone().addScaledVector(n,(site.small?.052:.025)*R);
    const core=R*(site.small?.155:.238);
    const local=(a,r,h)=>hub.clone().addScaledVector(x,r*Math.cos(a)).addScaledVector(y,r*Math.sin(a)).addScaledVector(n,h);
    const calyx=hub.clone().addScaledVector(n,-.105*size);
    const foot=stem??center.clone().addScaledVector(x,-size*.65).addScaledVector(n,-.18*R);
    const stalk=t=>between(foot,calyx,t).addScaledVector(n,-.09*size*Math.sin(Math.PI*t));
    tube(sample(3,stalk),t=>size*(.020+.036*t*t),olive,4);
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
      surface(6,5,(t,w)=>{
        const k=2*w-1,belly=Math.sin(Math.PI*t);
        const spread=(.025+.98*Math.sin(Math.PI*(.017+.977*t))**.61)*(.68+.46*t);
        const forward=length*(t-(.16+.035*curl)*k*k*t*t+.022*Math.cos(3*k+.4)*t**5);
        const cross=-k*half*spread+length*(.068*Math.sin(angle+seed)*t*t-.055*t*belly);
        const lift=length*((.114+.075*upper)*belly+.088*t*t+(.14+.038*curl)*k*k*belly
          +.042*Math.sin(7*k+2.4*angle)*t**3+.060*k*t*t*(curl-.35));
        return pivot.clone().addScaledVector(dir,forward).addScaledVector(hinge,cross).addScaledVector(n,lift);
      },()=>[shade,upper,Math.floor(noise(seed+3.51*j)*3)],(t,w)=>({u:t,v:2*w-1,hinge,pivot,weight:t*t*(.92+.075*curl)}));
    }
    // Reproject the original DSN numeral into the little receptacle. Its glyph
    // and reading direction still follow the native die (including d4 and 00).
    surface(3,18,(t,w)=>local(tau*w,core*t*(1+.027*t*Math.sin(5*tau*w+seed)),(.035+.073*(1-t*t))*size),
      ()=>[.49,.23,.047],(t,w)=>{
        const a=tau*w,ink=t*site.inkRadius/.81;
        return {seedhead:true,face,u:t*Math.cos(a),v:t*Math.sin(a),markPoint:site.inkCenter.clone()
          .addScaledVector(x,ink*Math.cos(a)).addScaledVector(y,ink*Math.sin(a))};
      });
    surface(1,18,(t,w)=>local(tau*w,core*(.86+.14*t),(-.051+.093*t)*size),()=>[.39,.20,.047]);
    const stamens=site.small?11:17;
    for(let j=0;j<stamens;j++){
      const a=tau*(j+.26*noise(j+seed))/stamens;
      const root=local(a,core*.92,.043*size),top=local(a,core*(1.06+.21*noise(j+seed)),(.084+.034*noise(j+seed))*size);
      const side=x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y,Math.sin(a));
      const width=side.clone().cross(n).multiplyScalar(.023*size);
      const base=vertex(root,[.24,.108,.017]),l=vertex(top.clone().sub(width),[.49,.225,.033]);
      const h=vertex(top.clone().addScaledVector(n,.033*size),[.77,.404,.081]),rr=vertex(top.clone().add(width),[.58,.289,.047]);
      const ridge=vertex(top.clone().addScaledVector(side,.016*size),[.84,.453,.104]);
      index.push(base,l,ridge,base,ridge,rr,l,h,ridge,ridge,h,rr);
    }
  }
  const scale=frame.faces[0].corners[0].length();
  for(const sculpt of sculpts){
    const pos=sculpt.attributes.position,growth=sculpt.attributes.growth,normal=sculpt.attributes.normal;
    const tint=sculpt.attributes.tint,fiber=sculpt.attributes.fiber,uv=sculpt.attributes.uv;
    let offset;
    for(let i=0;i<pos.count;i++){
      const p=V().fromBufferAttribute(pos,i).multiplyScalar(scale);
      const color=growth?[growth.getX(i),growth.getY(i),growth.getZ(i)]:[tint.getX(i),tint.getY(i),tint.getZ(i)];
      const id=vertex(p,color,{sculpt:growth?1:5,u:uv?.getX(i),v:uv?.getY(i),
        axis:fiber?V().fromBufferAttribute(fiber,i):null,bakedNormal:V().fromBufferAttribute(normal,i)});
      if(i===0)offset=id;
    }
    for(const i of sculpt.index.array)index.push(offset+i);
  }
  const planting=plantSites(frame,atlas);
  // A buried root ball sits well behind the overlapping leaves. Its rounded
  // silhouette is independent of the die's faces.
  const heart=Math.min(...frame.faces.map(f=>f.d))*.68;
  surface(9,17,(t,w)=>{
    const lon=tau*w,lat=Math.PI*t;
    const radius=heart*(1+.067*Math.sin(4*lon+2*lat)*Math.sin(lat)**2+.043*Math.sin(6*lat));
    return new Vector3(Math.cos(lon)*Math.sin(lat),Math.cos(lat),Math.sin(lon)*Math.sin(lat)).multiplyScalar(radius);
  },()=>[.042,.022,.011],(t,w)=>({sculpt:6,u:t,v:w}));
  for(const {f,R,pockets,marks,seed} of planting){
    for(const [j,{p}] of pockets.entries()){
      const n=f.n,foot=p.clone().addScaledVector(n,-.065*R);
      const inward=f.center.clone().sub(foot);
      inward.addScaledVector(n,-inward.dot(n)).normalize();
      const lateral=inward.clone().cross(n);
      // Each pair sprouts behind the bloom, with its tips emerging between
      // the corolla and a fork in the wooden frame.
      const rear=between(f.center,p,.22).addScaledVector(n,-.40*R);
      const rim=between(p,f.corners[(j+1)%pockets.length],.36).addScaledVector(n,-.14*R);
      woodlandLeaf(rear,rim,n,.34*R,seed+j+3.5,true);
      const fold=between(p,f.corners[(j+pockets.length-1)%pockets.length],.44).addScaledVector(n,-.21*R);
      woodlandLeaf(between(rear,p,.34),fold,n,.21*R,seed+j-1.6,true);
      const lip=between(f.corners[j],f.corners[(j+1)%pockets.length],.48+.14*noise(seed+j+2));
      const leafBase=f.center.clone().addScaledVector(lateral,-.11*R).addScaledVector(n,-.45*R);
      const leafTip=between(f.center,lip,1.02).addScaledVector(n,-.12*R);
      woodlandLeaf(leafBase,leafTip,n,.39*R,seed+j+7.8,true);
      const sprig=foot.clone().addScaledVector(inward,.64*R).addScaledVector(n,-.155*R);
      for(const sign of [-1,1]){
        const tip=foot.clone().addScaledVector(lateral,sign*(.21+.11*noise(seed+j))*R).addScaledVector(inward,-.11*R)
          .addScaledVector(n,(sign===1?.12:.035)*R);
        woodlandLeaf(sprig,tip,n,R*(sign===1?.16:.12),seed+j*2+sign);
      }
    }
    for(const [j,mark] of marks.entries()){
      const pocket=pockets[j%Math.max(1,pockets.length)];
      const stem=pocket?.p.clone().addScaledVector(f.n,-.07*R);
      numberedBlossom(mark,f,R,seed+j*2.31,stem);
    }
  }
}
