# The design sheet: sound

## (i) Sound

Only the Opening sounds (decision 27). `HallAcoustics.h` holds these numbers.

- **From where:** the PA of section 1(c), as one stereo sound at the middle of its cabinets, whose two channels stand as far apart as the inner arrays, 26.7 m.
- **To where:** the camera of the View that is on; nothing else listens.
- **On the way:** full level within 20 m of the PA, then falling, to −6 dB at 100 m, and no softer beyond. An array throws its sound far and the walls hold it.
- **What the hall adds, in one setting** (`HallShare`): .3 of a sound's level goes to the hall's reverberation. It answers after 60 ms, falls by 60 dB in 3.4 s, a full arena's with a roof and walls of steel, and its heights fall in .6 of that.
- **The heart:** a skin struck once, .7 s long, peaking at .7 of full scale. It beats with the star's light on every stroke of the Opening's first nine beats, the second stroke of a pair at .6 of the first. On the floor, 20 m from the stage's front, its loudest sample is 7 dB under full scale, the hall's share included, which leaves room for what plays over it.
- **The bed:** one sound from the Opening's start to the hit, computed, peaking at .4 of full scale where its last rise ends. `OpeningBedSynth` holds its numbers.
  - **Under the heart** (beats 0 to 6) it is a drone on the heart's own tone, 46 Hz, with its fifth and its octave, barely there.
  - **With the fall** (beats 6 to 23) the drone swells and pulses on the beat, and a tone and a wind climb with it, which are gone a beat before the voice.
  - **Under the voice** (from two beats before beat 28 until the longest welcome has ended, 5 s after beat 36) it is thinner and driven less, so it has nearly nothing between 300 and 3,400 Hz, the tones words are told by; above 6 kHz there is a little air. The bed does not listen for the voice: it leaves this room in every Opening.
  - **The last rise** (from there to beat 55): the drone swells again, a rush climbs through the voice's tones and a tone climbs two octaves, pulsing twice a beat over the last bar.
  - **The dark** (beat 55) is silent to the sample, after a cut of 8 ms. What is heard in it is the hall's answer to the rise.
- **The hit:** a large skin struck and what it throws off, 3.6 s long, peaking at .85 of full scale, the loudest thing the Opening plays. It starts on the Show's first beat and has rung out before the Opening's ring has.
- **The voice** is spoken at .7 of the level the Launcher hands it over at, whose loudest sample is 1 dB under full scale.
- **How loud it all is** at the Floor View, mean levels in dB of full scale, the hall's share included; the voice is a stand-in as loud as the Launcher's:

  | What                                    | Mean level |
  | --------------------------------------- | ---------- |
  | The bed after the heart, beats 10 to 12 | −38.7      |
  | The fall's last bar                     | −32.3      |
  | The bed while the voice speaks          | −39.2      |
  | The same between 300 and 3,400 Hz       | −86.9      |
  | The voice                               | −23.0      |
  | The last beat before the dark           | −26.0      |
  | The dark's second half                  | −47.3      |
  | The hit's first half second             | −17.8      |

  The loudest sample of the whole Opening is the hit's, 7.8 dB under full scale; while the voice speaks it is 8.3 dB under. A listener within 20 m of the PA hears a sound about 1 dB louder than the Floor View does (`Perihelion.HallSound`), and a Spec holds 3 dB of room under full scale.

## Decision 27

**The stage sounds, and its light follows its sound (#3074, #3076).** The Opening is the first thing on the stage that is heard; its numbers are in [section 1(i)](#i-sound), and what the engine does and does not do for it, with the measurements, is in [`research/stage-sound.md`](../research/stage-sound.md).

- **The sound's clock leads.** While an Opening plays with its sound, the desk moves on to the moment that is heard, by the audio device's own clock less the way to the loudspeaker. Small differences are taken out a tenth a frame, so no movement jerks; after a frame that took long the light goes to the sound at once. It never goes back. A Show has no sound yet and runs on the world's time, and so does an Opening from the hit on, whose sound rings out in real time whatever the Show's rate.
- **The light waits for the sound, and not for long.** The Opening holds its first moment until its sound is heard, a few hundredths of a second. A sound that does not come within .6 s, or stops, is given up, the log says so, and the Opening plays on in silence.
- **What the desk does, the sound does.** A hold silences it and a resume starts it at the moment the light stands at; a skip and a jump into the Opening start it at the new moment; a jump into the Show ends it. Each start and end within a sound is faded over 10 ms, so none clicks, and the hall rings on.
- **Laid out as cues, rendered by one source.** An Opening's sound is a list of clips, each with its second and its gain, played by one source that never stops and is silent between runs. So any moment sounds as if it had been played to, and a run starts within two blocks of the device. A clip is a sound the Generator wrote or a WAV file fetched into memory; both play alike.
- **Generated sounds are assets.** `HeartSynth` and `OpeningBedSynth` compute the samples and the Generator's step `Sounds` saves them uncompressed, as `S_Heart`, `S_OpeningBed` and `S_OpeningHit`, byte for byte alike in two runs. Nothing recorded is shipped. The bed is computed from the Opening's own beats (`OpeningSound::Marks`), so a beat that moves takes the bed with it.
- **The bed and the hit are cues like the heart (#3078).** The bed lies at the Opening's start and the hit at its end, so a hold, a resume, a skip and a jump do to them what they do to the heart. A skip lands 0.9 s before the hit and leaves the last 0.43 s of the rise, nearly a beat, then the dark and the hit.
- **A sound from outside comes by an ID** (ADR 0040). The stage builds the address itself, on the loopback address and the port the Launcher hands it as it starts it (`PERIHELION_ANNOUNCEMENTS_PORT`), and asks for nothing that is no ID: no path, no address. A redirection, a file that is no 16-bit WAV, one that is cut off and one longer than 30 s are refused, and a body larger than the longest such file is stopped as it arrives. A sound that is still being fetched when the Show is started again is dropped.
- **The voice is spoken from the PA, and nothing waits for it (#3080).** As a Show starts with an announcement, the stage asks for its greeting and its welcome at once, and lays each over the Opening's cues at its beat (decision 26, "When the voice speaks") at 0.7 of the level it comes at, with the hall's answer like every other sound.
  - **A part is spoken only whole and only where it has room.** One that is not ready a quarter of a second before its moment, that the Launcher refuses, that is no sound, or that is too long (a greeting of more than 3.75 s, which would run into the welcome, or a welcome of more than 5.25 s, which would run into the rise) is left out, the log says once which and why, and the Opening is as long as ever.
  - **What a run does to it.** A run that plays goes on untouched under a part that is laid over it. A hold holds the voice and a resume goes on where it stood; a skip, a jump, another Show and the stage's end end it as they end the rest, and let go of what is still being fetched. A stage no Launcher started has no port to ask and speaks nothing. Softened flashes change nothing of it.
  - **Ready** means fetched and brought to the output's rate, which a task does away from the game thread as the fetch ends, so the picture never stands still for a voice.
- **Heard behind the Launcher.** The engine mutes an app that is not in front; the stage plays on.
