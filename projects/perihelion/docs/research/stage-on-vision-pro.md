# The stage on an Apple Vision Pro

Research for issue #2669, which serves the plan of #2663: the stage runs on an Apple Vision Pro with an M5 later, a web app on another machine chooses a track, and the stage downloads the audio and a cue list and plays both in sync. The note answers the issue's five questions and the owner's two additions (the ray tracing hardware of the M5, foveated rendering), and ends with what an experiment must answer and a recommendation.

## Sources and method

- **The engine is the source.** Engine facts come from the launcher install at `/Users/Shared/Epic Games/UE_5.9/Engine` (5.9.0, changelist 61469031, an installed build), as in [the Apple silicon note](unreal-5.9-on-apple-silicon.md). Paths are relative to `Engine/`, line numbers belong to that install.
- **The launcher's manifest.** Some files of the visionOS target are not on disk. The launcher's manifest of this install (`UE_5.9/.egstore/044DFD0775FA7803777B3BFAD096C136.manifest`, zlib-compressed, read with Python) lists what the launcher can install; it is cited as "the manifest".
- **Web claims.** A claim from the web is marked **(web)** with its URL; Apple's and Epic's own pages come first. A claim from a forum or a third party says so. Apple's performance figures are its own "up to" marketing claims, not measurements, and are used as such.
- **Host facts.** A fact read on the owner's Mac is marked **(host)**.
- **The stage's numbers.** The arithmetic starts from an alternated `unreal:bench` of the build of `3e591c2fd` at 1920×1080 on the Mac's M2 Max (the Floor, In crowd and Crane, with and without the crowd), run by the coordinating session; earlier frame times come from the issues (#2344, #2345, #2347, #2468), at 2560×1440.
- **Nothing was run.** Nothing was built, installed or downloaded, no engine ran and no headset was used. What only a device answers is listed in "What an experiment must answer".
- **Sections and questions.** Section 1 answers the issue's question 1, section 2 question 2, section 3 is the owner's addition (foveated rendering), sections 4, 5 and 6 answer questions 3, 4 and 5.

## The answer in short

- **The engine's visionOS target cannot run this stage's renderer.** Unreal 5.9 builds visionOS without hardware ray tracing at all, so Lumen on hardware ray tracing and MegaLights do not exist there, whatever the M5 can do. Its default renderer is the mobile one; the desktop renderer (SM6, Nanite, software Lumen) is in the code but untried in a headset. Foveation is switched off in the engine's code.
- **The frame time is out of reach by more than an order of magnitude.** The headset needs about 11 times the pixels of the Mac's 1080p bench at 90 frames a second, on a GPU with about 0.6 times the M2 Max's throughput: the measured frame becomes about 77 times the headset's budget, what visionOS can draw of it about 45 times, and even with foveation, half the resolution and no Lumen it stays about 7 times over (section 2). The shafts' per-pixel march is the largest single cost; the crowd is about 6 % of it.
- **A Mac rendering for the headset exists at Apple, not in Unreal.** macOS 26 lets a Mac app render an immersive space for a Vision Pro (`RemoteImmersiveSpace`); Unreal 5.9 has no code for it, and the Mac would still have to draw the headset's pixels at 90 frames a second.
- **Remote Control does not run on visionOS**, and neither does the engine's WebSocket client; the engine's HTTP client does. The stage on a headset would connect out over HTTP.
- **Audio and storage are the easy part:** the audio mixer runs on visionOS with a clock, a downloaded WAV can be played through `USoundWaveProcedural`, and `Library/Caches` is the place for a cache the system may clear.

## 1. The engine's target

### Facts

**The launcher's engine can target visionOS, once its component is installed.**

- `Config/BaseEngine.ini:4039-4041` lists the installed platform configurations for visionOS (DebugGame, Development, Shipping, `arm64`), each with `RequiredFile="Engine/Binaries/VisionOS/UnrealGame.target"`.
- **(host)** `Engine/Binaries/` holds only `DotNET`, `Mac` and `ThirdParty`: no visionOS (nor iOS) game binaries are installed. The manifest lists `Engine/Binaries/VisionOS/UnrealGame`, `UnrealGame-VisionOS-DebugGame`, `UnrealGame-VisionOS-Shipping` and their `.target` files, beside those of iOS, tvOS and Android, so the launcher ships them as an optional part of the install.
- What is on disk is the build tooling: `Platforms/VisionOS/` holds the configuration, UnrealBuildTool's and AutomationTool's visionOS code and the `OpenXRVisionOS` plugin. The manifest lists more under `Platforms/VisionOS/Source/Runtime/` (`Launch`, `VisionOSRuntimeSettings`, Oodle's libraries, `uLangCore`) that is not on disk and was not read.
- `Platforms/VisionOS/Build/InstalledEngineBuild.xml:4` declares `WithVisionOS` with `DefaultValue="false"` and lines 23-38 compile `UnrealGame` for visionOS with `-precompile`, which is how an installed build gets its precompiled game.
- A source build is not needed to build for visionOS; it is needed for anything the precompiled engine leaves out (hardware ray tracing below).

**Xcode and SDK.**

- `Platforms/VisionOS/Config/VisionOS_SDK.json:6` asks for Xcode 15.3.0 or later and line 9 for visionOS 1.0 or later; it inherits `Config/IOS/IOS_SDK.json`, which inherits `Config/Apple/Apple_SDK.json:3-5`: main version 26.1.1, the range 15.2.0 to 27.9.0.
- `Platforms/VisionOS/Source/Programs/UnrealBuildTool/VisionOSToolChainSettings.cs:11` builds against the `XROS` and `XRSimulator` SDKs.
- **(host)** Xcode 26.3 is installed with the visionOS 26.2 SDK (`xcodebuild -showsdks`), inside the range; no visionOS simulator runtime is listed.
- `Platforms/VisionOS/Config/DataDrivenPlatformInfo.ini:12-14` enables the platform on a Mac host only.

**visionOS is iOS with a flag.**

- `Platforms/VisionOS/Config/DataDrivenPlatformInfo.ini:3` sets `IniParent=IOS`, line 4 reads the iOS settings section `/Script/IOSRuntimeSettings.IOSRuntimeSettings`.
- `Platforms/VisionOS/Source/Programs/UnrealBuildTool/UEBuildVisionOS.cs:21` derives `VisionOSPlatform` from `IOSPlatform`, line 98 defines `PLATFORM_VISIONOS=1` and line 111 compiles against the iOS headers (`OVERRIDE_PLATFORM_HEADER_NAME=IOS`).
- `Platforms/VisionOS/Source/Developer/VisionOSTargetPlatformSettings/Private/VisionOSTargetPlatformSettingsModule.cpp:16` creates the iOS target settings with the visionOS flag, and `Source/Developer/IOS/IOSTargetPlatformSettings/Private/IOSTargetPlatformSettings.cpp:163-203` gives visionOS the iOS shader formats: `SF_METAL_ES3_1_IOS` with `bSupportsMetal`, `SF_METAL_SM6_IOS` with `bSupportsMetalMobileSM6`, `SF_METAL_SM5_IOS` with `bSupportsMetalMobileSM5`.

**The default renderer is the mobile one.**

- `Config/BaseEngine.ini:3225-3281` (the iOS settings every project inherits) sets `bSupportsMetal=True` (line 3234) and neither `bSupportsMetalMobileSM5` nor `bSupportsMetalMobileSM6`, and `Config/IOS/BaseIOSEngine.ini` sets neither. So a project that does nothing ships `METAL_ES3_1_IOS` only.
- `Config/IOS/DataDrivenPlatformInfo.ini:50-65` declares `METAL_ES3_1_IOS` with `bIsMobile=true`: the mobile renderer, with no Nanite, Lumen, MegaLights or ray tracing.
- The device profile is a mobile one: `Config/BaseDeviceProfiles.ini:919-923` bases `[VisionPro DeviceProfile]` on `IOS_High` and sets `r.Mobile.XRMSAAMode=2`.

**The desktop renderer is in the code, untried in a headset.**

- `Config/IOS/DataDrivenPlatformInfo.ini:84-133` declares `METAL_SM6_IOS`: SM6 (line 86), not tiled (88), TSR's history (`bSupportsGen5TemporalAA`, 91), Lumen GI (92), distance fields (90), Nanite (119) with 64-bit image atomics (120), ray tracing at the shader platform's level (110-117), no mesh shaders (125-126) and no instanced stereo (103).
- `Source/Runtime/Apple/MetalRHI/Private/MetalRHI.cpp:260-269` grants SM6 on a device that is no Mac only for `GPUFamilyApple9` or later, behind `@available(macOS 15.0, iOS 18.0, *)`, whose `*` reads as any visionOS version. Lines 311-366 pick SM6 on iOS and visionOS when the project sets `bSupportsMetalMobileSM6`, SM6 is requested and the device passes; otherwise SM5, then ES3.1. Line 509 sets the 64-bit atomics Nanite needs on any SM6 device.
- **(web)** Apple's Metal feature set tables put M3 and M4 GPUs in the Apple9 family and M5 in Apple10 ([feature sets](https://developer.apple.com/metal/feature-sets), [capabilities](https://developer.apple.com/metal/capabilities/), read through a search summary). So the M5 headset passes the SM6 check; the first Vision Pro's M2 (Apple8) does not.
- Whether the visionOS XR path runs the desktop renderer was not found in the source either way: the swapchain's formats name both ("Correct for deferred" and "Possibly correct for mobile forward", `Platforms/VisionOS/Plugins/Runtime/OpenXRVisionOS/Source/OXRVisionOS/Private/OXRVisionOSSession.cpp:370-371`).

**No hardware ray tracing on visionOS.**

- `Source/ThirdParty/Apple/MetalShaderConverter/MetalShaderConverter.build.cs:73-76` takes the module for Mac, iOS, tvOS and visionOS, but defines `METAL_USE_METAL_SHADER_CONVERTER=1` only for Mac (lines 90-97) and for iOS where `ShouldIncludeMetalShaderConverterForIOS` allows it (98-116, the rule at `Source/Programs/UnrealBuildTool/Platform/IOS/UEBuildIOS.cs:818-850`, which reads the iOS settings); line 117 reads `// TODO: tvOS and VisionOS`.
- `Source/Runtime/Apple/MetalRHI/Private/MetalRHIPrivate.h:45-49` defaults the converter to 0 and defines `METAL_RHI_RAYTRACING` as the converter. So on visionOS the block of `MetalRHI.cpp:1113-1144` that sets `GRHISupportsRayTracing` and `GRHISupportsInlineRayTracing` is not compiled.
- `Source/Runtime/RenderCore/Private/RenderUtils.cpp:2077-2078` allows ray tracing only with `GRHISupportsInlineRayTracing`. Nothing ray traced runs: no Lumen on hardware ray tracing, no ray-traced shadows, no MegaLights.
- **(host)** The manifest lists the converter's library only as `Engine/Binaries/ThirdParty/Apple/MetalShaderConverter/Mac/libmetalirconverter.dylib`; no build of it for a device is in the launcher's install. Ray tracing on visionOS would need a source build, a converter library for visionOS and Epic's missing branch: engine work, not a setting.
- `Source/Programs/UnrealBuildTool/Platform/IOS/UEBuildIOS.cs:1238-1241` still defines `RHI_RAYTRACING=1` when a project sets ray tracing and SM6, so the renderer compiles its ray tracing code while the RHI never reports support.

**Feature by feature, on `METAL_SM6_IOS` on an M5.**

- **Nanite.** `DoesPlatformSupportNanite` (`RenderUtils.cpp:1466-1485`) needs the project setting and the platform's `bSupportsNanite`, both given; the atomics are set (above). Available by the source; untried.
- **Lumen.** `DoesPlatformSupportLumenGI` (`RenderUtils.cpp:2788-2810`) needs `bSupportsLumenGI`, SM6 and no forward shading, all given. Only software Lumen (distance fields) is possible, since hardware ray tracing is missing. Untried.
- **MegaLights.** `ShouldCompileMegaLightsShaders` (`RenderUtils.cpp:2826-2845`) refuses a mobile platform and needs SM6, wave operations and ray tracing; `MegaLights::IsEnabled` (`Source/Runtime/Renderer/Private/MegaLights/MegaLights.cpp:512-518`) also needs `IsHardwareRayTracingSupported`, which needs `IsRayTracingEnabled` (`MegaLightsRayTracing.cpp:348-361`). Not available on visionOS in 5.9.
- **Virtual shadow maps.** `DoesPlatformSupportVirtualShadowMaps` (`RenderUtils.cpp:1687-1693`) follows Nanite. Available by the source; untried.
- **Volumetric fog, Niagara, TSR.** No visionOS-specific gate was found for volumetric fog or Niagara on SM6. TSR needs `bSupportsGen5TemporalAA`, which `METAL_SM6_IOS` sets (line 91); whether TSR works on the stereo layout of the headset was not found.

**The XR plugin: full immersion through Compositor Services.**

- `Platforms/VisionOS/Plugins/Runtime/OpenXRVisionOS/OpenXRVisionOS.uplugin:6` describes it as exposing "visionOS full immersion to Unreal as if it was an OpenXR runtime"; lines 15-16 mark it beta and experimental, lines 26-28 allow it on visionOS only.
- The app is SwiftUI (`Platforms/VisionOS/Config/BaseVisionOSEngine.ini:2`, `bUseSwiftUIMain=true`). `Source/Runtime/Launch/Private/Apple/SwiftMain.swift:182-192` opens an `ImmersiveSpace` with a `CompositorLayer` and offers the full and mixed immersion styles; `Source/Runtime/Apple/MetalRHI/Private/MetalDevice.cpp:189-192` takes the Metal device from that layer.
- **The layer.** `SwiftMain.swift:124` sets the shared layout (one texture for both eyes), line 126 sets `isFoveationEnabled = false`, line 130 an 8-bit sRGB colour format and line 133 a 32-bit depth with stencil.
- **Stereo.** `Platforms/VisionOS/Config/VisionOSEngine.ini:8-10` forces `vr.InstancedStereo=False`, `vr.MobileMultiView=False` and `xr.OpenXRAcquireMode=1` for every project, so each eye is drawn as its own view. `OXRVisionOSSession.cpp:56` allows one stereo layer.
- **The eye's size.** `OXRVisionOSInstance.cpp:108-117` takes the swapchain's size from the layer's viewport at run time; the number is not in the source.
- **Frame timing.** `OXRVisionOSSession.cpp:939-966` reads each frame's timing from `cp_frame_predict_timing`. Line 900 holds a fallback period of `6 * 1000000` nanoseconds with the comment "This is 90fps"; 6 ms is about 167 frames a second, so the comment and the value disagree, and the fallback only stands until real timing arrives.
- **Pause.** `OXRVisionOSSession.cpp:131-148` and `845-870` follow the layer's paused, running and invalidated states.

**The M5 headset's device profile.**

- `Config/BaseDeviceProfiles.ini:348` maps `RealityDevice14,1` (the first model) to `VisionPro`; lines 356-357 map `VisionPro0.*` and `VisionPro1.*` as fallbacks, and line 358 anything else to `IOS`. The M5 model's identifier is not in the list; which profile it gets is not found.

**What the crowd can use there** (the owner chose a lighter crowd whose people still look real).

- The stage's crowd is `UInstancedSkinnedMeshComponent`s (`apps/stage/Source/Perihelion/Private/Crowd/CrowdPart.cpp:173-177`), kept out of ray tracing unless `Perihelion.Crowd.RayTracing` is 1 (lines 69 and 85).
- `Source/Runtime/Engine/Private/InstancedSkinnedMeshSceneProxyDesc.cpp:47-57` creates a Nanite proxy when the mesh is Nanite-skinned and a plain instanced skinned proxy otherwise, so the component has a path without Nanite. `NaniteSkinnedMeshesSupported` (`RenderUtils.cpp:1545-1550`) is a console variable (`r.Nanite.AllowSkinnedMeshes`), not a platform gate; on the mobile renderer Nanite is absent.
- Ray tracing is absent on visionOS, so the crowd's cost in ray tracing that #2345 measured (43.8 ms in ray tracing against 35.9 to 36.1 out of it, at In crowd) does not arise there.
- `METAL_SM6_IOS` declares `bSupportsHairStrandGeometry=true` (`Config/IOS/DataDrivenPlatformInfo.ini:118`), so the shader platform allows strand hair; whether it runs on the headset was not tried.
- Whether the plain instanced skinned proxy renders on the mobile renderer, and how hair cards and subsurface skin render on either visionOS renderer: not found.

**Epic's documentation (web).**

- **(web)** Epic's 5.9 page of supported XR devices lists Apple Vision Pro under mobile head-mounted devices with "visionOS 1.1" as its SDK and points to a quick start guide ([supported XR devices](https://dev.epicgames.com/documentation/en-us/unreal-engine/supported-xr-devices-in-unreal-engine)); the guide ([quick start](https://dev.epicgames.com/community/learning/tutorials/1JWr/unreal-engine-apple-vision-pro-quick-start-guide)) returned no text to the fetcher and was not read. No Epic page listing the rendering features on visionOS was found.
- **(web, forum)** An Epic staff member wrote on 25 August 2025 that remote rendering, progressive immersion and dynamic render quality are "on our roadmap to be investigated", not expected before 5.8 ([forum](https://forums.unrealengine.com/t/vision-pro-state-of-remoteimmersivespace/2650665)).

### What it means

- The stage as built (Lumen on hardware ray tracing, MegaLights, the beams as MegaLights spots in volumetric fog) cannot run on the headset in Unreal 5.9, not for the chip but for the engine's target. The nearest native form is SM6 with Nanite, software Lumen or none, classic lights and volumetric fog, all untried in a headset.
- The owner's point that the M5 has ray tracing hardware holds for the chip, but Unreal 5.9 does not use it on visionOS.

## 2. The frame time

### Facts

**The headset (web, Apple).**

- **(web)** M5 in Vision Pro: 10-core CPU, 10-core GPU with hardware-accelerated ray tracing, 16 GB unified memory, 153 GB/s; displays of 23 million pixels in all at a 7.5-micron pitch; refresh rates of 90, 96, 100 and 120 Hz; no per-eye resolution is given ([specs](https://www.apple.com/apple-vision-pro/specs/)).
- **(web)** With the M5 the headset "renders 10 percent more pixels" than before and may raise the refresh rate to 120 Hz "when users look at their physical surroundings" and for Mac Virtual Display ([newsroom, October 2025](https://www.apple.com/newsroom/2025/10/apple-vision-pro-upgraded-with-the-m5-chip-and-dual-knit-band/)).
- **(web)** Apple's guide to fully immersive Metal content says to "render up to 90 frames a second" ([Drawing fully immersive content using Metal](https://developer.apple.com/documentation/compositorservices/drawing-fully-immersive-content-using-metal)). The budget below is 90 frames a second, 11.1 ms.
- How many pixels Compositor Services hands an app per eye without foveation: not found in Apple's documentation; Unreal reads it at run time (section 1).

**The GPUs (web, Apple's "up to" claims).**

- **(web)** M5's GPU: graphics "up to 30 percent faster" than M4 and "up to 2.5x faster" than M1; third-generation ray tracing "up to a 45 percent graphics uplift" over M4 in apps using ray tracing ([M5 newsroom](https://www.apple.com/newsroom/2025/10/apple-unleashes-m5-the-next-big-leap-in-ai-performance-for-apple-silicon/)).
- **(web)** M1 Max (32-core GPU): "up to 4x faster graphics performance than M1" ([M1 Pro and M1 Max newsroom](https://www.apple.com/newsroom/2021/10/introducing-m1-pro-and-m1-max-the-most-powerful-chips-apple-has-ever-built/)). M2 Max: up to 38 GPU cores, graphics "up to 30 percent faster than M1 Max", 400 GB/s ([M2 Pro and M2 Max newsroom](https://www.apple.com/newsroom/2023/01/apple-unveils-m2-pro-and-m2-max-next-generation-chips-for-next-level-workflows/)).
- **(host)** The owner's M2 Max has a 30-core GPU (`system_profiler SPDisplaysDataType`).
- **(web)** Dedicated ray tracing hardware starts with the M3 family; the M2 Max runs every ray on its shader cores ([the Apple silicon note](unreal-5.9-on-apple-silicon.md#10-other-risks), section 10).
- No benchmark site is used. No primary source compares the M5's GPU with the M2 Max's directly.

**The stage's measured frame (M2 Max).**

- **The base of the arithmetic.** `unreal:bench` on the build of `3e591c2fd` at 1920×1080, the show held at 45 s (a heavy moment), `base`, `Perihelion.Crowd.Show=0` and `base` alternated over 8 rounds; the two bases agree within 0.03 ms of GPU (the run's result files, read for every pass). GPU per frame:

| View     | With the crowd | Without | The crowd                                     |
| -------- | -------------- | ------- | --------------------------------------------- |
| Floor    | 53.3 ms        | 46.7 ms | 6.5 ms, 12 %                                  |
| In crowd | 52.0 ms        | 50.1 ms | 1.9 ms, 4 %                                   |
| Crane    | 54.3 ms        | 49.3 ms | 4.8 ms, 9 % (its rounds spread by up to 6 ms) |

- **The Floor's passes with the crowd, ms:** Translucency 15.2, Lumen's screen probe gather 8.3, Nanite's visibility buffer 6.7 (1.5 without the crowd), depth of field 6.0, Lumen scene lighting 5.7, Lumen reflections 2.7, MegaLights 2.5, Nanite's base pass 1.9 (1.2 without), volumetric fog 1.2, deferred lighting 0.5, translucent lighting 0.4, post-processing 0.4, Lumen scene update 0.3; the passes of the ray tracing scene itself (`RayTracingScene`, `NaniteRayTracing`, `RayTracingGeometry`) take under 0.03 together.
- **TSR is 0 ms in these profiles** (`TemporalSuperResolution`), where #2344 measured 7.3 ms of it at 2560×1440; why was not found. The arithmetic below leaves it out, so a headset frame with TSR would cost more.
- **What Translucency is here.** The heads' shafts are additive unlit materials on instanced cone meshes (`apps/stage/Source/PerihelionEditor/Private/Light/FixtureBeamsStep.cpp:135`) whose pixel shader integrates the haze along each view ray inside the cone (`apps/stage/Shaders/StageBeam.ush:7-11`); the lasers' sheets and beams are additive unlit too (`LaserBeamsStep.cpp:183`), with the haze's scattering in closed form (`StageLaser.ush:5-7`); the CO2 jets' fog is an alpha-composite material marched along each view ray through the plume (`Effects/JetFogMaterial.cpp:124`, `StageJet.ush:4`); the haze itself is a volume material read by volumetric fog (`Light/StageHazeStep.cpp:60`). So Translucency is fragment work that follows the screen area the shafts and jets cover, the work a rasterization rate map thins.
- **Earlier figures, for scale.** Held moments at 2560×1440: 41 to 46 ms, of which Lumen's screen probe gather 18 to 23 (#2344); the show playing at 1440p: 37.7 ms at the median, 52.2 at the 95th percentile (#2468); every one of the 498 heads lit at the Floor: Translucency alone 53.7 ms (#2347), a ceiling the show never reaches.
- GPU times on this Mac vary by up to two times between sittings, so all of these are orders of magnitude, not budgets; the alternated figures above compare within their sitting only.

### The ray-traced share (the owner's note)

The Floor's frame with the crowd (53.3 ms) falls into four kinds of work:

| Kind                                      | Passes                                                                                                                                                             | ms   | Share |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- | ----- |
| A. Traces rays (compute)                  | Lumen's screen probe gather, scene lighting and reflections, MegaLights                                                                                            | 19.3 | 36 %  |
| B. Rasterised, fragment-bound             | Translucency (the shafts, lasers and jets), the base pass                                                                                                          | 15.3 | 29 %  |
| C. Compute or full-screen over the pixels | depth of field, Nanite's base pass, volumetric fog (a froxel grid), deferred and translucent lighting, post-processing, light grid, lens flare, Lumen scene update | 11.2 | 21 %  |
| D. Geometry-bound                         | Nanite's visibility buffer (5.2 of its 6.7 ms the crowd)                                                                                                           | 6.7  | 13 %  |

The rest, under 1 ms, is small passes and what the profile leaves unaccounted.

- **A gains from ray tracing hardware, on a Mac.** The A passes are not all ray time (the screen probe gather also traces in screen space and filters), but they hold all of it. On a chip with ray tracing hardware (an M3 or later Mac) they should get faster per ray, since intersection moves off the shader cores; how much is not known. Apple gives no factor between shader-core and hardware ray tracing, only the M5's "up to 45 percent" over the M4, which also has the hardware. A factor of 1.5 to 3 on group A is an estimate, not a source: it would take 6 to 13 ms off the 53.
- **B, C and D do not trace rays** and scale with raster throughput, bandwidth and, for D, triangles and instances. Only B is what a rasterization rate map thins directly (section 3).
- **On the headset in Unreal 5.9 none of this applies,** since the visionOS target has no hardware ray tracing (section 1): the ray passes are not faster there, they are absent, and software Lumen or none takes their place.
- **The measurement:** the same alternated bench (`unreal:bench`, the Floor held at 45 s, 1920×1080) on any M3-or-later Mac the owner can reach gives group A's share of the frame there against this Mac's 36 %, which is the ray share's real speed-up on hardware, for the Mac-renders path of section 4. Shares, not milliseconds, compare across machines and sittings.

### The arithmetic

Assumptions, each stated:

- **Pixels.** The Mac's frame is 1920×1080, 2.07 million pixels, one View. The headset draws two eyes; without foveation the rendered pixels are taken as the panels' 23 million (Apple's total), so 11.1 times the Mac's. The real drawable size is not published.
- **GPU.** From Apple's claims, with M1 as 1: M1 Max 4, M2 Max 38-core 5.2, the owner's 30-core M2 Max 4.1 if throughput follows the core count, M5 2.5. So the M5 has about 0.61 of the owner's GPU. Memory bandwidth is 153 against 400 GB/s, 0.38, which makes 0.61 the kind side.
- **Scaling by kind.** A, B and C follow the pixels: a Mac millisecond becomes 11.1 / 0.61 ≈ 18.2 ms on the headset. D follows the geometry, drawn once per eye since visionOS forces instanced stereo off (section 1): 2 / 0.61 ≈ 3.3 ms.
- **Frame.** The Floor with the crowd, 53.3 ms of GPU, by the groups of the table above.
- **Budget.** 11.1 ms at 90 frames a second.

| Case                                                                                                                             | Headset frame | Times the budget |
| -------------------------------------------------------------------------------------------------------------------------------- | ------------- | ---------------- |
| The frame as it is: (19.3 + 15.3 + 11.2) × 18.2 + 6.7 × 3.3                                                                      | about 855 ms  | about 77         |
| What 5.9 on visionOS can draw, without A (no hardware ray tracing there, nothing in its place): (15.3 + 11.2) × 18.2 + 6.7 × 3.3 | about 505 ms  | about 45         |
| As the second row, without the crowd (B 15.3, C 10.5, D 1.5)                                                                     | about 475 ms  | about 43         |
| As the second row, with foveation thinning B to half (only rasterised work, section 3)                                           | about 365 ms  | about 33         |
| As the second row, with foveation halving B and C (every pass written for the rate map)                                          | about 265 ms  | about 24         |
| As the fifth row, at a screen percentage of 50 (B and C at a further quarter)                                                    | about 82 ms   | about 7          |

- **Even the kindest row is seven times over**, and it has already given up all of Lumen and MegaLights, half the pixels to foveation and three quarters of the rest to the screen percentage. What makes the headset hard is not one pass but two eyes at the headset's pixel count, 90 times a second, on a base chip; the per-pixel work of the shafts alone (B) is about 280 ms at full resolution.
- **The crowd is not what decides it:** about 6 % of the second row's frame at the Floor (30 of 505 ms), where its share on the Mac was largest.
- **Limits of the figures.** They carry the Mac's two-times spread between sittings, Apple's "up to" ratios, the assumed panel-sized drawable and the assumed half from foveation, and they leave out TSR; they say "an order of magnitude", not a number to plan by.

### What a native run would have to give up

- **The lighting model.** No Lumen on hardware ray tracing and no MegaLights exist there (section 1), so the heads' lights on the stage and the hall, today many shadowing spot lights under MegaLights (ADR 0036), would be classic lights at a far smaller count, or the mobile renderer's lights.
- **The shafts.** The shafts, lasers and jets march the haze per pixel (group B, 15 ms of the Mac's frame, about 280 ms on the headset at full resolution); their cost follows the screen area they cover (#2347). At the headset's pixel count they need a far cheaper form, fewer samples per pixel or a lower resolution of their own, a change of how the stage draws its beams (ADR 0038).
- **Resolution.** A screen percentage of 50 draws a quarter of the pixels; with it and foveation at half, the pixel factor falls from 11.1 to about 1.4, at a visible cost in sharpness that the headset's optics show more than a monitor.
- **The crowd: lighter, not gone (the owner's choice).** A few people near the viewer at full quality, simplified bodies further out and the cheapest silhouettes beyond, tracked as an issue of its own; no crowd stays only as the floor of the cost range. Its measured cost on the Mac is 1.9 to 6.5 ms of about 53 (4 to 12 %), most of it Nanite's visibility buffer, which follows the crowd's triangles and instances rather than the pixels, so a crowd with fewer triangles further out takes most of it away; it is not what decides the headset's frame.
- **Taken together** a native run is a second, mobile-class look of the stage, not a lighter version of this one.

## 3. Foveated rendering

### What visionOS offers (web, Apple)

- **(web)** `isFoveationEnabled` on the layer's configuration turns on variable rasterization rates: each frame's drawable then has a smaller texture and rasterization rate maps, the GPU draws fewer pixels where the rate is low, and the system scales those areas up before display; the property is available on visionOS 1.0 and macOS 26.0 ([isFoveationEnabled](https://developer.apple.com/documentation/compositorservices/layerrenderer/configuration-swift.struct/isfoveationenabled)).
- **(web)** The app sets the map on its render pass descriptor (`cp_drawable_get_rasterization_rate_map`) and checks `capabilities.supportsFoveation` and the layouts that support it; Apple's example picks the layered layout where foveation allows it, else the dedicated one ([Drawing fully immersive content using Metal](https://developer.apple.com/documentation/compositorservices/drawing-fully-immersive-content-using-metal)).
- **(web)** WWDC23: the compositor provides the map as an `MTLRasterizationRateMap` for each frame; the layered layout draws both eyes in one pass with foveation, and the shared layout is named as the easier port for engines where foveation is not an option; the simulator has no foveation ([Discover Metal for immersive apps](https://developer.apple.com/videos/play/wwdc2023/10089/)).
- **(web)** A rasterization rate map lowers the rasterised pixels and the fragment shader's invocations in the low-rate zones; the result is stretched into a full-rate image afterwards ([Rendering at different rasterization rates](https://developer.apple.com/documentation/metal/rendering-at-different-rasterization-rates)).
- **The gaze.** **(web)** Apple states that "eye tracking information is not shared with Apple, third-party apps, or websites" ([newsroom, June 2023](https://www.apple.com/newsroom/2023/06/introducing-apple-vision-pro/)). Whether the per-frame map follows the eyes or is fixed: not found in the pages read.
- How many pixels the reduced texture holds: not found.

### What Unreal 5.9 does with it on visionOS

- **Off, in code.** `Source/Runtime/Launch/Private/Apple/SwiftMain.swift:126` sets `configuration.isFoveationEnabled = false`; lines 110-111 (the capability check) are commented out, and line 125 notes the dedicated layout "may need to switch when we implement foveated rendering". There is no setting and no console variable that changes it.
- **No rate map in the RHI.** No `RasterizationRateMap` or foveation code was found in `Source/Runtime/Apple/` or `Platforms/VisionOS/`.
- **The shared layout** (line 124) is the one Apple names for ports without foveation.

### Which passes would benefit

- **(web)** With a rate map on a render pass, the viewport's coordinates become logical ones and the map says how they fall on physical pixels, so the targets can be smaller; `physicalSize(layer:)` gives the target's size, `physicalCoordinates` and `screenCoordinates` convert between the two, and `copyParameterData` puts the conversion into a buffer for shaders ([MTLRasterizationRateMap](https://developer.apple.com/documentation/metal/mtlrasterizationratemap)).
- **What follows (reasoning, not a source).** A rasterised pass on the map draws fewer fragments where the rate is low, with nothing more to do. A compute or full-screen pass that runs over the smaller physical texture also does less work, but sees a warped image: every screen-space step (a neighbour, a blur radius, a reprojection, a screen trace) must convert through the map's parameter data, or it reads the wrong place. A pass on its own grid (froxels, probes, tiles) is not thinned unless its grid follows the map.
- **In 5.9 no pass is written for it**, so switching foveation on in Swift alone gives a picture that is not found and likely wrong.

| Pass (the Floor, ms on the Mac)                                   | Kind                                                                              | Under a rate map                                                                        |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Translucency: the shafts, lasers, jets and Niagara sprites (15.2) | rasterised, fragment-bound                                                        | thinned directly, if the engine set the map on the pass; the largest gain of the frame  |
| The base pass (0.1)                                               | rasterised                                                                        | thinned directly                                                                        |
| Nanite's visibility buffer (6.7)                                  | mostly compute rasterisation, hardware raster for large triangles; geometry-bound | its compute part not thinned; whether its hardware-raster part honours a map: not found |
| Nanite's base pass (1.9)                                          | material shading over the visibility buffer                                       | thinned only over a smaller physical texture with map-aware coordinates; not found      |
| Lumen's screen probe gather, scene lighting, reflections (16.7)   | compute on screen-space probes and tiles, rays                                    | absent on visionOS in 5.9 (group A); on a Mac, map-aware only by rewriting; not found   |
| MegaLights' sampling and denoising (2.5)                          | compute on screen tiles, rays                                                     | absent on visionOS in 5.9                                                               |
| Volumetric fog, froxels (1.2)                                     | compute on a frustum grid                                                         | not thinned                                                                             |
| Depth of field (6.0), post-processing (0.4)                       | compute over the pixels, with screen-space kernels                                | thinned over a smaller texture only if written for the map; not found                   |
| TSR (0 in these profiles, 7.3 at 1440p in #2344)                  | compute with history reprojection                                                 | whether it works with a non-uniform target at all: not found                            |

### The engine's other foveation routes

- **Variable rate shading.** The renderer's foveated image generator (`Source/Runtime/Renderer/Private/VariableRateShading/FoveatedImageGenerator.cpp`) needs `GRHISupportsAttachmentVariableRateShading` or the pipeline variant (`VariableRateShadingImageManager.cpp:291-311`). Only `VulkanRHI/Private/VulkanExtensions.cpp` and `D3D12RHI/Private/Windows/WindowsD3D12Device.cpp` set it; the Metal RHI does not. Not available.
- **OpenXR foveation.** `Plugins/Runtime/OpenXR/Source/OpenXRHMD/Private/OpenXRHMD.cpp:1739-1749` uses `XR_FB_foveation` only with its Vulkan extension and attachment variable rate shading (`OpenXRHMDSettings.h:19-23`). The visionOS shim offers only `XR_KHR_composition_layer_depth` and `XR_EXT_hand_tracking` (`Platforms/VisionOS/Plugins/Runtime/OpenXRVisionOS/Source/OXRVisionOS/Private/OXRVisionOS.cpp:821-823`). Not available.
- **A fixed foveation setting:** not found for visionOS.

### What it changes in the frame time

- In Unreal 5.9: nothing, since it is off.
- If it were on: the table of section 2 takes half the pixels as an assumption (Apple gives no figure for the reduced texture). With the rasterised work alone thinned (group B, which here is mostly the shafts), what 5.9 can draw on visionOS falls from about 505 to about 365 ms, 45 to 33 times the budget. With every pixel pass written for the map (B and C), about 265 ms, 24 times. Foveation is worth most to this stage exactly where it spends most, the shafts' per-pixel march, but it takes engine work in the RHI and in every screen-space pass before it gives anything.

## 4. A Mac renders, the headset shows

### Apple's own

- **(web)** `RemoteImmersiveSpace` (macOS 26.0 and later) is "a scene that presents its content in an unbounded space on a remote device": a macOS app declares a `CompositorLayer` with its own Metal render loop and opens it with `openImmersiveSpace`; the system may ask which visionOS device to use and hides every other app on it; the style is mixed by default and may be full; `remoteDeviceIdentifier` lets an `ARKitSession` run for the remote device, and `supportsRemoteScenes` says whether the Mac can present one ([RemoteImmersiveSpace](https://developer.apple.com/documentation/swiftui/remoteimmersivespace)). The layer's configuration, `isFoveationEnabled` included, is available on macOS 26.
- The transport, latency, resolution and frame rate of the remote path, and the visionOS version it needs: not found in Apple's documentation.
- **(host)** The owner's Mac runs macOS 15.7.2 (`sw_vers`); the path needs macOS 26. Since 29 December it runs macOS 27.3.1, with Xcode 27.3 and its visionOS 27.3 SDK, so the operating system no longer stands in the way ([the baseline on macOS 27](macos-27-baseline.md)).
- **Mac Virtual Display** shows the Mac's screen as a flat window, up to 5120×2880 in the standard ratio and 5120×1440 points ultrawide (macOS 15.2 and visionOS 2.2), with the same Apple Account on both and the devices within 10 m (**(web)** [Apple Support 118521](https://support.apple.com/en-us/118521)). It is no stereo and no immersion: the stage would be a flat picture in the room.

### Unreal's

- No code in 5.9: no `RemoteImmersiveSpace`, `remoteDeviceIdentifier` or `supportsRemoteScenes` in `Source/Runtime`, `Platforms` or `Plugins/Runtime`; Compositor Services is used only under `#if os(visionOS)` (`SwiftMain.swift:4-5`). Epic lists remote rendering as "to be investigated" (forum, section 1).
- **Pixel Streaming 2** has an HMD mode ("input handling and stereoscopic rendering", `Plugins/Media/PixelStreaming2/Source/PixelStreaming2Settings/Internal/PixelStreaming2PluginSettings.h:547-553`), allowed on Mac (`PixelStreaming2.uplugin:67-70`). It streams video over WebRTC to a browser client; whether Safari on visionOS gives it an immersive WebXR session, and its latency, were not found. Untried and a likely poor fit for a headset's head tracking.

### Third parties

- **(web, NVIDIA)** Apple's Foveated Streaming framework (visionOS 26.4) connects the headset to a CloudXR 6 runtime; the server runs an OpenXR application with an NVIDIA GPU on Windows or Linux; NVIDIA claims "uncompromised 4K resolution and ultra-low latency" without figures ([CloudXR for Apple platforms](https://developer.nvidia.com/topics/ai/xr/cloudxr/apple-platforms), [Foveated Streaming framework](https://docs.nvidia.com/cloudxr-sdk/latest/usr_guide/foveated_streaming/index.html)). A Mac cannot be the server by these pages.
- **(web)** ALVR has an experimental visionOS client for SteamVR, which runs on a PC ([alvr-visionos](https://github.com/alvr-org/alvr-visionos)); no latency or resolution is stated.
- Both would move the stage to a Windows machine with an NVIDIA GPU, which the project's decisions (ADR 0036, Metal on the Mac) do not cover.

### What it would take

- The Mac still draws two eyes at the headset's pixel count, 90 times a second. On the owner's M2 Max the first row of section 2 without the GPU ratio is (19.3 + 15.3 + 11.2) × 11.1 + 6.7 × 2, about 520 ms: about 47 times the budget; with foveation halving B and C (macOS 26 offers the same layer configuration), about 380 ms, 34 times. A Mac rendering for the headset needs a far larger GPU with ray tracing hardware (an M3-or-later Max or Ultra) and still a lighter frame, plus Unreal code for `RemoteImmersiveSpace` (a source build).
- What it keeps: the desktop renderer with hardware ray tracing on macOS, the stage's code and Remote Control as they are.

## 5. Talking to the stage on the headset

### The engine (visionOS 5.9)

- **Remote Control's servers do not build for visionOS.** `Plugins/VirtualProduction/RemoteControl/RemoteControl.uplugin:41-48` allows `WebRemoteControl` (the HTTP server on 30010 and the WebSocket server on 30020) on Mac, Win64 and Linux only; `Plugins/Experimental/WebSocketNetworking/WebSocketNetworking.uplugin:23-27` does the same for the WebSocket server it uses. The manifest holds no visionOS extension for either (the only visionOS plugin extensions are `OodleNetwork`, `AudioCapture` and `OpenXRVisionOS`).
- **No WebSocket client.** `Source/Runtime/Online/WebSockets/WebSockets.Build.cs:8-19` builds libwebsockets for Windows, Android, Mac, Unix and iOS only, by the target platform and not its group; visionOS gets `WITH_WEBSOCKETS=0` (lines 104-135), and `FWebSocketsModule::CreateWebSocket` exists only with it (`WebSocketsModule.cpp:89-112`).
- **The HTTP client works.** visionOS compiles the iOS headers (section 1), whose HTTP back end is `Source/Runtime/Online/HTTP/Private/Apple/AppleHttp.cpp` on `NSURLSession` (line 162). `HTTP.Build.cs:57-64` leaves out the local HTTP server for the iOS group.
- **The engine's HTTP server** (`Source/Runtime/Online/HTTPServer/HTTPServer.Build.cs:6-17`) has no platform list and depends on `Sockets`; whether it builds and listens on visionOS: not found, untried.

### visionOS (web, Apple)

- **(web)** Local network privacy applies to visionOS from visionOS 1 and works there as on iOS: the first local network operation shows an alert, the choice is kept, and the app should state its reason in `NSLocalNetworkUsageDescription` and list its Bonjour service types in `NSBonjourServices` ([TN3179](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy)).
- **(web)** By TN3179's table: an outgoing TCP connection needs the permission; "Listening for and accepting incoming TCP connections" does not; registering, browsing and resolving Bonjour services all do; an app in the background with the permission undetermined is denied without an alert. The system may deny an operation at once while the alert is open, so an API that waits for connectivity (`URLSession` with `waitsForConnectivity`, Network framework) is advised.
- **The headset's sleep and the background.** Apple's documentation on what a visionOS app may do in the background or when the headset is taken off: not found. **(web, forums)** Developers report that an app's immersive space ends when the app goes to the background and that `scenePhase` reports backgrounding, not the headset's removal ([thread 746996](https://developer.apple.com/forums/thread/746996), [thread 775890](https://developer.apple.com/forums/thread/775890)). The engine pauses with the layer (`OXRVisionOSSession.cpp:131-148`).

### Who connects to whom

- The stage on the headset should **connect out to the web app** over HTTP with the engine's Apple HTTP client: a request for commands held open until one comes, and a request with the stage's state when it changes. It needs the local network permission once, and the web app's address from the pairing (a code or QR typed or scanned, or a Bonjour service listed in `NSBonjourServices`).
- **A WebSocket** from the headset needs code outside the engine's modules (Apple's `URLSessionWebSocketTask` in the project's own Objective-C++), which ADR 0038 (the engine's own systems) would have to allow.
- **Listening on the headset** needs no permission but needs a server: Remote Control is not there, and the engine's HTTP server is untried. While the app is not in front, nothing listens or connects, as far as the forum reports go.
- With a Mac rendering for the headset (section 4), the stage stays on the Mac and Remote Control with it; only the pairing of ADR 0037's successor changes.

## 6. Audio and storage on the headset

### Playing a downloaded file

- **The mixer runs there.** visionOS inherits `Config/IOS/BaseIOSEngine.ini:35`, `AudioMixerModuleName=AudioMixerAudioUnit`; `Source/Runtime/Apple/AudioMixerAudioUnit/Private/AudioMixerPlatformAudioUnit.cpp:118-124` sets the audio session's spatial experience to bypassed on visionOS.
- **No media player.** `Plugins/Media/AvfMedia/AvfMedia.uplugin:20-23` allows the AVFoundation player on iOS, Mac and tvOS, `Plugins/Media/ElectraPlayer/ElectraPlayer.uplugin:31-34` the Electra player on Win64, Mac, iOS, tvOS, Android and Linux; neither on visionOS, and the manifest has no extension adding it. The Media Framework has no player for a file there.
- **A procedural sound wave.** `USoundWaveProcedural` (`Source/Runtime/Engine/Classes/Sound/SoundWaveProcedural.h:28`) plays PCM the game queues (`QueueAudio`, line 85; `ResetAudio`, 88; `GetAvailableAudioByteCount`, 91; an underflow delegate, 94). `FWaveModInfo::ReadWaveInfo` (`Source/Runtime/Engine/Public/Audio.h:934`, `989`) reads a WAV's header at run time. A downloaded WAV, read into memory and queued, plays through the engine's own systems on any platform with the mixer.
- **The clock.** `FMixerDevice::GetAudioTime` returns the mixer's audio clock (`Source/Runtime/AudioMixer/Private/AudioMixerDevice.cpp:1537-1540`), which advances by each rendered buffer (`UpdateAudioClock`, lines 1732-1736), and `GetInterpolatedAudioClock` (1542-1545) interpolates between buffers. Quartz clocks give a transport time stamp and a run time (`Source/Runtime/AudioMixer/Public/Quartz/AudioMixerClockHandle.h:89`, `93`). `UAudioComponent::OnAudioPlaybackPercent` is "Not currently implemented on all platforms" (`Source/Runtime/Engine/Classes/Components/AudioComponent.h:462-467`).
- The track's position is best counted by the stage itself: the samples queued since play began, against the mixer's clock. Whether the mixer's clock on the headset keeps step with the samples heard (the output latency of the audio session): not found, and the first sync spike of #2663 measures it.

### Where and how much to cache

- **(web)** `Library/Caches` holds discardable files, is not backed up, and may be deleted by the system on rare occasions when disk space runs very low, never while the app runs ([File System Programming Guide](https://developer.apple.com/library/archive/documentation/FileManagement/Conceptual/FileSystemProgrammingGuide/FileSystemOverview/FileSystemOverview.html), an archived iOS guide; `cachesDirectory` lists visionOS 1.0 and later, [cachesDirectory](https://developer.apple.com/documentation/foundation/filemanager/searchpathdirectory/cachesdirectory)). `Documents` is backed up and meant for the user's own content.
- **The engine.** `Source/Runtime/Core/Private/IOS/IOSPlatformMisc.cpp:2396-2400` returns `Library/Caches` as `GetDiscardableCacheDir`; `IOSPlatformFile.cpp:1052-1064` writes the game's public files to `Documents` and private ones to `Library`. The tracks belong in the discardable cache dir.
- **How much.** No per-app quota was found in Apple's documentation; the limit is the device's free space (256 GB to 1 TB models, **(web)** [specs](https://www.apple.com/apple-vision-pro/specs/)). A three-minute stereo WAV at 48 kHz and 16 bits is 48,000 × 2 × 2 × 180 bytes, about 35 MB, so a hundred tracks take about 3.5 GB: a cap of a few GB, oldest first out, fits the plan of a cache that can be lost.

## What an experiment must answer

- **The native target.** Does an Unreal 5.9 visionOS build with `bSupportsMetalMobileSM6` run the desktop renderer in the immersive space on the M5 headset: Nanite, software Lumen, virtual shadow maps, volumetric fog, TSR? What per-eye size does the engine log (`OXRVisionOSInstance.cpp:108-117`), and what frame time does a slice of the stage (the rig and fog without Lumen) take?
- **The ray share on hardware.** On an M3-or-later Mac, the same alternated bench as on the M2 Max (section 2), to scale the ray passes for a Mac that renders for the headset.
- **The remote path.** With macOS 26 and visionOS 26, a minimal native `RemoteImmersiveSpace` app rendering a stand-in frame: the drawable size per eye, the frame pacing it holds and the motion-to-photon latency as it feels and as the frame timing reports.
- **The connection.** The headset app's outgoing HTTP to the web app on the local network: the permission alert, and what happens to a held request when the app leaves the front and when the headset is taken off.
- **The audio clock.** A click track played through `USoundWaveProcedural` on the headset, against the stage's flash, as #2663's first spike does on the Mac.

## Recommendation

**Neither the headset nor a Mac renders this stage in Unreal 5.9 today; the smallest experiment that decides is a native visionOS build of a slice of the stage.**

- **Why not the headset as the stage is.** Unreal 5.9's visionOS target has no hardware ray tracing (`MetalShaderConverter.build.cs:117`), so the lighting the stage is built on (ADR 0036) does not exist there, and what it can draw of the frame is about 45 times the budget by the arithmetic of section 2, still about 7 times with foveation and half the resolution. What can run is a second, mobile-class look.
- **Why not a Mac yet.** Apple's remote immersive space is real, but Unreal has no code for it, the Mac needs macOS 26 (which it has since 29 December: it runs 27.3.1), and the owner's M2 Max would be about 47 times over the budget at the headset's pixels. It becomes the better path once Epic ships remote rendering or the project takes on that engine work, with a Mac that has ray tracing hardware.
- **The experiment (first):** install the launcher's visionOS target, build the template and then a slice of the stage (the rig with its shafts in the haze, which section 2 finds the largest cost, and a lighter crowd; no Lumen, no MegaLights) with SM6, run it in full immersion on the M5 headset and record the per-eye size, the frame time and the GPU's passes; check the outgoing HTTP and the procedural audio while there.
  - **Hardware:** the M5 Vision Pro and this Mac (Xcode 26.3 with the visionOS 26.2 SDK was installed; since 29 December Xcode 27.3 with the visionOS 27.3 SDK, and no simulator runtime).
  - **Accounts:** an Apple developer account that can sign apps for the device; whether a free personal team suffices for visionOS was not checked.
  - **Days:** about one for the install, signing and the template in the headset, and two to three for the slice and its measurements.
  - **It decides** whether a native mobile-class look reaches 90 frames a second at all, and so whether the headset gets a stage of its own or waits for the remote path.
- **The second experiment, if the first says no:** a minimal native `RemoteImmersiveSpace` app on macOS 26 (about one day after the OS update, which is the owner's to do on a shared machine) and the ray bench on an M3-or-later Mac (about one day where one can be borrowed). Together they size the Mac the remote path needs.
- **What holds either way:** the stage downloads the track and cue list and plays them on its own audio clock (#2663), the tracks live in the discardable cache, and the headset connects out to the web app.

## Not found

- Unreal: whether the visionOS XR path runs the SM6 desktop renderer; TSR in the headset's stereo; how the instanced skinned crowd, hair cards and subsurface skin render on visionOS; the M5 headset's device profile; whether the engine's HTTP server listens on visionOS; the contents of `Platforms/VisionOS/Source/Runtime/` (not installed).
- Apple: the per-eye drawable size with and without foveation; whether the foveation map follows the eyes; the latency, resolution and frame rate of `RemoteImmersiveSpace`; an official account of a visionOS app's network life in the background or with the headset off; a per-app cache quota.
- Epic: a page listing the rendering features on visionOS for 5.9 (the quick start was not readable).
- Third parties: latency and resolution figures for CloudXR's and ALVR's visionOS clients; whether Pixel Streaming 2's HMD mode works in Safari on visionOS.
- No primary source compares the M5's GPU with the M2 Max's, or gives the speed-up of hardware over shader-core ray tracing on Apple GPUs.
- The stage: why TSR shows 0 ms in the 1080p bench profiles where #2344 measured 7.3 ms at 1440p.
