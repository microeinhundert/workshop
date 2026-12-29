# The stage on an Apple Vision Pro

Whether the stage can run on an Apple Vision Pro with an M5, later (#2663): the headset downloads the audio and a cue list and plays both in sync. Read from the 5.9 source and Apple's pages in December 2026; nothing ran on a headset. **[estimate]** marks arithmetic.

## The answer in short

- **The engine's visionOS target cannot run this stage's renderer.** Unreal 5.9 builds visionOS without hardware ray tracing (`MetalShaderConverter.build.cs:117`), whatever the M5 can do, so Lumen on hardware ray tracing and MegaLights do not exist there. Its default renderer is the mobile one; the desktop renderer (SM6 by `bSupportsMetalMobileSM6`, Nanite, software Lumen) is in the code but untried in a headset. Foveation is switched off in the engine's code (`SwiftMain.swift:126`), instanced stereo is forced off, so each eye is drawn as its own view.
- **The frame time is out of reach by more than an order of magnitude** (below). The shafts' per-pixel march is the largest single cost; the crowd is about 6 % of it.
- **A Mac rendering for the headset exists at Apple, not in Unreal.** macOS 26 lets a Mac app render an immersive space for a Vision Pro ([`RemoteImmersiveSpace`](https://developer.apple.com/documentation/swiftui/remoteimmersivespace)); Unreal 5.9 has no code for it, and the Mac would still have to draw the headset's pixels at 90 frames a second.
- **A native run is a second, mobile-class look of the stage**, not a lighter version of this one: classic lights at a far smaller count, a far cheaper form of the shafts, half the resolution, and a lighter crowd (the owner's choice: lighter, not gone; #2671).

## The frame time

- **The headset.** 23 million pixels in all, refresh rates of 90 to 120 Hz, a 10-core M5 GPU, 16 GB, 153 GB/s ([specs](https://www.apple.com/apple-vision-pro/specs/)); Apple asks fully immersive Metal content for [up to 90 frames a second](https://developer.apple.com/documentation/compositorservices/drawing-fully-immersive-content-using-metal), so 11.1 ms.
- **The GPUs, by Apple's "up to" claims** ([M5](https://www.apple.com/newsroom/2025/10/apple-unleashes-m5-the-next-big-leap-in-ai-performance-for-apple-silicon/), [M1 Max](https://www.apple.com/newsroom/2021/10/introducing-m1-pro-and-m1-max-the-most-powerful-chips-apple-has-ever-built/), [M2 Max](https://www.apple.com/newsroom/2023/01/apple-unveils-m2-pro-and-m2-max-next-generation-chips-for-next-level-workflows/)): the M5 has about 0.61 of the owner's 30-core M2 Max **[estimate]**.
- **The stage's frame on the M2 Max**: the Floor at 1920 × 1080, held at 45 s, `unreal:bench` on 23 December 2026, 53.3 ms of GPU with the crowd and 46.7 without:

  | Kind                          | Passes                                                                        | ms   | Share |
  | ----------------------------- | ----------------------------------------------------------------------------- | ---- | ----- |
  | A. Traces rays                | Lumen's screen probe gather, scene lighting and reflections, MegaLights       | 19.3 | 36 %  |
  | B. Rasterised, fragment-bound | the shafts, lasers and jets, the base pass                                    | 15.3 | 29 %  |
  | C. Over the pixels            | depth of field, Nanite's base pass, volumetric fog, lighting, post-processing | 11.2 | 21 %  |
  | D. Geometry-bound             | Nanite's visibility buffer (5.2 of its 6.7 ms the crowd)                      | 6.7  | 13 %  |

- **On the headset [estimate]**: A, B and C follow the pixels (11.1 times as many ÷ 0.61, so × 18.2), D is drawn once an eye (× 3.3). Without A nothing takes its place.

  | Case                                     | Headset frame | Times the budget |
  | ---------------------------------------- | ------------- | ---------------- |
  | The frame as it is                       | about 855 ms  | about 77         |
  | What 5.9 on visionOS can draw, without A | about 505 ms  | about 45         |
  | The same, foveation halving B and C      | about 265 ms  | about 24         |
  | The same, at a screen percentage of 50   | about 82 ms   | about 7          |

- **A Mac that renders for the headset [estimate]**: the owner's M2 Max would be about 47 times over the budget, 34 with foveation. It needs a far larger GPU with ray tracing hardware (an M3 or later Max or Ultra), a lighter frame, and a source build with code for `RemoteImmersiveSpace`.
- NVIDIA's CloudXR and ALVR stream to the headset from a PC with an NVIDIA GPU, which the project's renderer (Metal on the Mac) does not cover.

## Talking to it, sound and storage

- **Remote Control's servers do not build for visionOS** (`RemoteControl.uplugin:41-48`), nor does the engine's WebSocket client (`WebSockets.Build.cs:8-19`). The HTTP client does (`AppleHttp.cpp`), so the stage on a headset connects **out** over HTTP: a request for commands held open until one comes, and one with its state when it changes.
- **Local network privacy** asks once for an outgoing connection; the app states its reason in `NSLocalNetworkUsageDescription` and its Bonjour types in `NSBonjourServices` ([TN3179](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy)). Developers report that the immersive space ends when the app goes to the background ([thread 746996](https://developer.apple.com/forums/thread/746996)).
- **Sound.** The audio mixer runs there and has a clock (`FMixerDevice::GetAudioTime`). No media player does (`AvfMedia.uplugin:20-23`, `ElectraPlayer.uplugin:31-34`), so a downloaded WAV is read with `FWaveModInfo` and queued into a `USoundWaveProcedural`.
- **Storage.** `Library/Caches` is the place for tracks the system may clear.

## What an experiment must answer

**First, a native visionOS build of a slice of the stage** (the rig with its shafts in the haze and a lighter crowd; no Lumen, no MegaLights), which decides whether a native look reaches 90 frames a second at all. It needs the headset, an Apple developer account that can sign for it, and about four days.

- Does the SM6 desktop renderer run in the immersive space, what per-eye size does the engine log (`OXRVisionOSInstance.cpp:108-117`), and what does the slice cost?
- Does the outgoing HTTP work, and what happens to a held request when the app leaves the front or the headset is taken off?
- Does a click track played through `USoundWaveProcedural` land on the stage's flash?

**If it says no:** a minimal `RemoteImmersiveSpace` app on the Mac (drawable size, frame pacing, latency), and the bench above on an M3 or later Mac, whose share of A tells the real speed-up of ray tracing hardware.

**Not found:** the per-eye drawable size, whether the foveation map follows the eyes, the latency and resolution of `RemoteImmersiveSpace`, how the instanced crowd, hair cards and subsurface skin render on visionOS, and any primary source that compares the M5's GPU with the M2 Max's.
