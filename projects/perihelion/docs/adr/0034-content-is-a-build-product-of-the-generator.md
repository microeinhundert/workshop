# Content is a build product of the Generator

- Status: accepted
- Date: 2026-12-20
- Issue: #2341 (spec #2317)

## Context

An Unreal project keeps its meshes, materials and maps as binary `.uasset` and `.umap` files under `Content/`, edited in the editor. They cannot be reviewed in a diff, merged or formatted, and they need Git LFS. The stage is a design in numbers: every truss, fixture and panel has a position and a size on the design sheet, so code can build it whole.

## Decision

Nothing under `Content/` is committed. The editor module's commandlet, the Generator (`PerihelionGenerate`), builds every mesh, material and map from C++ and saves them, and `npm run unreal:generate` runs it headless. `Content/`, `Binaries/`, `Intermediate/`, `Saved/`, `DerivedDataCache/` and the generated Xcode projects are git-ignored, and the repository uses no Git LFS. Binary assets are never edited by hand: a change to the stage is a change to the C++ that builds it.

## Considered options

- **Committed assets in Git LFS.** Rejected: review would see only that a binary changed, two branches could not merge a map, and the design's numbers would live in an editor's property panels.
- **The editor's Python, run by the commandlet.** Rejected: the stage's types (the Rig, its Fixtures) belong in C++, where the runtime and the Remote Control API read them; a second language would describe them twice.
- **A runtime that builds the stage in `BeginPlay`.** Rejected for meshes and materials: Nanite meshes are built and saved by the editor, and the game would rebuild them on every start.

## Consequences

- A fresh checkout needs `npm run unreal:build` and then `npm run unreal:generate` before the editor or the game shows the stage.
- The Generator must be reproducible: the same source saves the same assets, so a regenerated `Content/` is never a change to review.
  - Every identifier the Generator can set is derived from the asset's name, so materials, material instances and the parameter collection are byte-identical between runs.
  - Two values are the engine's and differ on every run: a mesh's bulk data id, which the editor draws at random on the first save (`FEditorBulkData::BulkDataId`, private, with no setter), and the map's `DateModified` registry tag, which is the time of the save. A mesh or map file therefore changes its hash without changing its content, and comparing two runs means comparing what the assets hold (triangles, sections, bounds, actors), as the specs do.
- An asset from outside (a texture, a sound) needs its own decision: it is the exception this ADR leaves open.
