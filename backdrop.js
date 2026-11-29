import {
  CanvasTexture, LinearFilter, SRGBColorSpace, Vector2, Vector3, Vector4
} from "../dice-so-nice/libs/three.module.min.js";

// Foundry and Dice So Nice render into different WebGL contexts. Copy only the
// player's composited map, inside PIXI's screen postrender while its buffer is valid.
let active;
const viewSize=new Vector2(), viewport=new Vector4(), projected=new Vector3();

function release() {
  if (!active) return;
  active.app.renderer.off("postrender",active.capture);
  active.texture.dispose();
  active=null;
}
Hooks.on("canvasTearDown",release);

function open(board) {
  release();
  const image=document.createElement("canvas"), ctx=image.getContext("2d");
  const texture=new CanvasTexture(image);
  texture.flipY=false; texture.generateMipmaps=false;
  texture.minFilter=LinearFilter; texture.colorSpace=SRGBColorSpace;
  const state={app:board.app,scene:board.scene,texture,needed:0,stamp:-Infinity,ready:false};
  state.capture=()=>{
    const now=performance.now(), pixi=state.app.renderer;
    if(now>state.needed || now-state.stamp<65 || pixi.lastObjectRendered!==board.stage || pixi.renderingToScreen===false)return;
    const source=state.app.view;
    if(!source.width || !source.height)return;
    const factor=Math.min(1,960/Math.max(source.width,source.height));
    const w=Math.max(1,Math.round(source.width*factor)), h=Math.max(1,Math.round(source.height*factor));
    if(image.width!==w || image.height!==h){image.width=w;image.height=h;}
    ctx.globalCompositeOperation="copy";
    ctx.drawImage(source,0,0,w,h);
    texture.needsUpdate=true;state.ready=true;state.stamp=now;
  };
  state.app.renderer.on("postrender",state.capture);
  active=state;
}

export function bindBackdrop(u,dice3d,renderer,camera,center,radius) {
  u.hasBoard.value=0;
  const board=globalThis.canvas;
  if(!board?.ready || !board.app?.view || dice3d.box?.renderer!==renderer || u.bloomPass.value)return;
  if(active?.app!==board.app || active.scene!==board.scene)open(board);
  const now=performance.now();
  active.needed=now+190;
  if(!active.ready || now-active.stamp>320)return;
  const map=board.app.view.getBoundingClientRect(), overlay=renderer.domElement.getBoundingClientRect();
  if(!map.width || !map.height || !overlay.width || !overlay.height)return;
  renderer.getSize(viewSize);renderer.getViewport(viewport);
  const w=overlay.width*viewport.z/viewSize.x, h=overlay.height*viewport.w/viewSize.y;
  const x=overlay.left+overlay.width*viewport.x/viewSize.x;
  const y=overlay.top+overlay.height*(1-(viewport.y+viewport.w)/viewSize.y);
  projected.copy(center).project(camera);
  const hit=document.elementFromPoint(x+(.5+.5*projected.x)*w,y+(.5-.5*projected.y)*h);
  if(hit?.closest(".application,.app.sheet,#sidebar,#hotbar"))return;
  u.hasBoard.value=1;u.boardMap.value=active.texture;
  u.boardRegion.value.set(w/map.width,h/map.height,(x-map.left)/map.width,(y-map.top)/map.height);
  u.worldDie.value.set(center.x,center.y,center.z,radius);
  u.worldToClip.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
}
