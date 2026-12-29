# Unreal Engine 5.9 on Apple silicon

What the launcher build of Unreal Engine 5.9.0 (changelist 61469031) does on the owner's M2 Max with 32 GB, where neither the stage's code nor its config can say it. Read from the engine's source (paths relative to `UE_5.9/Engine/`) and measured on the host in December 2026; **[measured]** marks the second, **[web]** a page.

## The project configuration

`apps/stage/Config/` holds the settings, each with its reason. What stands behind them:

- **SM6 on Metal** needs macOS 15 and an M2 or newer (`MetalRHI.cpp:256-269`). Metal gives the engine no mesh shaders and no cluster operations.
- **Ray tracing hardware starts with the M3 [web]** ([Apple](https://developer.apple.com/videos/play/tech-talks/111375/)): on the M2 Max every ray of Lumen, MegaLights and reflections is compute, so samples, downsampling and the number of ray-traced instances drive the frame.
- **Building needs the whole of Xcode**, 15.2.0 to 27.9.0, with 26.1.1 the main version (`Config/Apple/Apple_SDK.json`), and in Xcode 26 the Metal toolchain on top: `xcodebuild -downloadComponent metalToolchain` **[web]** ([forum](https://developer.apple.com/forums/thread/787221)). Without it shaders are stored as text and compiled as the game runs.
- **No MetalFX** exists in the engine; MegaLights is experimental, Niagara Fluids beta.

### The LED wall's light in the haze

`r.Lumen.TranslucencyVolume.Enable=0` takes the wall's light out of the fog. Beside the reason in `DefaultEngine.ini`, the engine gives two terms the wrong sign: the fog builds the phase function's first band as `(y, z, x)`, while the volume stores its light with `SHBasisFunction` as `(-y, z, -x)`, so a camera that looks away from the wall gets about twice the isotropic scattering where the true phase function gives an eightieth.

The true route, a rect light over each region of the screens that lights the fog alone, was built, measured and declined: it adds 3 to 10 nits over a view ray, a veil that takes the black from the hall. At 33 s the mean of the picture rises from 28 to 77 of 255 in the Hall, 45 to 60 in the Booth, 33 to 81 from the Crane and 33 to 79 from the Floor **[measured]**. A second try in the later air ended the same ([hall-air.md](hall-air.md#the-led-walls-own-light-in-the-haze)).

## 2. Nanite on Metal

- **Rays see the fallback.** `Nanite::GetRayTracingMode` drops cluster acceleration structures (CLAS) on Metal, so shadows, reflections and Lumen trace each mesh's simplified copy, whose error the stage sets (`MeshAssetSettings.h`).
- **Long thin triangles are measured wrong [measured].** A ray that met a triangle 80 m long and 1 cm wide at a slant came back 20 cm short, though the same triangles traced on the processor have it right. The copy's simplifier merges a straight tube's rings into such triangles, so a tube is modelled in pieces of a few metres.
- **World position offset does not reach the rays** of instanced meshes (`r.RayTracing.Geometry.InstancedStaticMeshes.EvaluateWPO` is 0).
- **A skinned mesh's Nanite data differs from build to build [measured]** (#2463), also with `-onethread`, while its LOD model is the same to the byte; static meshes build the same bytes every time. The saved packages stay the same, since derived data is not saved. What is lost is the check: the log lines "Cache put found non-deterministic value" stay in every generate.

### A compute pass of the stage's own through the ray-traced scene (#2587)

- A view extension with `ESceneViewExtensionFlags::SubscribesToPostTLASBuild` is called in `PostTLASBuild_RenderThread` and takes the scene from `UE::FXRenderingUtils::RayTracing::GetRayTracingSceneViewRDG`. The shader needs `CFLAG_InlineRayTracing` and `CFLAG_Wave32`; `NiagaraAsyncGpuTraceProviderHwrt.cpp` is a working example.
- **Bind `View`**, or `FRayDesc::GetNativeDesc` starts every ray 2.14 cm beside its place, from every camera alike.
- **Compile with `VF_SUPPORTS_PRIMITIVE_SCENE_DATA`**, or `GetPrimitiveData` reads a buffer no compute pass binds; the engine says so once, in the run that compiled the shader.
- **Cost [measured]:** 10,000 rays about .3 ms, 127,000 about .7 ms.

## Materials and textures

- **A stale shader cache can draw the default material** (#2437). The translated HLSL's key in the derived data cache holds the material's `StateId` and not its graph, and an include that is missing drops out of the key unsaid. So the Generator derives each `StateId` from the graph (`MaterialAssetWriter`).
- **Two ways of compiling a material without a renderer crash the editor [measured]**: a standalone `FMaterialResource` (`check(NumRefs.load() > 0)` in `FMaterialShaderMap::Release`, cause not traced), and an `FMaterialResourceStats` deleted directly. `MaterialAssetWriter::Compile` takes the way that holds.
- **Canvas mips [measured].** Mips above 0 that are built in the frame of a canvas draw read black on Metal, while mip 0 holds the drawing; built in any later frame they are right. The likeliest place is the hand-over between the two render graphs, the second registering the texture with a stale access state. No Spec can see it, since the tests render nothing.
- **Textures that only a canvas draw or a light function reads stay blurred [measured]**, at the coarse mips they loaded with: the streamer learns of the meshes in view alone. `NeverStream` keeps them whole.
- **A light function the atlas refuses fails in silence**, as does one past the last slot: the light shines unshaped at its full level. `Perihelion.LightFunctionMaterials` checks the first, the rig logs the second.

## Runs on the Mac

- **The exit code a run asks for is ignored [measured]** (`RequestExitWithStatus`): Automation's `Quit` after failing tests ends with 0. A run's verdict comes from its report (`-ReportExportPath=`).
- **Logs and `<exe>-<pid>.result.json`** lie in `~/Library/Logs/Unreal Engine/<Project>Editor/` for an editor, commandlet or test run and in `~/Library/Logs/<Project>/` for a `-game` run.
- **`-RenderOffScreen`**, which agent mode adds, renders and captures normally, though no Mac code reads it **[measured]**.
- **`HighResShot`** is a command of the local player: it works from `-ExecCmds` and does nothing, unsaid, through `GEngine->Exec` (#2427).
- **`FParse::Value` stops at the first comma** unless told not to, so a switch that takes a list reads its first entry only (#2379).
- **The engine's image comparison** (`Extras/AgentTools/`, `look/compare.py`) needs numpy, which neither Python here has; the stage has `npm run compare:images`.
- **The derived data cache** is a Zen store under `~/Library/Application Support/Epic/UnrealEngine/Common/Zen/Data`. `-ddc=Cold` gives a run an empty store of its own (`Data_Cold`, emptied at every start) and leaves the shared one alone; two cold runs at once share it, so they run one after the other. **Time is no measure of a cold cache**: cold suites took 75 s to over 4 minutes, a warm one 120 s. Count the misses instead (`-LogCmds="LogDerivedDataCache Verbose"`) (#2462).

## 10. Other risks

- **Memory.** The engine reserves 70 % of the video memory for textures, about 22 GB of the 32 the Mac shares; with the editor and its shader workers beside it the Mac can swap. `r.Streaming.PoolSize` lowers it.
- **Two concurrent runs of one project** need a `-ZenDataPath=` each.

## Answers from the host

Medians of `-game` runs on the M2 Max, `-csvGpuStats`, 2560 × 1440 with TSR at 100 %, unless a line says otherwise, read on macOS 15 but for [the last part](#on-macos-27). **Every pass of a run also slowed by up to two times in one sitting minutes apart, all variants alike, so compare variants within one sitting.**

| Lighting of a scene of boxes                           | GPU ms                               | Largest passes, ms                                 |
| ------------------------------------------------------ | ------------------------------------ | -------------------------------------------------- |
| 384 MegaLights, all shadowed by rays, lighting the fog | 24.7 at best, 41 to 46 in other runs | TSR 7.2, Lumen's screen probes 5.3, MegaLights 4.5 |
| 384 MegaLights, the 12 nearest shadowed                | 21.3                                 | TSR 7.1, probes 5.3, MegaLights 4.2                |
| 384 lights without MegaLights, 16 shadowed             | 35.9                                 | Lights 14.0, probes 5.3, fog 1.9                   |
| No lights, 384 additive cones                          | 18.5 to 18.7                         | TSR 7.3, probes 5.3                                |

- **On the built stage the shadows are nearly free.** With all 498 heads shadowed a held frame at the Floor takes 64.3 ms, with the 16 nearest 63.9, and nothing swings.
- **Hit lighting** (`r.Lumen.HardwareRayTracing.LightingMode 2`) works on Metal and costs .4 ms with four lights; with 384 MegaLights its reflections took 6.6 ms in a slow run.
- **TSR costs 7.1 ms** at this output size, which a lower input resolution does not shrink.
- **The game thread** of a playing frame takes 4.6 to 5.8 ms, of which the rig's lights .45 to .48, the lasers .06, effects and air next to nothing; a held one takes 1.1 (1920 × 1080, Floor at 40 s).
- **What listens** is in [ADR 0037](../adr/0037-remote-control-and-mcp-listen-on-localhost-only.md).

### On macOS 27

Read on 29 December 2026 (macOS 27.3.1, Xcode 27.3, the same engine build, #3448): the built stage at 1920 × 1080 with the confetti off.

| Run                                                                               | GPU ms, median | On macOS 15 |
| --------------------------------------------------------------------------------- | -------------- | ----------- |
| Floor, held at 2.8 s, 302 frames (95th percentile 67.2)                           | 65.4           | not read    |
| Floor, playing from 31.5 s, the stage as it is named twice in one run of 7 rounds | 85.7 and 85.0  | 84.0        |
| Crane, playing from 31.5 s, the rounds before each switch to no MegaLights        | 79.7           | 80.4        |

- **No difference between the systems shows**: the rounds of the playing run lie between 66.9 and 98.4 ms, since each plays other seconds of the show.
- **What runs:** SM6, ray tracing and its shaders, Nanite, Lumen's screen probes and MegaLights. `GPU/TemporalSuperResolution` and `GPU/LumenReflections` read 0 in every frame, which is no proof that they do not run (#3040).
- **The lights end where they should**: `compare:reaches` compared 1,465,696 rays, of which 40 graze an edge and none is apart.
- **MegaLights holds as the choice.** From the Crane the GPU takes 207 ms at the median without it against 79.7: virtual shadow maps for the heads 97, the volumetric fog 51, the translucent lighting 30, the lights 16, where MegaLights itself takes 3.4. Single frames took up to 1.5 s, and the rounds right after the variant were still slower (109 ms), so only the rounds before it count for the stage as it is. The other Views were not tried.
- **The switch is `r.MegaLights.Allowed`** (`MegaLights.cpp:37`). Unreal 5.9 has no `r.MegaLights`: a bench that set it to 0 changed nothing.
- **No run hung**, and the GPU came back to rest within 10 s of each. Four runs do not show that the hang of #2831 is gone.

Still open: Remote Control in a Shipping build, the cost of the truss's fallback in ray tracing, the cost of a heterogeneous volume, and what `r.Shaders.BoundsChecking=1` and `r.Shaders.ZeroInitialise=1` of the engine's Mac profile cost.
