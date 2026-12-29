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
- Its samples are read once, into memory, where the Opening's cues are built, through the engine's decoders (`SoundClips::Of`).
  - **The public way is `ICompressedAudioInfo`.** `IAudioInfoFactoryRegistry::Get().Create` gives the decoder of a sound's format, `StreamCompressedInfo` or `ReadCompressedInfo` its channels, rate and length, and `StreamCompressedData` or `ReadCompressedData` its samples as 16-bit numbers (`<R>/Engine/Public/AudioDecompress.h`). None of it is marked internal, experimental or deprecated, and it is what the engine's own readers call underneath.
  - **Not `FSoundWaveProxyPlayer`, and not `FSoundWaveProxyReader`.** The first is marked internal (`UE_INTERNAL`, `<R>/Engine/Classes/Sound/SoundWaveProxyPlayer.h`), which on the Mac is a deprecation that the compiler and the lint both report; the second is deprecated since 5.8 in favour of the first. The stage used the first with the report silenced, and no longer does.
  - **One header comes from the engine's tools.** What a decoder tells is an `FSoundQualityInfo`, declared in `Developer/TargetPlatform/Public/Interfaces/IAudioFormat.h`. The engine's runtime includes that header too (`Engine.Build.cs`, `AudioMixer.Build.cs`), so the stage's module takes its include path, and links nothing of the module.
  - **A short decode is an error.** The bytes that come are held against the frames the asset names (`FSoundWaveData::GetNumFrames`) and against the length the decoder tells. **Measured:** an asset written with 24,000 frames that says it holds 48,000 is refused, and one that says what it holds gives every sample back to within a 16-bit step.

## One source, not one sound for each cue

The engine starts a sound at the next update of the audio thread and mixes it from the next block on, so sounds started one by one land up to a frame and a block late, each by its own amount. A single procedural source (`USynthComponent` with an `ISoundGenerator`) renders the cues itself, each on its own sample.

- **Rendered as it is mixed.** A generator is asked for `GetDesiredNumSamplesToRenderPerCallback()` samples at a time; at one block of the device, the block it renders starts where `FAudioDevice::GetAudioClock()` stands. **Measured:** a cue 250 ms into a run is heard at the moment the source gives for it to within a millisecond, and a run starts within two blocks of being asked for.
- **It never stops.** A stopped source would take the start again, and its reverberation's tail with it.
- **Nothing is taken or given back as it renders.** The generator is called on the thread that renders the sound, which must not wait for the memory allocator. **Read:**
  - `TQueue` takes a node for every item and gives one back as an item is taken, so orders do not go through one. The latest order lies in a `TTripleBuffer`, as the readings do the other way; an order that is overtaken before a block begins was never due.
  - A run's cues are a sheet that is made once on the game thread and shared. The rendering thread lets its hold on a sheet go before it takes the next order, while the buffer it read the sheet from still holds it, so the last hold is always the game thread's.
  - The fade of a run that ends is written into a buffer the timeline has from the start.
  - No Spec can see an allocation; `Perihelion.SoundTimeline` holds that a stopped timeline has let its sheet go, and the rest is held by reading.

## What the clock leaves out

- `GetAudioClock()` is the end of the last rendered block and moves in steps of one; `GetInterpolatedAudioClock()` adds the real time since.
- A rendered block waits behind the ones before it. On the Mac the engine uses 1,024 frames and two buffers, whatever the settings say (`<R>/Apple/AudioMixerCoreAudio`): with the one being rendered, 64 ms at 48 kHz.
- Then comes the output's own time, which the engine never asks for. CoreAudio gives it as the device's latency, its safety offset and its stream's latency; Bluetooth headphones report the most. The stage takes the three together and at most .4 s. **Measured:** the display this Mac plays through, over DisplayPort, reports 0 for all three, so what it adds is not known.
- **Asked once, as a run starts, of the system's default output.** Accepted, with what it leaves open:
  - An output that changes while a run plays, as headphones that connect do, keeps the latency of the one before until the next run starts: a hold and a resume, a skip or a jump. The light is then off by the difference of the two. **Read:** the engine plays through the system's default output unit (`kAudioUnitSubType_DefaultOutput`, `<R>/Apple/AudioMixerCoreAudio/Private/AudioMixerPlatformCoreAudio.cpp`), which goes with the default as it changes, so the sound itself moves to the new output at once.
  - The engine's output and the one that is asked are the same for that reason: on the Mac the engine takes no other than the default. An engine that is told an output of its own, as on other systems, would be asked for the wrong one's latency.
  - The question is five calls to Core Audio on the game thread, each of which waits for the audio server: the default output, its rate, its streams, its latency and safety offset, and its stream's latency. They are made as a run starts, when the light waits for the sound anyway, and not in a frame of a run. **Not measured:** how long they take.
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

## A sound that comes while a run plays

- **A run goes on under a cue that is laid over it.** The order to the rendering thread carries the run's own number and a sheet made of the one it plays (`FSoundCueSheet::With`): what both hold is the same clip, so the thread goes on at the frame it stood at, without the fade a new run starts with. **Measured:** what is heard until the new cue starts is sample for sample what plays without it, and the cue starts within two blocks of its moment.
- **The rendering thread is ahead of what it last said.** A cue is laid over only where it starts a quarter of a second or more after the moment the thread last reported (`UPerihelionHallSoundComponent::Reachable`); a closer one would start cut. The quarter is a margin against the blocks rendered since, of up to 1,024 frames each, and is not measured on a loudspeaker. A run that was asked for and has reported nothing yet gets the same quarter from its start: the thread may have taken the order and rendered its first blocks before the game thread sees it say so.
- **A cue that is laid over has the device's rate already.** The best resampler brings a welcome of 5.25 s from the Launcher's 24,000 frames a second to 48,000 in 97 ms, **measured** by `Perihelion.OpeningVoice` on the M-series Mac this is built on, with other checks running beside it. That is six frames of the picture at 60 a second, so it is done by a task as the part's fetch ends (`FOpeningVoice::Take`), and a part counts as there only once the task has ended: the quarter of a second is counted from a sound that is ready to be played. `LayOver` takes no cue of another rate, so nothing is converted on the game thread while a run plays. The task holds the clip and the place its result goes and nothing else, so it outlives a Show that is dropped and a world that ends without harm, and what it made is thrown away with it.
- **A device keeps its rate for as long as it lives.** **Read** in 5.9: `FAudioDevice::Init` sets `SampleRate` once from the platform's settings (`<R>/Engine/Private/AudioDevice.cpp:520`) and nothing sets it again. On the Mac the platform reads the rate of the default output as it starts (`FMixerPlatformCoreAudio::InitializeHardware`, `<R>/Apple/AudioMixerCoreAudio/Private/AudioMixerPlatformCoreAudio.cpp:64-98`), and moving a stream to another output is not written: `MoveAudioStreamToNewAudioDevice` returns false under a `TODO` (`:333-337`). So another loudspeaker with another rate does not change the rate the stage renders at, the sheet of what is laid out is made once, and a part that was made ready for the rate is never left over for another. `FOpeningVoice::Due` still refuses a clip of another rate, which costs a comparison. **Not measured:** what is heard when the output is changed while a Show plays.
- **A check hears a voice as a difference.** `Perihelion.OpeningVoice` renders the same show with an announcement and without one; the device gives the same samples for the same show, so what differs is the voice alone, with the hall's answer. **Measured:** a stand-in greeting starts with the light at beat 28 within a frame of the picture, at -21 dB of full scale at the Floor View for a tone of -15 dB, and 0.2 s after its end the hall answers 19 dB under it.

- **The loudest voice there can be does not clip.** A file holds nothing louder than a square wave at full scale, the stage speaks no part longer than 3.75 s and 5.25 s, and it speaks at 0.7. **Measured** with both parts so, over the heart, the bed and the hit, at each of the seven Views: the loudest sample is at -2.7 dB of full scale (Hall), -3.2 (Booth, FrontRow), -3.3 (Stage), -3.7 (InCrowd), -4.2 (Floor) and -4.8 (Crane). At 1.0 instead of 0.7 the Hall View is 0.3 dB over. This holds for the places the Views stand at with the stage's hall; a View that is turned or zoomed stands at the same place. It is not measured for the Launcher's own voice at each View, which is far softer (-8.3 dB at the Floor), nor on a loudspeaker.
- **A hold and a resume keep the voice at the sample.** **Measured** with a noise for a greeting, whose every stretch is found in it at one place only: the voice goes on at the very frame the light stood at through the hold. The check allows the two blocks a run takes to start.

## Silence in a hall

- **A sound that is cut is not silence where it is heard.** The bed is silent to the sample for the beat before the hit, and the hall goes on answering what came before. **Measured** at the Floor View: the last beat of the rise is at -26.0 dB of full scale and the second half of the dark at -47.3 dB, 21 dB under it. A dark that is silent where it is heard would need the hall's answer taken away for that beat, which the stage does not do.
- **A noise has large steps of its own.** A skip lands 0.9 s before the hit, in the last 0.43 s of the rise (0.92 of a beat), whose rush steps by up to 0.07 from sample to sample, so a click cannot be told from it by the largest step. That a run starts and ends without one is held where the sound is low: by a hold and a resume within the fall, whose largest step stays that of the drone.

## A sound over HTTP

- **The engine's client follows a redirection by itself and cannot be told not to.** **Read:** on the Mac a request is an `NSURLSession` task (`<R>/Online/HTTP/Private/Apple/AppleHttp.cpp`). The session's delegate has no `URLSession:task:willPerformHTTPRedirection:newRequest:completionHandler:`, which is where a redirection is refused, the interface has no option for it (`HttpRequestOptions` holds the request's mode alone), and the session is the module's own.
  - So the address that answered is compared with the one that was asked, and what came from elsewhere is refused.
  - **What is left:** by then the engine has asked the other address. Whoever answers on the loopback port in the Launcher's place can have the stage send one `GET` to an address of their choosing, with no body, no cookie and no header of the stage's. The ID travels only if the redirection repeats it. Closing this takes a client of the stage's own over `NSURLSession`, which the stage does not have.
- **A body is bounded as it arrives.** A request keeps its whole body unless it is given a stream for it (`SetResponseBodyReceiveStreamDelegateV2`), which is called on the thread that receives and ends the request by taking fewer bytes than came. The stage ends it where the body passes the largest file the longest sound has, 11,520,044 bytes. **Measured:** a body 4 MiB longer ends in the error that says so.
- **A request ends with who holds it.** `Fetch` returns what holds the request; letting it go cancels the request, and its answer finds no one. **Measured:** of a fetch that was let go and of one another took the place of, nothing is handed over.
- **A fetched file is read by the stage's own code.** The engine's reader of a WAV file (`FWaveModInfo::ReadWaveInfo`, `<R>/Engine/Private/Audio.cpp`) reads the twelve bytes a file begins with and each chunk's header without asking whether they are there, and writes a clamped length back into the bytes it was given to read. It is made for files an editor imports. The stage walks the chunks itself, within the bytes, and refuses a file that is cut off anywhere.
- `LexTryParseString` reads the number at the start of a text and passes over the rest: "49152@example.com" is 49152 to it. The port is taken only where every character is a digit.
- The Launcher's voice arrives with 24,000 frames a second and one channel. The engine's resampler brings it to the device's rate once, where its cue is laid out on the PA, and a run that starts resamples nothing; the sheet is made anew only where the device has another rate than it was made for. **Measured:** its length and its level stay the same.
