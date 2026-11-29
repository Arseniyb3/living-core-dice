// The atlas stores the mouth of the cut in R, bed depth in G and inlay in B.
// Project both the incident light and the sightline onto the face in atlas units.
// Grazing views reveal the near wall and occlude a sliver of the sunken inlay.
export const engraving = /* glsl */ `
vec2 faceOffset(vec3 dir,vec3 p,vec2 uv){
  vec3 px=dFdx(p),py=dFdy(p);
  vec3 area=cross(px,py);
  float den=max(dot(area,area),1e-17);
  return (dFdx(uv)*dot(cross(dir,py),area)+dFdy(uv)*dot(cross(px,dir),area))/den;
}
vec4 engrave(sampler2D atlas,vec2 uv,vec3 p,vec3 n,vec3 towardsEye,vec3 tint){
  vec3 key=normalize(vec3(-.48,.80,-.39));
  vec3 viewSlide=towardsEye-n*dot(n,towardsEye);
  vec2 offset=faceOffset(viewSlide,p,uv)*(.027/max(.40,dot(n,towardsEye)));
  vec2 lightStep=faceOffset(key-n*dot(n,key),p,uv)*.026;
  vec3 top=texture2D(atlas,uv).rgb;
  vec3 bed=texture2D(atlas,uv-offset).rgb;
  float opening=smoothstep(.025,.76,top.r);
  float depth=sqrt(max(0.,bed.g))*bed.b;
  float lip=sqrt(texture2D(atlas,uv+lightStep).b)-sqrt(texture2D(atlas,uv-lightStep).b);
  float light=.52+.48*max(0.,dot(n,key));
  vec3 wall=mix(tint*.038,tint*.92,smoothstep(-.22,.95,lip));
  float cavityLight=sqrt(texture2D(atlas,uv-offset+1.8*lightStep).r);
  vec3 floorColor=tint*(.23+.34*light+.12*depth)*(.47+.53*cavityLight);
  vec3 col=mix(wall,floorColor,smoothstep(.05,.80,bed.b));
  col+=tint*.47*max(0.,lip)*(.48+.52*light);
  return vec4(col,opening);
}`;
