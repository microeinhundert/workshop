# How shows program screen content: media servers, generators, visual programs, SVG

Research for the LED screens of Perihelion's stage (#2565, for #2564, #2566 to #2569 and #2571). Web sources were read on 2026-12-22; engine sources are Unreal Engine 5.9 under `/Users/Shared/Epic Games/UE_5.9/Engine` (`<E>` below), read and not built. A statement with a link or a file is sourced. **[estimate]** marks arithmetic of this file, **[inference]** what follows from sources without being stated by them, **[judgement]** a designer's or engineer's opinion with no source. Nothing here was measured: no engine, build or bench ran for it.

## Summary

- **The tools agree on the skeleton of #2564**: a unit with exposed parameters, in a bottom-up stack with a level and a blend, effects in order, time in beats, one canvas cut to surfaces. disguise's **Look** is line 4 almost word for word: a referenced stack whose exposed fields each use overrides.
- **Contradicted or to change**: line 3 (four blends are too few: a covering `Normal` and `Max` are missing, and `Mask` needs a direction), line 5 (speed, counts and seeds cannot take a phaser; a crossing needs a type and a start on the beat), line 7 (the photosensitivity limit clamps too), and part of line 1 (true particles and fluids are not pure functions; their stateless forms are) and line 4 (overrides change values, never the arrangement).
- **Trails need no last frame**: an _echo_ draws the same function at earlier beats, so a jump shows what playing shows. No generator of the catalogue needs the last frame.
- **Draw into canvas textures, not in the LED material.** All fixed panels land on one 44-LED-a-metre grid exactly. Canvas: about 2.7 million texels, a quarter of that where the View cannot resolve a diode.
- **#2566's "no loss of frame time" will probably not hold for a full stack** and should become a budget: today's looks shade few pixels at the Floor and the Crane.
- **Catalogue**: 37 generators in 10 styles (section 3); shared parameters and 17 effects (section 4).
- **#2569**: a typed graph sent as data, checked and flattened on the CPU, drawn by one fixed compute shader that interprets coarse operators. The library is written in the same language, but should be _compiled_ from it when the stage is generated, since an interpreter costs several times more.
- **#2571 (SVG)**: the stage parses the text, flattens the paths and draws them from a grid of segments in the drawing's own space: exact at every scale, moving for free, and each element keeps its colour, stroke and id. It does not compile into the program's operators; it is one operator the program can call.

## 0. The screens before the canvas, and what they fix

What stood when this was researched: the content was a function in the LED material, `StageLedContent`, which the canvas has since replaced (`Shaders/StageScreenLayer.ush`, `Shaders/StageScreenAtlas.ush`). Read in `projects/perihelion/apps/stage`: `Shaders/StageLed.ush`, `Source/PerihelionEditor/Private/Surfaces/ScreenMaterials.cpp`, `Source/Perihelion/Private/Venue/VenueLayout.cpp`, `Private/Tests/VenueLayoutSpec.cpp`, `Public/VenueLayout.h`, `Private/Stage/Views.cpp`, `docs/design-sheet.md`.

| Surface                                                                                        | Size              | LEDs at 22 per 0.5 m tile (22.7 mm pitch) |
| ---------------------------------------------------------------------------------------------- | ----------------- | ----------------------------------------- |
| Main wall                                                                                      | 26 × 17 m         | 1144 × 748 = 855,712                      |
| Ten wings, five a side, 2.5 m wide, 17 to 13 m high, 1 m gaps that hold the gap columns' heads | 375 m²            | 726,000                                   |
| Booth front                                                                                    | 9 × 2 m           | 34,848                                    |
| Seven rails' screens, moving                                                                   | 9 × 1 m each      | 121,968                                   |
| Twenty flown battens' screens, front and back, moving and tilting                              | 9 × 1 m, two each | 696,960                                   |
| **All**                                                                                        | 1,258 m²          | **2,435,488**                             |

- **Rated level**: 5,000 nits full white; the show runs at `WallLevel` 0.035, 175 nits. The material already clips each channel at full white (`Graph.Saturate(Content)`) before the master.
- **How content reaches a pixel**: a function in the material (`StageLedContent`) of the plan point where the diode sits (metres across and up, depth left out), the show's clock and the Act's two colours. A panel is a window on one plane, and a moving panel moves its window. The function runs per _rendered_ pixel, and again wherever Lumen captures the screens' surface.
- **One grid fits every fixed panel [estimate, from the layout's constants].** With the origin at the centre line and 1.5125 m up (deck 1.47 m plus half the frame's margin), the edges of the wall (±13 m), the wings (14 + 3.5 _i_ m; feet 0.5 _i_ m higher) and the booth (±4.5 m) all fall on whole multiples of 1/44 m. Rails and battens fit across (±4.5 m round multiples of 5 m) and slide up and down.
- **What a View resolves [estimate].** At 1080p the view renders at about 1400 × 788 before the upscaler. From the Floor (50.9 m from the wall, 54° high) a rendered pixel spans 66 mm, 2.9 LEDs; from the Crane 76 mm, 3.4 LEDs. The main wall then covers about 100,000 rendered pixels. A pattern finer than about 0.15 m is lost in both.
- **Clock**: 128 BPM, 192 beats in 90 s, and `Beat` wraps from 192 to 0.

## 1. How the tools program content

### 1.1 Resolume Arena and Wire

- **Unit**: a _clip_, "any type of media you create your output with": video, still, or a _source_ that generates content ([Clips][r-clips]). Sources share a duration (seconds or beats), scale, position and blend, "but most parameters will be unique to the source" ([Sources][r-sources]).
- **Layers** stack from the bottom. The default blend is **Add**. The manual warns that "3 layers can already be more than enough", that Add with three layers "quickly becomes a white soup", worst on an LED wall, and suggests a Background, Focus and Frame composition ([Layers][r-layers]).
- **Blends**: Alpha (the "Normal" of other tools), Cut, Darken, Multiply, Burn, Lighten, Screen, Dodge, Overlay, Soft Light, Hard Light, Add, Subtract, Difference and more ([Blend Modes][r-blend]).
- **Effects** sit on a clip, a layer, a group or the composition and run in that order; inside a slot they run top to bottom, and "changing the effect order can dramatically change the resulting output". Each effect has its own **opacity and blend** against its input ([Effects][r-effects]).
- **Tempo**: one BPM. 4 beats are a bar, 8 bars a phrase; _Resync_ returns everything synced to the phrase's first beat ([BPM][r-bpm]). **Beat Snap** holds a triggered clip until the next beat, bar, 2 bars and so on ([Clips][r-clips]). Any parameter, a switch or a menu included, can be animated with its time "expressed in beats rather than seconds" ([Parameter Animation][r-anim]).
- **Presets are copies.** An effect preset sets the values once; "when you update a preset, other effects that were set to this preset … don't get updated" ([Effects][r-effects]). A **dashboard** dial can drive several parameters at once, each through its own range ([Dashboard][r-dash]).
- **Transitions** belong to the layer, 0 to 10 s, in any blend or wipe; a clip may override time and blend ([Layers][r-layers], [Clips][r-clips]). Alpha as a crossfade "often leads to dull grey-ish colors in the middle" ([Blend Modes][r-blend]).
- **Mapping**: _slices_ cut the composition (scaled, rotated, masked) for each output ([Input Selection][r-input]). An _input map_ lays the slices as the walls stand on the stage, so content reads right across them; low-pitch tiles are scaled up on the map so the picture keeps its proportions ([Input Maps][r-maps]). Routing a layer straight to a slice bypasses composition blends and effects, and the manual warns against using it to place content ([Slice Routing][r-route]).
- **A desk** drives it over Art-Net: any control can take a DMX channel, with a range and 8 or 16 bits, targeted by position in the grid, by this clip, or by the selected one ([DMX Shortcuts][r-dmx]).
- **Wire** builds sources, effects and _mixers_ (blends) as node graphs, with an ISF node for shader code whose JSON header declares the inputs ([Wire][r-wire], [ISF][r-isf]). Its advice: keep a slider at 0 to 1 and map it onto the "sweet spot" inside ([Integration][r-integ]).
- **Agents**: since 7.26 an MCP server lets an assistant build Wire patches, and "for more complicated stuff it can even write ISF shaders" ([MCP Servers][r-mcp]).

### 1.2 Notch

- **Unit**: a _Block_, one file with no player of its own, run inside a media server as a video source that generates each frame ([Notch Blocks][n-blocks]).
- **Exposed parameters**: nearly any property, listed with name, group, minimum, maximum, default and a **unique ID**. An exposed value is "completely overwritten" by the server; two parameters that share an ID move together ([Exposed Parameters][n-exposed]). Changing the exposed set can shift the server's IDs, so a _DMX Offset_ exists to keep a patch stable ([Expose To Block][n-expose]).
- **Generators** (nodes that make an image): Cells, Flat Colour, Fractal Noise, Gradient, Grid, Hilbert Curve, Noise, Plasma, Polygon, Radial Vortex, Star, Swirl, Tiles, Truchet, Voronoi and others ([node reference][n-nodes]). Fractal Noise offers FBM, Ridged, Marble, Worley, Flow and Warped types with Noise Scale, Lacunarity, Gain, Threshold and Amount ([Fractal Noise][n-fractal]); Truchet has Resolution, Thickness, Rounded, Seed, Style ([Truchet][n-truchet]). All take a colour, a blend amount and mode, and many a **colour ramp**.
- **Determinism is a setting**: _Locked To Timecode_, "the same time will always yield the same result", or _Running_ ([Plasma][n-plasma]).
- **Feedback** overlays the previous frame, with a count of _ghosts_, their feedback and an offset, scale and rotation per pass ([Frame Feedback][n-feedback]).
- **Code**: _Editable Code_ takes HLSL that returns a distance, with three free parameters; the text is inserted into a larger function and may not define functions ([Editable Code][n-code]).

### 1.3 disguise Designer

- **Unit**: a _layer_ on a track, in the categories content, generative, effects, control and previsualisation ([Layer Categories][d-types]). Generative layers: Bugs, Chevron, Colour, Gradient, Notch, Radar, RGBColour, Readout, Scan, Strobe, Tennis, Testpattern, Text, TrackingMarker.
- **Common properties** of most layers: blend mode, brightness, mapping, palette, colour shift ([Common Layer Properties][d-common]).
- **Beats are the unit of speed**: Chevron moves in "pixels per beat" and has Angle, Spacing and Width ([Chevron][d-chevron]). Strobe has Rate "in cycles per beat", Proportion, Attack, Decay, **Cycle** ("0 = all screens flash together, 1 = screens flash in turn"), Randomise and Min brightness ([Strobe][d-strobe]). Radar per beat "depends on the timeline position, so the beam is guaranteed to be at the same position at the start of every beat"; per second it "is not predictable" ([Radar][d-radar]).
- **Compositing**: bottom to top, default **Alpha**, over 20 modes ([Blend Mode][d-blend]). **Mask** and **Luma-Matte** act on "the single layer above" ([Mask Blending][d-mask]).
- **Looks**: "a self-contained … Track of sequenced Layers, built once and reused". Any number of Look Layers _reference_ one Look; the Look exposes chosen fields (its _Personality_), and each user sets its own values. "Editing the Look updates every Look Layer that plays it" ([Looks][d-looks]). "Only the exposed field values differ … The arrangement is shared. To vary the arrangement itself, use a different Look." Playback is _Normal_ (own clock) or _Locked_ ("always follows the Track's playhead") ([Look Layer][d-looklayer]). Looks cannot be nested; _Extract_ copies the layers out with no reference; values recorded for a field that was unexposed stay stored, inactive, and come back with it ([Looks][d-looks]).
- **Mapping**: _Direct_ (one content on one or more screens, crop, fit, stretch or pixel-perfect), _Feed_ (rectangles of a canvas to rectangles of screens, flipped or scaled), _Parallel_ and others ([Mapping Types][d-map]). **Parallel** treats several screens "as a single canvas, projecting one unified image over all assigned surfaces", needs no knowledge of "the empty space between screens", and keeps correct sampling "even across moving surfaces"; it stretches on screens turned away ([Parallel Mapping][d-parallel]). It is what the stage's plan projection does today.
- **A desk**: _Sockpuppet_ treats "all of the layer types as fixture personalities" over DMX, OSC or HTTP, field by field ([Sockpuppet][d-sock]); a layer at brightness 0 is _dormant_ and costs nothing ([Sequencing][d-sockseq]).
- **Transitions**: a crossfade in seconds, or a black-to-white film used as the wipe ([Universal Crossfade][d-cross]).
- **Agents**: an MCP server is built in; the manual says not to connect one to a machine running a live show ([MCP Server][d-mcp]).

### 1.4 TouchDesigner

- **Unit**: a network of operators; TOPs are GPU image operators, generators and filters alike ([TOP][t-top]). A component gets _custom parameters_ with minimum, maximum, default and clamping ([Custom Parameters][t-custom]).
- **Compositing** with some 45 operations (Add, Over, Screen, Maximum, Multiply, Inside, …) ([Composite TOP][t-comp]). **Trails** come from the Feedback TOP, which holds state and has a reset ([Feedback TOP][t-feedback]).
- **Beats**: the Beat CHOP gives a ramp, pulse, sine or count over _n_ beats, with a shift per channel, a random offset and a seed; _Locked to Timeline_ gives the same output after a jump ([Beat CHOP][t-beat]).
- **Noise** by Type, Seed, Period, Harmonics, Roughness, Exponent, Amplitude, Offset ([Noise TOP][t-noise]).
- **Scenes** with fade times come from a palette component ([sceneChanger][t-scene]); shapes over a projection from [kantanMapper][t-kantan]. Shader code goes into a GLSL TOP, compiled when it changes ([GLSL TOP][t-glsl]).

### 1.5 MadMapper

- **Unit**: a _material_, GLSL on the ISF form with declared inputs, "rendered separately on each of the surfaces"; a _generator_ is rendered once into a texture however many surfaces show it. Materials give "extra precision at high resolution, at the expense of rendering speed". The built-in generators are "initially intended for testing and calibration" ([Media Bin][m-media]).
- **The speed problem, named**: multiplying time by a speed slider makes the picture "jump wildly" when the slider moves. A `time_base` integrates the speed instead, optionally synced to the BPM ([Writing Custom GLSL Materials][m-glsl]).
- **Libraries** for colour, noise and 2D distance fields ship with it ([GLSL reference][m-lib]).
- **Scenes** snapshot everything, **cues** only chosen parameters; each has a fade time, a transition type and _Launch Quantize_, which locks it to the beat ([Scenes & Cues][m-cues]). Groups move as one and keep masks and blends inside; a mask surface cuts everything beneath it ([Groups & Masks][m-groups]).
- **Agents**: Mad AI writes a material from a prompt, with sliders for the parameters asked for ([Mad AI][m-ai]).

### 1.6 The lighting desk's side

- **grandMA**: a media server is a "virtual fixture"; "most are configured around a set of (video) layers", some with a master layer ([Media Server, grandMA2][g-server]). grandMA3's own **Bitmap** lays an image or film over the _selection grid_ of any fixtures, with X, Y, Zoom, Aspect, Rotate, R, G, B, a content mode (none, clip, wrap) and a _channel_ list that says which attribute reads the picture between a low and a high value ([Bitmap][g-bitmap]).
- **A layer's DMX footprint, one published in full: ChamSys MagicHD** ([DMX Personality][c-pers]): eight media layers, each of 46 channels by the parameter table (the page's overview says 42), and an output layer. Per layer: intensity; position, scale and rotation (16 bit); mirror/flip; stretch; red, green, blue; a **colour effect with three parameters** (posterise, colourise, mask, key, hue offset, hue filter, invert); blend (**Normal, Add, Subtract, Max**); folder and file; start and end frame; speed; play mode; transition; mask file, opacity and invert; a **physical effect with three parameters**.
- **ProVideoPlayer 3**, the short form: per layer a cue, opacity, blend by index, effects preset, transition and its duration ([DMX Fixture List][p-dmx]).
- **What the desk sees**, then: content by number, a level, a place, a tint, one of a few blends, one or two effect slots with about three parameters, a transition with a time.

### 1.7 Side by side

|                        | Unit             | Default blend | Effects                              | Beat                        | Stored variation                  | Surfaces         |
| ---------------------- | ---------------- | ------------- | ------------------------------------ | --------------------------- | --------------------------------- | ---------------- |
| Resolume               | clip or source   | Add           | ordered, each with opacity and blend | sync, snap                  | preset, a copy                    | slices           |
| Notch                  | Block            | per node      | nodes                                | timecode-locked             | exposed values                    | the host's       |
| disguise               | layer; Look      | Alpha         | layers piped by arrows               | px or cycles a beat         | **Look, live, exposed overrides** | mappings         |
| TouchDesigner          | operator network | chosen        | operators                            | Beat CHOP                   | custom parameters                 | components       |
| MadMapper              | material         | per surface   | surface FX                           | `bpm_sync`, launch quantize | scene, cue                        | surfaces, groups |
| Media server on a desk | file on a layer  | Normal        | 1 or 2 slots, 3 parameters           | the desk's                  | the desk's presets, live          | output layer     |

## 2. The seven lines of #2564 against that

| Line                | Verdict                                         | What to change                                                                  |
| ------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------- |
| 1 Generators        | Confirmed, with a correction                    | Say "stateless": no simulation.                                                 |
| 2 Shared parameters | Confirmed, and better than practice             | A palette of 1 to 5 stops; `Beats` and `Phase` named as the phasers name them.  |
| 3 Layers            | **Contradicted in part**                        | Add `Normal`, `Max`, `Subtract`; define `Mask`; order effects; cap the stack.   |
| 4 Presets           | Confirmed by disguise, contradicted by Resolume | Keep live. Overrides are values only; no nesting; layers are named.             |
| 5 Movement          | **Contradicted in part**                        | No phaser on time, counts, seeds. A crossing has a type, a length and a start.  |
| 6 Mapping           | Confirmed                                       | Mapping belongs to the _use_, not the layer; add fit and a phase across panels. |
| 7 Programming       | **Contradicted in part**                        | The flash limit holds besides the rated level.                                  |

1. **Generators.** Built-in sources exist in every tool. "Each a pure function" is right as a rule and matches Notch's _Locked To Timecode_ and disguise's _Locked_. But fluids and particles are simulations with state in Notch and TouchDesigner. The stage can have fields that _look_ fluid (warped noise) and particles whose place follows from a cell's hash and the beat; it cannot have collisions, attraction or real smoke. An "equaliser" without audio is a decoration: Resolume and MadMapper drive theirs from the music's spectrum ([r-anim], [m-glsl]); the stage has only its beat and `Pulse`.
2. **Parameters.** No tool names parameters alike across its generators beyond placement, blend and tint; the shared set is the proposal's own gain, and an agent profits most. Change "colours" to a **palette**: Notch takes a colour ramp and Resolume a palette that animates by cycling its swatches ([r-anim]).
3. **Layers.** (a) Without a covering blend a dark shape cannot stand before a bright field; disguise and MagicHD default to it. (b) MagicHD's four (Normal, Add, Subtract, Max) are the practical floor. (c) `Max` avoids the white soup and suits overlapping lines. (d) `Mask` means "the one layer above" in disguise and "everything beneath" in MadMapper: pick the latter and say so. (e) Cap at **four layers**: Resolume's own advice is three, and a crossing doubles it. (f) Effects are an ordered list, each with a wet level.
4. **Presets.** Live reference is disguise's Look and every desk's preset. Take three more rules from Looks: a use overrides values and never adds, drops or reorders layers; presets do not nest; an override whose target vanished stays stored and inactive. Name the layers in a preset, so an override addresses `Layers.Rings.Count` and survives a reorder: Notch's ID and DMX-offset trouble is what an index costs.
5. **Movement.** A phaser on speed breaks "a pure function of the clock", since the phase becomes an integral (MadMapper's `time_base` keeps state for exactly this). Refuse it by name; the same for counts and seeds, which would pop (allow them in stepped phasers only). When a _command_ changes `Beats` live, the stage stores a new phase offset so the picture does not jump, and the content stays a function of the clock and the desk's state **[inference]**. A crossing needs a **type** (cut, cross, dip to black, wipe, iris), a **length in beats** and a **start** (now, next beat, next bar, next phrase), as Resolume, MadMapper, MagicHD and disguise all give at least two of the three.
6. **Mapping.** The one canvas is disguise's Parallel mapping and Resolume's input map. disguise maps per layer; here that would cost a canvas each, so map per _use_: an ordered list of `{preset, surfaces, frame}`, later ones over earlier ones. Add the frame's **fit** (fill, fit, stretch, repeat, mirror) and a **phase across the panels**, which is disguise's `Cycle` and `Randomise` and falls out of #2553's rules.
7. **Programming.** Field-by-field over playback with release is Sockpuppet's per-field toggle, confirmed. "Nothing is clamped beyond the rated level" cannot stand: the programme keeps the rig to three flashes in any second and five in five seconds, after ITU-R BT.1702-3 (`docs/design-sheet.md`, decision 15), and #2554 asks the same of phasers. The main wall fills about a tenth of the Floor's picture and a sixth with its wings **[estimate]**, but a View that zooms or stands close passes the quarter the recommendation speaks of, so no View can be relied on to excuse it. WCAG counts a flash as a change of 20 cd/m² or more where the darker state is under 160 ([WCAG 2.3.1][w-flash]); a wall at 175 nits passes that. At 128 BPM one flash a beat is 2.1 a second and two a beat 4.3 **[estimate]**. The limit belongs after the master, on the mean light of the canvas, and is documented as the second clamp.

**Also missing from the seven lines:** the agent's still image (#2569), resync, and a `Hold` (0 beats a cycle, a still picture).

## 3. The generator catalogue

**What makes it content at this pitch.** Sourced: MadMapper calls plain generators test tools ([m-media]); disguise's Scan is a "simple test pattern generator" with one-pixel lines ([Scan][d-scan]); Chauvet warns that content for coarse panels must be made for their real pixel count ([Creating Content][x-chauvet]). The rest is **[judgement]**:

- No form under 0.15 m (7 LEDs); main forms 0.5 m and up. Lines glow: a hot core and a falloff over 3 to 10 LEDs.
- Black is the ground: half the wall or more dark, as the programme keeps the rig.
- Never even in light: a sweep, vignette or drift lies over every regular pattern, so no two repeats are equal.
- Movement phrases: something on the beat, something over the bar, something over the phrase.
- Colour runs hot to deep through the palette, near white only at the core.
- Mirror symmetry about the centre line suits this stage.

**Styles** are grounded in how a VJ library sorts what it sells. Resolume's shop counts, among others, Abstract 137, Glow 73, Minimal 69, Geometric 50, Lines 25, G!itch 20 and Glitch 2, Fractal 20, Particles 18, Black & white 18, Technology 18, Fluid 16, Pattern 16, Tunnel 12, Cosmic 10 packs ([footage styles][r-styles]).

**Cost classes**: **P** a pure function per texel, no noise; **N** pure, with 1 to 5 noise reads; **C** pure, walking 4 to 9 neighbour cells; **L** would need the last frame. _No generator below is L._ Every generator takes the whole shared set of section 4; the column names the shared ones that shape it most, then its own after the semicolon. "From" names a tool's equivalent, or _stage_ for today's looks and graphics.

| #   | Generator                       | One line                                              | Parameters                                             | Reads as content because **[judgement]**                  | Cost         | From                                  |
| --- | ------------------------------- | ----------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------- | ------------ | ------------------------------------- |
|     | **A. Line work**                |                                                       |                                                        |                                                           |              |                                       |
| 1   | Lines                           | Parallel lines sweeping across or out from the centre | Beats, Count, Width, Rotation, Glow; `FromCentre`      | uneven brightness per line, glow, travel lands on the bar | P            | stage Wipe, Diagonals; Hydra `osc`    |
| 2   | Chevrons                        | Arrowheads running across, up or out                  | Beats, Count, Width; `Angle`                           | the hottest edge leads, the tail fades                    | P            | disguise Chevron; stage               |
| 3   | Rings                           | Concentric rings pulsing out                          | Beats, Count, Width, Distortion; `Falloff`             | rings thin and dim as they grow, slightly ragged          | P (N ragged) | stage Rings, Ripple                   |
| 4   | Frames                          | Nested rectangles or portals growing past             | Beats, Count, Width; `Aspect`, `Twist`                 | perspective spacing, each frame its own level             | P            | stage Box                             |
| 5   | Polygon                         | One bold outline that breathes, turns and opens       | Beats, Scale, Rotation, Width, Glow; `Sides`, `Star`   | alone on black, five metres and up                        | P            | Notch Polygon, Star; stage Diamond    |
| 6   | Wires                           | A grid whose lines light in random runs               | Beats, Count, Density, Seed; `Run`                     | most of it dark, pulses travel along the wires            | C            | Notch Grid                            |
|     | **B. Gradients and fields**     |                                                       |                                                        |                                                           |              |                                       |
| 7   | Gradient                        | Linear or radial ramp through the palette             | Palette, Beats, Rotation, Softness; `Radial`, `Length` | slow, never full brightness, carries other layers         | P            | disguise Gradient                     |
| 8   | Plasma                          | Overlapping sine waves                                | Beats, Scale, Detail, Contrast                         | high contrast cut to a few bands                          | P            | Notch Plasma                          |
| 9   | Aurora                          | Hanging curtains with drifting folds                  | Beats, Scale, Density, Distortion; `Drop`              | bright lower hem, long vertical fade                      | N            |                                       |
| 10  | Sweep                           | One beam with a hot edge and a long tail              | Beats, Width, Rotation; `Tail`                         | asymmetry: edge sharp, tail soft                          | P            | disguise Radar                        |
|     | **C. Organic and fluid**        |                                                       |                                                        |                                                           |              |                                       |
| 11  | Smoke                           | Rolling clouds, lit from one side                     | Beats, Scale, Detail, Contrast; `Rise`                 | mostly dark, lit rims, slow                               | N            | Notch FBM                             |
| 12  | Liquid                          | Oily folds by noise warping noise                     | Beats, Scale, Distortion, Palette; `Fold`              | palette bands follow the folds                            | N            | Notch Warped, Flow                    |
| 13  | Filaments                       | Bright veins branching and drifting                   | Beats, Scale, Detail, Width, Glow                      | ridged noise with cores over a dark body                  | N            | Notch Ridged                          |
| 14  | Corona                          | A dark disc in a ragged burning rim                   | Beats, Scale, Distortion, Glow; `Streams`              | the show's own signature                                  | N            | stage Corona                          |
| 15  | Cells                           | Living cells or cracked plates                        | Beats, Scale, Width, Seed; `Crack`                     | edges lit, cells pulse one after another                  | C            | Notch Cells, Voronoi; Hydra `voronoi` |
|     | **D. Particles and stars**      |                                                       |                                                        |                                                           |              |                                       |
| 16  | Starfield                       | Stars flying out of a point                           | Beats, Density, Scale, Seed; `Streak`                  | three depths, near ones streak                            | C            |                                       |
| 17  | Embers                          | Glowing motes rising and wavering                     | Beats, Density, Distortion, Seed; `Rise`               | each flickers on its own seed, cools as it climbs         | C            |                                       |
| 18  | Rain                            | Falling streaks in columns                            | Beats, Density, Width, Seed; `Length`                  | heads hot, columns out of step                            | P            |                                       |
| 19  | Burst                           | Points thrown out on the bar                          | Beats, Density, Seed; `Drag`                           | fast start, long settle, one event a bar                  | C            |                                       |
|     | **E. Tunnels and perspective**  |                                                       |                                                        |                                                           |              |                                       |
| 20  | Tunnel                          | Flight through a round or square tube                 | Beats, Count, Rotation, Distortion; `Square`           | the far end dark, light rings pass on the beat            | P (N wall)   | shop style Tunnel                     |
| 21  | Floor grid                      | A lit grid to a horizon                               | Beats, Count, Width, Glow; `Horizon`, `Hills`          | lines fade before they alias, glow at the horizon         | P            |                                       |
| 22  | Corridor                        | Side panels rushing past                              | Beats, Count, Density, Seed; `Gap`                     | panels light at random, centre kept black for the booth   | P            |                                       |
|     | **F. Bars and equaliser forms** |                                                       |                                                        |                                                           |              |                                       |
| 23  | Columns                         | Bars of changing height                               | Beats, Count, Width, Seed; `Peak`, `Fall`              | quick up, slow fall, neighbours alike                     | P            |                                       |
| 24  | Patchwork                       | Blocks dealt new levels each bar                      | Beats, Count, Density, Seed; `Hold`                    | few lit, held, then moved                                 | P            | stage patches                         |
| 25  | Stripes                         | Dense bars over a patchwork with a sweep              | Beats, Count, Contrast, Palette                        | the show's own, warm or magenta                           | P            | stage Amber, Magenta                  |
|     | **G. Pattern and op art**       |                                                       |                                                        |                                                           |              |                                       |
| 26  | Truchet                         | A maze of arcs that turns tile by tile                | Beats, Count, Width, Seed                              | arcs over a metre, a few tiles turn per bar               | P            | Notch Truchet                         |
| 27  | Dots                            | A dot field whose sizes carry a wave                  | Beats, Count, Softness; `Wave`                         | sizes swing nought to full, dots of 0.3 m                 | P            | Notch Halftone, Dot Matrix            |
| 28  | Vortex                          | Spiral arms winding in                                | Beats, Count, Contrast; `Wind`                         | black and one colour, slow over 16 beats                  | P            | Notch Radial Vortex, Swirl            |
|     | **H. Scan and glitch**          |                                                       |                                                        |                                                           |              |                                       |
| 29  | Scanner                         | A thick bar passing with an afterglow                 | Beats, Width, Rotation; `Tail`, `Count`                | half a metre of light, never one line                     | P            | disguise Radar                        |
| 30  | Barcode                         | Bars of random widths jumping in steps                | Beats, Count, Density, Seed; `Rows`                    | steps on the eighth, hard black                           | P            |                                       |
| 31  | Static                          | Coarse blocks of signal noise                         | Beats, Density, Seed; `Block`                          | arrives in bursts, blocks over 0.2 m                      | P            | Notch Block Glitch                    |
|     | **I. Strobe and flash**         |                                                       |                                                        |                                                           |              |                                       |
| 32  | Flash                           | The whole frame lit with attack and decay             | Beats, Width, Palette; `Attack`, `Decay`               | rings out, tinted, under the flash limit                  | P            | disguise Strobe                       |
| 33  | Panel chase                     | Panels flash in turn or at random                     | Beats, Width, Seed; `Order`, `Decay`                   | follows the real panels                                   | P            | disguise Strobe Cycle                 |
| 34  | Blinders                        | A few large lamp discs in rows                        | Beats, Count, Glow; `Rows`                             | warm, slow to die, like tungsten                          | P            |                                       |
|     | **J. Waveforms and light**      |                                                       |                                                        |                                                           |              |                                       |
| 35  | Waveform                        | One or more bright traces across the wall             | Beats, Count, Width, Glow; `Height`, `Harmonics`       | thick trace, taller at the centre                         | P            | stage Wave                            |
| 36  | Beams                           | Rays fanning from a point                             | Beats, Count, Width, Rotation; `Spread`                | answers the heads: same count, same fan                   | P            |                                       |
| 37  | Horizon                         | One dim band of wisps on a dark wall                  | Beats, Scale, Distortion; `Height`                     | the quiet look an arc needs                               | N            | stage Horizon                         |

- **Today's twelve drawings** all have a home: Corona 14, Horizon 37, Rings 14 with 3 over it, Chevron 2 with distortion, Amber and Magenta 25; Wipe 1, Diamond 5 (four sides), Ripple 3, Wave 35, Diagonals 1 turned, Box 4.
- **37 generators with 40 presets is thin**: the variety of #2568 comes from two-layer stacks, not from one preset per generator **[judgement]**.
- **What the list leaves out**: characters, faces, city drives, text and film, which are the larger part of what the shop sells. They need files or, for lettering and logos, section 6.

## 4. Shared parameters and effects

### 4.1 The picture's own space

Generators should not think in the stage's metres. A drawing that spans a 17 m wall must also fit a 9 × 1 m batten. Proposal **[judgement]**: **picture space**, origin at the centre of the _frame_ the use names, up from −1 to 1, across by the frame's aspect. The use sets the frame: the whole canvas centred on the main wall by default, or each panel of a group. Metres stay in the mapping.

### 4.2 The set

| Name           | Unit                                                           | Range                | Default               | Phaser                | Notes                                           |
| -------------- | -------------------------------------------------------------- | -------------------- | --------------------- | --------------------- | ----------------------------------------------- |
| `Palette`      | 1 to 5 stops, each a colour or a preset's name                 |                      | the Act's two presets | yes, per stop (#2554) | run through by the drawing's value              |
| `PaletteShift` | cycles                                                         | 0 to 1               | 0                     | yes                   | slides the drawing along the palette            |
| `Beats`        | beats one cycle takes                                          | 0.25 to 192; 0 holds | 4                     | **no**                | the same field and meaning as a phaser's        |
| `Direction`    | Forward, Backward, Alternate                                   |                      | Forward               | no                    | grandMA's words                                 |
| `Phase`        | degrees of the cycle                                           | −360 to 360          | 0                     | yes                   | spreads over panels by #2553's rules            |
| `Curve`        | Linear, Sine, Snap, Swing                                      |                      | Linear                | no                    | how the cycle runs through                      |
| `Position`     | picture space, across and up                                   | −4 to 4              | 0, 0                  | yes                   |                                                 |
| `Scale`        | factor                                                         | 0.05 to 20           | 1                     | yes                   | multiplies size, not count                      |
| `Stretch`      | across over up                                                 | 0.1 to 10            | 1                     | yes                   |                                                 |
| `Rotation`     | degrees                                                        | −3600 to 3600        | 0                     | yes                   |                                                 |
| `Count`        | whole number                                                   | 1 to 64              | per generator         | stepped only          | how many forms                                  |
| `Density`      | share of places filled                                         | 0 to 1               | 0.5                   | yes                   |                                                 |
| `Width`        | share of the spacing                                           | 0 to 1               | 0.3                   | yes                   | line or bar thickness                           |
| `Softness`     | share of the width                                             | 0 to 1               | 0.1                   | yes                   | never harder than one LED                       |
| `Glow`         | share of light in the falloff                                  | 0 to 1               | 0.3                   | yes                   |                                                 |
| `Distortion`   | share of the spacing                                           | 0 to 2               | 0                     | yes                   | noise on the place                              |
| `Detail`       | octaves                                                        | 1 to 5               | 3                     | stepped only          | noise reads, so cost                            |
| `Contrast`     | power on the value                                             | 0.25 to 8            | 1                     | yes                   |                                                 |
| `Seed`         | whole number                                                   | 0 to 65,535          | 0                     | **no**                | same seed, same picture                         |
| `Mirror`       | None, Across, Up, Both                                         |                      | None                  | no                    |                                                 |
| `Repeat`       | tiles across, up                                               | 1 to 16              | 1, 1                  | stepped only          |                                                 |
| `Kaleidoscope` | segments, 0 off                                                | 0, 2 to 24           | 0                     | stepped only          |                                                 |
| `Level`        | 0 to 1 of the layer                                            | 0 to 1               | 1                     | yes                   | 0 costs nothing (disguise's dormant)            |
| `Blend`        | Normal, Add, Max, Screen, Multiply, Subtract, Difference, Mask |                      | Add                   | no                    | Mask: this layer's luminance scales all beneath |

- Units and names are proposals; the ranges are **[judgement]** and need the first presets to confirm them. What is sourced is the practice: beats per cycle (Beat CHOP's _Period_), proportion, attack and decay (disguise), seed, harmonics and roughness (TouchDesigner, Notch).
- **Colour is linear light here.** The tools blend display-encoded values, so Screen, Multiply and Contrast will look different from Resolume's at the same numbers **[inference]**. Judge by eye, not by copying values.
- **A cycle and the loop**: `Beat` wraps at 192, so a cycle whose `Beats` does not divide 192 steps once per loop. Divisors (1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 192) are clean.

### 4.3 Effects

The order is the list's, as in Resolume, each with `Wet` 0 to 1. The evaluation order of the whole: _layer drawing → layer effects → blend, bottom up → stack effects → crossing → uses over one another → flash limit → rated white → `WallLevel`_.

| Effect                 | Kind    | Parameters                                        | Cost                        |
| ---------------------- | ------- | ------------------------------------------------- | --------------------------- |
| Mirror                 | place   | axis, offset                                      | free                        |
| Kaleidoscope           | place   | segments, rotation, zoom (disguise's set)         | free                        |
| Tile                   | place   | across, up, alternate flip                        | free                        |
| Pixelate               | place   | block size in LEDs                                | free                        |
| Scroll                 | place   | direction, beats                                  | free                        |
| Twirl                  | place   | angle, radius                                     | free                        |
| Warp                   | place   | amount, scale, beats                              | 1 or 2 noise reads          |
| Glitch                 | place   | block size, amount, density, seed, beats          | free                        |
| Zoom pulse             | place   | amount, beats, decay                              | free                        |
| Hue shift              | colour  | degrees, beats                                    | small                       |
| Recolour               | colour  | palette by luminance                              | small                       |
| Contrast and threshold | colour  | level, softness                                   | small                       |
| Posterise              | colour  | steps                                             | small                       |
| Invert                 | colour  |                                                   | free                        |
| Strobe                 | time    | beats, width, attack, decay, panel order          | free; under the flash limit |
| Echo                   | time    | count 2 to 8, spacing in beats, decay, zoom, turn | × count                     |
| Split                  | samples | distance and angle between red, green and blue    | × 3                         |

- **Echo replaces trails.** Notch's ghosts are a count of past pictures with a feedback, an offset and a scale. Because a layer is a function _f_(place, beat), the ghosts are _f_ at earlier beats: Max over _k_ of decay^_k_ · _f_(place, beat − _k_ · spacing). A jump gives the same picture as playing. It costs its count and suits sparse layers; an endless smear stays impossible, and that is the honest limit.
- **Order matters for cost**: place effects change only where the function is asked, so they are nearly free before it. Blur and wide glow need neighbours, hence a second pass over the finished canvas's mips; still pure, since they read this frame.

## 5. #2569: a visual program the stage draws live

### 5.1 What the engine can do at run time

1. **`unreal:game` can compile materials live.** It starts `UnrealEditor … -game` on uncooked content (`src/shared/model/engine-runs.ts:232`), an editor target, for which UnrealBuildTool defines `WITH_EDITOR=1` (`<E>/Source/Programs/UnrealBuildTool/Configuration/UEBuildTarget.cs:7153-7155`). `AllowShaderCompiling()` is true unless `-NoShaderCompile` is passed (`Runtime/RenderCore/Private/ShaderCore.cpp:1034`).
2. **It is asynchronous for a material.** `BeginCompileShaderMap` compiles in the background unless the material requires otherwise (`Runtime/Engine/Private/Materials/MaterialShared.cpp:3782-3850`), in worker processes that leave four cores to the game (`Config/BaseEngine.ini`, `[DevOptions.Shaders]`, `NumUnusedShaderCompilingThreadsDuringGame=4`). Translating the material and submitting the jobs still happen on the game thread; how long that takes is not known without a run.
3. **While it compiles the surface turns grey.** An incomplete shader map falls back to the default material (`Materials/MaterialRenderProxy.cpp:871-894`). So the old material must stay until `UMaterial::IsCompiling()` is false, and then be swapped.
4. **In a cooked game it is gone**: "Can't compile … with cooked content, will use default material instead" (`MaterialShared.cpp:3297-3318`).
5. **A global shader compile blocks on Metal**: `VerifyGlobalShaders` waits with `FinishCompilation` where `IsMetalPlatform` holds (`Private/ShaderCompiler/ShaderCompiler.cpp:5225-5244`). So a fixed compute shader is built once at start, and nothing live goes that way.
6. **The pipeline state** is a second compile, by Metal, made when first used (`Runtime/Apple/MetalRHI/Private/Shaders/Types/MetalComputeShader.cpp:134-142`, a synchronous call); `PipelineStateCache::PrecacheComputePipelineState` (`RHI/Public/PipelineStateCache.h:242`) asks for it ahead.
7. **Niagara** gives no way round. Its CPU VM runs bytecode (`NiagaraScript.h:357`), which only a compile in an editor build writes (`UNiagaraSystem::RequestCompile` returns false without shader compiling, `NiagaraSystem.cpp:3834`); its GPU stages are compute shaders with the same compile. A Grid2D stage with array inputs could host a fixed interpreter, but adds nothing to a compute shader of the stage's own **[inference]**.
8. **ComputeFramework** kernels compile only under `WITH_EDITOR` too, and the plugin is a beta (`Plugins/Runtime/ComputeFramework`). DMX Pixel Mapping reads a finished picture into fixtures; it draws nothing.
9. **What is ready to use**: `UTextureRenderTarget2D` with `bSupportsUAV` and `bAutoGenerateMips`, `UTextureRenderTarget2DArray`, render-graph compute passes, `FRHIGPUTextureReadback` (`RHI/Public/RHIGPUReadback.h:152`) for the agent's still with no stall. The runtime module already loads at `PostConfigInit`, maps `/Project/Perihelion` and depends on `RenderCore`, `Renderer` and `RHI`: no new module is needed.
10. **The engine ships such an interpreter itself**: `Shaders/Private/PhysicsFieldEval.ush` loops over nodes in a buffer, switches on their type and keeps results on a stack of 16 floats, for physics fields built as data at run time.

### 5.2 What comparable systems do

- **ISF**: GLSL with a JSON header that declares `INPUTS` (name, type, `DEFAULT`, `MIN`, `MAX`), automatic `TIME` and size, and `PERSISTENT` buffers for the last frame ([ISF JSON][i-json], [variables][i-vars]). Compiled by the host; nothing bounds its cost.
- **Hydra**: a chain of functions of five types: `src` (osc, noise, voronoi, shape, gradient), `coord` (rotate, scale, repeat, kaleid, pixelate, scroll), `color`, `combine` (add, mult, diff, mask, blend) and `combineCoord` (one picture bends another's place) ([source][h-src]). Small, composable and complete enough for live shows: **the best model for the operator set**. Numbers may be functions of time or arrays stepped by `bpm` ([sequencing][h-seq]). Each chain becomes GLSL and is compiled.
- **Resolume Wire, MadMapper, Notch, TouchDesigner**: node graph or shader text, always compiled, and by now also written by assistants (section 1). None bounds cost or checks before drawing beyond "does it compile" as far as their manuals say.
- **Data drawn by a fixed program**: Keeter's _MPR_ turns an expression into register bytecode and runs it with "a small interpreter running in a CUDA kernel … not specialized to a particular expression": 7,866 expressions, 1024 × 1024, 3.9 ms on a Tesla V100, after interval arithmetic shortened the program 200-fold per region ([Prospero][k-prospero], [MPR][k-mpr]). Later work names the reason: encoding the expression in the shader can "drastically increase … shader compilation time", while as data it is "interpreted on the fly … without requiring shader recompilation" ([Synchronized tracing][k-sync]). A direct CUDA compile of the same expression drew faster but took about 2 s to build, and a builder that wrote shader bytecode itself needed 12 ms in all for one picture ([k-prospero], [Neeman][k-neeman]). The fastest CPU entry gave lines and ellipses "dedicated instructions … instead of operating at the level of individual math expressions".
- **Apple's own advice** (WWDC 2023) is both: draw with a generic uber shader fed by a buffer, compile the specialised one asynchronously, switch when it is ready. In its example the uber shader took **58 ms and the specialised 12.5 ms**; the loss was spill and waiting on memory ([Optimize GPU Renderers][a-wwdc]).

### 5.3 The candidates

Cost basis **[estimate]**: this Mac's M2 Max has 30 GPU cores (`system_profiler`), 3,840 ALUs. Scaled from the 38-core part's 13.6 TFLOPS ([M2][x-m2]) that is 5.4 × 10¹² scalar operations a second. At 40% use, 1 ms buys about 2,150 million. Canvas: 3,036 × 902, 2.74 million texels in full (69 m across, since the rails reach ±34.5 m, and 20.5 m up from the wall's foot), 0.68 million at half pitch. The interpreter's overhead is taken as 4 to 5 times the compiled cost, from Apple's figures.

| Form                                                                                    | Expresses                                       | Per layer, half pitch / full                          | Bounded and checked before drawing                                        | Stall                                                                              |
| --------------------------------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| **a. Bytecode of small maths** (add, sin, …) in a fixed shader                          | any closed formula; no loops                    | 0.4 to 1.0 / 1.5 to 4 ms: long tapes, mostly overhead | exactly: straight line, so cost = sum of the ops                          | none                                                                               |
| **b. Combinators as data** (shapes, repeats, fields, palettes)                          | what the combinators foresee                    | 0.2 to 0.5 / 0.8 to 2 ms                              | exactly                                                                   | none                                                                               |
| **c. A typed graph as data with coarse _and_ small operators**, flattened to (a)'s tape | both of the above; bounded repeats by unrolling | 0.3 to 0.6 / 1.3 to 2.3 ms for 24 to 40 ops           | exactly                                                                   | none                                                                               |
| **d. HLSL text compiled in the background**                                             | everything, 3D scenes included                  | 0.06 to 0.13 / 0.26 to 0.5 ms                         | **not decidable**: loops, includes, resources; a bad one can hang the GPU | seconds before it shows; hitches at translation and first use; cooked builds never |
| **e. HLSL _generated_ from (c), compiled in the background**                            | what (c) does                                   | as (d)                                                | as (c), since (c) was checked                                             | (c) draws until it is ready                                                        |

### 5.4 Recommendation

**Form c, with e as a later speed-up.** Reasons:

1. #2569 demands that no program can stall a frame, read outside its inputs or reach the engine. Free HLSL cannot be held to that; a straight tape without jumps can, and its worst case is a sum known before the first pixel.
2. It works the same in every build and shows the new picture on the next frame, so an agent can iterate on stills.
3. Coarse operators keep tapes short, which is where an interpreter wins or loses (the Prospero entry above).
4. A flat list of named nodes is what an agent writes well and what a fault can point into.

**The language [proposal].** Nodes in order, each reading constants, inputs, parameters or _earlier_ nodes, so there is no cycle, recursion or loop by construction. Values are a number, a pair or a colour. Operators, modelled on Hydra's five types:

- **Inputs**: `place` (x, y, radius, angle), `time` (`Cycle` 0 to 1, `Turn` the whole cycles, `Beat`, `Pulse`), `panel` (index, share across, local place), `texel` (one LED in picture space), every declared and shared parameter.
- **Place**: `Move`, `Rotate`, `Zoom`, `Mirror`, `Tile` (gives cell and local place), `Polar`, `Fold` (kaleidoscope), `Perspective`, `Bend` (by a field).
- **Fields**: `Circle`, `Box`, `Polygon`, `Segment`, `Star`, `Union`, `Intersect`, `Cut`, `SmoothUnion`, `Onion`; the exact 2D forms are published ([distance functions][q-sdf]). `Drawing` reads a stored SVG (section 6).
- **Noise and chance**: `Noise`, `Fractal` (octaves), `Ridged`, `Cells`, `Hash` (by whole numbers, integer arithmetic).
- **Shape**: `Stroke`, `Fill`, `GlowOf`, `Wave` (sine, saw, triangle, square), `Ease`, `Step`, `Pulse`.
- **Maths**: `Add`, `Subtract`, `Multiply`, `MultiplyAdd`, `Divide`, `Min`, `Max`, `Power`, `Abs`, `Mod`, `Clamp`, `Mix`, `Sin`, `Cos`, `Root`; all total (a zero divisor gives 0, a negative root 0), so no NaN can arise.
- **Colour**: `Palette`, `Colour`, `Hue`, `MixColour`, `Scale`.
- **`Sum` and `Largest`**: a small group of nodes repeated 2 to 16 times with an index, unrolled by the check, so its cost counts fully.

```json
{
  "Name": "ChevronRun",
  "Parameters": [{ "Name": "Lean", "Default": 0.5, "Min": -2, "Max": 2 }],
  "Nodes": [
    { "Name": "arm", "Op": "Abs", "In": ["place.y"] },
    { "Name": "lean", "Op": "MultiplyAdd", "In": ["arm", "Lean", "place.x"] },
    { "Name": "count", "Op": "Multiply", "In": ["lean", "Count"] },
    { "Name": "run", "Op": "Subtract", "In": ["count", "time.Cycle"] },
    { "Name": "tooth", "Op": "Wave", "In": ["run"], "Shape": "Saw" },
    { "Name": "line", "Op": "Stroke", "In": ["tooth", "Width", "Softness"] },
    { "Name": "tint", "Op": "Palette", "In": ["place.radius"] },
    { "Name": "light", "Op": "Scale", "In": ["tint", "line"] }
  ],
  "Output": "light"
}
```

**The check**, before anything is stored: every operator and name known, types fit, nodes ≤ 128 after unrolling, live values ≤ 16, noise reads ≤ 12, summed weight under the layer's budget. A refusal names the place: `Program.Nodes[5].In[1]: no parameter "Widht"; did you mean "Width"?`. The numbers are **[judgement]**; the weights need one measured run.

**The compile** (CPU, well under a millisecond **[estimate]**): fold constants; move everything that does not depend on place to a per-frame evaluation in double precision on the CPU, which is also where phasers land; allocate registers; write the tape into a buffer. The engine does the same split for materials with its _preshaders_ (`Runtime/Engine/Public/Shader/Preshader.h`).

**The session's leaning, "the library is written in the same language", tested:**

- **Holds as authorship.** It proves the language is enough, gives an agent 37 worked examples, and makes its work a peer.
- **Does not hold as execution.** Interpreting the show's own library would pay four to five times for pictures known in advance. Form e solves it: the Generator writes HLSL from each library program into the stage's shader, one case each. One source, two ways to draw, and a spec that both agree within a tolerance, which #2569 already asks for.
- **Two or three may stay native operators**: the Corona needs its own chain of five noise reads. If expressing it takes more than the budget, `Corona` becomes a coarse operator that programs may also call.

**What must be proven first** (one afternoon, before #2566 settles): a compute shader with 12 of the operators at both canvas sizes, against the same picture compiled, in `unreal:bench`. If the interpreted layer costs over 1 ms at half pitch, cut the operator set to coarse ones only (form b).

### 5.5 What the renderer of #2566 must leave open

1. **Canvas textures, not the LED material.** A compute pass writes a canvas (`UTextureRenderTarget2DArray`, RGBA16F, mips); the material reads it at the diode's plan point. Why:
   - One evaluation serves the View, Lumen's captures, reflections and the agent's still.
   - Mips filter honestly at the Floor, where today every pattern fades itself by hand.
   - A program never enters a surface material, so a fault cannot turn the wall grey.
   - Echo, blur and the flash limit's mean need a picture to read.
2. **The price, said plainly [estimate].** At the Floor today's looks shade roughly 200,000 rendered pixels; a canvas at half pitch has 680,000 texels and is drawn whatever the View. A four-layer compiled stack comes to 0.25 to 0.5 ms at half pitch, and 1 to 2 ms in full. One earlier alternated bench of the stage had its rounds within 0.3 ms of each other, so #2566's box "no loss beyond the bench's spread" is likely to fail for a full stack. Suggest: _today's looks cost no more than now; a full stack stays under 1 ms at the Floor and the Crane._
3. **Pitch by View**: half pitch where no visible panel resolves a diode, full pitch for close Views. Draw only the 0.5 m tiles some panel covers.
4. **Up to four canvases** (slices), one per use with its own frame; each panel carries its slice and a 2D map from its face to the canvas, on its primitive. The screens' merged mesh needs a panel index per face for that (a UV channel).
5. **A layer is `{program or generator id, constants, blend, level}`** in a buffer, with the same constants for both kinds. The kernel switches on the id; one id means "interpret this tape". Written so on day one, #2569 adds a case, not a renderer.
6. **Time enters as `Cycle` and `Turn` per layer**, worked out on the CPU in double, never as seconds in the shader.
7. **Integer hashes.** Today's `PerihelionHash` is `frac` arithmetic, which a different compiler or precision may round differently; a program must give the same picture both ways.
8. **Edges know their footprint.** A stroke needs to know how fast its field changes per texel. The check can carry a bound on each field's slope through the graph and widen `Softness` to one LED; without it thin forms crawl. Undecided in detail; a prototype must show it.
9. **A drawing buffer** beside the tape buffer, for section 6.

## 6. #2571: an SVG drawn on the screens

### 6.1 What Unreal 5.9 offers

- **nanosvg**, a runtime library already linked by `SlateCore` (`SlateCore.Build.cs:51`): `nsvgParse` takes a string and returns shapes as **cubic Bézier paths**, transforms applied, each with id, fill or gradient, stroke width, joins, caps, up to 8 dashes, fill rule and opacity (`Source/ThirdParty/nanosvg/src/nanosvg.h`). It knows `svg`, `g`, `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`, `defs`, both gradients, `stop` and `style`, and **ignores everything else in silence** (`nsvg__startElement`, line 2854), `use`, `clipPath`, `mask` and `text` included. Its rasteriser runs on the CPU with 5 scanlines a pixel.
- **`FSlateSVGRasterizer`** wraps that rasteriser for icons, from a file, and is private to Slate.
- **The SVG Importer plugin** (beta): its runtime module turns shapes into dynamic meshes, but the parser lives in its _editor_ module, and only one fill rule is considered (`SVGImporterUtils.h`, comment at `ShouldPolygonBeDrawn`). Made for actors in a level.
- **`SVGDistanceField`**: `SvgDistanceFieldGenerate` makes a simple, perpendicular or multi-channel distance field from SVG text in memory, with msdfgen and Skia inside (`Source/Editor/SVGDistanceField`). It is limited to editor and program targets, and merges the whole drawing into **one** shape: no colours, no strokes apart, no ids. Its sources for msdfgen and Skia are not in the launcher's engine, only the built library.
- **Slate's text** makes multi-channel fields for _glyphs_ only (`SlateSdfGenerator.h`). `UCanvas` draws lines and triangles into a render target (`Canvas.h:544,635`); it has no paths and no fill rule. Niagara has nothing for paths.
- **`FFastXml`** (module `XmlParser`, runtime) calls back per element and attribute with the **line number**, from a string: what a refusal needs.

Neither parser holds against a text nobody vouches for, so the stage reads an SVG with its own (`Source/Perihelion/Private/Svg/`). Both were built from the engine 5.9's sources and run with AddressSanitizer on 26 December 2026:

| Text                                                       | What the engine's parser does with it                                               |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `<!-- a comment that names <defs -->`                      | nanosvg reads past the end of the text (`nsvg__parseDefs`, `nanosvg.h:493`)         |
| `rgb(1`, 4,000 spaces, `2 3)`                              | nanosvg writes past a buffer on the stack (`nsvg__parseColorRGB`, `nanosvg.h:1353`) |
| a gradient whose `href` names itself                       | nanosvg never ends                                                                  |
| `</a>` with nothing open                                   | `FFastXml` follows a null pointer (`ProcessClose`, `FastXml.cpp:267`)               |
| elements 3,000 deep, or an attribute without quotes        | `FFastXml` ends the program with a `check` (`FastXml.cpp:549` and `:194`)           |
| a text cut off within an end tag                           | `FFastXml` reads past the end of the text (`FastXml.cpp:306`)                       |
| a text cut off within a name, or a comment that never ends | `FFastXml` answers that all is well                                                 |

What they read rightly is not all the standard asks for either. nanosvg strokes with one width where a transform stretches a line unevenly, takes `hsl()` and most names of colours for grey, cuts an `id` at 63 characters, keeps 8 dashes at most and fades each shape of a group by itself. `FFastXml` decodes no entities and miscounts the lines after an attribute that spans several.

### 6.2 The ways to draw it

| Way                                                     | Sharp                                                                                                                                    | Cost                                                                    | Animates                                                                         | Parsed                                         |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------- |
| **1. CPU raster at the shown size** (nanosvg)           | at rest; a new raster for every change of scale or angle                                                                                 | CPU per change; far too slow per frame at canvas size **[inference]**   | nothing but level and tint                                                       | stage                                          |
| **2. The client sends pixels**                          | at the sent size only                                                                                                                    | 2.7 million texels are 11 MB, 15 MB as text, per picture **[estimate]** | nothing; it is a film by another name                                            | browser, full SVG                              |
| **3. Triangles into the canvas**                        | needs multisampling; curves cut at a fixed fineness                                                                                      | small                                                                   | place, scale, colour; no outline or glow                                         | stage                                          |
| **4. Distance field texture** (single or multi-channel) | very good; multi-channel keeps corners "almost perfectly" ([msdfgen][s-msdf]), but detail finer than the field's texels is lost for good | one read per element, 0.02 ms a layer **[estimate]**; built once        | outline and glow well; **no draw-on**, since distance does not say how far along | stage; needs one field per element for colours |
| **5. Segments in a grid, evaluated per texel**          | **exact at every scale and angle**                                                                                                       | about 250 operations a texel, 0.1 to 0.3 ms a layer **[estimate]**      | outline, glow, stroke width, draw-on, dashes, per-element colour                 | stage                                          |

Way 5 is published: Nehab and Hoppe split the drawing into "a coarse lattice in which each cell contains a variable-length encoding of the graphics primitives it overlaps", "interpreted at runtime within a pixel shader", with layers of filled and stroked shapes, gradients and antialiasing, and "the ability to map vector graphics onto arbitrary surfaces, or under arbitrary deformations" ([Random-access rendering][s-ravg]).

**Recommendation: way 5, with a small field beside it for wide glow.**

- **Load once, on the CPU**: check, parse with a reader of our own (6.1), flatten every curve to straight segments no further than a quarter LED from the true curve _at the largest scale allowed_. The pitch is coarse and the scale bounded, so this is exact to the eye, and one segment costs a fraction of a curve.
- **Each segment** carries its two ends, its element and the **length along its path** at its start. **Each cell** lists its elements in painting order, their segments, and the winding number at a place clear of them, so inside and outside follow from the few segments of the cell, under either fill rule. Whether a segment lies on the way from that place to a texel is told by its ends' stored coordinates alone: a sign worked out for each segment by itself turns 6 in 10,000 texels inside out once its products are rounded at random, as a test on the processor did in place of a graphics card that fuses them now and then.
- **The grid lies in the drawing's own space.** Moving, turning, scaling, mirroring or bending the layer only changes where a texel looks. Nothing is rebuilt while it moves.
- Wide glow asks for what lies beyond a cell. A field 128 texels high, worked out once, holds for each texel the six parts that light it most, each with its strength and its colour. A true-distance field was tried first and looks wrong: it knows only the nearest edge, so a dark edge took the light of a bright one behind it, and the glow of two letters met in a dark stripe. The light is laid on in painting order: each part lights what is beneath it, the darker that is the more, and only the parts above it cover the light. A drawing on a black square thus glows as it does without one.
- A quick first version, if wanted: way 4 through the engine's `SVGDistanceField` for one-colour logos. It works only while the stage runs from the editor's binary.

### 6.3 What to accept and to refuse

Base it on two published profiles. SVG 2 defines a **secure static mode**: no script, no external references, no animation ([SVG 2, 2.2.6][s-conform]). The SVG working group's **SVG Native** draft narrows that for native apps, where code "must be held to a higher standard of security" ([SVG Native][s-native]).

|                                 | Elements and properties                                                                                                                                                                                                                                                                                                                                                                                | Note                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| **Accept**                      | `svg` with `viewBox`, `width`, `height`; `g`; `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`; `defs`; `linearGradient`, `radialGradient`, `stop`; `transform`; `id`; `fill`, `stroke` and their opacity, `opacity`, `fill-rule`; `stroke-width`, `-linecap`, `-linejoin`, `-miterlimit`, `-dasharray` (up to 8), `-dashoffset`; `title`, `desc`, `metadata` and comments read past | nanosvg's own set                                               |
| **Accept, later**               | `use` of a fragment in the same drawing ([5.5][s-struct]), `clipPath`                                                                                                                                                                                                                                                                                                                                  | nanosvg drops them; SVG Native has both. Expand before parsing  |
| **Refuse by name**              | `script` and every `on…` attribute ([15.9][s-interact]); `image` ([12.3][s-embedded]); `foreignObject` ([12.4][s-embedded]); any `href` or `url()` that is not `#…`; `style` with `@import` or `@font-face`; DOCTYPE and entities                                                                                                                                                                      | secure static mode; SVG Native allows no DTD and no outside URL |
| **Refuse by name, with advice** | `text`, `tspan`, `textPath` ([11.2][s-text]): "convert the lettering to outlines"; `filter`: "use the layer's glow or an effect"; `animate`, `animateTransform`, `animateMotion`, `set`: "use a phaser"; `mask`, `pattern`, `marker`, `symbol`, `switch`, nested `svg`, `mix-blend-mode`                                                                                                               | SVG Native drops all of these as well                           |

- **Refuse, never skip.** SVG Native lets a renderer ignore what it does not know; nanosvg does. For an agent that cannot see the wall, silence is the worst answer: the stage's own reader names element, id and line.
- **Bound the whole, never the part.** A limit for each style sheet, path or cell lets a text of a few kilobytes have many of them: 16 sheets within a limit of 256 rules each took 95 s, and 2,000 curves were cut into 685 MB of points before their number was looked at. The rules, the work on the styles, the points and the pairs of edges are counted over the drawing.
- `style` attributes and simple class rules: design tools write them, so accept them although SVG Native does not.
- **`pathLength`** ([9.6.1][s-paths]) scales the dashes; `Draw` is a share of the true length either way. Chrome 159 measures a circle .15% short, so 60 dashes that should stand 6 degrees apart drift by half a degree on the way round; the stage's stand within .03 degrees.

**What the comparable tools take**: MadMapper turns an `.svg` into line surfaces, puts materials on them and syncs them to its clock, "allowing a pulse of light to perfectly trace the perimeter of your SVG design to the beat" ([SVG Import & Animation][m-svg]); it states no subset. TouchDesigner withdrew its SVG operator and now renders SVG in an embedded browser, 1 or 2 frames late ([SVG COMP][t-svg]). Resolume's manual pages read here name no vector format, and a forum thread asks for one. For Notch only a forum answer says SVG loads as a 3D object **[forum, not confirmed in the manual]**.

### 6.4 What a designer moves on it

The drawing is a generator and takes the shared set; `Palette`, `Position`, `Scale`, `Rotation`, `Mirror`, `Level` and all effects work as they are. Its own:

| Name        | Range                                                                   | Meaning                                                                                 | Phaser                 |
| ----------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------- |
| `Drawing`   | a stored name                                                           | which SVG                                                                               | no                     |
| `Paint`     | Own, Palette, Luminance                                                 | its own colours; all in the palette by element order; its lightness through the palette | no                     |
| `Draw`      | 0 to 1                                                                  | how much of each stroke is drawn, by length along the path                              | yes: MadMapper's trace |
| `DrawOrder` | Together, InTurn                                                        | all paths at once, or one after another by total length                                 | no                     |
| `Trace`     | 0 to 1                                                                  | length of the lit part; under 1 a pulse runs along the line                             | yes                    |
| `Outline`   | LEDs, 0 to 40                                                           | strokes every fill's edge                                                               | yes                    |
| `Fill`      | 0 to 1                                                                  | the fills' level                                                                        | yes                    |
| `Reveal`    | 0 to 1, with a direction or from the centre                             | uncovers across the drawing                                                             | yes                    |
| `Elements`  | a list of `{Id, Colour, Level, Position, Scale, Rotation, Draw, Width}` | overrides by the drawing's own `id`                                                     | each numeric one       |

- `Elements` is the per-use override of section 2, line 4, with the drawing's ids as names. An `id` on a group reaches its children; nanosvg keeps only the nearest id, cut to 63 characters, so the stage's own pass must keep the tree **[inference]**.
- `Position`, `Scale` and `Rotation` _per element_ move it out of its grid cells. Give each element that is overridden so its own small grid, and count its cost; or leave these three out of the first version, which is what I advise.
- A colour in the SVG written as `var(--key)` could name a colour preset; SVG Native keeps `var()` for just such a value from outside. A nice second step.

### 6.5 Bounds and checks

- **Before parsing**: at most 256 KB of text, 32 levels deep, 512 elements, no DOCTYPE. The API's other rules hold: a refused drawing changes nothing.
- **After parsing**: at most 256 painted elements and 16,384 segments; finite numbers only; a `viewBox` or a size is required.
- **Cost**: the fullest cell decides the worst texel. A texel takes 300 ns on one core of an M2 Max, and for each of its samples 80 ns a part, 12 ns an edge of a surface and 40 ns a segment of a line that its cell holds (fitted over 2,900 cells of six drawings), and 80 ns a group with an opacity (measured at 78 by itself, on four groups of two lines each); a picture of a generator takes 283 ns on the median and 960 ns at most. So one bound takes the place of the two counts: the fullest cell costs at most 8 of the 24 pictures of a stack where the drawing is as high as the picture (`SvgCost.h`). Beyond it, after refining the grid, the answer names the element that crowds the cell, with the advice to simplify. How the graphics card weighs the same steps is not measured.
- **Where**: the stage checks and parses, since it answers with the 403 and must trust no client. The client runs the same list of names in its Schemas for an early answer.
- **What the picture must pass**: strokes under 1 LED at the drawn scale are widened to 1 LED and dimmed in proportion, so a hairline neither vanishes nor crawls.
- **Same drawing, parameters, clock, same picture**: yes by construction; no last frame anywhere.

### 6.6 How it sits with the visual programs

**An SVG should not compile into the program's operators.** On paper it could: every shape is a union of segment fields. But a logo of 500 segments would be over 500 nodes run at every texel, where the grid looks at about ten. The bound that keeps programs safe (128 nodes) would refuse nearly every real drawing.

**They meet at one operator.** `Drawing` takes a place and gives four values: _covered_ (0 to 1), _distance_ to the nearest edge, _along_ (0 to 1 on the stroke) and the element's _colour_. Everything a program does with a circle it can then do with a logo: glow by distance, a wave along the outline, noise bending the place, tiling, a kaleidoscope. The layer form of 6.4 is itself a library program around `Drawing`. A tiny SVG of a few circles and boxes _could_ become plain nodes; one path is simpler, so do not.

**For #2566** this adds: the drawing buffer (cells, elements, segments) bound beside the tape buffer, a texture array for the small glow fields, and one more operator. Nothing else.

## 7. Open questions

1. **Frame-time box of #2566.** Keep "no loss", or a budget? _Recommend_ the budget of 5.5, point 2. For the session.
2. **Flash limit over a Director's content.** Refuse, slow down, or dim? _Recommend_ dim: compress the canvas's mean so no swing counts as a flash beyond the limit, say so in `GetState`, and refuse nothing. For the owner, with #2554's answer, so one rule serves lights and walls.
3. **The flown screens' backs.** From the stage they show the plan's picture mirrored. _Recommend_ a `FlipBacks` on the mapping, on by default for drawings with a reading direction. For the owner.
4. **Panels above the canvas.** `SetTrusses` allows 30 m, the canvas would end near 22 m. _Recommend_ black above it, or the canvas's height as the map's bound; check what the show's trims reach.
5. **Default blend.** Add (Resolume) or Normal (disguise)? _Recommend_ Add: every generator here draws light on black.
6. **The word "Look".** Today's enum, the glossary and disguise all use it differently. _Recommend_ `ScreenPreset` for the stack and retiring `EScreenLook` with #2568.
7. **Cycles and the 192-beat loop.** _Recommend_ accepting any `Beats`, documenting the clean ones, and sharing the rule with #2554's phasers.
8. **Live edits of `Beats`.** Jump or carry the phase on? _Recommend_ carry on, plus a `Resync` that returns to the bar.
9. **The heads read the canvas.** grandMA's Bitmap, MagicHD and disguise all let a picture drive fixtures. With canvas textures that is one step away. _Recommend_ an issue of its own, later.
10. **Pictures and film.** The canvas can take them as a layer with no change; only the hand-over is open. Unchanged from #2564.
11. **An SVG with its own colours or the show's?** _Recommend_ `Paint: Palette` for a one-colour drawing, `Own` where it has several.
12. **Real audio** for the equaliser forms: the stage plays none. _Recommend_ leaving 23 as a beat-driven decoration and not calling it an equaliser.

## 8. Not found or unverified

- **Every cost figure** is arithmetic from published peak rates and one Apple example. No GPU time was measured, and no published figure was found for a bytecode interpreter in a Metal compute shader.
- **The game-thread part of a live material compile** (translation, job submission) and the length of the whole compile on this Mac.
- **Hippotizer**: its online manual refuses automated reading. Search results show per-layer Level, Mix Mode and effect engines with a select, a level and five parameters; not relied on above. ArKaos, Avolites Ai and Pixera channel lists were not read.
- **What real shows play** is grounded in one shop's style tags and the tools' own generators. No designer's account or set list was read, so the wording of "reads as content" is judgement throughout.
- **Resolume and Notch on SVG**: not stated in the manual pages read; forum only.
- **TouchDesigner** has no built-in notion of a stored variation that its pages here describe beyond custom parameters and the scene component.
- **Shadertoy**: its help page refused reading; ISF stands for that family.
- **Slope bounds for antialiasing** (5.5, point 8) and **per-element grids** (6.4) are designs without a prototype.
- The WCAG page cites ITU-R BT.1702; the recommendation itself was not read here, only the stage's own note of it.

[r-clips]: https://resolume.com/support/en/clips
[r-sources]: https://resolume.com/support/en/sources
[r-layers]: https://resolume.com/support/en/layers
[r-blend]: https://resolume.com/support/en/blend-modes
[r-effects]: https://resolume.com/support/en/effects
[r-bpm]: https://resolume.com/support/en/bpm
[r-anim]: https://resolume.com/support/en/parameter-animation
[r-dash]: https://resolume.com/support/en/dashboard
[r-input]: https://resolume.com/support/en/input-selection
[r-maps]: https://resolume.com/support/en/input-maps
[r-route]: https://resolume.com/support/en/slice-routing
[r-dmx]: https://resolume.com/support/en/dmx-shortcuts
[r-wire]: https://resolume.com/support/en/wire-introduction
[r-isf]: https://resolume.com/support/en/isf
[r-integ]: https://resolume.com/support/en/wire-resolume-integration
[r-mcp]: https://resolume.com/support/en/mcp-servers
[r-styles]: https://resolume.com/footage/styles
[n-blocks]: https://manual.notch.one/2026.1/en/docs/workflows/working-with-media-servers/blocks/
[n-exposed]: https://manual.notch.one/2026.1/en/docs/workflows/working-with-media-servers/exposed-parameters/
[n-expose]: https://manual.notch.one/2026.1/en/docs/reference/nodes/exposed-nodes/expose-to-block/
[n-nodes]: https://manual.notch.one/2026.1/en/docs/reference/nodes/
[n-fractal]: https://manual.notch.one/2026.1/en/docs/reference/nodes/generators/fractal-noise/
[n-truchet]: https://manual.notch.one/2026.1/en/docs/reference/nodes/generators/truchet/
[n-plasma]: https://manual.notch.one/2026.1/en/docs/reference/nodes/generators/plasma/
[n-feedback]: https://manual.notch.one/2026.1/en/docs/reference/nodes/post-fx/blur/frame-feedback/
[n-code]: https://manual.notch.one/2026.1/en/docs/reference/nodes/procedurals/generators/editable-code/
[d-types]: https://help.disguise.one/designer/layers/layer-types/layer-types-index
[d-common]: https://help.disguise.one/designer/layers/common-layer-properties/common-layer-properties-overview
[d-chevron]: https://help.disguise.one/designer/layers/layer-types/generative/chevron
[d-strobe]: https://help.disguise.one/designer/layers/layer-types/generative/strobe
[d-radar]: https://help.disguise.one/designer/layers/layer-types/generative/radar
[d-scan]: https://help.disguise.one/designer/layers/layer-types/generative/scan
[d-blend]: https://help.disguise.one/designer/layers/common-layer-properties/blend-mode
[d-mask]: https://help.disguise.one/designer/layers/mask-blending
[d-looks]: https://help.disguise.one/designer/timeline-tracks-transports/looks
[d-looklayer]: https://help.disguise.one/designer/layers/layer-types/content/look-layer
[d-map]: https://help.disguise.one/designer/mapping/mapping-types-overview
[d-parallel]: https://help.disguise.one/designer/mapping/mapping-types/parallel-mapping
[d-sock]: https://help.disguise.one/workflows/sockpuppet/sockpuppet-overview
[d-sockseq]: https://help.disguise.one/workflows/sockpuppet/sequencing-sockpuppet
[d-cross]: https://help.disguise.one/designer/timeline-tracks-transports/universal-crossfade
[d-mcp]: https://help.disguise.one/designer/apis/mcp-server
[t-top]: https://docs.derivative.ca/TOP
[t-custom]: https://docs.derivative.ca/Custom_Parameters
[t-comp]: https://docs.derivative.ca/Composite_TOP
[t-feedback]: https://docs.derivative.ca/Feedback_TOP
[t-beat]: https://docs.derivative.ca/Beat_CHOP
[t-noise]: https://docs.derivative.ca/Noise_TOP
[t-scene]: https://docs.derivative.ca/Palette:sceneChanger
[t-kantan]: https://docs.derivative.ca/Palette:kantanMapper
[t-glsl]: https://docs.derivative.ca/GLSL_TOP
[t-svg]: https://docs.derivative.ca/Palette:webSvg
[m-media]: https://docs.madmapper.com/madmapper/6/3.-media/media-bin
[m-glsl]: https://docs.madmapper.com/madmapper/6/3.-media/writing-custom-glsl-materials
[m-lib]: https://docs.madmapper.com/madmapper/6/14.-technical-notes/glsl-shader-functions-reference
[m-cues]: https://docs.madmapper.com/madmapper/6/10.-timelines/scenes-and-cues
[m-groups]: https://docs.madmapper.com/madmapper/6/4.-surfaces/surface-groups-and-masks
[m-ai]: https://docs.madmapper.com/madmapper/6/12.-advanced/mad-ai-extension
[m-svg]: https://docs.madmapper.com/madmapper/6/4.-surfaces/svg-import-and-animation
[g-server]: https://help.malighting.com/grandMA2/en/help/key_basic_fixture_type_server.html
[g-bitmap]: https://help.malighting.com/grandMA3/2.3/HTML/bitmap.html
[c-pers]: https://docs.chamsys.co.uk/magichd/DMX-personality/personality.html
[p-dmx]: https://support.renewedvision.com/hc/en-us/articles/360011791133-DMX-Fixture-List-for-PVP3
[i-json]: https://docs.isf.video/ref_json.html
[i-vars]: https://docs.isf.video/ref_variables.html
[h-src]: https://github.com/hydra-synth/hydra-synth/blob/main/src/glsl/glsl-functions.js
[h-seq]: https://hydra.ojack.xyz/docs/docs/learning/sequencing-and-interactivity/
[k-prospero]: https://www.mattkeeter.com/projects/prospero/
[k-mpr]: https://www.mattkeeter.com/research/mpr/
[k-sync]: https://ar5iv.labs.arxiv.org/html/2304.09673
[k-neeman]: https://joe.neeman.me/posts/prospero/
[a-wwdc]: https://developer.apple.com/videos/play/wwdc2023/10127/
[q-sdf]: https://iquilezles.org/articles/distfunctions2d/
[s-msdf]: https://github.com/Chlumsky/msdfgen
[s-ravg]: https://hhoppe.com/proj/ravg/
[s-conform]: https://www.w3.org/TR/SVG2/conform.html
[s-native]: https://svgwg.org/specs/svg-native/
[s-struct]: https://www.w3.org/TR/SVG2/struct.html
[s-interact]: https://www.w3.org/TR/SVG2/interact.html
[s-embedded]: https://www.w3.org/TR/SVG2/embedded.html
[s-text]: https://www.w3.org/TR/SVG2/text.html
[s-paths]: https://www.w3.org/TR/SVG2/paths.html
[w-flash]: https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html
[x-chauvet]: https://chauvetprofessional.com/?p=34003
[x-m2]: https://en.wikipedia.org/wiki/Apple_M2
