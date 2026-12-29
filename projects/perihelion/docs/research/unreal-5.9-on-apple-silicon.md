# Unreal Engine 5.9 on Apple silicon

Research for building the stage as a C++ Unreal project in `projects/perihelion/apps/stage/`. The target host is an Apple M2 Max with 32 GB.

Revised 2026-12-20: the recommendations of sections 3, 4, 6, 7 and 10 follow [ADR 0038](../adr/0038-the-stage-is-built-with-the-engines-own-systems.md), which builds the stage with the engine's own systems; the facts are unchanged.

## Sources and method

- **The engine is the source.** Every fact comes from the launcher install at `/Users/Shared/Epic Games/UE_5.9/Engine`: version 5.9.0, changelist 61469031, branch `++UE5+Release-5.9`, an installed build (`Build/InstalledBuild.txt`).
- **Paths and lines.** Paths are relative to `Engine/`. Line numbers belong to that install.
- **Web claims.** A claim from the web is marked **(web)**. Memory of older engine versions is not used as evidence.
- **Nothing was run.** No editor was started, nothing was built and nothing was installed. Questions that need a running editor are listed at the end.

The stage's sizes, from the [design sheet](../design-sheet.md#1-the-design-sheet), decide what follows.

- **Crowd.** 81 rows of 89 dancers less the centre aisle, so about 7,200 instances over the meshes of the dancer variants.
- **Moving-head fixtures.** 384, with an instanced rig of several parts each.
  - The fixture rows are the apron (65 slots minus the pyro gaps), a rear row of 65, the rails at 7 each, two side ladders of 13, a back row of 29, and the flown banks at 8 each.
- **Lasers.** 88 scanning rays from three mirrored laser banks.
- **LED panels.** A centre wall of 26 by 17 m and five wings per side.
- **Other effects.**
  - CO2 jets and pyro.
  - Dust lit by every beam.
  - Truss lattices built from thin tubes.

## 1. Hardware ray tracing on the Mac

### Facts

**Shader platforms.**

- `Config/Mac/DataDrivenPlatformInfo.ini` declares `[ShaderPlatform METAL_SM5]` with `bSupportsRayTracing=false` and `bSupportsNanite=false`.
- `[ShaderPlatform METAL_SM6]` declares:
  - ray tracing: `bSupportsRayTracing=true`, `bSupportsRayTracingShaders=true`, `bSupportsInlineRayTracing=true`, `bSupportsRayTracingProceduralPrimitive=true`, `bSupportsRayTracingIndirectInstanceData=true`, `bSupportsRayTracingCallableShaders=true` and `bSupportsPathTracing=true`;
  - Nanite: `bSupportsNanite=true` and `bSupportsUInt64ImageAtomics=true`;
  - no mesh shaders: `bSupportsMeshShadersTier0=false` and `bSupportsMeshShadersTier1=false`;
  - other: `bSupportsWaveOperations=RuntimeGuaranteed` and `StaticShaderBindingLayoutSupport=RayTracingOnly`.
- So both ray tracing and Nanite require SM6.

**The M2 qualifies for SM6.**

- `Source/Runtime/Apple/MetalRHI/Private/MetalRHI.cpp:256-269` grants SM6 only with `@available(macOS 15.0)` and `supportsFamily(MTL::GPUFamilyApple8)`. The comment there says an M2 or newer Apple GPU is required.
- The M2 Max on macOS 27 passes both checks.
- Lines 415-441 use SM6 when it is requested and supported. Otherwise they fall back to SM5 with a warning.
- Line 506 sets `GRHISupportsAtomicUInt64=true` on SM6. That is the Nanite atomics gate.
- Lines 515-522 force `r.Lumen.LightingDataFormat=1` when SM6 is missing.

**Choosing the RHI.**

- `Source/Runtime/RHI/Private/Apple/AppleDynamicRHI.cpp:86-113` picks the highest shader format in `TargetedRHIs`.
- `-sm5`, `-sm6` and `-mtl` override the choice (lines 73-76), and `-sm6` needs macOS 15 (lines 53-66).

**Ray tracing is compiled in through Metal Shader Converter.**

- `Source/Runtime/Apple/MetalRHI/Private/MetalRHIPrivate.h:44-49` defines `METAL_RHI_RAYTRACING` as `METAL_USE_METAL_SHADER_CONVERTER`.
- `Source/ThirdParty/Apple/MetalShaderConverter/MetalShaderConverter.build.cs:90-97` sets that macro to 1 on Mac and links `Binaries/ThirdParty/Apple/MetalShaderConverter/Mac/libmetalirconverter.dylib`.
- The launcher install ships that dylib (58 MB, IR converter 3.1.1 according to `include/metal_irconverter/ir_version.h`).
- `MetalRHI.Build.cs:34-36` depends on the converter.

**Runtime ray tracing features.**

- `MetalDevice.cpp:377-385` sets `EMetalFeaturesRayTracing` when `MTLDevice::supportsRaytracing()` is true. Only iOS also asks for Apple9.
- `MetalRHI.cpp:1113-1144`:
  - `-noraytracing` turns ray tracing off;
  - `GRHISupportsRayTracingShaders` follows `UE::RHICore::AreRayTracingShadersEnabled()`, and `GRHISupportsInlineRayTracing` is set;
  - `GRHISupportsRayTracingDispatchIndirect=true`, `RequiresInlineRayTracingSBT=true` and `RequiresSeparateHitGroupContributionsBuffer=true`.
- Metal never sets `SupportsClusterOps`, so cluster acceleration structures (CLAS) are unavailable.
- Read-only Metal cvars:
  - `r.Metal.RayTracing.AllowCompaction` (default 1), `r.Metal.RayTracing.DebugForceBuildMode` and `r.Metal.RayTracing.MaxBatchedCompaction` (64), all in `MetalRayTracing.cpp:25-50`;
  - `r.Metal.RayTracing.CompileRayGenAsBinary` (default 1) in `Shaders/Types/MetalRayShader.cpp:17`.

**Gates at project and runtime level.**

- `Source/Runtime/RenderCore/Private/RenderUtils.cpp:1029-1235` builds the per-platform ray tracing masks.
  - In the editor they come from `TargetPlatformSettings->UsesRayTracing()` and `GetRayTracingMode()`; Full or SimplifiedMaterial enables ray tracing shaders.
  - In a cooked build they read `RayTracingMode` (Inline, SimplifiedMaterial, Full or Disabled), otherwise `bEnableRayTracing`, from `/Script/MacTargetPlatform.MacTargetSettings`.
- `RenderUtils.cpp:1230` logs a Fatal "Ray tracing requires skin cache to be enabled" when `r.RayTracing` is on and `r.SkinCache.CompileShaders` is not.
- `RenderUtils.cpp:2043-2105` defines `IsRayTracingEnabledForProject`, `ShouldCompileRayTracingShadersForProject` (needs SM6), `IsRayTracingAllowed`, `IsRayTracingEnabled` and `CanUseInlineRayTracing`.
- The cvars:
  - `r.RayTracing` (read-only, default 0) is in `Source/Runtime/Renderer/Private/DeferredShadingRenderer.cpp:286-292`, and `r.RayTracing.AllowInline` (default 1) at line 312.
  - `r.RayTracing.Enable` (default 1, toggles at runtime) is in `Source/Runtime/Engine/Private/Rendering/RayTracingGeometryManager.cpp:38`.

**Mac target settings.**

- `Source/Runtime/Core/Public/Mac/MacPlatformProperties.h:138` returns true for `SupportsRayTracing()`, and line 33 names the settings class `/Script/MacTargetPlatform.MacTargetSettings`.
- `Source/Developer/Mac/MacTargetPlatformSettings/Public/GenericMacTargetPlatformSettings.h:149-165`: `UsesRayTracing()` reads `bEnableRayTracing`, and `GetRayTracingMode()` parses `RayTracingMode` (`TargetPlatformSettingsBase.cpp:58-83`).
- `Source/Developer/Mac/MacTargetPlatformSettings/Classes/MacTargetSettings.h` holds `TargetedRHIs` and `MetalLanguageVersion`.
  - `MetalLanguageVersion` is an `EMacMetalShaderStandard` (5 = 2.2, 6 = 2.3, 7 = 2.4, 8 = 3.0).
  - The class also holds `UseFastIntrinsics`, `EnableMathOptimisations` and `bLiveResizeGameWindow`.
- `Config/BaseEngine.ini:3441-3459` already sets, for every project:
  - `MetalLanguageVersion=7`;
  - `+TargetedRHIs=SF_METAL_SM5` and `+TargetedRHIs=SF_METAL_SM6`;
  - `bEnableRayTracing=true` and `RayTracingMode=Full`.
- The `TP_Blank` template removes SM5 (`-TargetedRHIs=SF_METAL_SM5`).
- `GameProjectUtils.cpp:172-212` writes these lines into a new project that has ray tracing on:
  - `r.SkinCache.CompileShaders=True`, `r.RayTracing=True` and `r.RayTracing.RayTracingProxies.ProjectEnabled=True`;
  - `r.Substrate=True` and `r.Substrate.ProjectGBufferFormat=0`;
  - Lumen GI and reflections, and virtual shadow maps.

**Lumen with hardware ray tracing.** All in `Source/Runtime/Renderer/Private/Lumen/LumenHardwareRayTracingCommon.cpp`.

- `r.Lumen.HardwareRayTracing` defaults to 1 (line 21). Its help text warns of large scene update costs above about 100k instances.
- `r.Lumen.HardwareRayTracing.LightingMode` defaults to 0 (line 37): 0 is the surface cache, 1 is hit lighting for GI and reflections, 2 is hit lighting for reflections only.
- `r.Lumen.HardwareRayTracing.HitLighting.Allowed` is at line 47.
- `Lumen::UseHardwareRayTracing` (lines 171-181) needs `IsRayTracingEnabled` and inline support.
- Hit lighting needs RayGen, which needs `CanUseRayTracingShaders` and `GRHISupportsRayTracingDispatchIndirect` (lines 250-260 and 314-317). Both hold on Metal SM6 with `RayTracingMode=Full`.

**A pass of the project's own through the ray-traced scene (host).** It works on Metal SM6 from a compute shader with inline ray queries (#2587).

- A scene view extension whose `GetFlags` returns `ESceneViewExtensionFlags::SubscribesToPostTLASBuild` is called back in `PostTLASBuild_RenderThread`, before the lights, the volumetric fog and the translucency (`DeferredShadingRenderer.cpp:3218-3238`, `3397`, `3634`), and takes the scene from `UE::FXRenderingUtils::RayTracing::GetRayTracingSceneViewRDG` (`Renderer/Public/FXRenderingUtils.h`). The shader needs `CFLAG_InlineRayTracing` and `CFLAG_Wave32`; Niagara's `NiagaraAsyncGpuTraceProviderHwrt.cpp` is a working example.
- `FRayDesc::GetNativeDesc` (`Shaders/Private/RayTracing/RayTracingCommon.ush`) moves a ray's start by two origins it reads from the view's uniform buffer. A pass that does not bind `View` traces every ray 2.14 cm beside its start, from every camera alike. `GetPrimitiveData` (`Shaders/Private/SceneData.ush`), which tells what a hit belongs to, reads a uniform buffer `Primitive` that no compute pass binds, unless the shader is compiled with `VF_SUPPORTS_PRIMITIVE_SCENE_DATA`. For the second the engine logged `has unbound parameters not represented in the parameter struct`, once, in the run that compiled the shader.
- 10,000 rays cost about 0.3 ms and 127,000 about 0.7 ms of the GPU at 2560 by 1440, against a frame of 52 to 55 ms.
- `r.RayTracing.Culling` is 3 by default, which leaves out what fills less than `r.RayTracing.Culling.Angle` (1 degree) of the view, or lies past 300 m (`RayTracing/RayTracingInstanceCulling.cpp`); its help text calls 0 the default. At 0 the stage's frame costs about 0.2 ms more, held.
- **(host) A moving body has to be built anew.** The engine refits a skinned mesh's acceleration structure from the one of its first pose and never rebuilds it unless `r.RayTracing.DynamicGeometry.ForceBuild.MaxPrimitivesPerFrame` and `ForceBuild.MinUpdatesSinceLastBuild` say so. By default rays ran through the performer from some pose on in five runs of ten, each run over the same held poses, while the geometry was valid, resident and updated in the right frame in all of them. With both set, eleven runs of eleven met the performer. Why the refit fails is not known.
- **(host) Long thin triangles are measured wrong.** A ray that met a triangle 80 m long and 1 cm wide at a slant came back 20 cm short, though the copy's own triangles, traced on the processor, have it right; starting the ray a metre before the hit changed nothing. The copy's simplifier merges a straight tube's rings into such triangles, so a tube is modelled in pieces of a few metres.
- The pool for the copies (`r.RayTracing.ResidentGeometryMemoryPoolSizeInMB`) is 400 MB by default, and the stage asks for 409 (a profile's column `RayTracingGeometry/RequestedSizeMB`), so the project sets 1,024.

**Ray-traced shadows.**

- `r.RayTracing.Shadows` (default 0) is marked deprecated (`LightRendering.cpp:86-100`).
- The path tracer, `r.PathTracing`, is read-only and defaults to 1 (`PathTracing.cpp:9`).

**Mac device profile.**

- `Config/BaseDeviceProfiles.ini:1537-1556`, `[Mac DeviceProfile]`, sets `r.Shaders.ZeroInitialise=1` and `r.Shaders.BoundsChecking=1`. Both can cost GPU time.
- `Config/Mac/BaseMacEngine.ini` sets `BindlessConfiguration=All` for METAL_SM6, `PoolSizeVRAMPercentage=70`, and the Substrate defaults for the Mac renderer (`ClosuresPerPixel=4`, among others).

**Xcode is required.**

- **C++.** `Source/Programs/UnrealBuildTool/Platform/Apple/AppleToolChainSettings.cs:167-171` throws a `BuildException` when `xcode-select` points at the Command Line Tools. A C++ project cannot build without full Xcode.
- **Version.** `Config/Apple/Apple_SDK.json` asks for Xcode 15.2.0 at least, 26.1.1 as the main version and 27.9.0 at most.
- **Shaders.** `Source/Developer/Apple/MetalShaderFormat/Private/MetalShaderFormat.cpp`:
  - lines 528-534: `CanCompileBinaryShaders()` depends on `FPlatformMisc::IsSupportedXcodeVersionInstalled()`;
  - lines 959-1029: `DoMacNativeSetup` finds the compiler with `xcrun --sdk macosx --find metal` and accepts `-MetalToolchainOverride=`;
  - line 809: without a toolchain it logs "Metal compiler not found. Shaders will be stored as text."
- **(web)** In Xcode 26 the Metal toolchain is a separate component. Install it with `xcodebuild -downloadComponent metalToolchain` and check for it with `xcodebuild -showComponent metalToolchain` ([Apple documentation](https://developer.apple.com/tutorials/data/documentation/xcode/downloading-and-installing-additional-xcode-components.md), [Apple developer forums](https://developer.apple.com/forums/thread/787221)).

### Recommendations

- **Target SM6 only.** Remove SM5 from `TargetedRHIs`. That halves shader compiles and removes a silent fallback to a renderer without ray tracing or Nanite.
- **Enable ray tracing explicitly.** Set `r.RayTracing=True` and `r.SkinCache.CompileShaders=True`, and repeat `bEnableRayTracing=True` and `RayTracingMode=Full` in the project so the choice does not depend on the base ini.
- **Lumen.** Use hardware ray tracing with `r.Lumen.HardwareRayTracing.LightingMode=0` as the baseline. Measure mode 2, hit lighting for reflections, for the mirror floor (section 10).
- **Profile overrides.** Test `r.Shaders.BoundsChecking=0` and `r.Shaders.ZeroInitialise=0` in the project's `DefaultDeviceProfiles.ini` for `Mac`, and keep them only where nothing renders wrong.
- **Tooling.** Install full Xcode 26.1.x (the main version in `Apple_SDK.json`) and its Metal toolchain component before the first build.

## 2. Nanite on Metal

### Facts

**Gates** (`Source/Runtime/RenderCore/Private/RenderUtils.cpp`).

- `r.Nanite.ProjectEnabled` is at line 36.
- `DoesPlatformSupportNanite` (lines 1466-1485) reads the `bSupportsNanite` flag of the shader platform.
- `NaniteAtomicsSupported` (line 1487) needs `GRHISupportsAtomicUInt64`.
- `DoesRuntimeSupportNanite` (line 1614) returns false with forward shading.
- `UseNanite` (lines 1667-1672) checks `r.Nanite` and `r.Nanite.MinMaterialQuality`.
- Metal has no mesh shaders, so Nanite rasterizes in compute and the hardware rasterizer.
- Tessellation (`UseNaniteTessellation`, lines 1600-1612) needs `r.Nanite.Tessellation` (default 1, `NaniteCullRaster.cpp:98`), programmable raster and compute rasterization.

**Feature defaults** (`Source/Runtime/Engine/Private/Rendering/NaniteResources.cpp:95-170`).

- On: `r.Nanite.AllowMaskedMaterials=1`, `r.Nanite.AllowSplineMeshes=1` and `r.Nanite.AllowSkinnedMeshes=1`.
- Off: `r.Nanite.AllowTranslucency=0` (read-only), `r.Nanite.AllowTranslucentMaterials=0`, `r.Nanite.Foliage=0`, `r.Nanite.AllowAssemblies=0`, `r.Nanite.AllowVoxels=0` and `r.Nanite.AllowCurves=0`.

**How Nanite meshes enter ray tracing.**

- `r.RayTracing.Nanite.Mode` (`NaniteResources.cpp:196-208`): 0 uses the fallback mesh (the default), 1 streams geometry out of Nanite, and 2 uses CLAS.
- `Nanite::GetRayTracingMode` (lines 252-270) drops CLAS back to the fallback because Metal lacks cluster operations.
- Line 2004: a mesh with world position offset or a spline mesh always goes into ray tracing as dynamic geometry built from its fallback mesh.
- `r.RayTracing.Geometry.NaniteProxies` defaults to 1 (line 171).
- `NaniteRayTracing.cpp` holds the stream-out cvars: `r.RayTracing.Nanite.LODBias`, `r.RayTracing.Nanite.MinCutError` (renamed from `CutError`), `r.RayTracing.Nanite.Offscreen.LODBias` (1.0), `r.RayTracing.Nanite.Offscreen.MinCutError`, `r.RayTracing.Nanite.ReferenceInstances` and `r.RayTracing.Nanite.BLAS.Cache`.

**Fallback and ray tracing proxy settings.**

- `FMeshNaniteSettings` is in `Source/Runtime/Engine/Classes/Engine/EngineTypes.h:3287` onwards.
  - Flags: `bEnabled`, `bExplicitTangents`, `bLerpUVs`, `bSeparable`, `bVoxelNDF` and `bVoxelOpacity`.
  - Shape and precision: `ShapePreservation` (`ENaniteShapePreservation` None, PreserveArea or Voxelize), `PositionPrecision`, `NormalPrecision`, `TangentPrecision` and `BoneWeightPrecision`.
  - Residency and trimming: `TargetMinimumResidencyInKB`, `KeepPercentTriangles` and `TrimRelativeError`.
  - Fallback mesh:
    - `GenerateFallback` (PlatformDefault or Enabled);
    - `FallbackTarget` (`ENaniteFallbackTarget` Auto, PercentTriangles or RelativeError);
    - `FallbackPercentTriangles` (1.0) and `FallbackRelativeError` (1.0).
  - Other fields:
    - `MaxEdgeLengthFactor`, for meshes that world position offset deforms;
    - the voxel fields `NumRays`, `VoxelLevel` and `RayBackUp`;
    - `DisplacementUVChannel`, `DisplacementMaps` and `NaniteAssemblyData`.
- `FMeshRayTracingProxySettings` (`EngineTypes.h:3564`) holds `bEnabled` (default false), `FallbackTarget`, `FallbackPercentTriangles` (1.0), `FallbackRelativeError` (2.0) and `FoliageOverOcclusionBias`.
- `UStaticMesh::GetNaniteSettings()` and `SetNaniteSettings()` are at `StaticMesh.h:875-886`; direct access to the member is deprecated since 5.7. `Get/SetRayTracingProxySettings()` sit near line 1373, and `bSupportRayTracing` at line 1406.

**How Auto picks the fallback.**

- `Source/Developer/MeshBuilderCommon/Private/NaniteHelper.cpp:11-31` (`CorrectFallbackSettings`) applies to Auto.
- A mesh at or below `r.Nanite.Builder.FallbackTriangleThreshold` (default 0) keeps every triangle.
- Any other mesh uses relative error `r.Nanite.Builder.FallbackTargetAutoRelativeError` (1.0), or `r.Nanite.Builder.RayTracingProxy.FallbackTargetAutoRelativeError` (2.0) for the ray tracing proxy.
- The defaults are in `NaniteBuilder.cpp:25-51`.

**When ray tracing proxies are built.**

- Proxies are built when `r.StaticMesh.RayTracingProxies` is on (default true, `StaticMesh.cpp:191`) and either the mesh's proxy `bEnabled` or `r.RayTracing.RayTracingProxies.ProjectEnabled` (`RenderUtils.cpp:50-55`, default false) is set.
- The builder is `Source/Developer/MeshBuilder/Private/StaticMeshBuilder.cpp:796-830`.
- The proxy's LOD1 is capped by `r.StaticMesh.RayTracingProxies.LOD1MaxNumOfTriangles` (64).

### Recommendations

- **Nanite everywhere opaque.** Enable Nanite on every opaque static mesh: stage, truss, fixtures, crowd, speakers and LED cabinet frames.
- **Thin tubes keep every triangle.** Set `FallbackTarget=PercentTriangles` with `FallbackPercentTriangles=1.0` on the truss tubes and rods, so neither the ray-traced shadows nor the reflections lose members. Do the same on the ray tracing proxy when `r.RayTracing.RayTracingProxies.ProjectEnabled` is on.
- **Merged meshes stay small.** Build truss lattices as a few merged meshes per section. That keeps the full-resolution fallback affordable, because a merged section stays within tens of thousands of triangles.
- **No translucent Nanite.** Nanite has no translucency. Beams, lasers, haze and the LED glass stay ordinary meshes (section 4).
- **No CLAS.** Leave `r.RayTracing.Nanite.Mode=0`; CLAS cannot run on Metal.

## 3. Static meshes from C++

### Facts

**`BuildFromMeshDescriptions`.**

- `UStaticMesh::BuildFromMeshDescriptions` is declared at `Source/Runtime/Engine/Classes/Engine/StaticMesh.h:1921`. Its parameters, `FBuildMeshDescriptionsParams` (lines 1868-1916), are:
  - `bMarkPackageDirty`, `bUseHashAsGuid`, `bBuildSimpleCollision`, `bAllowCpuAccess` and `PerLODOverrides`;
  - `bCommitMeshDescription` (default true) and `bFastBuild` (default false).
- The implementation is `StaticMesh.cpp:9552-9740`.
  - It sets `NeverStream=true`, and requires `bFastBuild` outside the editor.
  - In the editor with commit on, it sets up the source models, commits the mesh descriptions and calls `Build(true)` (line 9727) when the build is not a fast build.
  - That build runs Nanite according to `GetNaniteSettings()`, so the settings must be set before the call.
- Without the editor only the fast path exists, so Nanite data must be built at editor time.

**GeometryScript.**

- The plugin is `Plugins/Runtime/GeometryScripting`, neither beta nor experimental. Its modules are `GeometryScriptingCore` (Runtime) and `GeometryScriptingEditor`.
- `MeshPrimitiveFunctions.h` provides:
  - basic solids: `AppendBox`, `AppendSphereLatLong`, `AppendCapsule`, `AppendCylinder`, `AppendCone` and `AppendTorus`;
  - revolves: `AppendRevolvePolygon`, `AppendSpiralRevolvePolygon` and `AppendRevolvePath`;
  - sweeps and extrusions: `AppendSweepPolyline`, `AppendSimpleExtrudePolygon`, `AppendSimpleSweptPolygon` and `AppendSweepPolygon`;
  - flat shapes and others: `AppendRoundRectangleXY`, `AppendDisc`, `AppendTriangulatedPolygon` and `AppendLinearStairs`.
- `CreateNewAssetUtilityFunctions.h:178` declares `CreateNewStaticMeshAssetFromMesh(UDynamicMesh*, FString AssetPathAndName, FGeometryScriptCreateNewStaticMeshAssetOptions, Outcome)`.
  - The options are `bEnableRecomputeNormals`, `bEnableRecomputeTangents`, `bEnableNanite`, `NaniteSettings`, `bEnableCollision` and `bUseOriginalVertexOrder`.
  - It calls `UE::AssetUtils::CreateStaticMeshAsset` and `FAssetRegistryModule::AssetCreated`, and does not save.
- `MeshAssetFunctions.h:302` declares `CopyMeshToStaticMesh`.
- The lower-level generators are in `Source/Runtime/GeometryCore/Public/Generators/` (`RevolveGenerator`, `SweepGenerator`, `GridBoxMeshGenerator`, `CapsuleGenerator` and others).

**Geometry Script's traps** (#2379). Each cost a modelling round; the stage's shared mesh helper (`FPlanModel`, `Kernel/PlanModel.cpp`) works around the first three, so a package that models through it cannot meet them.

- **The revolve welds the axis.** `FRevolvePlanarPathGenerator` welds every profile point within 0.1 units of the axis onto it (`RevolveUtil::WeldPointsOnAxis(…, 0.1, …)`, `GeometryCore/Private/Generators/RevolveGenerator.cpp:195`), whatever the model's scale. A model in metres loses every feature under 10 cm of the axis, so `FPlanModel` models in centimetres (`Unit`), the unit these tolerances are made for.
- **The revolve drops its material id.** `AppendRevolvePath` appends through `AppendPrimitiveMesh` (`GeometryScriptingCore/Private/MeshPrimitiveFunctions.cpp:170`), which applies the transform, the polygroups and the orientation of `FGeometryScriptPrimitiveOptions` but not its `MaterialID`; only the generators appended through `AppendPrimitive` (line 74) get it. `FPlanModel::Revolve` revolves into a mesh of its own, gives every triangle its id there and appends it.
- **The bevel's corners take id 0.** `ApplyMeshPolygroupBevel` with `bInferMaterialID` colours each strip from the faces beside it, but a corner patch whose neighbours are all new faces falls back to `SetMaterialID`, which defaults to 0 (`DynamicMesh/Private/Operations/MeshBevel.cpp:3949`). `FPlanModel::Block` passes the block's own id as `SetMaterialID`.
- **The self-union leaves id-0 triangles** where it closes the seams it cuts (met while modelling the stage, not traced in the source). The stage models no self-union; a part that needs one gives its triangles their ids after it.
- **Errors are silent without a sink.** Every library function reports a failure only to its `UGeometryScriptDebug` argument, and drops it where that is null. `FTransientDynamicMesh::Debug()` is the sink every call of the stage passes, and the writers fail on what it collected.

**Saving and registering.**

- Saving: `UPackage::Save(UPackage*, UObject*, const TCHAR* Filename, const FSavePackageArgs&)` returns `FSavePackageResultStruct`, and `UPackage::SavePackage` returns bool (`Source/Runtime/CoreUObject/Public/UObject/Package.h:1202, 1223`).
- `FSavePackageArgs` (`SavePackage.h`) holds `TopLevelFlags` (use `RF_Public | RF_Standalone`), `SaveFlags`, `bSlowTask` and `Error`.
- Registering: call `FAssetRegistryModule::AssetCreated(Object)` after creating each asset.

### Recommendations

- **GeometryScript builds the meshes.** Build each shape from its design dimensions with GeometryScript on a `UDynamicMesh` (boxes, cylinders, revolves, sweeps, extrusions, bevels, booleans), with the GeometryCore generators where it lacks something, and convert the result to an `FMeshDescription` with one polygon group per finish for the save below.
- **Build and save.** Set the Nanite and fallback settings, then call `BuildFromMeshDescriptions` with `bCommitMeshDescription=true`, `bFastBuild=false` and `bUseHashAsGuid=true`, so the derived data cache key stays stable from run to run. Then `AssetCreated` and `UPackage::Save`.
- **Generated assets are build products.** Keep `Content/Generated/` out of git.

## 4. Materials from C++

### Facts

**Editing materials.**

- `Source/Editor/MaterialEditor/Public/MaterialEditingLibrary.h` offers:
  - `CreateMaterialExpression` (line 245) and `CreateMaterialExpressionEx`;
  - `ConnectMaterialProperty` and `ConnectMaterialExpressions`;
  - `SetMaterialUsage`, `RecompileMaterial` and `LayoutMaterialExpressions`;
  - `CreateMaterialExpressionInFunction`.
- `UMaterialExpressionCustom` (`Source/Runtime/Engine/Public/Materials/MaterialExpressionCustom.h`) holds:
  - the code: `Code`, `OutputType`, `Description` and `ShowCode`;
  - the interface: `Inputs`, `AdditionalOutputs` and `AdditionalDefines`;
  - shared code and clipping: `IncludeFilePaths`, `Preamble` and `ContainsClipInstruction`.
- A project shader folder is mapped with `AddShaderSourceDirectoryMapping` (`Source/Runtime/RenderCore/Public/ShaderCore.h:1744`), called from a module's `StartupModule` in the `PostConfigInit` loading phase. `IncludeFilePaths` then points at `/Project/...` files.
- **(host)** A material's translated HLSL is cached in the shared Zen cache (bucket `MaterialTranslation`). Its key is the shader map id (`GetMaterialShaderMapKeyString(…, false)`, `MaterialShared.cpp`), built from these parts and not from the graph:
  - the material's `StateId`;
  - `ExpressionIncludesHash`, which hashes the content of each include file;
  - the static parameters, the usage and the referenced collections' states.

  `FMaterialCachedExpressionData::Validate` drops an include it cannot find from the hashed list ("Expression include file path … is invalid"), while the translator still writes the custom node's own `#include`. A failed shader job is never cached, so the same broken HLSL is compiled, and fails, on every run.

  So a stale graph run after one of its includes was deleted cached HLSL under today's key, as long as the `StateId` came from the path alone. That is the `M_LaserBeam` case of #2437, where every game in every worktree drew the default material. The Generator therefore derives each `StateId` from the graph (`MaterialAssetWriter`'s `Finish`), and `MaterialAssetWriterSpec` checks the translator's own key for that case.

**Compiling a material without a renderer** (#2377, #2415, #2389). A commandlet and the `-nullrhi` Automation tests render nothing, so the engine compiles no material there: the stage compiles each one itself, in one place, `MaterialAssetWriter::Compile`, which `FGeneratorContext::SaveAll` runs on every material before a run saves anything, and which the specs call. Two obvious ways crash the editor:

- **A standalone `FMaterialResource`** compiled in a spec crashed the editor with `check(NumRefs.load() > 0)` in `FMaterialShaderMap::Release` (`Materials/MaterialShader.cpp:3913`), as the surfaces package met it; the cause was not traced further, since the way below needs none.
- **Deleting an `FMaterialResourceStats` directly**, once `PrepareDestroy_GameThread()` reports nothing left to release, fails now and then with `check(RenderingThreadCompilingShaderMapId == 0u)` in `FMaterial::~FMaterial` (`MaterialShared.cpp:2805`): an asynchronous compile leaves that id on the render thread's side of the resource, and only a render command clears it.

`MaterialAssetWriter::Compile` takes the way that holds: an `FMaterialResourceStats` per material for `SP_METAL_SM6` (it needs no renderer and keeps its shader map off the render thread), `CacheShaders(EMaterialShaderPrecompileMode::Default)` for all of them at once, `FinishCompilation` on each, and always `PrepareDestroy_GameThread` followed by `FMaterial::DeleteMaterialsOnRenderThread`. A material that does not compile fails the Generator's step, naming the material, the platform and the compiler's words (`GeneratorContextSpec`, "SaveAll … where a material's graph does not compile").

The stage's runtime guard (`Perihelion::MaterialFallbacks`) adds what no compile here can see: a material whose shaders fail in the running game, for the mesh kinds and permutations the scene asks for, where the Generator's compile passed, as a stale cache entry did (#2437). A material drawn with the default one for a missing usage flag compiles fine and passes the guard too; `unreal:capture` fails on the engine's warning for it.

**Per-object and per-instance data.**

- Material parameter collections: at most 2 per material (`MaxNumParameterCollectionsPerMaterial`, `Source/Runtime/Engine/Public/ParameterCollection.h:21`). `r.MPC.MaxVectorStorage` (1280, `ParameterCollection.cpp:30-35`) is only a warning threshold.
- Custom primitive data: `NumCustomPrimitiveDataFloat4s = 9`, so 36 floats per primitive (`Source/Runtime/Engine/Public/SceneTypes.h:39-40`).
- Per-instance data on instanced static meshes: `NumCustomDataFloats` and `PerInstanceSMCustomData`, with `SetCustomDataValue`, `SetCustomData`, `SetNumCustomDataFloats` and `SetCustomDataValueById` (`InstancedStaticMeshComponent.h:182-332`).
- `UMaterial::MaxWorldPositionOffsetDisplacement` is at `Material.h:1242`.

**Emissive surfaces as light sources.**

- `UPrimitiveComponent::bEmissiveLightSource` (`PrimitiveComponent.h:555-557`, setter `SetEmissiveLightSource` at line 1974) lowers the Lumen card minimum area to 0.2 times (`LumenMeshCards.cpp:129-132`, `LumenScene.cpp:895`).
- It also keeps the surface cache from persisting (`RendererScene.cpp:1825-1832`).
- Lumen picks up emissive surfaces in its GI and reflections whatever this flag says; the flag only makes small emitters reliable.

**Visibility flags** on `UPrimitiveComponent` (`PrimitiveComponent.h`):

- `bVisibleInReflectionCaptures` (466), `bVisibleInRealTimeSkyCaptures` (470) and `bVisibleInRayTracing` (474);
- `bAffectDynamicIndirectLighting` (561), `bAffectIndirectLightingWhileHidden` (565), `bAffectDistanceFieldLighting` (569) and `bCastDynamicShadow` (573);
- `bRayTracingFarField` (727).

**Substrate.**

- `r.Substrate` is read-only with default 0 (`RenderUtils.cpp:2238`), and `r.Substrate.ProjectGBufferFormat` defaults to 1, the adaptive G-buffer.
- New projects get `r.Substrate=True` with format 0 from `GameProjectUtils`.
- On Metal, MegaLights defines `FORCE_DISABLE_GLINTS_AA` because Metal compute shaders lack derivatives (`MegaLightsSampling.cpp:190`).

### Recommendations

- **Few master materials.** Build a handful of master materials in the generator commandlet as expression graphs and material functions: painted steel, black stage, LED panel, fixture body, lens, crowd.
  - Only what a graph cannot say, the generative content of the screens, takes its HLSL from `.ush` files in the project's shader folder through a Custom expression with `IncludeFilePaths`, where it stays readable and diffable.
- **One parameter collection.** Use one MPC for global show state (time, master dimmer, haze density, palette), well under the limit of 2.
- **Per-instance state.** Drive per-fixture state (pan, tilt, colour, intensity, zoom, gobo) through per-instance custom data on the fixture's instanced component. On a single actor, drive it through custom primitive data.
- **Translucency.**
  - Beams are the spot lights' scattering in volumetric fog (section 6), not translucent meshes; an unlit additive mesh with `bVisibleInRayTracing=false` stays the stand-in for a beam or a laser only where a capture shows the fog cannot carry it.
  - Haze uses volumetric fog (section 6), not translucent cards.
- **LED panels.** Make them opaque emissive materials with `bEmissiveLightSource=true` on the wall, so their light reaches Lumen's GI and reflections.
- **Substrate stays off.** Start with `r.Substrate=False`: the scene needs no layered materials, the legacy path compiles faster and Substrate is read-only, so turning it on later is a recompile, not a rewrite.

## 5. The map: commandlet or one C++ actor

### Facts

**Writing a commandlet.**

- `UCommandlet` is in `Source/Runtime/Engine/Classes/Commandlets/Commandlet.h:41-104`.
  - Flags: `IsServer`, `IsClient`, `IsEditor`, `LogToConsole`, `ShowErrorCount`, `ShowProgress`, `FastExit` and `UseCommandletResultAsExitCode`.
  - Entry point: `virtual int32 Main(const FString& Params)`. `ParseCommandLine` parses the arguments.
- `-run=<Name>` appends the `Commandlet` suffix by itself (`Source/Runtime/Launch/Private/LaunchEngineLoop.cpp`, near lines 2333-2349 and 3001).
- `-AllowCommandletRendering` is at line 2259.
- Lines 4364-4371: without `UseCommandletResultAsExitCode`, any logged error makes the exit code 1.

**Creating and saving maps.**

- `UWorldFactory` (`Source/Editor/UnrealEd/Classes/Factories/WorldFactory.h:23-27`) holds `WorldType`, `bInformEngineOfWorld`, `bCreateWorldPartition`, `bEnableWorldPartitionStreaming` and `FeatureLevel`.
- `UEditorLoadingAndSavingUtils::NewBlankMap(bool)` and `SaveMap(UWorld*, const FString& AssetPath)` are in `Source/Editor/UnrealEd/Public/FileHelpers.h:46, 76`. The implementation calls `GEditor->NewMap()` (`FileHelpers.cpp:5938-5963`, and `EditorEngine.h:2095` for `NewMap(bool bIsPartitionedWorld=false)`).
- `FEditorFileUtils::SaveMap` is at `FileHelpers.h:310`.
- `UWorld::CreateWorld(EWorldType, bInformEngineOfWorld, FName, UPackage*, bAddToRoot, FeatureLevel, IVS, bSkipInitWorld)` is at `World.h:3377`.

### Recommendations

- **Split the work.**
  - An editor module holds a `UPerihelionGenerateCommandlet` that writes every mesh, material and the map.
  - The runtime module holds one `APerihelionStage` actor that owns the instanced components and is the only object the browser talks to (section 8).
- **The map stays thin.** The map holds the stage actor, a post-process volume, the sky and fog actors and the camera. It is a non-partitioned world, since the stage fits in one cell.
- **Spawn at editor time.** The actor's `OnConstruction` places instances from the generated meshes, so the layout code lives in C++ and the saved map only references it. Nothing spawns at runtime.
- **Exit codes.** Set `UseCommandletResultAsExitCode=true` and return 0 or 1 from `Main`, so a script can trust the exit code.

## 6. Many dynamic lights, beams and volumes

### Facts

**MegaLights** (`Source/Runtime/Renderer/Private/MegaLights/MegaLights.cpp`).

- Project cvars:
  - `r.MegaLights.Supported` defaults to true (line 23).
  - `r.MegaLights.EnableForProject` defaults to 0 (line 30). Its help text says MegaLights needs hardware ray tracing, does not support directional lights and is experimental.
- Per-view cvars (lines 37-64): `r.MegaLights.Allowed` 1, `r.MegaLights.DownsampleMode` 2 and `r.MegaLights.NumSamplesPerPixel` 4.
- `r.MegaLights.DirectionalLights` defaults to 0 (line 211).
- Volume cvars (lines 218-270): `r.MegaLights.Volume` 1, `.Volume.Unified` 1, `.Volume.GridPixelSize` 8, `.Volume.GridSizeZ` 128, `.Volume.DownsampleMode` 2 and `.Volume.NumSamplesPerVoxel` 2.
- `IsEnabled` needs `IsHardwareRayTracingSupported` (lines 503-518).
  - That in turn needs `IsRayTracingEnabled` and `CanUseInlineRayTracing` (`MegaLightsRayTracing.cpp:348-362`), so inline ray tracing, which Metal has, is enough.
  - `r.MegaLights.HardwareRayTracing` defaults to 1 (`MegaLightsRayTracing.cpp:150`).
- `ShouldCompileMegaLightsShaders` (`RenderUtils.cpp:2826-2843`) needs SM6, wave operations and ray tracing support. Metal SM6 has all three.
- Per light: `ULightComponent::bAllowMegaLights` and `MegaLightsShadowMethod` (`LightComponent.h:172, 180`), with the methods `Default`, `RayTracing` and `VirtualShadowMap` (`EngineTypes.h:520-531`).
- The post-process switch is `FPostProcessSettings::bMegaLights` (`Scene.h:1892`).

**Volumetric fog** (`VolumetricFog.cpp:95-216`).

- Cvars: `r.VolumetricFog` 1, `r.VolumetricFog.InjectShadowedLightsSeparately` 1, `r.VolumetricFog.GridPixelSize` 16, `r.VolumetricFog.GridSizeZ` 64, plus `HistoryWeight`, `TemporalReprojection` and `LightScatteringSampleJitterMultiplier`.
- Per light: `bCastVolumetricShadow` and `VolumetricScatteringIntensity` (`LightComponentBase.h:83, 121`).

**Heterogeneous volumes and local fog.**

- `r.HeterogeneousVolumes` defaults to 1 (`HeterogeneousVolumes/HeterogeneousVolumes.cpp:20`). The file holds `r.HeterogeneousVolumes.Shadows`, `.DownsampleFactor`, `.Composition`, `.HardwareRayTracing` and `.IndirectLighting` (lines 27-132).
- `UHeterogeneousVolumeComponent` (`Components/HeterogeneousVolumeComponent.h`) renders a material that has `bUsedWithHeterogeneousVolumes` (`Material.h:905`).
- Local fog volumes: `r.LocalFogVolume.GlobalStartDistance` 1000 (`LocalFogVolumeRendering.cpp:68`).

**The light function atlas** (`Renderer/Private/LightFunctionAtlas.cpp`, `Engine/Private/Materials/HLSLMaterialTranslator.cpp`).

- MegaLights, Lumen and the deferred lights read a light's function from one atlas, baked once a frame. Its slots are keyed by the light function material (`FLightFunctionSlotKey`), not by the light: `r.LightFunctionAtlas.Size` slots a side (4 by default, 2 to 16), `r.LightFunctionAtlas.SlotResolution` texels each (128 by default), `r.LightFunctionAtlas.Format` 0 grey or 1 colour (read-only, so only `Config/` sets it).
- The atlas draws only a material its translator marked compatible: `bIsLightFunctionAtlasCompatible` (line 1792) is false where the material reads the world position, the scene depth or the scene textures, or may have moved its texture coordinates (`bPotentiallyManipulateTexCoords`), which a `TextureCoordinate` expression anywhere in the graph sets, and so does a texture sample parameter with its coordinates wired (`MaterialExpressions.cpp`, `SetPotentiallyManipulateTexCoords`). `UMaterial::bForceCompatibleWithLightFunctionAtlas` overrides all of it.
- A light whose material is not compatible, or finds no free slot, gets atlas index 0, which the shaders read as no function (`LightFunctionAtlasCommon.usf`): it shines unshaped at its full level. Nothing is logged: an incompatible material is counted only in the editor's on-screen statistics, and a full atlas only in a non-shipping on-screen message (`GetOutOfSlotWarningMessage`).

**Render targets drawn by the canvas** (`Engine/Private/KismetRenderingLibrary.cpp`, `TextureRenderTarget2D.cpp`, `UserInterface/Canvas.cpp`).

- `EndDrawCanvasToRenderTarget` enqueues the canvas's own render graph (`DispatchCanvasRenderCommands`, an `FRDGBuilder` of its own) and a resolve; `UpdateResourceImmediate(false)` enqueues `UpdateDeferredResource`, a second graph that registers the same texture again through its cached pooled target (`CacheRenderTarget(..., MipGenerationCache)`), generates the mips (`FGenerateMips::Execute`, a compute pass where the format allows a UAV) and copies the target to the shader resource. On paper the two run in order on the render thread.
- **(host)** On Metal the mips above 0 built that way in the frame of the draw read black, while mip 0 holds the drawing (answer 13 below). The source read does not show why; the likeliest place is the hand-over between the two graphs, the second registering the texture with the access state its cache last recorded rather than the one the canvas's graph left. Built in any later frame, the mips hold the drawing.
- **(host)** A texture that only a canvas draw or a light function reads stands at the coarse mips it loaded with: the texture streamer brings finer ones in for the meshes in view that show a texture (`Streaming/StreamingManagerTexture.cpp`), and learns nothing of the other two. A target drawn once keeps that blur: the heads' gobos, drawn as the game began, landed as soft blots, and the same gobo drawn again 22 s later, with nothing else changed, was sharp. `NeverStream` on the texture (`FTexturePattern::bIsKeptWhole`) keeps it whole from its load on.

**Niagara fluids and MetalFX.**

- `Plugins/FX/NiagaraFluids` is marked `IsBetaVersion`.
- No MetalFX code exists anywhere in `Source` or `Plugins`.

### Recommendations

- **The lights make the beams.**
  1. **Fixtures light the stage through MegaLights.** One spot light per fixture (384, the design's count), with `MegaLightsShadowMethod=RayTracing`, `r.MegaLights.EnableForProject=True` and `bMegaLights` on the post-process volume. Floor pools, crowd tops and truss hits come from real shadowed light.
  2. **Haze is volumetric fog,** lit through the MegaLights volume path (`r.MegaLights.Volume=1`), and the visible beam shafts are the same lights' scattering in it; local fog volumes thicken it where the design shows denser haze. A beam's texture comes from a light function or an IES profile.
  3. **A mesh stand-in only by measurement.** An unlit additive beam mesh is the fallback for a beam the fog cannot carry (too faint at distance, too costly at full resolution), used only where a capture or `--perf` shows it.
- **(host) Every fixture casts shadows.** Measured on the built stage with `unreal:bench` (Floor, 41.75 s, held, five rounds): with all 498 heads shadowed a frame takes 64.3 ms, with only the 16 nearest the view 63.9 ms, the rounds of each within .1 ms. Answer 3 below, from a scene of boxes, had all 384 lights shadowed swing between 25 and 65 ms and the 12 nearest hold 21.3 ms. The built stage held at the Hall, every head shadowed, shows no such swing (nine frames in ten between 49.1 and 52.8 ms). Playing is not measured: `unreal:bench --playing` runs each variant over other moments of the show, whose own cost differs by more than the shadows'.
- **Without MegaLights** the same 384 lights cost 14 ms in the deferred lights pass alone (36 ms a frame, steady): the fallback holds, at 1.7 times the cost.
- **Every light function forces atlas compatibility** where its coordinates are the slot's own (`bForceCompatibleWithLightFunctionAtlas`), and the spec `Perihelion.LightFunctionMaterials` compiles every generated light function and fails on one the atlas would refuse; the stage's slot budget is `FixtureOptics::LightFunctionSlots`, set in `Config/DefaultEngine.ini`, and the rig logs an error where it would run out.
- **A texture drawn at play builds its mips a frame after its draw**, through `CanvasMips` (`Source/Perihelion/Public/CanvasMips.h`), from its owner's tick, since a frozen moment draws it once.
- **CO2 jets.** A Niagara system; a heterogeneous volume with a procedural noise density material is the richer option where the jets fill the frame.
- **Pyro.** Niagara GPU sprites with emissive material, and one short-lived point light per burst through MegaLights.

## 7. A crowd of about 7,200

### Facts

**World position offset and ray tracing.**

- `UStaticMeshComponent` (`StaticMeshComponent.h:162-195`) holds `WorldPositionOffsetDisableDistance`, `bEvaluateWorldPositionOffset`, `bWorldPositionOffsetWritesVelocity` and `bEvaluateWorldPositionOffsetInRayTracing`.
- `RayTracingWPO.cpp:15-30`:
  - `r.RayTracing.Geometry.StaticMeshes.WPO` defaults to 1;
  - `r.RayTracing.Geometry.InstancedStaticMeshes.EvaluateWPO` defaults to 0, so instances enter ray tracing undeformed.
- `r.RayTracing.Geometry.StaticMeshes.WPO.Culling` is at `StaticMeshSceneProxy.cpp:175`, and `r.RayTracing.Geometry.InstancedStaticMeshes` at `InstancedStaticMesh.cpp:116`.

**Instanced skinned meshes.**

- `UInstancedSkinnedMeshComponent` exists (`Components/InstancedSkinnedMeshComponent.h`) and needs `UAnimBank` assets.
- `r.RayTracing.Geometry.InstancedSkeletalMeshes` defaults to 1 (`SkeletalMeshSceneProxy.cpp:56`).
- **(host) A skinned mesh's Nanite data differs from build to build** (#2463). Built twice in one process, a crowd mesh gave the same LOD model to the byte (index buffer, bone lists, vertex maps, streamed LOD 0), but Nanite resources of 2,903,760 and 2,928,055 bytes, the first difference at byte 10. The same with `-onethread` (2,934,005 and 2,927,709 bytes), so no thread race causes it, rather memory or an order the builder does not fix. The skinned attributes are not it: the simplifier weighs bone influences 0 (`NaniteBuilder/Private/Cluster.cpp:1053-1062`) and a new vertex copies its dominant corner's influences whole, zeroing the rest (lines 1435-1442). Static Nanite meshes build the same bytes every time. Nothing on our side reaches it. The engine knows its skeletal mesh build is not consistent yet: it keys the derived data built on arm64 apart, "as x64 and arm64 clang do not generate the same data" (`SkeletalMesh.cpp:6210-6213`).
  - **What it costs.** The saved packages stay the same bytes (`unreal:generate -- --twice` passes): a mesh's derived data is not saved with it. The Generator builds every crowd mesh on every run anyway, and the shared Zen store keeps the value it first received for the key ("Cache put found non-deterministic value …", logged once per crowd mesh and run), so no cache entry is missed or rebuilt for it, and every later load reads the first build. What is lost is the check: the cache cannot tell a skinned mesh's changed derived data from noise, and those log lines stay in every generate.
  - Nanite stays on for the crowd: turning it off is decided by a performance capture alone.

**Ray tracing culling.** `r.RayTracing.Culling` defaults to 3 and `r.RayTracing.Culling.Radius` to 30000 (`RayTracingInstanceCulling.cpp:24, 40`).

**Lumen scale.** Lumen's hardware ray tracing warns from about 100k instances. 7,200 is well inside that.

### Recommendations

- **Procedural dancers on instanced meshes, not skeletons.** Build the dancer variants in the Generator (GeometryScript, `FRandomStream`) and move them by world position offset:
  - Nanite instanced static meshes, one per dancer variant;
  - motion in world position offset, from joint pivots the Generator stores per vertex and the show clock;
  - seed, phase and phone screen in per-instance custom data;
  - `MaxEdgeLengthFactor` set on the mesh so Nanite keeps WPO-deformed clusters correct.
- **Ray tracing sees the rest pose.** Leave `EvaluateWPO=0`. The crowd's shadows and reflections then use the rest pose, which is invisible at this scale and saves a dynamic BLAS rebuild of every dancer each frame.
- **Rule out the alternatives.** Instanced skinned meshes need skeletons and animation banks for thousands of dancers whose motion is a few joint swings. Mass is a simulation framework this static crowd does not need. Vertex animation textures add a texture bake for no gain over world position offset. The performer, one figure seen close, is the case for a skeletal mesh and the engine's IK.

## 8. Remote Control in 5.9

### Facts

**The plugin.**

- `Plugins/VirtualProduction/RemoteControl/RemoteControl.uplugin` holds:
  - Runtime modules: `RemoteControl`, `RemoteControlLogic`, `WebRemoteControl`, `RemoteControlCommon` and `RemoteControlProtocol`;
  - Editor modules: `RemoteControlUI` and `RemoteControlProtocolWidgets`;
  - `RemoteControlMultiUser`, which is UncookedOnly.
- It depends on `WebSocketNetworking`, `RemoteControlInterception` and `ConcertSyncClient`.
- The web app is a separate plugin, `Plugins/VirtualProduction/RemoteControlWebInterface`, which the browser app does not need.

**Settings.**

- `URemoteControlSettings` is in `Source/RemoteControlCommon/Public/RemoteControlSettings.h`. It is `UCLASS(config = RemoteControl)` (line 181), so its file is `Config/DefaultRemoteControl.ini`. The fields are near lines 286-421.
- Servers:
  - `bAutoStartWebServer` (true) and `RemoteControlHttpServerPort` (30010);
  - `bAutoStartWebSocketServer` (true), `RemoteControlWebSocketServerPort` (30020) and `RemoteControlWebsocketServerBindAddress` ("0.0.0.0");
  - the web interface's `RemoteControlWebInterfaceBindAddress` ("0.0.0.0") and `RemoteControlWebInterfacePort` (30000).
- Security:
  - `bAllowAnyRemoteFunctionCall` (false), `AllowedRemoteFunctionCalls` and `CustomAllowedRemoteFunctionCalls`;
    - an entry is `FRCAllowedRemoteFunctionCall { FSoftClassPath ClassPath; TOptional<FString> FunctionName; bool bAllowChildClasses }`;
  - `bRestrictServerAccess` (false), `bEnforcePassphraseForRemoteClients` (true), `Passphrases` (MD5-hashed), `AllowlistedClients` and `AllowedOrigin` ("*");
  - `bEnableRemotePythonExecution` (false) and `bAllowConsoleCommandRemoteExecution` (false);
  - `bIgnoreProtectedCheck` and `bIgnoreGetterSetterCheck`.

**Startup.** `Source/WebRemoteControl/Private/WebRemoteControl.cpp`:

- The cvars are `WebControl.EnableServerOnStartup` (line 70) and `WebControl.EnableExperimentalRoutes` (line 73).
- `IsWebControlEnabledInEditor` (near line 225) returns `GIsEditor || -RCWebControlEnable`.
- `StartupModule` (near lines 333-372):
  - returns at once with `-RCWebControlDisable` or when `FApp::CanEverRender()` is false;
  - outside the editor without `-RCWebControlEnable`, or on a build machine, it logs that web remote control is off by default outside the editor;
  - otherwise it starts the HTTP and WebSocket servers as the auto-start settings say.
- The console commands are `WebControl.StartServer`, `WebControl.StopServer`, `WebControl.StartWebSocketServer` and `WebControl.StopWebSocketServer`.
- The HTTP router binds through `[HTTPServer.Listeners] DefaultBindAddress`, which defaults to `localhost` (`Source/Runtime/Online/HTTPServer/Private/HttpServerConfig.h:14`, `HttpServerConfig.cpp:74`). Per-port `ListenerOverrides` are supported.

**HTTP routes** (`WebRemoteControl.cpp:584-830`).

- `GET /remote/info`, `OPTIONS /remote` and `PUT /remote/batch`.
- Objects:
  - `PUT /remote/object/call` and `PUT /remote/object/describe`;
  - `PUT /remote/object/property`, `/property/append`, `/property/insert` and `/property/remove`.
- Presets:
  - `GET /remote/presets` and `GET /remote/preset/:preset`;
  - `PUT /remote/preset/:preset/function/:functionname`, and `GET` and `PUT /remote/preset/:preset/property/:propertyname`;
  - `PUT .../expose/property` and `PUT .../unexpose/property/:property`;
  - the actor, metadata, label and controller routes.
- Transient presets: `PUT /remote/preset/transient` and `DELETE /remote/preset/transient/:preset`.
- Search: `PUT /remote/search/assets`.
- `GET /remote/passphrase/`.
- The editor-only routes in `WebRemoteControlEditorRoutes.cpp` (`/remote/object/event` and `/remote/object/thumbnail`) need the experimental-routes cvar.

**Request bodies** (`RemoteControlRequest.h`).

- `FRCCallRequest { ObjectPath, FunctionName, Parameters, GenerateTransaction }`.
- `FRCObjectRequest { ObjectPath, PropertyName, PropertyValue, ResetToDefault, GenerateTransaction, Operation, Access }`, where `Access` is `READ_ACCESS`, `WRITE_ACCESS` or `WRITE_TRANSACTION_ACCESS`.
- `FRCBatchRequest { Requests: [{ URL, Verb, Body }] }`.
- Over WebSocket: `FRCWebSocketRequest { MessageName, Id, Parameters }`.

**WebSocket messages** (`WebSocketMessageHandler.cpp:325-380`).

- Inbound:
  - `preset.register` (with `PresetName` and `IgnoreRemoteChanges`), `preset.unregister` and `preset.transient.autodestroy`;
  - `actors.register` and `actors.unregister`;
  - `preset.property.modify` and `object.call`;
  - `transaction.begin`, `transaction.end` and `compression.change`;
  - `http` and `batch`, which carry any HTTP route over the socket.
- Outbound events (`RemoteControlResponse.h:228-624`):
  - preset fields: `PresetFieldsChanged`, `PresetFieldsRenamed`, `PresetFieldsRemoved` and `PresetFieldsAdded`;
  - preset structure: `PresetActorModified`, `PresetMetadataModified`, `PresetLayoutModified` and `PresetEntitiesModified`;
  - controllers: `PresetControllersAdded`, `PresetControllersModified`, `PresetControllersRenamed` and `PresetControllersRemoved`;
  - other: `ActorsChanged`, `TransactionEnded` and `CompressionChanged`.
- Change events go out every `WebControl.FramesBetweenPropertyNotifications` (5) frames from `OnEndFrame` (lines 1389-1419).
- The object property change hooks are `WITH_EDITOR` only (lines 306-307). In `-game`, property-change events therefore arrive only for preset-exposed fields changed through Remote Control itself.
- `IWebRemoteControlModule` (`Public/IWebRemoteControlModule.h:84-97`) lets a C++ module add its own WebSocket routes (`RegisterWebsocketRoute` with `FRemoteControlWebsocketRoute`) and push any payload to a client (`SendWebsocketMessage`).

**Access rules** (`Source/RemoteControl/Private/RemoteControlModule.cpp`).

- Properties (lines 395-430): on objects outside the editor, a property must be `BlueprintVisible`, and for writes not `BlueprintReadOnly`. In the editor, `CPF_Edit` without `EditConst` suffices.
- Private or protected properties (lines 310-380) need `AllowPrivateAccess` metadata or a getter and setter.
- Setters (lines 160-230) are found by `BlueprintSetter` metadata (editor only) or by name: `Set<Prop>`, `K2_Set<Prop>` or `BP_Set<Prop>`, with the `b` dropped from a bool. The name lookup works in packaged builds.
- Functions (line 1282) must be `BlueprintCallable` and public, or a `BlueprintEvent`, and not on the disallow list.
- `WebRemoteControlInternalUtils.cpp:537-600` (`ValidateFunctionCall`): unless `bAllowAnyRemoteFunctionCall` is set, a call must match `AllowedRemoteFunctionCalls` or `CustomAllowedRemoteFunctionCalls`. The matching is in `RCAllowedRemoteFunctionCallUtilities.cpp:21-42`, and the function name match ignores case.
- Console commands need `bAllowConsoleCommandRemoteExecution`; Python additionally needs `bEnableRemotePythonExecution`.
- The passphrase check (`RemoteControlDefaultPreprocessors.cpp:236-290`) runs only with `bRestrictServerAccess`. Localhost and allowlisted clients always pass.
- Origin matching is at line 406 and in `RemoteControlWebSocketServer.cpp:396`.
- CORS (`WebRemoteControlInternalUtils.cpp:641-654`) answers with `Access-Control-Allow-Origin`, the methods `PUT, POST, GET, OPTIONS` and the headers `Origin, X-Requested-With, Content-Type, Accept`.

**Presets in C++.**

- `URemoteControlPreset` exposes `ExposeProperty` (line 428), `ExposeFunction` (line 437) and `ExposeActor` (line 411); none is editor-only.
- `IRemoteControlModule` (`IRemoteControlModule.h:288-294, 495, 502, 553`) has `RegisterEmbeddedPreset`, `UnregisterEmbeddedPreset`, `ResolvePreset`, `GetEmbeddedPresets` and `CreateTransientPreset`.

### Recommendations

- **No presets: one stage object.** The simplest contract for a TypeScript client is one stable object path plus a short list of functions.
  - The object is the map's stage actor, for example `/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage`.
  - The functions are `UFUNCTION(BlueprintCallable)`, each taking one `USTRUCT` per command (`SetFixtures`, `SetLasers`, `SetPalette`, `SetHaze`, `Cue`, `GetState`).
  - The client sends them with `PUT /remote/object/call`, or `object.call` over the WebSocket at frame rate.
  - Per-frame fixture data goes as arrays in one call, not as one property write per fixture.
- **Allow-list exactly that class.** Use `CustomAllowedRemoteFunctionCalls` with the stage class path, and leave `bAllowAnyRemoteFunctionCall`, console and Python execution off.
- **Bind to loopback.** Set `[HTTPServer.Listeners] DefaultBindAddress=127.0.0.1` and `RemoteControlWebsocketServerBindAddress=127.0.0.1`, and set `AllowedOrigin` to the effect app's dev origin.
- **Start the servers outside the editor.** Pass `-RCWebControlEnable` for `-game` and packaged runs, and set `WebControl.EnableServerOnStartup=1` in `DefaultEngine.ini` under `[ConsoleVariables]`.
- **State goes out through our own route.** The stage module calls `IWebRemoteControlModule::SendWebsocketMessage`, or registers a route such as `stage.subscribe`, because property-change events do not fire in `-game`.

## 9. Mac command lines

### Facts

**Building.**

- `Build/BatchFiles/Mac/Build.sh`:
  - changes to the engine root and sources `SetupEnvironment.sh -dotnet`;
  - skips building UnrealBuildTool on an installed build;
  - runs `dotnet Engine/Binaries/DotNET/UnrealBuildTool/UnrealBuildTool.dll "$@"`.
- It maps exit codes 2, 254 and 255 to 0, and 2 means up to date (`Source/Programs/Shared/EpicGames.Core/UnrealEngineTypes.cs:28-53`).
- `GenerateProjectFiles.sh`, `XcodeBuild.sh`, `RunUAT.sh` and `RunUBT.sh` sit beside it.

**Fixed time and benchmarks** (`LaunchEngineLoop.cpp`).

- Lines 2462-2476 handle:
  - `-BENCHMARK`, which is not available in Shipping;
  - `-Deterministic`, which equals `-UseFixedTimeStep -FixedSeed`;
  - `-UseFixedTimeStep` and `-FixedSeed` on their own.
- Lines 4862-4876 handle `-BENCHMARKSECONDS=` and `-FPS=` (the fixed step).

**Agent mode, new in 5.9** (`Source/Runtime/Core/Private/Misc/AgentMode.cpp`, `Public/Misc/AgentMode.h:8-45`).

- `-AgentMode`, or `UE_AGENT_MODE=1` in the environment, appends `-unattended -nosplash -nopause`, plus `-RenderOffScreen` unless `-nullrhi` is given, `-JsonStdOut` (unless `-AgentModeTextStdOut`) and `-FullStdOutLogOutput`.
- It answers every dialog with its default, and seeds `FMath` from `-AgentSeed=` or the clock, printing `UE_RUN SEED`.
- It refuses mangled arguments with exit 1. `-NoAgentMode` turns it off.

**Run results** (`Public/Misc/RunResult.h`).

- At exit, the run writes `<exe>-<pid>.result.json` beside its log, or to the path in `-ResultFile=`. **(host)** On the Mac the log folder is not `<Project>/Saved/Logs/` but `~/Library/Logs/Unreal Engine/<Project>Editor/` for an editor, commandlet or test run and `~/Library/Logs/<Project>/` for a `-game` run.
- **(host)** On the Mac the exit code a run asks for is ignored (`RequestExitWithStatus`): the Automation command `Quit` after failing tests still exits 0. A test run's verdict comes from the report of `-ReportExportPath=<folder>` (`index.json`, UTF-8 with a byte-order mark).
- The exit codes are 0 ok, 1 error, 3 fatal or crash, 124 timeout, 125 no progress, 126 hang and 130 killed.
- The watchdogs are `-ExitTimeout=`, `-NoProgressTimeout=` and `-HangTimeout=`.
- `-UERunMarkerLog=` copies the `UE_RUN` markers to a small file.

**Switches with a list** (#2379). `FParse::Value(Stream, Match, FString& Value, bShouldStopOnSeparator = true)` (`Core/Public/Misc/Parse.h:72`) stops a value at the first comma by default, so `-Only=Materials,Map` silently reads as `Materials`. A switch that takes a list passes `false` (`PerihelionGenerateCommandlet.cpp`, `CaptureCamera.cpp`) and splits the value itself.

**Capture, new in 5.9** (`Source/Runtime/Engine/Private/AgentCapture.cpp:1-15, 306-326`).

- `-AgentCapture=<name>` freezes world time, waits for async work and `-AgentCaptureFrames=<n>` (default 30) stable frames, then writes `<Project>/Saved/Agent/<name>.png` and `.json`.
  - The JSON records the RHI, feature level, scalability, VSync, frame limiter, anti-aliasing, camera and map.
- `-AgentPerf=<seconds>` writes frame, game, render and GPU times with average, p50, p95, p99 and maximum to `Saved/Agent/<name>.perf.json`. The GPU time comes from `RHIGetGPUFrameCycles()`.
- `-AgentCaptureExit` quits afterwards. The console commands are `Agent.Capture` and `Agent.PerfCapture`.

**Other tools.**

- `HighResShot` is a command of the game's viewport client (`GameViewportClient.cpp:3574`), which only a local player's `Exec` reaches (`LocalPlayer.cpp:1595`), not `GEngine->Exec`.
  - From `-ExecCmds` it works in agent mode: `HighResShot 2560x1440 filename=<path>.png` on a held `-game -AgentMode` run at 1920×1080 wrote the picture at that size at frame 5, and the log said `LogClient: High resolution screenshot saved as <path>.png` (22 December 2026, #2427). `UEngine::TickDeferredCommands` hands such commands to the local player.
  - As a command of a variant of `Perihelion.Alternate` it writes nothing and logs nothing, tried with a file name, without one and with `r.HighResScreenshotDelay 8` in the same sitting: the alternation runs its commands through `GEngine->Exec` (`Alternation.cpp`), which passes over a command it does not know. That is the silence #2427 reported.
- The CSV profiler writes to `Saved/Profiling/CSV/` (`CsvProfiler.cpp:4747`), with `-csvCaptureFrames=` (line 5055) and `-csvGpuStats` (line 5104).

**Off-screen rendering.**

- `-RenderOffScreen` swaps in the null application on Windows (`WindowsPlatformApplicationMisc.cpp:174`) and Linux.
- On the Mac, no code in `ApplicationCore/Private/Mac` reads it. Only the shared paths do: `SlateApplication.cpp:994`, `GenericWindow.cpp:30, 114`, and `GameEngine.cpp:416-421`, which lifts the desktop-size clamp on `-ResX` and `-ResY`.

**The engine's agent tools.**

- `Engine/Extras/AgentTools/` ships agent skills: `unreal-headless-run`, `unreal-build-diagnosis`, `unreal-log-triage` and `unreal-trim`.
- It also ships a project `AGENTS.md` template, `ue_log_digest.py`, and an image comparison tool (`look/compare.py`).
- The comparison tool does not run on this Mac: it imports numpy and Pillow (`look/compare.py:37-38`), and neither the engine's own Python (`Engine/Binaries/ThirdParty/Python3/3.13/Mac/bin/python3`) nor the host's (`/usr/bin/python3`) has numpy (`ModuleNotFoundError: No module named 'numpy'` from both, checked 2026-12-21). Nothing may be installed on the host, so the stage's command line compares two images itself: `npm run compare:images -- <first> <second>`.
- The skills are written for Windows; the switches are the same on the Mac.

### Recommendations

- **Paths.** Let `E` be `/Users/Shared/Epic Games/UE_5.9/Engine` and `P` the absolute path of the `.uproject`.
- **Build the editor target.** `"$E/Build/BatchFiles/Mac/Build.sh" PerihelionEditor Mac Development -Project="$P" -WaitMutex`. Treat exit code 0 as success; exit 2, up to date, is already mapped to 0.
- **Generate the content.** `"$E/Binaries/Mac/UnrealEditor-Cmd" "$P" -run=PerihelionGenerate -AgentMode -NoProgressTimeout=600 -ExitTimeout=3600`.
  - The install ships `Binaries/Mac/UnrealEditor-Cmd` beside `UnrealEditor.app` and a bare `Binaries/Mac/UnrealEditor`.
  - The first run compiles shaders for a long time.
- **Run the stage.** `"$E/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor" "$P" /Game/Maps/Stage -game -ResX=2560 -ResY=1440 -RCWebControlEnable -AgentMode -HangTimeout=0`.
- **Measure.** `-AgentCapture=front -AgentPerf=20 -AgentCaptureExit`, and read the GPU p95 of the `.perf.json` at 2560 by 1440.
- **Deterministic shots.** Add `-Deterministic -FPS=60` and a fixed show time sent through the stage API, so frames repeat exactly.
- **Do not rely on `-RenderOffScreen` on the Mac.** It is unverified there, so captures run in a real window. Agent mode appends the flag anyway; check that it does no harm.

## 10. Other risks

### Facts and judgement

**Software ray tracing on the M2.**

- **(web)** Apple's dedicated ray tracing hardware starts with the M3 family; the M2 Max runs Metal ray tracing on its shader cores ([Apple tech talk 111375](https://developer.apple.com/videos/play/tech-talks/111375/), [TechCrunch](https://techcrunch.com/2023/10/30/apples-m3-m3-pro-and-m3-max-3-nanometer-chips-arrive-with-a-big-graphics-boost)).
- Every ray (Lumen, MegaLights, reflections) is compute on this host, so samples per pixel, downsampling and the number of ray-traced instances drive the frame time more than on an M3.

**Shader compilation.**

- The first editor start compiles thousands of Metal shaders. With SM6 only, ray tracing shaders and Nanite this means tens of minutes on 12 cores.
- Without the Metal toolchain, shaders are stored as text and compiled at runtime (section 1).

**Derived data cache.**

- `Config/BaseEngine.ini:2728-2743` sets `[Zen] AutoLaunch=true` and `DataPath=%ENGINEVERSIONAGNOSTICINSTALLEDUSERDIR%Zen/Data`.
  - **(host)** On the Mac that path is `~/Library/Application Support/Epic/UnrealEngine/Common/Zen/Data`: 295 MB after the stage's first builds, generations, editor starts and about 30 game runs.
  - The default cache graph (near line 2780) is `ProjectPak, EnginePak, ZenLocal, ZenShared, Cloud`.
- `UE-LocalDataCachePath` or `-LocalDataCachePath` overrides it.
- Two concurrent runs on one project need their own `-ZenDataPath=` (`Extras/AgentTools/Skills/unreal-headless-run/SKILL.md`).
- **A cold run** (#2462). `-ddc=Cold` selects the graph `Cold=(ZenLocal(Sandbox=Cold, Flush=true))` (`BaseEngine.ini`, `[DerivedDataCacheGraphs]`), which replaces the whole default graph with one Zen store of its own:
  - **What it empties, every run.** `CreateZenCacheStore` (`DerivedDataCache/Private/ZenCacheStore.cpp:2465-2512`) gives a sandbox its own Zen server, one port above the shared one (8559 here), with the shared data path plus `_Cold` (`~/Library/Application Support/Epic/UnrealEngine/Common/Zen/Data_Cold`). With `Flush=true` and no other process of the run (`GetMultiprocessId() == 0`), it stops that server if one still runs and deletes the folder before it starts. Every cache the engine keeps in the derived data cache is in it: the translated HLSL (`MaterialTranslation`), the material shader maps and the single shader jobs (`ShaderCompileJob`, `r.ShaderCompiler.JobCacheDDC`), meshes, Nanite data and textures. **(host)** Two `-ddc=Cold` runs of `Perihelion.SurfaceMaterials` in a row each found 1 entry and missed 677 and 660, and each left the folder at about 90 MB; `-ddc=Warm` (the same sandbox, not flushed) after them found 203.
  - **What it leaves.** The shared Zen store (`Data`) is neither read nor written, so a cold run warms nothing for later runs. Nothing else the engine keeps between runs takes part in a compile: the Metal shader format deletes its module cache after each job (`MetalShaderFormat.cpp:1298`). Outside the engine, macOS keeps a compiled pipeline cache per user for a run that draws (`$(getconf DARWIN_USER_CACHE_DIR)com.apple.metal`); no engine switch reaches it, and it is shared with every program of the user, so no run here clears it.
  - **The time is no measure.** A suite's time says little about its cache: the cold runs above took 117 and 96 s, the warm one 120 s, while the first of an earlier series took 4 min 17 s and the next seven about 75 s, all with the sandbox emptied. So a proof "by N cold runs" counts the misses in the run's log (`-LogCmds="LogDerivedDataCache Verbose"`, `Cache miss for …` and `Cache hit for …`), not the seconds.
  - **One run cold, no flag.** `-ddc=Cold` is that already. A cold run that keeps the shared store untouched needs nothing else; one that must also leave the sandbox of another cold run alone runs alone (the host lock), since every cold run on the machine shares `Data_Cold`.

**Memory.**

- `PoolSizeVRAMPercentage=70` (`BaseMacEngine.ini`) reserves about 22 GB of the 32 GB unified memory for textures.
- The editor plus shader compile workers can exhaust the rest. Lower `r.Streaming.PoolSize` if the system swaps.

**Mirror floor reflections.**

- Lumen reflections trace at full resolution by default: `r.Lumen.Reflections.DownsampleFactor` 1, `LumenReflections.cpp:35`.
- `r.Lumen.Reflections.MaxRoughnessToTrace` (line 114) and `r.Lumen.Reflections.SmoothBias` (line 193) tune the cut-off.
- Screen traces are on (`r.Lumen.Reflections.ScreenTraces`, `LumenReflectionTracing.cpp:23`).
- For a polished stage floor, hit lighting for reflections (`LightingMode=2`) gives correct beam and LED reflections at extra cost; the surface cache is the cheap fallback.
- Translucent meshes do not appear in ray-traced reflections. How the deck reflects the lit haze is a question for a capture, not for a reflection drawn into the floor's material.

**Anti-aliasing and upscaling.**

- TSR's history defaults to 100 percent of the output resolution (`TemporalSuperResolution.cpp:67`), and the scalability presets raise it to 200 percent at the highest anti-aliasing quality (`BaseScalability.ini:85-100`).
- At 2560 by 1440 on an M2 Max, plan TSR from a screen percentage of 60 to 75. `r.ScreenPercentage.Default.Desktop.Mode` selects how the default is derived (`LegacyScreenPercentageDriver.cpp:19`).
- No MetalFX upscaler is in the engine.

**Stability of new features.** MegaLights is experimental, and Niagara Fluids is beta. Heterogeneous volumes and MegaLights on Metal have the least real-world mileage of anything in this plan.

**Instance counts.**

- About 7,200 dancers plus about 1,500 fixture parts and the truss stay well under Lumen's 100k-instance warning.
- `r.RayTracing.Culling` (3, radius 300 m) already culls far instances.

### Recommendations

- **Budget frame time from the start.** Run `-AgentPerf` after every feature lands, against a fixed camera, from the first map on.
- **Keep the cache out of the repository.** Point the Zen cache at a per-user folder outside the repository and never commit `DerivedDataCache/`, `Saved/` or `Intermediate/`.
- **Upscale with TSR.** Use TSR at a 67 percent screen percentage as the starting point for 2560 by 1440, and raise it while the GPU p95 stays under budget.

## The project configuration

These blocks put the recommendations above into the project's config files.

`Config/DefaultEngine.ini`:

```ini
[/Script/Engine.RendererSettings]
r.RayTracing=True
r.SkinCache.CompileShaders=True
r.DynamicGlobalIlluminationMethod=1
r.ReflectionMethod=1
r.Lumen.HardwareRayTracing=True
r.Lumen.HardwareRayTracing.LightingMode=0
r.Shadow.Virtual.Enable=1
r.Nanite.ProjectEnabled=True
r.RayTracing.RayTracingProxies.ProjectEnabled=True
r.MegaLights.EnableForProject=True
r.AllowStaticLighting=False
r.Substrate=False
r.AntiAliasingMethod=4
r.DefaultFeature.AutoExposure=False

[/Script/MacTargetPlatform.MacTargetSettings]
-TargetedRHIs=SF_METAL_SM5
+TargetedRHIs=SF_METAL_SM6
bEnableRayTracing=True
RayTracingMode=Full

[ConsoleVariables]
WebControl.EnableServerOnStartup=1
r.Lumen.TranslucencyVolume.Enable=0

[HTTPServer.Listeners]
DefaultBindAddress=127.0.0.1
```

`r.Lumen.TranslucencyVolume.Enable=0` keeps Lumen's translucency volume out of the volumetric fog, which takes it as a two-band SH with no scale (`Engine/Shaders/Private/VolumetricFog.usf`, `LUMEN_GI`): two bands cannot hold the haze's forward phase function (Henyey-Greenstein, g 0.7), so with it on the haze throws the LED wall's light back at a camera that faces away from the wall as a flat veil (the Hall and Booth Views, measured by toggling it in a held capture). No lit translucent material of the stage needs it: the beams and lasers are unlit additive and the haze is a volume material.

The first band's x and y terms also come out with the wrong sign: the fog builds the phase function's zonal harmonic as `float4(1, CameraVector.y, CameraVector.z, CameraVector.x) * float4(1, g, g, g)`, while the volume stores its radiance with `SHBasisFunction` (`Engine/Shaders/Private/SHCommon.ush`), whose first band is `(-y, z, -x)`, so a camera that looks away from the wall gets about twice the isotropic scattering where the true phase function gives an eightieth of it. What is lost: the wall no longer lights the haze, so the soft forward glow round a wall seen through haze is gone.

The glow has a true route, built and measured, and declined: a rect light over each region of the screens that lights the fog alone, its colour the region's mean picture by a light function. At the wall's 600 nits it adds 3 to 10 nits over a view ray, which is a veil: the Hall and the Crane lose their black and the shafts their edge. An exposure per View (#2715) does not change that. At 33 s the mean of the picture rises from 28 to 77 of 255 in the Hall, 45 to 60 in the Booth, 33 to 81 from the Crane and 33 to 79 from the Floor, whose camera is exposed for the wall itself.

`Config/DefaultRemoteControl.ini`:

```ini
[/Script/RemoteControlCommon.RemoteControlSettings]
bAutoStartWebServer=True
bAutoStartWebSocketServer=True
RemoteControlHttpServerPort=30010
RemoteControlWebSocketServerPort=30020
RemoteControlWebsocketServerBindAddress=127.0.0.1
bAllowAnyRemoteFunctionCall=False
bAllowConsoleCommandRemoteExecution=False
bEnableRemotePythonExecution=False
+CustomAllowedRemoteFunctionCalls=(ClassPath="/Script/PerihelionStage.PerihelionStage",bAllowChildClasses=True)
```

The section name follows from `UCLASS(config = RemoteControl)` in the `RemoteControlCommon` module. Confirm it in a running editor by saving the settings once (see the open questions). The class path assumes a runtime module named `PerihelionStage` with a class `APerihelionStage`.

`<Project>.uproject` enables the plugins `RemoteControl` and `GeometryScripting`, if GeometryScript is used. `MetalLanguageVersion` stays at the base value of 7 (Metal 2.4) unless a screen shader needs Metal 3.0 features (`8`).

## Answers from the host

Measured on the M2 Max (24 GB GPU memory reported by Metal, macOS 15, Xcode 26.3) with Unreal Engine 5.9.0 (CL 61469031) in issue #2339, but for answer 15, read on macOS 27. A **(host)** mark above refers to these runs.

1. **SM6 and ray tracing are live.** Yes: a `-game` run logs `rhifeaturelevel="SM6"`, `shaderplatform="METAL_SM6"`, "Ray tracing is enabled." and "Ray tracing shaders are enabled.", and its GPU profile (`-csvGpuStats`) holds the passes `RayTracingScene`, `NaniteRayTracing`, `LumenScreenProbeGather`, `LumenReflections` and `MegaLights`. A `-nullrhi` run reports ray tracing disabled ("not supported by current RHI"), as expected. Nanite renders: `r.Nanite.Visualize Triangles` shows the clusters of the floor, the LED wall, the pillars, the speakers and the truss.
2. **Hit lighting works on Metal.** Yes: `r.Lumen.HardwareRayTracing.LightingMode 2` runs without a fallback or a shader error. On the stage map (4 spot lights) it costs 0.4 ms (19.9 against 19.5 ms GPU at 2560 by 1440, medians of quiet runs).
3. **MegaLights cost.** The probe hung 96, 192 and 384 spot lights (20,000 cd, 10° cones, all casting shadows, colours alternating) on four trusses over the stage, with exponential height fog and volumetric fog, at 2560 by 1440 in `-game` with TSR at 100 %. Medians of the GPU time and of the passes from `-csvGpuStats`; a run counts as quiet where its 95th percentile is within 10 % of its median:

   | Lighting                                                                                     | GPU ms                                                                                  | Largest passes (ms)                                                         |
   | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
   | (a) MegaLights, 384 lights, every one shadowed by ray tracing, volume path on                | 24.7 (the second half of the first run); 41–46 in the other runs, 95th percentile 61–66 | TSR 7.2, Lumen screen probes 5.3, MegaLights 4.5 (7.1–7.3 in the slow runs) |
   | (a) MegaLights, 96 or 192 lights                                                             | 38–46, never quiet                                                                      | MegaLights 5.8–5.9                                                          |
   | (b) MegaLights off, 384 lights lighting the fog, 16 shadowed                                 | 35.9                                                                                    | Lights 14.0, Lumen screen probes 5.3, volumetric fog 1.9                    |
   | Fallback: MegaLights off, 384 lights lighting the fog, only the 12 nearest the view shadowed | 35.5–36.1                                                                               | Lights 14.0, volumetric fog 1.9                                             |
   | MegaLights, 384 lights, only the 12 nearest the view shadowed                                | 21.3                                                                                    | TSR 7.1, Lumen screen probes 5.3, MegaLights 4.2                            |
   | (c) No lights: 384 additive cone meshes                                                      | 18.5–18.7                                                                               | TSR 7.3, Lumen screen probes 5.3                                            |
   | The stage map: 4 spot lights, MegaLights                                                     | 19.5–20.0                                                                               | TSR 7.1, Lumen screen probes 4.6, MegaLights 3.6–3.7                        |
   - MegaLights renders on Metal without a fallback and its frames are clean (no fireflies or blotches in the captures); its own pass costs about 4 ms whether 96 or 384 lights shine, while the deferred lights without it cost 14 ms for 384.
   - What is unstable is the frame time: with 96 to 384 shadowed lights, MegaLights runs have medians of 38 to 46 ms with a 95th percentile of 60 to 66 ms, and in the slow frames TSR, post-processing and Lumen's screen probes take up to twice their time, the MegaLights pass itself about 1.6 times. Runs with few shadowed lights (the stage map, 12 of 384) stay within 2 % of their median. Every pass of a run also slowed by up to two times in one sitting minutes apart (all variants alike), so compare variants within one sitting.
   - TSR at 67 % screen percentage was measured only in slow runs (48–55 ms), so the gain is unknown; TSR itself costs 7.1 ms at 2560 by 1440 output, which a lower input resolution does not shrink.
   - Lumen's surface-cache lighting (mode 0) stays the default; hit lighting (mode 2) is affordable on the stage map, but with 384 MegaLights its reflections pass took 6.6 ms in a slow run.

4. **The settings section name.** `[/Script/RemoteControlCommon.RemoteControlSettings]` in `DefaultRemoteControl.ini` is read: a function call on a light component is refused with HTTP 400 and the message names the allow-list `Custom Allowed Remote Function Calls` the file sets, while property reads and writes on any object pass (HTTP 200, also over the WebSocket server's `http` message).
5. **Remote Control in Shipping.** Open: no Shipping build was made.
6. **The command-line executable.** `UnrealEditor-Cmd` runs the Generator commandlet with `-AgentMode` and returns its exit code (1 when the Generator fails, 0 when it succeeds), writing the log as one JSON object per line on standard output. The Automation tests' exit code is not their verdict on the Mac (the run results above).
7. **Off-screen rendering.** Agent mode appends `-RenderOffScreen`, and a windowed `-game` run with it renders and captures normally on the Mac.
8. **Fallback cost of the truss.** Open: `stat RayTracing` was not read. The truss (2,400 cm, 12-sided chords) builds within the Generator's 33 s run.
9. **Heterogeneous volume cost.** Open.
10. **Mac profile overrides.** Open.
11. **Shader compile time.** The Generator's first run compiles 384 shader jobs in 33.5 s; the first `-game` capture after it finishes its compiles within its 45 s run, and later captures take about 30 s from start to exit. The Zen cache is 295 MB (the derived data cache above).
12. **What listens.** The editor listens on `127.0.0.1` 30010, 30020 and 8111, and a `-game` run on 30010 and 30020.
    - The MCP plugin starts its server in every run that is no commandlet where `bAutoStartServer` is on, the engine's base setting, on its default port `127.0.0.1:8000`; the project's `Config/DefaultEditorPerProjectUserSettings.ini` turns it off, and the editor's switches (`-ModelContextProtocolStartServer`, `-ModelContextProtocolPort=`) start it whatever the setting (`ModelContextProtocolSettings.cpp`).
    - Without `-notraceserver` the engine starts Insights' trace server on every interface (1981, 1989); without `[Zen.AutoLaunch] RemoteNetworkService=None` zenserver listens on every interface (8558).
    - The trace control port `*:1985` is compiled into the launcher build (`TRACE_PRIVATE_ALLOW_TCP_CONTROL`, `Runtime/TraceLog/Private/Trace/Control.cpp`) and cannot be closed by configuration; where another engine process holds 1985, it binds a port from 32768 up, also on every interface.
    - UnrealBuildTool's cache server listens on `0.0.0.0:1345` while a build runs.
13. **Canvas mips in the frame of the draw.** The moving heads' image atlas (an RGBA16f `UTextureRenderTarget2D`, 2048 texels square, `bAutoGenerateMips`, drawn by `K2_DrawMaterial` between `BeginDrawCanvasToRenderTarget` and `EndDrawCanvasToRenderTarget`, then `UpdateResourceImmediate(false)`) showed its gobos in the shafts and pools only where they read mip 0: every read of a higher mip was black in held `-game` captures, until the mips were built again from the rig's tick a frame after the draw, when the same captures showed the gobos (`gobo_floor_32.109375s.png` of #2317's optics branch). No spec reads a mip's texel: the tests run with `-nullrhi`, which renders nothing; `Perihelion.CanvasMips` holds the schedule.
14. **The parts' game-thread steps.** Each part's step of a frame is a timer of the CSV profile, `PerihelionParts/GameThread/<part>`, written by a `-game` run with `-csvGpuStats`. Four runs of Floor at 40 s, 20 s each at 1920 by 1080, alternated in one sitting (22 December 2026, #2422), the show playing and held (`-PerihelionPaused`); medians over the frames after the first 60, in milliseconds:

    | Run       | RigLights | Lasers | Effects | Air   | Game thread |
    | --------- | --------- | ------ | ------- | ----- | ----------- |
    | Playing 1 | 0.479     | 0.064  | 0.005   | 0.000 | 5.84        |
    | Held 1    | none      | none   | none    | none  | 1.06        |
    | Playing 2 | 0.447     | 0.060  | 0.004   | 0.000 | 4.55        |
    | Held 2    | none      | none   | none    | none  | 1.18        |
    - Held, no part's step runs at all: the stage hands its parts a frame only when the desk's revision has changed since the last (`APerihelionStage::ShowFrame`), so a held moment writes nothing.
    - Playing, the rig's lights take about half a millisecond, a tenth of the game thread's time over a held frame; nearly every head changes every frame while the show plays (chases on the dimmers, moving looks, the pools' reach).

15. **The stage on macOS 27** (27.3.1, Xcode 27.3, Metal toolchain 32023.928.1, the same engine build; 29 December 2026, #3448). The built stage at 1920 by 1080 with the confetti off, in milliseconds:

    | Run                                                                                         | GPU, median   | macOS 15                                                                                      |
    | ------------------------------------------------------------------------------------------- | ------------- | --------------------------------------------------------------------------------------------- |
    | Floor, held at 2.8 s, 302 frames (95th percentile 67.2)                                     | 65.4          | not read                                                                                      |
    | Floor, playing from 31.5 s, the stage as it is named twice in one run of 7 rounds           | 85.7 and 85.0 | 84.0 ([ADR 0042](../adr/0042-the-screens-are-drawn-into-one-atlas-at-a-texel-to-two-leds.md)) |
    | Crane, playing from 31.5 s, the rounds before each switch to the variant without MegaLights | 79.7          | 80.4 (ADR 0042)                                                                               |
    - SM6, ray tracing and its shaders are on, as in answer 1, and the profile holds time for Nanite, Lumen's screen probes, MegaLights and the ray-traced scene. `GPU/TemporalSuperResolution` and `GPU/LumenReflections` read 0 in every frame, which is no proof that they do not run (#3040).
    - The rounds of the playing run lie between 66.9 and 98.4 ms, since each plays other seconds of the show, so 1 ms between the systems is no difference.
    - The lights end where they should: `compare:reaches` compared 1,465,696 rays, of which 40 graze an edge and none is apart.
    - **MegaLights holds as the choice.** From the Crane, with `r.MegaLights.Allowed=0` in turns of 2.5 s with the stage as it is, the GPU takes 207 ms at the median against 79.7: virtual shadow maps for the heads 97 ms, the volumetric fog 51, the translucent lighting 30, the lights 16, where MegaLights itself takes 3.4. Single frames took up to 1.5 s, and the rounds right after the variant were still slower (109 ms), so only the rounds before it count for the stage as it is. The other Views were not tried without it.
    - Unreal 5.9 has no variable `r.MegaLights`: a bench at the Floor that set it to 0 changed nothing. `r.MegaLights.Allowed` is the switch (`MegaLights.cpp:37`).
    - No run hung, and the GPU came back to rest within 10 s of each. Four runs do not show that the hang of #2831 is gone.
