import {BufferGeometryLoader} from "../dice-so-nice/libs/three.module.min.js";

const objects=new Map(),loader=new BufferGeometryLoader();
export function sculpture(name){
  if(!objects.has(name)){
    const url=new URL("./assets/sculpt/"+name+".json.gz",import.meta.url);
    const pending=fetch(url).then(async response=>{
      if(!response.ok)throw Error("Living Core Dice: "+name+" ("+response.status+")");
      const bytes=new Uint8Array(await response.arrayBuffer());
      const blob=new Blob([bytes]);
      const reader=bytes[0]===31&&bytes[1]===139?new Response(blob.stream().pipeThrough(new DecompressionStream("gzip"))):new Response(blob);
      return loader.parse(await reader.json());
    }).catch(error=>{objects.delete(name);throw error;});
    objects.set(name,pending);
  }
  return objects.get(name);
}
