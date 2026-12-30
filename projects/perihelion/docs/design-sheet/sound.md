# The design sheet: sound

## (i) Sound

Only the Opening sounds (decision 27). `HallAcoustics.h` holds these numbers.

- **From where:** the PA of section 1(c), as one stereo sound at the middle of its cabinets, whose two channels stand as far apart as the inner arrays, 26.7 m.
- **To where:** the camera of the View that is on; nothing else listens.
- **On the way:** full level within 20 m of the PA, then falling, to −6 dB at 100 m, and no softer beyond. An array throws its sound far and the walls hold it.
- **What the hall adds, in one setting** (`HallShare`): .3 of a sound's level goes to the hall's reverberation. It answers after 60 ms, falls by 60 dB in 3.4 s, a full arena's with a roof and walls of steel, and its heights fall in .6 of that.
- **The heart:** a skin struck once, .7 s long, peaking at .7 of full scale, played at .465 of that. It beats with the star's light, in pairs half a beat apart whose second stroke is at .7 of the first (`Opening::Strokes`), and again under the name, at .78 of its level there.
- **The bed:** one sound from the Opening's start to the hit, computed, in two channels, peaking at .55 of full scale. Its blows fall on the picture's cuts, from the same beats as the picture (`OpeningSound::Marks`); `OpeningBedSynth` holds its numbers.
  - **The edge** (beats 0 to 12) has a drone, barely there, that rises toward the cut.
  - **The skin** (beat 12) strikes with low brass and is a roar that tears apart as the ranks do, up to the sun.
  - **The sun** (beat 20) strikes again. The Earth is a rumble that crosses the hall from the left to the right with it.
  - **The ring** (beat 30.2) is one blow that rings out into near silence: the first words are spoken there.
  - **The name** (beat 40.2) is the hardest blow of brass, with the blades' hiss to both sides, then from beat 44 a pulse that climbs with the fire to beat 55, twice a beat and at last four times. Once the longest welcome has ended, a rush and a tone climb over it.
  - **Under the voice** it has little between 300 and 3,400 Hz, the tones words are told by. The welcome of a long name is still being spoken as the name strikes, which is why that blow lies far below its words.
  - **The dark** (beat 55) is silent to the sample, after a cut of 8 ms. What is heard in it is the hall's answer.
- **The hit:** a large skin struck and what it throws off, 3.6 s long, peaking at .95 of full scale, the loudest thing the Opening plays. It starts on the Show's first beat and has rung out before the Opening's ring has.
- **The voice** is spoken at .7 of the level the Launcher hands it over at, whose loudest sample is 1 dB under full scale.
- **How loud it all is** at the Floor View, mean levels in dB of full scale, the hall's share included; the voice is a stand-in as loud as the Launcher's:

  | What                                              | Mean level |
  | ------------------------------------------------- | ---------- |
  | The bed after a stroke of the heart, beats 7 to 8 | −33.2      |
  | The sun's first beat                              | −20.7      |
  | The ring, before the welcome                      | −46.8      |
  | The name's first beat                             | −20.5      |
  | The bed while the longest welcome is spoken       | −27.5      |
  | The same between 300 and 3,400 Hz                 | −49.7      |
  | The voice                                         | −23.0      |
  | The last beat before the dark                     | −23.9      |
  | The dark's second half                            | −44.3      |
  | The hit's first half second                       | −18.1      |

  The loudest sample of the Opening without a voice is 7.2 dB under full scale; while the voice speaks it is 6.2 dB under. A listener within 20 m of the PA hears a sound about 1 dB louder than the Floor View does (`Perihelion.HallSound`), and a Spec holds 3 dB of room under full scale.

## Decision 27

**The stage sounds, and its light follows its sound (#3074, #3076).** The Opening is the first thing on the stage that is heard; its numbers are in [section 1(i)](#i-sound), and what the engine does and does not do for it, with the measurements, is in [`research/stage-sound.md`](../research/stage-sound.md).

- **The sound's clock leads.** While an Opening plays with its sound, the desk moves on to the moment that is heard, by the audio device's own clock less the way to the loudspeaker. Small differences are taken out a tenth a frame, so no movement jerks; after a frame that took long the light goes to the sound at once. It never goes back. A Show has no sound yet and runs on the world's time, and so does an Opening from the hit on, whose sound rings out in real time whatever the Show's rate.
- **The light waits for the sound, and not for long.** The Opening holds its first moment until its sound is heard, a few hundredths of a second. A sound that does not come within .6 s, or stops, is given up, the log says so, and the Opening plays on in silence.
- **What the desk does, the sound does.** A hold silences it and a resume starts it at the moment the light stands at; a skip and a jump into the Opening start it at the new moment; a jump into the Show ends it. Each start and end within a sound is faded over 10 ms, so none clicks, and the hall rings on.
- **Laid out as cues, rendered by one source.** An Opening's sound is a list of clips, each with its second and its gain, played by one source that never stops and is silent between runs. So any moment sounds as if it had been played to, and a run starts within two blocks of the device. A clip is a sound the Generator wrote or a WAV file fetched into memory; both play alike.
- **Generated sounds are assets.** `HeartSynth` and `OpeningBedSynth` compute the samples and the Generator's step `Sounds` saves them uncompressed, as `S_Heart`, `S_OpeningBed` and `S_OpeningHit`, byte for byte alike in two runs. Nothing recorded is shipped. The bed is computed from the Opening's own beats (`OpeningSound::Marks`), so a beat that moves takes the bed with it.
- **The bed and the hit are cues like the heart (#3078).** The bed lies at the Opening's start and the hit at its end, so a hold, a resume, a skip and a jump do to them what they do to the heart. A skip lands 0.9 s before the hit and leaves the last 0.43 s of the pulse, nearly a beat, then the dark and the hit.
- **A sound from outside comes by an ID** (ADR 0040). The stage builds the address itself, on the loopback address and the port the Launcher hands it as it starts it (`PERIHELION_ANNOUNCEMENTS_PORT`), and asks for nothing that is no ID: no path, no address. A redirection, a file that is no 16-bit WAV, one that is cut off and one longer than 30 s are refused, and a body larger than the longest such file is stopped as it arrives. A sound that is still being fetched when the Show is started again is dropped.
- **The voice is spoken from the PA, and nothing waits for it (#3080).** As a Show starts with an announcement, the stage asks for its greeting and its welcome at once, and lays each over the Opening's cues at its beat (decision 26, "When the voice speaks") at 0.7 of the level it comes at, with the hall's answer like every other sound.
  - **A part is spoken only whole and only where it has room.** One that is not ready a quarter of a second before its moment, that the Launcher refuses, that is no sound, or that is too long (a greeting of more than 3.75 s, which would run into the welcome, or a welcome of more than 5.25 s, which would run far into the pulse) is left out, the log says once which and why, and the Opening is as long as ever.
  - **What a run does to it.** A run that plays goes on untouched under a part that is laid over it. A hold holds the voice and a resume goes on where it stood; a skip, a jump, another Show and the stage's end end it as they end the rest, and let go of what is still being fetched. A stage no Launcher started has no port to ask and speaks nothing. Softened flashes change nothing of it.
  - **Ready** means fetched and brought to the output's rate, which a task does away from the game thread as the fetch ends, so the picture never stands still for a voice.
- **Heard behind the Launcher.** The engine mutes an app that is not in front; the stage plays on.
