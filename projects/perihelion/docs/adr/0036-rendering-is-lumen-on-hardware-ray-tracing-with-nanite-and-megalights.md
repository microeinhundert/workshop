# Rendering is Lumen on hardware ray tracing, with Nanite and MegaLights

- Status: accepted, amended by [0038](0038-the-stage-is-built-with-the-engines-own-systems.md) (beams are the lights' scattering in volumetric fog; Niagara for particles)
- Date: 2026-12-20
- Issue: #2341 (spec #2317)

## Context

The stage must look like a real concert and play live, on an M2 Max. Its light must be real too: beams that are light in haze, screens that light the hall and shadows from the moving heads, where a simpler renderer fakes them with additive cones and baked glows. Unreal 5.9 on Metal offers hardware ray tracing, Nanite, Lumen, virtual shadow maps and MegaLights; which of them hold on Apple silicon was researched in [`docs/research/unreal-5.9-on-apple-silicon.md`](../research/unreal-5.9-on-apple-silicon.md), whose "The project configuration" is the source of `Config/DefaultEngine.ini`.

## Decision

- **Metal SM6 only** (`SF_METAL_SM6`, SM5 removed), with hardware ray tracing in full mode for the Mac target.
- **Lumen** for global illumination and reflections, on hardware ray tracing with surface-cache lighting, the fast mode on Apple silicon.
- **Nanite** for every static mesh of the stage, with ray-tracing proxies.
- **MegaLights** for the hundreds of moving heads and washes, shadowed by ray tracing (MegaLights' default shadow method); virtual shadow maps serve the lights MegaLights does not take.
- **TSR** for anti-aliasing and upscaling, no static lighting, no auto exposure (a show sets its own levels, and auto exposure would pump with every blackout and strobe; each View's camera is exposed by its own numbers and ridden with the show, decision 18 of the [design sheet](../design-sheet.md#4-decisions)) and **Substrate off**: its cost buys nothing the stage's metals, glass and screens need.

Each key in the file carries a comment saying why it is set, citing the engine source where its effect is not obvious. Keys the research found deprecated or harmful on the Mac (the ray-traced shadow switch, mesh distance fields, the architecture lines) are left out.

## Considered options

- **Lumen in software ray tracing.** Rejected as the baseline: software tracing works on distance fields, which lose the thin trusses, and the research recommends the hardware path with surface-cache lighting. On the M2 Max both run on the shader cores (Apple's ray-tracing hardware starts with the M3), so the lighting mode and the sample counts are chosen by measurement on the host.
- **Path tracing.** Rejected: not real time.
- **Hand-placed shadowed lights without MegaLights.** Rejected: the design's fixture count would exceed the shadowed-light budget many times over.

## Consequences

- Every frame and performance claim is measured with `npm run unreal:capture -- --perf <seconds>` on the host.
- Measured on the host (issue #2339, the research note's "Answers from the host"): SM6, ray tracing, Nanite, Lumen on hardware ray tracing and MegaLights run on the M2 Max; the shader folder maps once the runtime module loads in `PostConfigInit`; agent-mode captures work. MegaLights' frame time is steady with a few shadowed lights and swings with hundreds, so the score shadows only the fixtures nearest the view; TSR costs 7 ms at 2560 by 1440. These times are macOS 15's; on macOS 27 SM6, ray tracing, Nanite, Lumen and MegaLights run too, and the built stage from the Crane takes 80 ms of the GPU with MegaLights and 207 without (the note's answer 15, #3448).
- Amended by 0038 (2026-12-20): the visible beams are the spot lights' own scattering in volumetric fog (exponential height fog with volumetric fog, lit through MegaLights' volume path, with local fog volumes where the haze thickens), never a second, hand-shaded layer; an additive mesh stand-in for a beam is used only where a capture or a frame-time measurement shows the fog cannot carry it, and that measurement is recorded beside it. Haze, dust, CO2 jets, pyro and sparks are Niagara systems; the image is a cine camera's and the post-process volume's (exposure, bloom, flares, grain, vignette, tone mapping, depth of field), not a post-process material with a grade of its own.
