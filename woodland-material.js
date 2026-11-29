// Local polar coordinates follow each bough through its forks. On a petal, UV
// runs from throat to tip and from one curled margin to the other.
export const woodlandMaterial = `
float silkLine(float phase,float width){
  float footprint=max(.007,fwidth(phase));
  float gap=abs(fract(phase+.5)-.5);
  float radius=width+.55*footprint;
  return (1.-smoothstep(0.,radius,gap))*min(1.,2.*width/radius)*(1.-smoothstep(.34,.90,footprint));
}

// In a stretched cell lattice, two similarly distant sites meet at a fine
// vein. Distorting the lattice makes the small veins rejoin between the ribs.
float petalCells(vec2 uv,float seed){
  vec2 cell=floor(uv),p=fract(uv);
  float first=8.,second=8.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 offset=vec2(float(i),float(j)),key=cell+offset;
    vec2 jitter=vec2(grainHash(vec3(key,seed)),grainHash(vec3(key.yx,seed+3.17)));
    vec2 d=offset+.16+.68*jitter-p;
    float dist=dot(d,d);
    second=min(second,max(first,dist));first=min(first,dist);
  }
  float gap=sqrt(second)-sqrt(first);
  float footprint=max(fwidth(uv.x),fwidth(uv.y));
  float radius=.115+.42*footprint;
  return (1.-smoothstep(0.,radius,gap))*(.115/radius)*(1.-smoothstep(.35,1.,footprint));
}

vec3 surfaceNormal(vec3 worldPos,vec3 n,float height,float strength){
  vec3 dp1=dFdx(worldPos),dp2=dFdy(worldPos);
  vec3 across=cross(dp2,n),along=cross(n,dp1);
  float det=dot(dp1,across);
  vec3 slope=strength*(across*dFdx(height)+along*dFdy(height))*sign(det)/max(abs(det),1.e-10);
  return normalize(n-slope/max(1.,length(slope)*1.45));
}

vec3 petalColor(vec3 coordinates,vec3 worldPos,vec3 pigment,vec3 n,vec3 l,float rim,float spec){
  float t=coordinates.x,w=coordinates.y,seed=pigment.b*19.;
  float cloud=grain3(vec3(t*3.1,w*2.4,seed));
  float curl=grain3(vec3(t*8.,w*4.5,seed+2.4));
  float fan=w*(.38+.62*sin(1.53*t))+.060*sin(t*7.+w*2.3+seed)+.093*(cloud-.5);
  float lanes=fan*3.7+.145*sin(7.*fan+4.*t+seed)+.32*(curl-.5);
  float primary=silkLine(lanes,.033);
  // An offshoot meets a longitudinal rib at its origin, then peels away;
  // its tip breaks up into the fine network towards the petal margin.
  float lane=floor(lanes+.5);
  float junction=.14+.52*grainHash(vec3(lane,seed,7.));
  float shootT=max(0.,t-junction);
  float fork=1.-smoothstep(.006,.025+.44*fwidth(lanes),abs(abs(lanes-lane)-shootT*(.92+.17*sin(seed+lane))));
  fork*=smoothstep(0.,.09,shootT)*(1.-smoothstep(.36,.58,shootT));
  vec2 tissueUV=vec2(fan*10.7+.77*sin(9.*t+3.*w+seed)+1.55*curl,t*6.7-2.6*abs(fan)+1.5*cloud);
  tissueUV+=.22*vec2(sin(fan*24.+t*11.+seed),sin(w*15.-t*10.+seed));
  float net=petalCells(tissueUV,seed);
  float pleat=cos(lanes*6.2831853);
  float throat=(1.-smoothstep(.08,.72,t))*(.87+.13*cloud);
  float margin=max(t+.046*sin(w*7.+seed),abs(w)*(.62+.38*t));
  float blush=smoothstep(.54,.985,margin+.17*(curl-.45))*(.46+.25*(1.-pigment.g)+.32*pigment.b);
  if(!gl_FrontFacing)blush=min(1.,blush+.19);
  vec3 ivory=mix(vec3(.53,.337,.193),vec3(.91,.705,.48),.19+.75*cloud+.12*pleat);
  vec3 tissue=mix(ivory,vec3(.64,.317,.081),throat*.76);
  tissue=mix(tissue,vec3(.81,.335,.304),blush*.84);
  float micro=grain3(vec3(41.*fan,29.*t,seed));
  float veins=(.49*primary+.37*fork+.46*net)*smoothstep(.04,.33,t);
  tissue=mix(tissue,vec3(.97,.82,.64),clamp(veins*(.74+.36*curl),0.,.71));
  vec3 skin=surfaceNormal(worldPos,n,cloud+.14*pleat+.063*veins+.072*micro,.0041);
  float lightThrough=.49+.49*max(0.,dot(skin,l))+.17*max(0.,-dot(skin,l));
  return tissue*(lightThrough+.032*pleat+.12*(curl-.5)+.058*(micro-.5))*pigment.r+vec3(.075,.054,.04)*(rim*.35+spec*.14);
}

vec3 barkColor(vec2 uv,vec3 localPos,vec3 worldPos,vec3 fiberAxis,vec3 growth,vec3 n,vec3 l,vec3 v){
  float angle=6.2831853*uv.x;
  vec2 ring=vec2(cos(angle),sin(angle));
  float bend=grain3(vec3(ring*1.7,uv.y*2.8));
  float grainAngle=angle+.62*(bend-.5)+.13*sin(uv.y*5.3+ring.y*2.9);
  vec2 fiber=vec2(cos(grainAngle),sin(grainAngle));
  float plate=grain3(vec3(fiber*4.8,uv.y*5.1));
  float scales=grain3(vec3(fiber*12.8,uv.y*14.2));
  float macro=grain3(localPos*8.3);
  vec2 knots=uv*vec2(3.,2.6);
  vec2 id=floor(knots);id.x=mod(id.x,3.);
  vec2 d=fract(knots)-.5-.13*(vec2(grainHash(vec3(id,9.)),grainHash(vec3(id,17.)))-.5);
  float eye=length(vec2(d.x*1.48,d.y*.85));
  float knot=(1.-smoothstep(.08,.39,eye))*smoothstep(.13,.73,grainHash(vec3(id,3.)));
  float knotRing=knot*(.5+.5*cos(eye*50.+2.7*plate));
  float seam=silkLine(uv.x*8.+1.12*bend+.60*plate+1.7*knot,.039);
  float splinter=silkLine(uv.x*24.+2.95*bend+1.32*scales,.043);
  float split=seam*(.38+.62*smoothstep(.20,.69,scales))+.50*splinter*smoothstep(.24,.71,plate);
  float relief=.67*plate+.37*scales-.32*split-.25*knotRing;
  vec3 timber=mix(vec3(.074,.030,.012),vec3(.55,.265,.105),
    clamp(.37+1.23*(plate-.44)+.76*(macro-.5)+.49*(scales-.5),0.,1.));
  float weathered=smoothstep(.46,.81,macro+.20*(scales-.5));
  timber=mix(timber,vec3(.28,.192,.117),.35*weathered);
  float lenticels=smoothstep(.56,.83,grain3(vec3(fiber*4.2,uv.y*45.)))*smoothstep(.38,.76,plate);
  timber*=1.12-.36*split-.39*knotRing;
  timber+=vec3(.083,.058,.033)*lenticels;
  float moss=smoothstep(.33,.89,growth.r+.34*(grain3(localPos*119.)-.5));
  vec3 lichen=mix(vec3(.042,.052,.010),vec3(.24,.265,.047),grain3(localPos*174.));
  vec3 barkN=surfaceNormal(worldPos,n,relief,.0053);
  float wet=growth.b*(1.-moss)*smoothstep(.23,.65,relief);
  vec3 halfLight=normalize(l+v);
  float spec=pow(max(0.,dot(barkN,halfLight)),22.)*(1.-.65*abs(dot(fiberAxis/max(length(fiberAxis),.0001),halfLight)));
  return mix(timber,lichen,moss)*growth.g*(.37+.83*max(0.,dot(barkN,l)))+
    vec3(.26,.171,.098)*spec*(.075+.79*wet);
}
`;
