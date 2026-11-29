import { DiceSystem } from "../dice-so-nice/api.js";
import { applyCoreMaterial } from "./material.js";
import { applyArmor } from "./armor.js";
import { applySculpture } from "./spider.js";
import { skullVolume } from "./anatomy.js";
import { SettlingPollen } from "./bursts.js";
import { woodlandMaps } from "./woodland.js";
import { sculpture } from "./sculpt.js";
import { wolfCoat } from "./spiderlings.js";

const shapes = [4, 6, 8, 10, 12, 20, 100];
const kinds = new Map([
  ["living-core-watcher", "eye"],
  ["living-core-phosphor", "liquid"],
  ["living-core-blackplate", "armor"],
  ["living-core-weaver", "spider"],
  ["living-core-fey", "fairy"],
  ["living-core-ossuary", "skull"]
]);

function labels(sides, kind) {
  const count = sides === 100 ? 10 : sides;
  return Array.from({length: count}, (_, index) => {
    const n = index + 1;
    let mark = String(n);
    if (sides === 10) mark = String(n % 10);
    if (sides === 100) mark = n === 10 ? "00" : String(n * 10);
    const placement = sides === 4 ? "tip" : sides === 6 ? "square" : [8,20].includes(sides) ? "triangle" : "face";
    const prefix = kind === "eye" ? "" : kind + "/";
    return `modules/living-core-dice/marks/${prefix}${placement}-${mark}.png`;
  });
}

Hooks.once("diceSoNiceReady", dice3d => {
  // With dice hidden DSN fires this hook synchronously, then initializes its
  // effect registry in the same turn.
  queueMicrotask(()=>dice3d.addSFXMode(SettlingPollen));
  const ru = game.i18n.lang.startsWith("ru");
  const names = ru ? ["Око Бездны", "Живой фосфор", "Угольный латник", "Шёлковый кокон", "Двор пыльцы", "Костяной реликварий"] : ["Abyssal Eye", "Living Phosphor", "Cinderplate", "Silkbound Cocoon", "Court of Pollen", "Bone Reliquary"];
  let index = 0;
  for (const [id,kind] of kinds) {
    const name = names[index++];
    dice3d.addSystem(new DiceSystem(id, name, "default", "Living Core Dice"));
    dice3d.addColorset({
      name: id, description: name, category: "Living Core Dice", visibility: "hidden",
      background: "#000000", foreground: "#ffffff", outline: "none", edge: "#00ff00",
      texture: "none", material: kind==="armor"?"metal":"plastic", font: "Arial"
    });
    for (const sides of shapes) {
      const preset={type:`d${sides}`,system:id,colorset:id,labels:labels(sides,kind)};
      dice3d.addDicePreset(preset);
    }
  }

  // The DSN 6.2 material hook receives the shared material before the mesh exists.
  // Its factory is shared by the throw engine, persistent dice and the settings preview.
  const factory = dice3d.DiceFactory;
  const create = factory.create;
  factory.create = function (scope, type, appearance, ...rest) {
    const pending = create.call(this, scope, type, appearance, ...rest);
    const kind = kinds.get(appearance.system);
    if (!kind || appearance.isGhost || !shapes.some(s => type === `d${s}`)) return pending;
    return pending.then(async mesh => {
      if (mesh?.material?.map && mesh.material.userData.system === appearance.system) {
        if(kind==="armor")applyArmor(mesh,dice3d);
        else if(kind==="fairy"){
          const [maps,wood,moss]=await Promise.all([woodlandMaps(),sculpture(mesh.shape),sculpture(mesh.shape+"-moss")]);
          applySculpture(mesh,kind,dice3d,maps,[wood,moss]);
        }else if(kind==="spider"){
          const [coat,wolf]=await Promise.all([wolfCoat(),sculpture("wolf")]);
          applySculpture(mesh,kind,dice3d,[coat],[wolf]);
        }
        else applyCoreMaterial(mesh, kind, dice3d, kind === "skull" ? await skullVolume() : null);
      }
      return mesh;
    });
  };
});
