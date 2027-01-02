# The design sheet: sound

## (i) Sound

The Opening sounds, and a Show does where a Track is loaded (decision 27). `HallAcoustics.h` holds these numbers.

- **From where:** the PA of section 1(c), as one stereo sound at the middle of its cabinets, whose two channels stand as far apart as the inner arrays, 26.7 m.
- **To where:** the camera of the View that is on; nothing else listens.
- **On the way:** full level within 20 m of the PA, then falling, to −6 dB at 100 m, and no softer beyond. An array throws its sound far and the walls hold it.
- **What the hall adds, in one setting** (`HallShare`): .24 of a sound's level goes to the hall's reverberation. It answers after 60 ms, falls by 60 dB in 3.4 s, a full arena's with a roof and walls of steel, and its heights fall in .6 of that.
- **The heart:** a skin struck once, .7 s long, peaking at .7 of full scale, played at .368 of that in the mix. It beats with the star's light, in pairs half a beat apart whose second stroke is at .7 of the first (`Opening::Strokes`), at .45 of its level at beats 20.5 and 21, where the sun's brass swells, and again under the name, at .78. The stroke at beat 18.5 lies in the bed, which stutters.
- **One mix and one gain.** The heart, the bed, the brass that answers the name, the hit and the voice are computed at the levels they have beside each other; `OpeningSound::Level` plays all of them. The levels are set by what is heard at the Floor View, from where the two channels stand close together: what sounds wide loses its sides on the way, up to 1.5 dB, and is computed louder by that.
- **The bed:** one sound from the Opening's start to the hit, computed of tones, chords and noise under steep slopes, in two channels. It follows the picture's own beats (`OpeningSound::Marks`); `OpeningBedSynth` holds its numbers.
  - **The edge** (beats 0 to 12) has air and a drone, barely there.
  - **The skin:** a bed and brass rise from one second before beat 12, and a roar tears apart as the ranks catch, up to the glitch.
  - **The glitch** (beats 18.5 to 20.375) repeats a scrap of what sounds on every torn step, with a low square tone.
  - **The sun** (beat 20) has brass with a soft attack. The Earth is a rumble that crosses the hall from the left to the right with it.
  - **The ring** (beat 30.2) is one blow that rings out into near silence: the first words are spoken there.
  - **The name** (beat 40.2) is the hardest blow, with a tone for each blade to both sides, then from beat 44 a pulse that fades in and climbs with the fire to beat 55, twice a beat and at last four times. Once the longest welcome has ended, a tone climbs over it.
  - **Under the voice** it has little between 300 and 3,400 Hz, the tones words are told by. The welcome of a long name is still being spoken as the name strikes, which is why that blow lies far below its words.
  - **The dark** (beat 55) is silent to the sample, after a cut of 8 ms. What is heard in it is the hall's answer.
- **The brass that answers the name** swells for 1.3 s and lasts 3.6 s, a sound of its own. It begins .155 s after the welcome's own end, whatever the name's length, but not before beat 41.2; where no welcome is spoken, after the longest there may be (`OpeningSound::AnswerAt`). It has died away by the dark.
- **The hit:** a large skin struck, a dark, short burst and a chord, 2.25 s long, the loudest thing the Opening plays. It starts on the Show's first beat and has rung out before the Opening's ring has.
- **The voice** is spoken at .37 of the level the Launcher hands it over at in the mix, whose loudest sample is 1 dB under full scale.
- **How loud it all is** at the Floor View, mean levels in dB of full scale, the hall's share included; the voice is a stand-in as loud as the Launcher's:

  | What                                              | Mean level |
  | ------------------------------------------------- | ---------- |
  | The bed after a stroke of the heart, beats 7 to 8 | −31.9      |
  | The sun's first beat                              | −22.6      |
  | The ring, before the welcome                      | −45.2      |
  | The name's first beat                             | −18.8      |
  | The bed while the longest welcome is spoken       | −26.2      |
  | The same between 300 and 3,400 Hz                 | −55.7      |
  | The voice                                         | −24.6      |
  | The last beat before the dark                     | −22.4      |
  | The dark's second half                            | −44.0      |
  | The hit's first half second                       | −16.6      |

  The loudest sample is the hit's, 5.0 dB under full scale at the Floor View and 3.1 dB at the Hall View, the loudest. While the voice speaks the Floor View has 6.7 dB of room. `OpeningSound::Level` is the most that leaves 3 dB at every View, which a Spec holds.

## Decision 27

**The stage sounds, and its light follows its sound (#3074, #3076).** The Opening is the first thing on the stage that is heard; its numbers are in [section 1(i)](#i-sound), and what the engine does and does not do for it, with the measurements, is in [`research/stage-sound.md`](../research/stage-sound.md).

- **The sound's clock leads.** While an Opening or a Track plays with its sound, the desk moves on to the moment that is heard, by the audio device's own clock less the way to the loudspeaker. Small differences are taken out a tenth a frame, so no movement jerks; after a frame that took long the light goes to the sound at once. It never goes back. A Show without a Track runs on the world's time, over the hit, which rings out in real time whatever the Show's rate. So does one with a Track at any rate but 1, where the Track is silent; at 1 it comes back in where the Show stands.
- **The light goes ahead of the sound by what a picture takes to the screen (#3658).** A picture is seen long after the desk settled it, so a desk that stood at the heard moment would show its light late. The stage tells for each picture when it will be done, from how many are on their way and the middle pace of the last three (`FPictureDelay`), since the pace changes with the size of the window and with the look. The sound of a run starts as much before the moment the light stands at, and the light waits for it, so a hold, a resume and a jump skip nothing of either. After a resume, up to 260 ms are heard a second time.
  - **One picture waits behind the one that is drawn (#3738)**, where the engine keeps three on a Mac: less is left to foretell, and the stage answers a command sooner. On an M2 Max a picture then takes 132 ms at 1280 × 720 and 151 ms at 1920 × 1080 in place of 265 and 300, and as many are drawn a second. On Linux the engine's own setting stands, until it is measured there.
  - **The bar**: light and sound at most 40 ms apart on the mean, at the start of a Track and after five minutes, and the two at most 10 ms apart.
  - **Single hits**, from the stage's log of its pictures, in silence, 1 January 2027, M2 Max: milliseconds from the moment a hit is heard until the graphics processor is done with its picture, over six drops and two Openings. The former setting had three pictures waiting and a mean over about twenty.

    | Window      | Setting | Pictures a second | The drop's first strobe | All 38 hits, mean and standard deviation | The farthest hit |
    | ----------- | ------- | ----------------- | ----------------------- | ---------------------------------------- | ---------------- |
    | 1280 × 720  | former  | 15.2              | 80 late                 | 19 ± 56                                  | 147              |
    | 1280 × 720  | now     | 15.2              | 24 early                | −13 ± 26                                 | 72               |
    | 1920 × 1080 | former  | 13.3              | 81 late                 | 9 ± 57                                   | 138              |
    | 1920 × 1080 | now     | 13.4              | 10 early                | −3 ± 33                                  | 69               |

    Closer than this the pace of the pictures does not let a hit come: one can only fall on a picture, and at ten to eleven a second in the drop that alone is ± 30.

  - **Recorded**, the window and its sound, 1 January 2027, M2 Max, a FiiO K7 over USB as the output. Milliseconds the light comes after its click, the mean of the six strobe hits of a round and its standard error:

    | Window      | Setting | at 45 s | at 135 s | at 225 s | at 315 s |
    | ----------- | ------- | ------- | -------- | -------- | -------- |
    | 1280 × 720  | former  | 10 ± 23 | 7 ± 25   | 1 ± 25   | 23 ± 21  |
    | 1280 × 720  | now     | 31 ± 10 | 21 ± 15  | −18 ± 9  | 14 ± 9   |
    | 1920 × 1080 | former  | 26 ± 27 | 17 ± 32  | 53 ± 50  | 2 ± 32   |
    | 1920 × 1080 | now     | 19 ± 20 | −17 ± 9  | 7 ± 15   | 31 ± 16  |

    The farthest hit lay 185 ms off before and lies 78 ms off now. Over all rounds the light is 12 and 11 ms late.

  - **No drift.** A round's mean still moves by more than 10 ms, with where its hits fall between two pictures. Against the log of the same run it does not: the screen shows a hit 5 ms after the log has it at 1280 × 720 and 10 ms at 1920 × 1080, and the first and the last round differ in that by 3 ms and by 1 ms.
  - **One of the 48 hits brightened no picture**: it was lit for 50 ms, and the pictures around it showed 3 ms and 111 ms after its start. Since then a hit stays lit until one picture has shown it.
- **The light waits for the sound, and not for long.** The Opening holds its first moment until its sound is heard, a few hundredths of a second. A sound that does not come within .6 s, or stops, is given up, the log says so, and the Opening plays on in silence.
- **What the desk does, the sound does.** A hold silences it and a resume starts it again from what was heard last; a skip and a jump start it at the new moment, less what the light goes ahead; a jump into the Show ends it. Each start and end within a sound is faded over 10 ms, so none clicks, and the hall rings on.
- **Laid out as cues, rendered by one source.** An Opening's sound is a list of clips, each with its second and its gain, played by one source that never stops and is silent between runs. So any moment sounds as if it had been played to, and a run starts within two blocks of the device. A clip is a sound the Generator wrote or a WAV file fetched into memory; both play alike.
- **Generated sounds are assets.** `HeartSynth` and `OpeningBedSynth` compute the samples and the Generator's step `Sounds` saves them uncompressed, as `S_Heart`, `S_OpeningBed`, `S_OpeningAnswer` and `S_OpeningHit`, byte for byte alike in two runs. Nothing recorded is shipped. The bed is computed from the Opening's own beats (`OpeningSound::Marks`), so a beat that moves takes the bed with it.
- **The bed and the hit are cues like the heart (#3078).** The bed lies at the Opening's start and the hit at its end, so a hold, a resume, a skip and a jump do to them what they do to the heart. A skip lands 0.9 s before the hit and leaves the last 0.43 s of the pulse, nearly a beat, then the dark and the hit.
- **A sound from outside comes by an ID** (ADR 0040). The stage builds the address itself, on the loopback address and the port the Launcher hands it as it starts it (`PERIHELION_FILES_PORT`), and asks for nothing that is no ID: no path, no address. A redirection, a file that is no 16-bit WAV, one that is cut off and one that is too long (30 s for a voice, 15 minutes for a Track) are refused, and a body larger than the longest such file is stopped as it arrives. A sound that is still being fetched when the Show is started again is dropped.
- **The voice is spoken from the PA, and nothing waits for it (#3080).** As a Show starts with an announcement, the stage asks for its greeting and its welcome at once, and lays each over the Opening's cues at its beat (decision 26, "When the voice speaks"), with the hall's answer like every other sound.
  - **A part is spoken only whole and only where it has room.** One that is not ready a quarter of a second before its moment, that the Launcher refuses, that is no sound, or that is too long (a greeting of more than 3.75 s, which would run into the welcome, or a welcome of more than 5.25 s, which would run far into the pulse) is left out, the log says once which and why, and the Opening is as long as ever.
  - **What a run does to it.** A run that plays goes on untouched under a part that is laid over it. A hold holds the voice and a resume goes on where it stood; a skip, a jump, another Show and the stage's end end it as they end the rest, and let go of what is still being fetched. A stage no Launcher started has no port to ask and speaks nothing. Softened flashes change nothing of it.
  - **Ready** means fetched and brought to the output's rate, which a task does away from the game thread as the fetch ends, so the picture never stands still for a voice.
- **A Track is one more cue, whose first sample is the Show's first beat (#3647).** It lies where the Opening ends, so the hand-over is a seam in no sound, and every jump, hold and resume does to it what it does to the Opening.
  - **It is held whole in memory** as 16-bit samples at the output's rate: about 175 MB for the longest, 15 minutes at 48 kHz. Nothing is written to the disk. It is read and converted away from the game thread, and the last one is let go of there too.
  - **It plays at .4 of its own level.** A master pressed against full scale then peaks 8.9 dB under it at the Hall View, the loudest, and 1.3 dB under it where the Opening's hit rings over its first beat. A Spec holds 6 dB and 1 dB.
  - **All or nothing.** What plays goes on until a Track is ready to be heard, and for good where it cannot be loaded; the state says why.
- **Heard behind the Launcher.** The engine mutes an app that is not in front; the stage plays on.
