# Screen content: a visual program the stage draws live, and what a library is measured by

What stands behind the screen model that [ADR 0042](../adr/0042-the-screens-are-drawn-into-one-atlas-at-a-texel-to-two-leds.md) and the generators (`apps/stage/Shaders/StageGenerators*.ush`) carry, kept for what is still open: a generator an agent sends as a program (#2569) and the library of presets (#2568). Read in December 2026 from the engine's source, the tools' manuals and Apple's pages; no GPU time was measured, so every cost is an estimate.

## A visual program (#2569)

### What the engine can do at run time

- **A material can be compiled while the game runs only in the editor's binary**, which `unreal:game` starts. It is asynchronous (`MaterialShared.cpp:3782-3850`), and the surface is drawn with the default grey until it is done (`MaterialRenderProxy.cpp:871-894`). A cooked game cannot: "Can't compile … with cooked content, will use default material instead" (`MaterialShared.cpp:3297-3318`).
- **A global shader's compile blocks on Metal** (`ShaderCompiler.cpp:5225-5244`), so a fixed compute shader is built once at the start and nothing live goes that way. The first use of a pipeline state is a second, synchronous compile; `PipelineStateCache::PrecacheComputePipelineState` asks for it ahead.
- **Niagara and ComputeFramework** compile through the same editor-only path.
- **The engine ships an interpreter itself**: `PhysicsFieldEval.ush` loops over nodes in a buffer, switches on their type and keeps results on a stack.

### What comparable systems do

- **[ISF](https://docs.isf.video/ref_json.html)**: GLSL with a JSON header that declares inputs with a default, a least and a most. The host compiles it; nothing bounds its cost.
- **[Hydra](https://github.com/hydra-synth/hydra-synth/blob/main/src/glsl/glsl-functions.js)**: chains of functions of five types (source, place, colour, combine, and one picture that bends another's place). Small, composable and enough for live shows: the best model for the operators.
- **Resolume Wire, MadMapper, Notch, TouchDesigner**: a node graph or shader text, always compiled, with no bound on cost in their manuals.
- **Data drawn by a fixed program**: Keeter's [MPR](https://www.mattkeeter.com/research/mpr/) interprets an expression's bytecode on the GPU, [7,866 expressions at 1024 × 1024 in 3.9 ms on a Tesla V100](https://www.mattkeeter.com/projects/prospero/), after interval arithmetic had shortened the program 200-fold in each region.
- **Apple** advises both ([WWDC 2023](https://developer.apple.com/videos/play/wwdc2023/10127/)): draw with a generic shader fed by a buffer and switch to the specialised one when its compile is done. In its example the generic took 58 ms and the specialised 12.5.

### The candidates

| Form                                                                               | Cost of a layer at half pitch       | Bounded and checked before it draws                                | Stall                                |
| ---------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------ | ------------------------------------ |
| a. Bytecode of small maths in a fixed shader                                       | .4 to 1.0 ms                        | exactly: a straight line, so the cost is the sum of its operations | none                                 |
| b. Combinators as data (shapes, repeats, fields, palettes)                         | .2 to .5 ms                         | exactly, but it says only what the combinators foresee             | none                                 |
| **c. A typed graph as data, of coarse and small operators, flattened to a's tape** | .3 to .6 ms for 24 to 40 operations | exactly                                                            | none                                 |
| d. HLSL text compiled in the background                                            | .06 to .13 ms                       | not decidable; a bad one can hang the GPU                          | seconds, and never in a cooked build |
| e. HLSL generated from c                                                           | as d                                | as c, which was checked                                            | c draws until it is ready            |

### The proposal

**Form c, with e as a later speed-up.** No program may stall a frame, read outside its inputs or reach the engine, which free HLSL cannot be held to and a straight tape can. It works in every build and shows on the next frame, and a flat list of named nodes is what an agent writes well and what a fault can point into.

- **The language.** Nodes in order, each reading constants, inputs, parameters or earlier nodes, so no cycle, recursion or loop exists. A value is a number, a pair or a colour. Inputs: the place, the time as a cycle, the panel, the LED. Operators: place (move, rotate, zoom, mirror, tile, polar, fold, bend), fields (circle, box, polygon, segment, star and how they join; [exact forms](https://iquilezles.org/articles/distfunctions2d/)), noise and hashes in whole numbers, shaping (stroke, fill, glow, wave, ease), maths that is total (a zero divisor gives 0), colour, a stored SVG, and a group repeated 2 to 16 times with an index, unrolled by the check.
- **The check**, before anything is stored: names and types, at most 128 nodes after unrolling, 16 live values and 12 reads of noise (judgement; the weights need one measured run). A refusal names the place: `Program.Nodes[5].In[1]: no parameter "Widht"; did you mean "Width"?`
- **The compile** moves everything that does not depend on the place to one evaluation a frame on the processor, in double precision, where the phasers land too.
- **The library is written in the language but not interpreted**, which would cost four to five times as much for pictures known ahead: the Generator writes HLSL from it, and a Spec holds both drawings to a tolerance. Two or three costly ones, such as the Corona with its five reads of noise, may stay native operators.

**To prove first:** a compute shader with 12 of the operators against the same picture compiled, in `unreal:bench`. Over 1 ms at half pitch, only coarse operators stay (form b).

**Open:** how a stroke knows how fast its field changes from texel to texel, without which thin forms crawl (a bound on each field's slope carried through the graph is a design without a prototype), and the game thread's share of a live material compile.

## The library (#2568)

- **How a VJ library sorts what it sells**, packs of [Resolume's shop](https://resolume.com/footage/styles): Abstract 137, Glow 73, Minimal 69, Geometric 50, Lines 25, Glitch 22, Fractal 20, Particles 18, Black and white 18, Technology 18, Fluid 16, Pattern 16, Tunnel 12, Cosmic 10. Characters, faces, city drives, text and film, the larger part of such shops, need files.
- **"Reads as content" is judgement throughout.** One shop's tags and the tools' own generators ground it; no designer's account or set list was read.
- **The equaliser forms are decoration on the beat**, since the pictures take no sound; they are not to be called an equaliser.
- **A picture that drives fixtures** (grandMA's [Bitmap](https://help.malighting.com/grandMA3/2.3/HTML/bitmap.html), MagicHD and disguise have it) is one step from the atlas, and an issue of its own.
