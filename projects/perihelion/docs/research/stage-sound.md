# The stage's sound: what Unreal Engine 5.9 does for it on the Mac

How a sound the Generator computes, and one the Launcher makes, are heard in the Hall together with the light. For the issue #3076, which [decision 27 of the design sheet](../design-sheet.md#4-decisions) builds on.

Read and measured on 28 December 2026. Sources are the engine's own, under `/Users/Shared/Epic Games/UE_5.9/Engine/Source/Runtime` (`<R>` below). **Measured** is what ran here, on samples that a device without hardware rendered under `-nullrhi`. **Read** is what the source says and nothing here has run. The author of this note cannot hear: every claim about the sound comes from numbers.

## The answers in short

- **A sound asset can save alike twice**, once two of its identifiers are fixed. Generated sounds are assets, and nothing has to be built as the game starts.
- **A WAV fetched into memory plays without an asset**, through the same source as a generated sound.
- **The moment a sound stands at can be read** to within a block of the device, 21 ms on the Mac, and between blocks by the engine's interpolated clock. The engine leaves out how long the output itself takes; the stage asks the Mac.
- **The engine's audio runs whole without a loudspeaker or a graphics card**, so level, timing, clicks and silence are checked on samples.
- **The engine mutes an app that is not in front.** One setting ends that.

## A sound that saves alike twice

- `USoundWave` draws two identifiers at random as it is written: `CompressedDataGuid`, in `InvalidateCompressedData`, and that of the bulk data that holds the samples. The Generator sets the first from the package's path and a hash of the samples, and the second as it does for its other bulk data (`GeneratorContext.cpp`). **Measured:** two runs write the same bytes, and other samples give another identifier.
- The compressed form has to change with the samples, since the engine's cache of derived data is keyed by that identifier; a fixed one would play an old sound.
- **PCM, whole in memory** (`ESoundAssetCompressionType::PCM`, `ESoundWaveLoadingBehavior::ForceInline`). The engine's own choice, Bink Audio, loses a little and is streamed; a short sound that has to start on its sample gains nothing by either.
- Its samples are read once, into memory, where the Opening's cues are built, through `FSoundWaveProxyPlayer` (`SoundClips::Of`).
  - **The engine marks that class as internal** (`UE_INTERNAL`, `<R>/Engine/Classes/Sound/SoundWaveProxyPlayer.h`): it may change or go in any release, and on the Mac the mark is a deprecation, so the compiler and the lint both report its use.
  - **It is still the one to use.** The reader before it, `FSoundWaveProxyReader`, is deprecated since 5.8 with the words "Use FSoundWaveProxyPlayer instead." (`SoundWaveProxyReader.h`), and the engine has no third reader of a sound asset's samples outside a playing source: the engine's own word for what replaces the public class is the internal one.
  - **So the stage uses it at one place and silences the report there**, with the reason beside it. The next engine version is the moment to read both headers again: where the mark is gone, so is the silencing, and where the class is, `SoundClips::Of` is the one function to write anew, which the Spec SoundClip holds to the samples the Generator wrote.

## One source, not one sound for each cue

The engine starts a sound at the next update of the audio thread and mixes it from the next block on, so sounds started one by one land up to a frame and a block late, each by its own amount. A single procedural source (`USynthComponent` with an `ISoundGenerator`) renders the cues itself, each on its own sample.

- **Rendered as it is mixed.** A generator is asked for `GetDesiredNumSamplesToRenderPerCallback()` samples at a time; at one block of the device, the block it renders starts where `FAudioDevice::GetAudioClock()` stands. **Measured:** a cue 250 ms into a run is heard at the moment the source gives for it to within a millisecond, and a run starts within two blocks of being asked for.
- **It never stops.** A stopped source would take the start again, and its reverberation's tail with it.

## What the clock leaves out

- `GetAudioClock()` is the end of the last rendered block and moves in steps of one; `GetInterpolatedAudioClock()` adds the real time since.
- A rendered block waits behind the ones before it. On the Mac the engine uses 1,024 frames and two buffers, whatever the settings say (`<R>/Apple/AudioMixerCoreAudio`): with the one being rendered, 64 ms at 48 kHz.
- Then comes the output's own time, which the engine never asks for. CoreAudio gives it as the device's latency, its safety offset and its stream's latency; Bluetooth headphones report the most. The stage takes the three together and at most .4 s. **Measured:** the display this Mac plays through, over DisplayPort, reports 0 for all three, so what it adds is not known.
- **Not measured:** the time a finished picture takes to the screen, some frames, which makes the light later than the clock says. It takes a run that draws, and a microphone and a light sensor to be sure.

## What the hall adds

- **Attenuation** has a model for real rooms (`NaturalSound`) whose falloff can hold its last level (`ENaturalSoundFalloffMode::Hold`). **Measured** with a noise from the PA: −16.6 dB at z 12 m, −17.6 at the Floor View and −20.4 at the far end.
- **Stereo is spread around the line from the listener to the sound.** From the floor the left channel is at the left, and for who turns his back to the PA it is at his right, as it should be. From **behind** the PA, as at the Booth and Hall Views, it is mirrored: left stays at the left of who looks at the PA. The heart and the voice have one channel, so nothing is heard of it; a stereo bed would be mirrored there.
- **The hall is the engine's own reverberation**, a plate (`FPlateReverbFast`), activated by name on the device, and a source sends it a fixed share.
- **Its decay is not the number it is given.** **Measured** on the tail of a noise, from .25 to 2.65 s after its end:

  | Decay time given | Falls by 60 dB in |
  | ---------------- | ----------------- |
  | 1.0 s            | 3.4 s             |
  | 1.5 s            | 3.5 s             |
  | 2.2 s            | 3.8 s             |
  | 3.5 s            | 4.3 s             |

  So the design sheet holds what is heard, and the component what the engine is told.

- **A new device loses the first reverberation it is given**: the engine sets up the submix with its defaults as it renders the first block, over what it was told before. The game's device has run since the start of the program; a check renders one block first.

## Behind the Launcher

`FApp::GetUnfocusedVolumeMultiplier()` is 0 by default, and the reverberation's submix is muted with it. `[Audio] UnfocusedVolumeMultiplier=1.0` in `DefaultEngine.ini` keeps both. A device without hardware ignores the app's volume, so what was checked is the setting; hearing the stage behind the Launcher takes a run that draws.

## Checking sound without hearing it

`NonRealtimeAudioRenderer` renders on request, into memory, as fast as the processor can, with the whole mixer: attenuation, panning, reverberation and the limits of the output. `Private/Tests/RenderedSound.h` holds a world with such a device of 256 frames a block, plays the picture's frames and the sound's blocks side by side, and keeps every sample of the main submix.

- The device has to be asked for with its world (`FAudioDeviceParams::AssociatedWorld`); the engine refuses another's.
- The audio thread is suspended while the device lives (`FAudioThreadSuspendContext`), so its commands run at once and two runs give the same samples.
- The main submix records between a start and a stop; the harness records each block by itself and checks that it got the whole of it.

## A sound over HTTP

- The engine's client follows a redirection by itself and cannot be told not to, so the address that answered is compared with the one that was asked.
- `LexTryParseString` reads the number at the start of a text and passes over the rest: "49152@example.com" is 49152 to it. The port is taken only where every character is a digit.
- The Launcher's voice arrives with 24,000 frames a second and one channel. The engine's resampler brings it to the device's rate once, as a run is asked for. **Measured:** its length and its level stay the same.
