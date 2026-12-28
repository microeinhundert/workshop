# Where code goes

- **Runtime module `Perihelion`** (`Source/Perihelion/`): what the game needs, the stage actor and its components, the space conversion and the shader folder's mapping. A header that another module includes goes in `Public/`, everything else in `Private/`.
- **Editor module `PerihelionEditor`** (`Source/PerihelionEditor/`): what only the editor runs, the Generator above all. It depends on the runtime module, never the other way round, so a game build carries no editor code.
- **One type per file**, the file named after the type without its prefix (`PerihelionGenerateCommandlet.h` for `UPerihelionGenerateCommandlet`, `StageSpace.h` for `Perihelion::StageSpace`), as the repository keeps one concern per module.
- **Shaders** in `Shaders/`: what passes the test for HLSL ([Building with the engine](building.md#the-engines-system-for-each-job)), a file for each thing it computes, written as [HLSL](hlsl.md) says and included by materials as `/Project/Perihelion/<File>.ush`, the virtual folder the runtime module maps at startup. The folder holds:
  - **pictures**: the LED screens' content, layer by layer (`StageScreenLayer.ush` and the generators), the texture it is drawn into as whatever shows it or is lit by it reads it (`StageScreenAtlas.ush`), and the small screens and light sources;
  - **light in the air**: the haze, the moving heads' shafts with the images and the lenses they come from, the lasers and the dust (`StageBeam.ush`);
  - **effects**: the CO2 jets' fog and the plumes a beam crosses, and the puffs, flames and sparks a particle's sprite draws (`StageJet.ush`);
  - **the pass** that traces how far each light runs before it meets something (`LightReach.usf`), the one shader no material includes;
  - **what they share**: the show's state and the hash every material includes (`ShowState.ush`, `PerihelionCommon.ush`), and the layouts the C++ reads as well (`…Layout.ush`), so the two cannot drift apart.

  An expression of a few lines that one material alone uses stays in the C++ that builds the material, as a raw string.
