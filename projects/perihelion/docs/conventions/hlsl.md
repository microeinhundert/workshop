# HLSL

The shaders of `Shaders/` and the HLSL texts of the C++ that builds the materials follow the conventions of the C++ wherever the language allows, so a reader moves between the two without changing habits; where the engine forces another form, the rule says so. `npm run -s shaders` holds both to what a tool can see of them, and fails on any problem it lists. It compiles nothing: `npm run unreal:global-shaders` and `npm run unreal:generate` do ([Gates](../agents/gates.md)).

## The file and its includes

- **Every file opens the same way**: `#pragma once`, the includes, a doc comment that says what the file holds, standing apart from the first declaration, then the declarations. A material and several shaders may include a `.ush` at once, which its guard is for; a `.usf` is compiled and never included, and has none. The file is named in PascalCase after what it computes (`StageLed.ush`).
- **Include what you use**, by the whole path the engine finds it under (`/Project/Perihelion/StageHaze.ush`): the engine's shaders first, in the order its own shaders take them, since some rely on what stands above them, then the stage's, sorted by name. A shader that leans on what another one includes, or on the two files every material includes (`PerihelionCommon.ush`, `ShowState.ush`), breaks as soon as it is used elsewhere. A shader whose text the C++ compiles too has its includes between `#ifndef __cplusplus` and `#endif`, since the C++ knows no virtual folder, and the C++ includes them itself.

## Names, constants and parameters

- **A global name starts with `Stage`**, a struct's with `FStage`: the shaders share one scope with the engine's, and the materials' texts call them by their bare names. The two files every material includes start theirs with `Perihelion`. A `…Layout.ush` starts them with neither, since the C++ reads it inside a namespace of its own, nor does a `.usf`, whose names no other file sees.
- **Names are the C++'s**: whole words in PascalCase, no single letters and no shortened ones, and a boolean starts with `bIs`, `bHas` or `bShould`. A sampler follows its texture and is named after it (`Air`, `AirSampler`): the engine names the sampler of a material's input so.
- **A constant is a `static const`** in PascalCase, with a type, as a `constexpr` is in the C++. A macro, in `SCREAMING_SNAKE_CASE`, stays only for a number an `#if` reads, as a material's prologue does to hold the shader's count to the C++'s. A buffer that shared text reads is declared beside that text, and the pass of every `.usf` that includes it binds it.
- **A parameter is plain and a result returned**: every parameter is passed by value, with no `in`, `out`, `inout` or `const`, and a function that makes several things returns them in a struct (`FStageCorona`), so a call shows what it changes. The entry of a `.usf` takes and answers what the engine asks of it.

## Locals, numbers and statements

- **`const` for every local** nothing writes again, each declared alone, as the C++'s lint asks.
- **`float`, never `half`.** On the stage's GPUs a `half` is a real 16-bit number (`bSupportsRealTypes` of Metal SM6 and of Vulkan SM6): 20 m into the hall its steps are over a centimetre, and `1e-9`, which keeps a divisor from zero, is zero. The engine's own functions that read a texture answer a `half` in a pixel shader, which is enough for the light of an image; a volume whose channels are places or ways is read through its own method (`Air.SampleLevel`), which answers a `float`.
- **Numbers in one form**: a float has digits on both sides of its point (`0.5`, `1.0`), one with an exponent stands bare (`1e-4`), and none has a suffix.
- **One form of each expression**: a number is turned into another type by its constructor (`int(round(Act))`), a counter steps before its name (`++Index`), a square is `Square(…)`, as `FMath` calls it, and no conditional stands inside another.
- **No `else`.** A choice among named kinds is a `switch` over small functions, one of two values a `?:`, `lerp`, `min` or `max`. An `if` stays where it saves work, as a march through the air or the read of a texture does, or where it guards a bound, a division or a write: it returns, or stands alone. Where each side of a choice is costly, both stand in a function of their own whose `if` returns the first, since a compiler may work out both values of a `?:`. An `#else` of the preprocessor chooses text and is no such branch.
- **A block has braces and room**: every `if` and loop has its braces, and an empty line parts a block from the statements beside it.

## HLSL in the C++

- **HLSL in the C++** is a raw string that says so, `R"hlsl(…)hlsl"`, and a number the C++ knows reaches it as an input of the expression, never through a `%f`: clang-format reads one as a remainder. Only a single line, and the lines a loop prints, are plain strings.

## What a reader holds

What no tool sees, a reader holds: one function per concern, and names in the design's words; the constants a whole file shares first and one that a single function uses right above it, as HLSL reads from the top down; an empty line where one step of a function ends and the next begins; and the parts of an expression that a C++ string holds without a `;`, which nothing tells from other text.
