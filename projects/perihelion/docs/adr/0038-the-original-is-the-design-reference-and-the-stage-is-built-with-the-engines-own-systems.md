# The original is the design reference, and the stage is built with the engine's own systems

- Status: accepted
- Date: 2026-12-20
- Issue: #2317

## Context

The stage's first foundation (commit `cf8bd42eb`) carried the three.js study `Perihelion.html` into C++ and HLSL: it emulated three.js's primitives, math classes, curve sampling, triangulation and random sequence (`ThreePrimitives`, `ThreeMath`, `OriginalGeometry`, `CatmullRomCurve3`, `Earcut`, `OriginalRandom`), planned to carry the original's shaders function by function and its additive beam cones as meshes, kept the show in the original's uniforms, and tested vertex counts, index order and values against the original's code run in Node. The owner rejected that approach: "Make sure this is a rebuild with unreal engine, not a port of threejs code."

A port answers how the original computes a thing; a rebuild answers what the thing is and lets the engine produce it. Unreal 5.9 has a system for each job the original does by hand: procedural modelling (Geometry Script), physically based materials, real lights with volumetric fog, Niagara, cine cameras and the post-process volume.

## Decision

The original (`apps/stage/reference/Perihelion.html`) and its reference frames are the stage's **design reference**: a description of a stage and a show, read only for what a designer would hand over.

- **What is read from it**: what stands where, how large it is, what shape, what it is made of and what colour, in metres in the stage plan's frame; how the show moves (which fixtures point where, in which colour, how bright, at which beat; what the screens show; when pyro and jets fire); how it looks from the eight Views. The numbers are written down once, in the design sheet of [`docs/rebuild-plan.md`](../rebuild-plan.md), where a reader can check each one against the reference.
- **What is not carried over**: the original's code structure, names, variables, uniforms and call order; any emulation of three.js (its primitives, math, index order, curve sampling, triangulation, colour handling, JavaScript number semantics); its rendering techniques (hand-shaded light, fake reflections and probes, additive cone meshes for beams, sprite and point clouds, shader fog, a hand-written grade); its tessellation, random sequence and exact vertex positions.
- **What builds it**: the engine's own system for each job.
  - Geometry: the Geometry Script library on dynamic meshes (boxes, rounded boxes, cylinders, revolves, sweeps, extrusions, bevels, booleans, UVs and material ids), GeometryCore operators where it lacks something, saved as Nanite static meshes; a shape is specified by its design dimensions, with the detail the engine affords.
  - Surfaces: material expression graphs and material functions built in code, one material slot per finish with a material instance each, textures baked by the Generator where a pattern is a texture; Custom HLSL only where a graph cannot say it (generative screen content). Light comes from lights and Lumen, never from the material.
  - Light: spot lights in physical units under MegaLights, with cone angles and light functions or IES profiles; beams are the lights' own scattering in volumetric fog.
  - Air and effects: exponential height fog with volumetric fog, local fog volumes, and Niagara for haze, dust, CO2 jets, pyro and sparks.
  - Animation: component transforms, instanced meshes with world position offset for the crowd, skeletal meshes and the engine's IK for a figure.
  - Camera and image: cine camera actors with real lens values and the post-process volume.
  - Randomness: `FRandomStream` with fixed seeds, giving the design's density and variety rather than the original's positions.
- **The show** is the stage's own model in a lighting desk's vocabulary (a fixture's pan and tilt in degrees, dimmer, colour, zoom and strobe; a rail's or batten's height and roll; a laser's pattern; pyro and CO2 cues; the clock), in Unreal's types; the built-in show re-creates the original's choreography as a program on that model.
- **Coordinates**: a design measurement is written in the stage plan's frame (metres; across the stage, up, toward the audience) and converted to Unreal's world once, through `StageSpace` (ADR 0035 as amended); angles are degrees.
- **The line**: reading the original to learn what something is (its size, place, colour, motion, look) is rebuilding; reading it to learn how it computes something in order to write the same computation is porting, and is replaced by deciding how Unreal should produce the result. Measured numbers (read, or sampled by running the original) are design data. An algorithm carries over only where it is the design itself: a screen's pattern, the choreography's timing.

## Considered options

- **A faithful port with parity tests.** The first foundation: three.js emulated in C++, the shaders carried over, vertex and pixel parity checked against the original run in Node. Rejected: it keeps every limit of a browser renderer inside an engine that has none of them, spends the work on reproducing tessellation, index order and a random sequence no viewer can see, and leaves the engine's own lighting, fog, materials and effects unused or fighting a second, hand-written version of each.
- **A hybrid**: the engine's rendering, but geometry, shaders and the show carried over from the original's code. Rejected: the carried-over parts still drive the design (the original's tessellation and uniforms decide what the engine may do), the beams and dust would be lit twice, and every package would have to decide afresh where the line runs.
- **The rebuild** (chosen): one rule for every package, each job done by the engine's system for it, and the original's numbers kept as the design they describe.

## Consequences

- Exact vertex and pixel parity with the original is given up. Tests assert design facts and behaviour with tolerances a viewer could see (millimetres, tenths of a degree, 1/255 of a colour): the LED wall is 26 by 17 m, centred 10 m up and 16.9 m upstage; there are 384 fixtures; at 16.5 s the show is at beat 35.2 of act 1, in the phrase whose cue will aim the fixtures in a halo under the gel 69ffdf. The looks are compared View by View against the reference frames ([`docs/comparison.md`](../comparison.md)).
- The first foundation's three.js kernel (`ThreeMath`, `ThreePrimitives`, `OriginalGeometry`, `OriginalMeshDescription`, `CatmullRomCurve3`, `Shape2d`, `Earcut`, `Tessellation`, `MeshAssembly`, `TrussLattice`, `OriginalRandom`) and its Specs are removed. `GeneratorStep`, `GeneratorContext`, `MeshAssetWriter`, `MaterialAssetWriter`, `StageSpace`, `StagePart`, `StageAssets`, `ShowParameters` and `Finish` stay.
- The reference HTML stays vendored for three uses: reading the design, capturing the reference frames, and sampling the choreography (aims, colours, levels at given beats) as design data.
- Nothing in the code is named after three.js, the original or the port, and a comment says what a thing is, never which line of the original it came from ([`CONVENTIONS.md`](../../CONVENTIONS.md)).
- ADR 0035 (the space) and ADR 0036 (the rendering) are amended by this one.
