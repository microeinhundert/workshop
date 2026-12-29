# The announcer's voice: which open speech model ships with the Launcher

Which voice speaks the Opening's words on a Mac with Apple silicon, offline: what it may be shipped under, what it weighs, how fast it is, how it runs inside the packaged Launcher, and how it says an artist's name. For the issue #3075.

Read and measured on 27 December 2026; every source below was read on that day. **Measured** is what ran on this Mac (an M2 Max with 12 cores, macOS 15, shared with other work, so times may be somewhat high). **Judged** is an opinion. **Inference** follows from a source but was not tried. The author of this note cannot hear: what is said of the sound comes from numbers, from two speech recognizers and from the makers' own descriptions.

**Decided since, by the owner's ear:** the voice is Phonon 31m's **Vyrmathrax**, as it is and not lowered. Sterling, which the note put first, is not used. [What the Launcher does](#what-the-launcher-does) says what was built (#3079), and where building it proved this note wrong the text below is corrected.

## The answer in short

- **The model: Phonon 31m.** The model, its voices and the runtime are under Apache 2.0 or MIT, it needs no phonemizer, it adds about 70 MB, and it speaks the ten-word sentence in 0.6 to 0.9 s. It ran inside a packaged Electron app with the Launcher's own fuses. The note's own choice of voice was Sterling, lowered by four semitones; the owner chose Vyrmathrax.
- **Second choice: Kokoro 82M with its voice am_onyx.** It is deeper by nature and takes a name as exact sounds, but it adds about 145 MB, a native library, and a text front end we would have to write.
- **Piper is out**: its engine is GPL, and so is what makes its phonemes.
- **No model reads artist names right by itself.** The Launcher needs a short list of names with their spoken form, and a person needs a field to correct one.

## The candidates

| Candidate                | Code               | Weights and voices            | Needed at run time                             | On disk              | Ten words (measured)                 | Without Python in Electron                 |
| ------------------------ | ------------------ | ----------------------------- | ---------------------------------------------- | -------------------- | ------------------------------------ | ------------------------------------------ |
| **Phonon 31m**           | MIT or Apache 2.0  | Apache 2.0, both              | nothing more                                   | 70.5 MB              | 0.59 s in WebAssembly, 0.19 s native | WebAssembly from npm; **proven, packaged** |
| **Kokoro 82M**, 8 bit    | Apache 2.0         | Apache 2.0                    | ONNX Runtime (MIT); a front end for text       | about 145 MB         | 0.50 s on 4 threads, 1.14 s on 1     | onnxruntime-node; ran in plain Node        |
| Kitten TTS 2 Mini, 8 bit | Apache 2.0         | Apache 2.0                    | the same as Kokoro, with a front end in Python | about 140 MB         | 0.98 s on 4 threads, 3.1 s on 1      | as Kokoro; not tried                       |
| Piper, medium voices     | **GPL 3 or later** | by voice, some not commercial | espeak-ng (**GPL 3 or later**), ONNX Runtime   | 63 MB and the engine | 0.07 s                               | only as a GPL program of its own           |

The sentence is "Ladies and gentlemen, please welcome to the stage... Daft Punk.", 4 to 5 s of speech; the time is the median of runs after the first, with the model loaded. Loading takes 0.05 to 0.1 s for Phonon and 0.3 to 0.5 s for the others.

### Phonon 31m

- **Licence.** The weights, the tokenizer and the voices are Apache 2.0 and the runtime is MIT or Apache 2.0, by [the model's card](https://huggingface.co/gradium/phonon-31m-en). The catalogue of voices is Apache 2.0 as well ([its card](https://huggingface.co/gradium/phonon-voices)). The npm package lists the 143 Rust crates inside its WebAssembly: 102 under Apache 2.0, 35 MIT, 5 Unicode, 1 zlib, none GPL ([`phonon-tts` 0.10.2](https://www.npmjs.com/package/phonon-tts), `THIRD_PARTY_LICENSES.md`). Only the 31m is free to ship: **the 4.5m, 6.8m, 13m and every 40m are CC BY-NC** ([the runtime's README](https://github.com/gradium-ai/xn-ptts#license)).
- **No phonemizer.** The model reads text as tokens; numbers and signs are spelled out by the runtime's own Rust code (`ptts/src/preprocess/` of [the repository](https://github.com/gradium-ai/xn-ptts)).
- **Size (measured).** Model 64.5 MB, WebAssembly 5.5 MB, tokenizer 0.3 MB, a voice 0.26 MB.
- **Quality, by its maker.** 2,098 against Kokoro's 2,043 in a blind comparison by 468 people, and 1.5 % against 3.5 % wrong words on hard sentences ([the card](https://huggingface.co/gradium/phonon-31m-en)). A maker's own test.
- **Same words, same sound.** The same text, voice, temperature and seed give the same audio on the same device ([the package's README](https://github.com/gradium-ai/xn-ptts/blob/main/ptts-wasm/js/README.md)); measured too, over separate processes.
- **What speaks against it.** It is young: the repository dates from May 2026, the version is 0.10.2 and three releases came in the last week. The card says nothing of the recordings it was trained on, nor of the people behind the catalogue's voices. Pin the version and the files' hashes.

### Kokoro 82M

- **Licence.** Apache 2.0, trained on public domain, permissively licensed and synthetic audio by [its card](https://huggingface.co/hexgrad/Kokoro-82M), which names two CC BY sources to credit. The ONNX files are [a conversion by onnx-community](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX).
- **The trap.** It speaks phonemes, not text. Its ready JavaScript package, `kokoro-js`, makes them with `phonemizer` ([source](https://github.com/hexgrad/kokoro/blob/main/kokoro.js/src/phonemize.js)), which npm lists as Apache 2.0 but which is espeak-ng compiled to WebAssembly ([its README](https://github.com/xenova/phonemizer.js)), and [espeak-ng is GPL 3 or later](https://github.com/espeak-ng/espeak-ng#license-information).
- **The free path.** Kitten TTS 2 ships an English front end without espeak for the same alphabet: the dictionaries of [misaki](https://github.com/hexgrad/misaki) (Apache 2.0) and [CMUdict](https://github.com/cmusphinx/cmudict/blob/master/LICENSE) (two-clause BSD style), then [a small model for unknown words](https://huggingface.co/PeterReid/graphemes_to_phonemes_en_us) (Apache 2.0). The data is 6.4 MB in [its repository](https://huggingface.co/KittenML/kitten-tts-2-mini), and its phonemes drove Kokoro here (measured). The code is Python, so the Launcher would need its own version of it.
- **Its deep voices are its weak ones.** The maker grades am_onyx D and bm_lewis D+, on minutes and hours of recordings, against A for the best female voice, and warns of weak results on short texts ([VOICES.md](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md)).
- **Size (measured).** Model 92.4 MB, ONNX Runtime for this Mac 45.3 MB, front end 6.4 MB, a voice 0.5 MB. The WebAssembly build of ONNX Runtime (14.8 MB) works in Node but needs 6.2 s for the sentence on one thread.

### Piper

- **Licence.** The living engine is [GPL 3 or later](https://github.com/OHF-Voice/piper1-gpl) and embeds espeak-ng; the MIT original has been [archived](https://github.com/rhasspy/piper). The project grants nothing for the voices: rights come from each voice's recordings, and the card names only the last set of them ([LICENSING.md](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md)). `ryan` and `hfc_male` are not for commercial use, `alan` is "all rights reserved"; `joe` (CC0) and `norman` (public domain) are free ([the cards](https://huggingface.co/rhasspy/piper-voices/tree/main/en)).
- **Speed (measured).** The fastest of all, 0.07 s. It does not matter here, where a name is spoken once and kept.

### What GPL means here

- **Inside the Launcher's own program**, espeak-ng, as a library, an add-on or WebAssembly in its bundle, makes one work with it. Section 5c of [the GPL 3](https://github.com/espeak-ng/espeak-ng/blob/master/COPYING) then asks that the entire work be licensed under the GPL to everyone who gets a copy. A closed Launcher cannot ship that way.
- **As a separate program beside it**, started as a process and spoken to over plain text, it may count as an "aggregate", which the end of section 5 leaves alone. Its source would still have to be offered (section 6). Where the border runs is a lawyer's question.
- **Not needed.** Both choices above have a path without it.

### Looked at and left out

| Model                                                                  | Why not                                                                                                                                                     |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Kitten TTS 2 Mini](https://huggingface.co/KittenML/kitten-tts-2-mini) | Has a voice called "Energetic sports announcer" (Max), but at 130 Hz, and it is slower than Kokoro with the same work to do. A line of it is in the samples |
| [Pocket TTS](https://github.com/kyutai-labs/pocket-tts)                | What Phonon builds on. MIT code, CC BY 4.0 weights behind a form, a licence for each voice                                                                  |
| [Supertonic 3](https://github.com/supertone-oss-archive/supertonic)    | Archived, no fixes; its weights are OpenRAIL-M, which carries limits on use                                                                                 |
| [Chatterbox](https://github.com/resemble-ai/chatterbox)                | MIT, but "retired research" since August 2026, and the smallest set of its Turbo files is over 550 MB                                                       |
| [ZONOS3 Mini](https://huggingface.co/Zyphra/ZONOS3-Mini)               | Apache 2.0 and has an "announcervoice", but over 1 GB of files. Worth another look if size stops mattering                                                  |
| [Libra TTS](https://huggingface.co/Ekam/Libra-TTS)                     | Apache 2.0, but about 1 GB                                                                                                                                  |
| [Paradee 8M](https://huggingface.co/sahilmahendrakar/Paradee-8M-v1.3)  | 8.5 MB and Apache 2.0, but only Kokoro's lighter male voices, and Kokoro's front end                                                                        |
| [NeuTTS Mini 1](https://github.com/neuphonic/neutts)                   | A licence of its own, and files behind a form                                                                                                               |

## How it runs in the packaged Launcher

- **Measured.** A small app was packaged with the Launcher's versions (Electron 45.8.2, `@electron/packager` 20.3.1, `@electron/fuses` 2.1.3), its archive with the integrity hash, and all nine fuses set as in `electron-fuses.ts`. Phonon loaded from inside `app.asar` and spoke, in the main process and in a utility process alike: 0.12 s to load, 0.86 s for the first sentence, 0.74 s after it, some 350 MB of memory in the utility process.
- **Nothing is unpacked.** The WebAssembly and the model are read as bytes from the archive, so its hash covers them, and no fuse has to change. `WasmTrapHandlers` is already on.
- **Use the package's `phonon-tts/raw`.** Its main entry is made for browsers (a web worker, a cache, downloads). The raw module takes bytes: `initSync({ module })`, `Model.load(...)`, `add_voice(...)`, then a step for each 80 ms of sound.
- **A thread of its own, not a utility process (measured).** A step blocks its thread, so it cannot be the Launcher's own. A worker thread started from inside `app.asar` loaded the model and spoke in 0.92 s, and its end gave the memory back (from 380 MB to 181 MB for the whole program). It needs no process beside the Launcher, and the tests run the same thread without Electron.
- **Nothing is sent (measured).** Under `node --permission` without `--allow-net`, where every connection is refused, in a worker thread too, it made the very same file. `real-voice.test.ts` of the Launcher holds it to that.
- **The model's 64.5 MB do not lie in Git.** `launcher fetch-voice` fetches the files from their pinned commits, checks each SHA-256 and puts them into `voice/` beside the build, not into `dist/`, whose content Turborepo would copy into its cache with every build.
- **Kokoro would need more. Inference:** ONNX Runtime is a native add-on with a library beside it. Electron copies an add-on out of the archive to load it ([its docs](https://github.com/electron/electron/blob/main/docs/tutorial/asar-archives.md)) and would not find that library, so both would lie unpacked beside the archive, where [its hash](https://github.com/electron/electron/blob/main/docs/tutorial/asar-integrity.md) does not reach. That weakens "runs only the code of its own archive".

## What the Launcher does

- **The files, pinned.** From [`gradium/phonon-31m-en`](https://huggingface.co/gradium/phonon-31m-en) at `a924866d9e6e2ad91fc3c797d3ef28587f021026`: `model.q8.gguf`, `tokenizer.json`, `config.json` and `LICENSE`. From [`gradium/phonon-voices`](https://huggingface.co/gradium/phonon-voices) at `6eb682034a8b7ddf8b0cc14664975b93f1bcb403`: `voices/xO8xQo3BrB8FuI6J.safetensors`, which is Vyrmathrax. From npm: `phonon-tts` 0.10.2. The hashes are in `voice-files.ts` of the Launcher.
- **What it asks of the model.** `duration_delta=0.15`, a temperature of 0.3 and always the same seed, as the owner heard it.
- **What it does to the sound.** It cuts the silence before and after the words, evens them out with a light compressor (3 to 1 above -20 dB) and brings each part to one peak, -1 dB. All three are part of what the owner heard. The voice is not lowered, and no room is added.
- **Two files, one for each of the Stage's moments (measured).** "Ladies and gentlemen." lasts 1.45 s, "Please welcome... Daft Punk!" 2.86 s and "Welcome to Perihelion." 1.72 s as the model gives them. Each took 0.5 to 0.9 s to make.
- **How long the files are that the Stage gets (measured, 29 December 2026, the Launcher's own thread of the voice on the M-series Mac this is built on).** A file is the words with 0.12 s before and after them. "Ladies and gentlemen." is 1.59 s and "Welcome to Perihelion." 1.85 s. A whole announcement, both files, took 1.7 to 2.9 s from the start of a program to its end, the model's loading included. The welcome by the weight the Launcher gives a name (a letter, a space or a sign 1, a digit 4):

  | Name                                                             | Weight | Welcome, s |
  | ---------------------------------------------------------------- | ------ | ---------- |
  | Daft Punk                                                        | 9      | 2.99       |
  | Vyrmathrax                                                       | 10     | 3.27       |
  | The Chemical Brothers                                            | 21     | 3.29       |
  | Godspeed You Black Emperor                                       | 26     | 3.74       |
  | Kruder and Dorfmeister with Fila Brazillia                       | 42     | 4.50       |
  | Sharon Jones and the Dap Kings with the Budos Band               | 50     | 5.58       |
  | Blink 182 and Sum 41 with Maroon 5                               | 52     | 6.70       |
  | The Presidents of the United States of America and Lips          | 55     | 5.30       |
  | Wolfgang Amadeus Mozart Philharmonic Orchestra of Vienna         | 56     | 6.34       |
  | King Gizzard and the Lizard Wizard with Unknown Mortal Orchestra | 64     | 5.94       |
  | 1234567890123456                                                 | 64     | 9.22       |

  The Opening has room for 5 s. A welcome passes that from a weight of about 45 on, so the weight of 64 the fields allow is no bound on it, and a digit takes longer than the 4 letters it is weighed as: sixteen of them take 7.4 s beyond "Please welcome". The Launcher therefore measures each welcome and serves the generic words in place of one that is longer.

- **Letters the model does not know.** Its vocabulary holds the letters a to z and some thirty with an accent. Any other, `ë`, `ß` or a capital `Ö` among them, reaches it as single bytes, which it reads as something else. So the Launcher writes such a letter as one the model knows before it asks.

## The voice

| Voice, over eleven lines              | Pitch, Hz | Pitch moves by, semitones | The maker says                                              |
| ------------------------------------- | --------- | ------------------------- | ----------------------------------------------------------- |
| **Phonon Sterling**                   | 118       | 7.0                       | "theatrical flair", as if each sentence began something big |
| **Phonon Sterling, 4 semitones down** | 94        | 5.7                       |                                                             |
| Phonon Russell                        | 109       | 4.5                       | high energy, pushes and encourages                          |
| Phonon Azgorath                       | 77        | 2.0                       | an ancient demon, cavernous, calm, with a rasp and a hiss   |
| Phonon Vyrmathrax                     | 81        | 2.2                       | an ancient dragon, slow, dry and offhand                    |
| **Kokoro am_onyx**                    | 87        | 2.6                       | grade D                                                     |
| **Kokoro am_onyx, 2 semitones down**  | 76        | 3.0                       |                                                             |
| Kokoro bm_lewis                       | 90        | 3.5                       | British, grade D+                                           |

All measured, as the mean over the lines of the median pitch and of its standard deviation. The two lowered voices were measured on the final samples, whose names end in `!`; Sterling before lowering has 122 Hz and 7.1 semitones there. The descriptions are from [`voices.jsonl`](https://huggingface.co/gradium/phonon-voices/blob/main/voices.jsonl) and [VOICES.md](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md).

- **Why the note put Sterling first. Judged, and overruled by the owner's ear:** an announcer lives from a pitch that climbs and falls, and Sterling's moves two to three times as far as the voices that are deep by nature, which speak nearly on one note. Depth can be added afterwards, movement cannot. It also read the most names right as written.
- **Another voice** of the catalogue is another file of 256 KB for the same model.
- **A voice of our own is possible.** Gradium's studio designs a voice from a description and gives a file for Phonon ([README](https://github.com/gradium-ai/xn-ptts#download-a-voice-from-gradium-studio)). It needs an account, and the free plan is for non-commercial use only ([its page](https://gradium.ai/voice-design)). Whether such a file may be shipped inside an app is not said there, and the terms could not be read. Ask before relying on it.

### Making it deeper

Not used: the owner heard Vyrmathrax at three depths and chose it as it is. For Sterling, our own code did it, some 40 lines without a dependency: play the voice slower and lower like a tape (pitch and formants fall together, and it slows by 26 %), a high-pass, a little more bass and presence, the name 2.5 dB up, a light compressor, the peak at -1 dBFS, 48 kHz. After it both recognizers still heard all ten names and the generic words as before (measured). It adds no room, so the hall's reverb stays the Stage's.

## How they say names

Each name was spoken in the sentence and heard by two recognizers: [Whisper large v3 turbo](https://huggingface.co/openai/whisper-large-v3-turbo), which knows words and forgives, and [a phoneme recognizer](https://huggingface.co/facebook/wav2vec2-lv-60-espeak-cv-ft), which writes down sounds. All measured; "right" is judged from the sounds. **The names were judged with Sterling, not with Vyrmathrax**, whose names nobody has checked one by one.

| Name        | Sterling, as written     | Kokoro's front end, as written | Say to Phonon  | Phonemes for Kokoro |
| ----------- | ------------------------ | ------------------------------ | -------------- | ------------------- |
| deadmau5    | wrong: "dedmo five"      | wrong: "dedmow five"           | `dead mouse`   | `dˈɛdmˌWs`          |
| AC/DC       | right                    | right                          | as written     | `ˌAsˌidˌisˈi`       |
| Tiësto      | right (other voices: no) | right                          | `Tee-esto`     | `tiˈɛstO`           |
| Björk       | near: "byurk"            | right                          | `Bee-york`     | `bjˈɔɹk`            |
| 2Pac        | right                    | right                          | `Tupac`        | `tˈupˌɑk`           |
| CHVRCHES    | wrong: spells letters    | wrong: spells letters          | `Churches`     | `ʧˈɜɹʧᵻz`           |
| Sigur Rós   | right                    | near: "Ross"                   | as written     | `sˈiɡəɹ ɹˈOs`       |
| Daft Punk   | right                    | right                          | as written     | `dˈæft pˈʌŋk`       |
| Måneskin    | wrong: "mohn-skin"       | wrong: "mainskin"              | `Mawna skin`   | `mˈɔnəskˌɪn`        |
| $uicideboy$ | wrong: "you-sida-boy"    | wrong: "useda-boy"             | `Suicide Boys` | `sˈuəsˌId bˈYz`     |

- **With the spoken form, all ten came out right** in both, dry and deep, but for one doubt: the phoneme recognizer wrote Kokoro's AC/DC with a blurred C and D, where Whisper heard it right. In Phonon each was tried with five more seeds, and all 50 were right.
- **Other names, as written, in Phonon.** Right: Swedish House Mafia, Armin van Buuren, Calvin Harris, Above & Beyond, Skrillex, Marshmello, M83, 50 Cent, UB40, KSHMR (as letters), and a name of 13 words. Wrong: Kygo ("kay-go"), Röyksopp, MØ ("moo"), P!nk ("P ank"), A$AP Rocky ("app Rocky"), and a stray sound before blink-182.
- **What it cannot speak it makes up.** `!!!` became "duh", a Japanese name four seconds of nonsense, a Russian one a guess. The Launcher has to catch these before the model does.

### What the Launcher should do

1. **Look the name up** in a small list of names with a spoken form, which ships with it.
2. **Let a person correct it.** A second field, "say it as", beside the artist's. The wall always shows the name as written.
3. **Give the generic words** where a letter is not Latin, or no letter or digit is there.
4. **Write the text for the pause:** `Ladies and gentlemen. Please welcome... Tee-esto!`

### The pause and the weight

- **Three dots make the pause (measured, Sterling, slowed a little with `duration_delta=0.15`):** about 0.6 s before the name, 0.75 s once deepened. A colon gives a quarter of a second, a dash none. The runtime turns a colon into a comma, so the words as the spec writes them would run on.
- **`!` after the name** made it 1.4 dB louder than a full stop did. Capitals gained nothing, and may be read as letters.
- **Do not ask for a name alone.** Slowed by 0.3 or more, a lone "Tiësto!" was followed by two seconds of silence and another sound in some voices. In the full sentence that did not happen.
- **For the Stage's two moments** ("Ladies and gentlemen." 13 s before the hit, "Please welcome" 8 s before), speak two texts and keep two files. The second still carries the name in its sentence. The Launcher does so ([above](#what-the-launcher-does)).
- **Kokoro hardly pauses.** am_onyx left about 0.1 s whatever the sign; its samples have half a second of silence put in. In return it takes stress and sounds exactly, as the marks in the table.

## What is open

- **How Vyrmathrax says the names** of the table and the Launcher's list. The owner has heard it say Daft Punk, the greeting and the generic words.
- **An M2 without "Max"**, and a busy one. The Opening leaves 12 s before the first word, more than ten times what was measured.
- **The recordings behind Phonon** and the origin of its catalogue's voices: not published where we looked.
- **The GNU project's own FAQ on the GPL** refused the reader (429), so the paragraph above rests on the licence's text alone.
- **Names with a wrong sound beyond these 35.** The list grows with use.
