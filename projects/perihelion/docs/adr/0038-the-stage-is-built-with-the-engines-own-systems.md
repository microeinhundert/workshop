# The stage is built with the engine's own systems

- Status: accepted
- Date: 2026-12-20
- Issue: #2317

## Context

The stage's first foundation did by hand what the engine does: it had its own primitives, curve sampling, triangulation and random sequence, planned hand-shaded beams on additive cone meshes, kept the show in shader parameters, and tested vertex counts and index order. The owner rejected that approach: the stage is to be built with Unreal Engine, not to be another renderer's code running inside it.

Unreal 5.9 has a system for each of those jobs: procedural modelling (Geometry Script), physically based materials, real lights with volumetric fog, Niagara, cine cameras and the post-process volume. What the stage needs from its own sources is what it is; how that comes about is the engine's.

## Decision

The stage is described once, as a design, and each part of it is built by the engine's own system for that job.

- **What the design says**: what stands where, how large it is, what shape, what it is made of and what colour, in metres in the stage plan's frame; how the show moves (which fixtures point where, in which colour, how bright, at which beat; what the screens show; when pyro and jets fire); how it looks from the eight Views. The numbers are written down once, in the design sheet of [`docs/design-sheet.md`](../design-sheet.md).
- **What the stage does not write for itself**: primitives, curve sampling, triangulation or a random sequence of its own; its own lighting (hand-shaded light, fake reflections and probes, additive cone meshes for beams, sprite and point clouds, shader fog, a hand-written grade).
- **What builds it**: the engine's own system for each job.
  - Geometry: the Geometry Script library on dynamic meshes (boxes, rounded boxes, cylinders, revolves, sweeps, extrusions, bevels, booleans, UVs and material ids), GeometryCore operators where it lacks something, saved as Nanite static meshes; a shape is specified by its design dimensions, with the detail the engine affords.
  - Surfaces: material expression graphs and material functions built in code, one material slot per finish with a material instance each, textures baked by the Generator where a pattern is a texture; Custom HLSL only where a graph cannot say it (generative screen content). Light comes from lights and Lumen, never from the material.
  - Light: spot lights in physical units under MegaLights, with cone angles and light functions or IES profiles; beams are the lights' own scattering in volumetric fog.
  - Air and effects: exponential height fog with volumetric fog, local fog volumes, and Niagara for haze, dust, CO2 jets, pyro and sparks.
  - Animation: component transforms, instanced meshes with world position offset for the crowd, skeletal meshes and the engine's IK for a figure.
  - Camera and image: cine camera actors with real lens values and the post-process volume.
  - Randomness: `FRandomStream` with fixed seeds, giving the density and variety the design asks for.
- **The show** is the stage's own model in a lighting desk's vocabulary (a fixture's pan and tilt in degrees, dimmer, colour, zoom and strobe; a rail's or batten's height and roll; a laser's pattern; pyro and CO2 cues; the clock), in Unreal's types; the built-in show is a program on that model.
- **Coordinates**: a design measurement is written in the stage plan's frame (metres; across the stage, up, toward the audience) and converted to Unreal's world once, through `StageSpace` (ADR 0035); angles are degrees.
- **The line**: the design says what something is (its size, place, colour, motion, look), and the engine decides how it is computed. An algorithm belongs to the design only where it is what the audience sees: a screen's pattern, the choreography's timing.

## Considered options

- **A renderer of the stage's own inside the engine.** The first foundation: hand-written geometry, shading and fog in C++ and HLSL. Rejected: it keeps the limits of a far simpler renderer inside an engine that has none of them, spends the work on tessellation, index order and random sequences no viewer can see, and leaves the engine's own lighting, fog, materials and effects unused or fighting a second, hand-written version of each.
- **A hybrid**: the engine's rendering, but geometry, shaders and the show written by hand. Rejected: the hand-written parts still drive the design (their tessellation and parameters decide what the engine may do), the beams and dust would be lit twice, and every package would have to decide afresh where the line runs.
- **The engine's systems throughout** (chosen): one rule for every package, each job done by the engine's system for it, from the numbers of one design sheet.

## Consequences

- Tests assert design facts and behaviour with tolerances a viewer could see (millimetres, tenths of a degree, 1/255 of a colour), never vertex counts or index order: the LED wall is 26 by 17 m, centred 10 m up and 16.9 m upstage; there are 384 fixtures; at 16.5 s the show is at beat 35.2 of act 1, in the phrase whose cue will aim the fixtures in a halo under the gel 69ffdf. The looks are judged View by View on captures.
- The first foundation's hand-written geometry and its Specs are removed. `GeneratorStep`, `GeneratorContext`, `MeshAssetWriter`, `MaterialAssetWriter`, `StageSpace`, `StagePart`, `StageAssets`, `ShowParameters` and `Finish` stay.
- Everything in the code is named after what it is in the design, and a comment says what a thing is ([`CONVENTIONS.md`](../../CONVENTIONS.md) and [Comments](../../CONVENTIONS.md#comments)).
- ADR 0035 (the space) and ADR 0036 (the rendering) are amended by this one.
