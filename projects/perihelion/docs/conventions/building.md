# Building with the engine

The stage is built with the engine's own system for each job (ADR 0038); the design sheet says what a thing is, never how the code computes it.

## The engine's system for each job

- **Geometry Script first.** A mesh is built from its design dimensions with the Geometry Script library on a `UDynamicMesh` (`UGeometryScriptLibrary_MeshPrimitiveFunctions` and its siblings), then GeometryCore's operators where the library lacks something, and saved through `MeshAssetWriter`; hand-written vertex and index arrays are a review finding.
- **Material graphs first.** A surface is a material expression graph or a material function built in code, with an instance per finish and a texture baked by the Generator where a pattern is a texture. No surface computes its own lighting: lights and Lumen light it.
- **HLSL by one test**, asked in this order; the first yes decides:
  1. Does a system of the engine make it, close enough for what a View sees? Then that system does (a light's pool, a shadow, the fog, a particle's flight), and a capture shows whether it is close enough: the moving heads' shafts are HLSL because the fog's own scattering is coarser than their edges and blind to gobos.
  2. Is it what a surface is made of: values, textures and the nodes that mix them? Then it is a graph, and a pattern that stands still is a baked texture.
  3. Is it a formula run for each pixel or vertex, which a graph could only spell out node by node? Then it is HLSL: a picture that moves with the show, light summed along the view ray through the air (a shaft, a laser, a jet's fog), a loop over plumes, lights or samples, a shape drawn on a quad (a mote, a puff, a spark), or a pass of its own.

  What such a formula lights in the air it takes from the same numbers as the light that draws the pool, so the two agree.

- **The engine's types and systems.** Vectors, rotations and colours are `FVector`, `FRotator`, `FQuat` and `FLinearColor`, maths is `FMath`; a beam is a spot light in volumetric fog, haze, dust, jets and pyro are Niagara, and the image is a cine camera's with the post-process volume.
- **Fixed seeds.** Variety comes from an `FRandomStream` with a fixed seed, so every run builds and plays the same.

## Measurements and the desk's words

- **Design measurements** are written in the stage plan's frame (metres; across the stage, up, toward the audience), as the design sheet of [`docs/design-sheet.md`](../design-sheet.md) gives them, and pass through `Perihelion::StageSpace` once (ADR 0035); angles are degrees.
- **The show in a desk's words.** A fixture has pan and tilt (degrees), dimmer (0 to 1), colour (linear), zoom (beam angle, degrees) and strobe; a rail and a flown batten have a height and a roll; a laser bank has a pattern.

## Assets

- **No Blueprints and no hand-edited assets.** Everything under `Content/` is written by the Generator from C++ (ADR 0034), so a change is a reviewable diff and a fresh checkout rebuilds the same stage. A Blueprint subclass, a material graph drawn in the editor or a level saved by hand is a review finding.
- **The Generator is reproducible**: the same source writes the same assets, with stable GUIDs, so regenerating is never a change.
