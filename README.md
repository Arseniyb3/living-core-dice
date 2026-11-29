# Living Core Dice

![Six Living Core dice sets rolling across a stone battle map in Foundry VTT](media/tabletop-roll.gif)

Six free animated dice sets for Foundry VTT and Dice So Nice. Each set includes a d4, d6, d8, d10, d12, d20 and percentile d100. The numbers are engraved to suit the material, from chisel marks in steel to tiny numerals in the heart of a flower.

- **Abyssal Eye** holds a floating monster eye. Its pupil bends across the facets as the die tumbles, then drifts back to look at you.
- **Living Phosphor** is a die made of translucent turquoise liquid. Pearly currents keep swirling for a moment after it lands.
- **Cinderplate** has blackened steel plates and chisel-cut numbers. The edges that strike the table glow orange, then cool.
- **Silkbound Cocoon** carries a roaming wolf spider over a web full of spiderlings. A hard landing shakes the threads and sends some of the brood skittering across the table.
- **Court of Pollen** is a hollow tangle of roots, moss and anemones. Each flower carries a number at its center. The petals flex on impact and a little pollen drifts down.
- **Bone Reliquary** holds a skull in clear resin. Deep red layers tint the bone as the die turns.

## Installation

1. Install **Dice So Nice** (6.2.9 or later).
2. From the Foundry setup screen, open **Add-on Modules → Install Module**. Paste the following address into **Manifest URL** and click **Install**.

   ```text
   https://github.com/Arseniyb3/living-core-dice/releases/latest/download/module.json
   ```

3. Open your world and enable both modules in **Manage Modules**. In the Dice So Nice appearance settings, pick a set under **Dice System**.

Tested with Foundry VTT 14.363 and Dice So Nice 6.2.9. Set names are available in English and Russian. Roll in a scene to see the map refracted through the transparent dice.

Have an idea for another set or spotted a bug? [Open an issue](https://github.com/Arseniyb3/living-core-dice/issues).

## Models and materials

The bark and petal shaders follow the grain of each branch and the veins of each flower. The wolf spider's leg markings follow its joints as it walks. Its long guard hairs are modeled individually. The smaller spiders use color, height and normal maps baked from the same sculpt. A d20 uses 21,872 triangles per color pass for Court of Pollen and 26,424 for Silkbound Cocoon, including the instanced brood and effects.

[Flowering d20 in Blender](https://github.com/Arseniyb3/living-core-dice/releases/download/v1.12.0/grove.blend) · [Wolf spider in Blender](https://github.com/Arseniyb3/living-core-dice/releases/download/v1.12.0/wolf.blend) · [Spider close-up](https://github.com/Arseniyb3/living-core-dice/releases/download/v1.12.0/patrol.webp)

Cinderplate's numbers are drawn as individual cuts. The other sets use letterforms from [Cinzel](https://github.com/google/fonts/tree/main/ofl/cinzel), [Fraunces](https://github.com/google/fonts/tree/main/ofl/fraunces), [Alegreya](https://github.com/google/fonts/tree/main/ofl/alegreya) and [Grenze](https://github.com/google/fonts/tree/main/ofl/grenze).

The Bone Reliquary skull is adapted from BoneHub anatomical scans. [Sources, attribution and CC BY 4.0 license](assets/skull/CREDITS.md)
