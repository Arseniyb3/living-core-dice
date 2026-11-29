import {Data3DTexture, LinearFilter, RGFormat} from "../dice-so-nice/libs/three.module.min.js";

let cached;
async function decodeVolume() {
  const image = new Image();
  image.src = new URL("./assets/skull/skull.png", import.meta.url).href;
  await image.decode();
  const tiles = 13, size = image.width / tiles;
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = size;
  const ctx = canvas.getContext("2d", {willReadFrequently: true});
  const voxels = new Uint8Array(size ** 3 * 2);
  for (let row = 0; row < tiles; row++) {
    ctx.drawImage(image, 0, row * size, image.width, size, 0, 0, image.width, size);
    const pixels = ctx.getImageData(0, 0, image.width, size).data;
    for (let col = 0; col < tiles; col++) {
      let dst = (row * tiles + col) * size * size * 2;
      for (let y = 0; y < size; y++) {
        let src = 4 * (y * image.width + col * size);
        for (let x = 0; x < size; x++, src += 4) {
          voxels[dst++] = pixels[src];
          voxels[dst++] = pixels[src + 1];
        }
      }
    }
  }
  const texture = new Data3DTexture(voxels, size, size, size);
  texture.format = RGFormat;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

export function skullVolume() {
  return cached ??= decodeVolume().catch(error => { cached = null; throw error; });
}
