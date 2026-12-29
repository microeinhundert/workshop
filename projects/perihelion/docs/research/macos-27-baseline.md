# Perihelion on the owner's Mac on macOS 27

Read on 2026-12-29 for issue #3438, after the owner's Mac moved from macOS 15.7.2 to macOS 27.3.1 (26C91): Perihelion's claims that rest on a reading of that Mac, read again where a run that draws nothing could. The system's state at the time, the states of a row and the claims outside the projects are in the repository's [`docs/research/macos-27-baseline.md`](../../../../docs/research/macos-27-baseline.md).

The engine is the build the records name, Unreal Engine 5.9.0 (CL 61469031) at `/Users/Shared/Epic Games/UE_5.9`; Xcode is 27.3 (27C47) with the Metal toolchain `metalfe-32023.928.1`, the visionOS 27.3 SDK and no simulator runtime.

## The story pictures (#3423)

| Claim                                                                                                   | Where                                                                 | Then                              | Now                                                                                                                                                                                                                                      | State                |
| ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| The Launcher's 71 story pictures match, pixel for pixel (`threshold: 0`, `includeAA: true`), on the Mac | `apps/launcher/tests/pictures/`, the shared Storybook's test settings | drawn on the Mac before the reset | 70 of 71 failed, by 94 to 6869 pixels each; every difference lay on the edges of letters (looked at for the button, the window frame, the playing Stage and the Launcher moving while a Stage arrives). The one that matched has no text | **Changed**: redrawn |

- **Why they differ** (inferred): the same Playwright 1.66.1 drew them with the same Chromium build (`chromium_headless_shell-1260`), and the differences lie on the edges of glyphs alone, so macOS 27 draws text otherwise. `AppleFontSmoothing` is unset, as it is by default, so no setting of this Mac explains it, and none was found to set.
- **What was done**: `vp test --run --project stories --update` in `apps/launcher` after looking at the differences, then two runs without it: 400 of 400 passed at load 9.8 (57.5 s) and at 9.5 (61.3 s).

## The Launcher

| Claim                                                                                | Where                                                              | Now                                                                                                                                                                                      | State    |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| The Launcher's suites, Electron's included, pass on the Mac within their time limits | `apps/launcher`                                                    | `npx install-electron` first (the reset had removed Electron's program, so the root check skipped those cases), then `npm run test -- --run`: 1070 of 1070 in 125 files, 92 s at load 20 | Verified |
| The self-update's readings of macOS                                                  | `docs/research/launcher-self-update.md`, `apps/launcher/README.md` | pending                                                                                                                                                                                  | pending  |

## The engine, without the GPU

The runs that draw nothing: `unreal:build`, `unreal:generate`, `unreal:global-shaders`, `unreal:test` and `unreal:lint`.

| Claim   | Where | Then | Now | State |
| ------- | ----- | ---- | --- | ----- |
| pending |       |      |     |       |

pending-gpu

## Other claims

| Claim                                                                                   | Where                                          | Now                                                                                                                                                            | State                                                                                      |
| --------------------------------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| "Xcode 15.2 to 27.9 (26.3 is what the host runs)"                                       | `apps/stage/README.md`                         | the host runs 27.3 (27C47), inside the engine's range                                                                                                          | **Changed**: corrected                                                                     |
| The engine's Python and `/usr/bin/python3` have no numpy                                | `docs/agents/captures.md`                      | `/usr/bin/python3` 3.9.6: `import numpy` fails with `ModuleNotFoundError`                                                                                      | Verified (the system's Python)                                                             |
| The Metal toolchain is downloaded once (`xcodebuild -downloadComponent metalToolchain`) | `docs/agents/gates.md`, `apps/stage/README.md` | `xcrun metal --version`: 32023.928.1, mounted as `MetalToolchainCryptex`                                                                                       | Verified                                                                                   |
| The host runs macOS 15.7.2, and the remote path to a Vision Pro needs macOS 26          | `docs/research/stage-on-vision-pro.md`         | the host runs 27.3.1, and Xcode 27.3 has the visionOS 27.3 SDK (`xcodebuild -showsdks`), without a simulator runtime (`xcrun simctl list runtimes` lists none) | **Changed**: the note is dated and keeps its words; a line beside them says what holds now |
| The host targeted is an M2 Max with 32 GB on macOS 15.7.2                               | `docs/research/unreal-5.9-on-apple-silicon.md` | the same machine on macOS 27.3.1                                                                                                                               | Changed: noted beside the record                                                           |
