# Realistic people: the crowd and the performer

Where realistic people can come from in Unreal 5.9 on the owner's M2 Max, for the MetaHumans that are to replace the people built in code (#2837). Read on 2026-12-20 from the engine's source (paths relative to `UE_5.9/Engine/`) and Epic's pages; nothing was run. **(search snippet)** marks a page that could not be opened. The terms are in [metahuman-terms.md](metahuman-terms.md), what a lens sees of a person in [real-people-close-up.md](real-people-close-up.md).

## The route

No engine system makes a realistic person from code alone, and the launcher build ships none: its human meshes are the mannequins and the MetaHuman templates, and nothing in it dances or cheers.

- **MetaHuman characters**, made by script through the Creator's C++ API and played as instanced skinned meshes on the GPU, with full MetaHuman actors for the few people within a couple of metres of a lens and for the performer. It is the only route whose faces hold at 1 m, and the one Epic built for crowds.
- **Scanned, rigged people** on the same runtime: clothing and hair read better at 10 to 60 m, faces are static, and the number of distinct people is the number bought. No vendor's licence was read.
- **MetaHumans baked to vertex animation** on Nanite static meshes (the AnimToTexture plugin, experimental; [City Sample](https://dev.epicgames.com/documentation/unreal-engine/city-sample-project-unreal-engine-demonstration)'s far crowd): cheaper by perhaps 1 to 3 ms, and gives up blends between clips, layered arm raises and phones on a hand's bone.

## What the engine ships

| Plugin (`Plugins/MetaHuman/`)            | Status in its `.uplugin`      | What it is                                                           |
| ---------------------------------------- | ----------------------------- | -------------------------------------------------------------------- |
| MetaHumanCharacter ("MetaHuman Creator") | Beta                          | Character asset, editor subsystem, build pipelines                   |
| MetaHumanSDK                             | neither beta nor experimental | Cloud service requests, DNA import                                   |
| MetaHumanCrowd                           | Experimental                  | Crowd collection pipeline; its own runtime is Mass, experimental too |

- **The Creator is scriptable** through `UMetaHumanCharacterEditorSubsystem`, from C++ or Python (`MetaHumanCharacter/Content/Python/examples/`; the auto-rig needs `blocking = True` in a batch).
- **Building needs the cloud.** `CanBuildMetaHuman` refuses a character that is not rigged or lacks the high-resolution texture sources (`MetaHumanCharacterEditorSubsystem.cpp:2419-2446`). Both are requests to Epic's services under an Epic account, whose login persists (`MetaHumanCloudAuthentication.cpp:323`).
- **What is cached.** Texture results go into the derived data cache, keyed by the request. The auto-rig is asked of the service again on every run, since `MetaHuman.Cloud.Autorig.UseDdc` is false by default (`MetaHumanARServiceRequest.cpp:37-41`).
- **Core Data is an extra download** (Epic Games Launcher, the engine's Options): presets, grooms, wardrobe and the texture model, under `/MetaHumanCharacter/Optional/`. On 24 December 2026 the folder held a partial download only, every file ending in `.egl-part`.
- **On the Mac** "Conform from Identity" is disabled **(search snippet,** [5.7 notes](https://dev.epicgames.com/documentation/metahuman/metahuman-5-7-release-notes)**)** and markerless body capture is "Windows only" ([5.9 notes](https://dev.epicgames.com/documentation/metahuman/metahuman-5-9-release-notes-in-unreal-engine)).
- **A crowd's grooms become cards** and its instances run no animation correctives ([MetaHuman crowds](https://dev.epicgames.com/documentation/metahuman/metahuman-crowds-in-unreal-engine)). Strands exist on `METAL_SM6` only.

## What a crowd of them costs

- **Animation is evaluated per track, not per instance** (`UAnimSequenceTransformProviderData`): a few dozen tracks on the GPU serve everyone, and in `Manual` mode a track takes its position from the show clock.
- **Rays see the bind pose.** An instanced skinned mesh stands in the ray tracing scene as one static bind-pose geometry (`NaniteResources.cpp:2908-2996`): a raised arm casts no ray-traced shadow. Virtual shadow maps and traces on screen see the drawn pose. A skeletal mesh actor has the right pose and pays for its own rebuild each frame.
- **Numbers.** No source gives a frame cost for a crowd of MetaHumans on Apple silicon. Estimates: 3 to 8 ms of GPU for the instanced crowd, 1 to 4 ms for the actors near a lens and the performer. A forum benchmark of 300 MetaHumans saw the CPU rise, and Epic answers that "Animated maps are a known issue for performance" ([thread](https://forums.unrealengine.com/t/metahuman-5-8-released/2729288)).

## Motion

- **Fab packs** of motion capture, retargeted by `RTG_MH_IKRig` through `IKRetargetBatchOperation`. Listings seen, not read **(search snippets)**: [a stadium crowd pack](https://forums.unrealengine.com/t/nilan-stadium-crowd-mocap-pack-30-loopable-animations-standing-seated/2716066), [a stadium pack](https://www.fab.com/listings/94817284-0413-4be5-b444-4b176e5d434c), [a music performance pack for MetaHumans](https://www.fab.com/listings/d1f44d50-1257-4795-9700-c509cfcd5f5b). Prices, skeletons and licences are the owner's to check; no documented way to download a listing by script was found.
- **Kimodo**, NVIDIA's text to motion (`Plugins/Experimental/Animation/Kimodo`, code under Apache-2.0, models under the NVIDIA Open Model License), needs CUDA. On the CPU its text encoder wants 32 GB, so it does not fit this Mac; a Windows machine could author clips once.

## What ADR 0034 leaves open

Everything under `Content/` is a build product of the Generator, and an asset from outside needs a decision of its own. People need three inputs C++ cannot make: Core Data, the cloud's results and motion capture. The proposal: the inputs lie in a git-ignored folder the owner fills, a committed manifest names each with its listing, licence, version and SHA-256, and the Generator's first step fails naming what is missing. Git LFS stays rejected, and may be unlawful in a public repository.

## Open questions only the engine can answer

1. Can the Generator drive the Creator headlessly (create, rig and texture blocking, build), and does a second run with the network off give the same assets?
2. What does Core Data contain once installed: outfits, grooms, presets, animations?
3. What does bind-pose ray tracing show in Front row and In crowd with the arms up, against virtual shadow maps?
4. How many full actors can each close View afford, and do strands beat cards at 1 m?
5. The performer: a strand groom and Control Rig IK on Metal, its cost, and whether the hands hold the decks through a cheer.
