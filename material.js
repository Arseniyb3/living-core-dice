import {
  AnimationMixer, Color, Matrix4, ShaderMaterial, Vector3, Vector4, Quaternion
} from "../dice-so-nice/libs/three.module.min.js";
import { Reservoir } from "./motion.js";
import { vertex, fragment } from "./shaders.js";
import { hullFor, PlateHeat } from "./contacts.js";
import { bindBackdrop } from "./backdrop.js";

const cavities = new WeakMap();
const materials = new WeakMap();
const motions = new WeakMap();
const impacts = new WeakMap();
const pos = new Vector3(), rot = new Quaternion(), scale = new Vector3();

function cavity(geometry, shape) {
  if (cavities.has(geometry)) return cavities.get(geometry);
  const vertices = geometry.attributes.position, indices = geometry.index;
  const count = indices?.count ?? vertices.count;
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  let radius = Infinity;
  const faces = [];
  for (let i = 0; i < count; i += 3) {
    a.fromBufferAttribute(vertices, indices ? indices.getX(i) : i);
    b.fromBufferAttribute(vertices, indices ? indices.getX(i + 1) : i + 1);
    c.fromBufferAttribute(vertices, indices ? indices.getX(i + 2) : i + 2);
    const normal = b.sub(a).cross(c.sub(a));
    const area = normal.length();
    if (!area) continue;
    normal.multiplyScalar(1 / area);
    if (normal.dot(a) < 0) normal.negate();
    const distance = normal.dot(a);
    radius = Math.min(radius, distance);
    const face = faces.find(f => f.normal.dot(normal) > 0.9998);
    if (face) face.area += area;
    else faces.push({normal: normal.clone(), area, distance});
  }
  // Narrow strips bevel the physical shell. Keep the full numbered faces for
  // the recessed vessel; use the actual face planes even on the d10.
  const main = faces.sort((a,b) => b.area-a.area).slice(0, Number(shape.slice(1)));
  const planes = Array.from({length:20}, (_, i) => {
    const f = main[i];
    return f ? new Vector4(f.normal.x,f.normal.y,f.normal.z,f.distance/radius) : new Vector4();
  });
  let span = 1;
  for (let i=0;i<vertices.count;i++) {
    span = Math.max(span, a.fromBufferAttribute(vertices,i).length()/radius);
  }
  const normals = hullFor(shape).normals;
  const contacts = main.map(f => normals.findIndex(n => n.dot(f.normal) > .999));
  const data = {radius, span:span*1.03, planes, contacts, count:main.length};
  cavities.set(geometry,data);
  return data;
}

// The DSN atlas and bevels stay on the original physics mesh. The fragment
// shader composites the interior, front glass and engraving in optical order.
export function applyCoreMaterial(mesh, kind, dice3d, anatomy = null) {
  const base = mesh.material;
  const shape = mesh.shape;
  cavity(mesh.geometry, shape);
  let material = materials.get(base);
  if (!material) {
    material = new ShaderMaterial({
      name: `Living Core / ${kind}`,
      uniforms: {
        faceAtlas: {value: base.map}, coreRadius: {value: 1}, fade: {value: 1}, skullMap: {value: anatomy},
        fluidField: {value: null}, waterLevel: {value: 0}, gridSpan: {value: 1},
        eyeCenter: {value: new Vector3()}, veinHeat: {value:new Float32Array(20)},
        hasBoard:{value:0},boardMap:{value:null},boardRegion:{value:new Vector4()},
        worldDie:{value:new Vector4()},worldToClip:{value:new Matrix4()},
        interiorRotation: {value: new Vector4(0,0,0,1)}, swirlPhase: {value:0},
        bloomPass: {value: 0}, planes: {value: []}, planeCount: {value: 0}
      },
      defines: kind === "eye" ? { WATCHER: 1 } : kind === "skull" ? { OSSUARY: 1 } : {},
      vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: kind === "eye"
    });
    material.userData.system = base.userData.system;
    material.emissive = new Color(kind === "eye" ? 0xff790d : kind==="skull"?0:0x30dfcd);
    material.mixer = new AnimationMixer(material);
    material.onBeforeRender = function (renderer, scene, camera, geometry, die) {
      const u = this.uniforms;
      const chamber = cavity(geometry, shape);
      const radius = chamber.radius * (kind === "eye" ? .88 : 1);
      u.coreRadius.value = radius;
      u.planes.value = chamber.planes;
      u.planeCount.value = chamber.count;
      u.fade.value = this.opacity;
      u.bloomPass.value = dice3d.DiceFactory.realisticLighting ? dice3d.uniforms.globalBloom.value : 0;
      die.matrixWorld.decompose(pos, rot, scale);
      bindBackdrop(u,dice3d,renderer,camera,pos,radius*Math.abs(scale.x));
      if(kind==="skull"){this.uniformsNeedUpdate=true;return;}
      let state = motions.get(die);
      if (!state) motions.set(die, state = new Reservoir(chamber, kind === "eye"));
      state.sample(pos, rot.normalize(), radius * Math.abs(scale.x), dice3d.uniforms.time.value);
      u.fluidField.value = state.field;
      u.waterLevel.value = state.level;
      u.gridSpan.value = state.span;
      u.eyeCenter.value.copy(state.eye);
      const q = state.pearls?.rotor ?? state.eyeTurn;
      if (kind === "eye") {
        let heat = impacts.get(die);
        if (!heat) impacts.set(die, heat = new PlateHeat());
        if (die.sim || die.userData?.persistent) heat.update(die, dice3d, dice3d.uniforms.time.value);
        for (let i=0; i<chamber.count; i++) u.veinHeat.value[i] = heat.heat[chamber.contacts[i]] ?? 0;
      }
      u.interiorRotation.value.set(q.x,q.y,q.z,q.w);
      u.swirlPhase.value = state.pearls?.phase ?? 0;
      // DSN shares a face atlas/material between equal dice, even in one draw list.
      this.uniformsNeedUpdate = true;
    };
    base.addEventListener("dispose", () => {
      material.dispose();
      materials.delete(base);
    });
    materials.set(base, material);
  }
  mesh.material = material;
}
