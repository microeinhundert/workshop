# The format of the music and the Score

A Show over a Track is two JSON documents: the music of the Track, which is measured, and the Score, which is written. This specification says what they mean and how a player works out what the Stage shows. The fields, types and limits are in the Schemas `Music` and `Score` alone.

Each rule has a name in bold. If a rule refuses a document, the message ends with its name. A wrong type or range has no rule. `examples/moments.json` has worked moments of the Grid, the Acts and single heads: a beat, the values there and the rules that give them. A player gives those values to within 0.000001.

`b` is a beat of the Show, `S` the first beat of a Clip, `L` its length and `E = S + L`. "Below" is what the Lanes before a Clip's Lane give.

## Reading a file

- **strict-json**: A file is one JSON value (RFC 8259) in UTF-8 without a byte-order mark. `null` is refused, and so is a number that is not finite as a double. A number is never a string, a whole number has no fraction, and a word has the capitals of the Schema.
- **known-fields**: A field that the format does not have is refused.
- **one-key-once**: An object that has a key twice is refused.
- **file-size**: A Score has 16 MiB at most, and the music 4 MiB. Check this before you parse.
- **nesting**: Arrays and objects are nested 32 deep at most. Check this before you parse.
- **small-numbers**: No number in an entry or a preset is above 36,000 or below -36,000.
- **no-empty-object**: No object is empty, for it says nothing. The one exception is a framing blade, whose place in its list counts.
- **version-first**: Read `Version` before all else. If you do not know it, refuse the document for that alone.
- **whole-or-refused**: A document is taken whole or refused whole. A refusal names the field by its path in the file, such as `Lanes[0].Clips[2].StartBeat`. Fields that do not fit together are told only once each field is right by itself.

The order of keys has no meaning, so look up `Kind` before you read the rest of a Lane or a `Reaction`. The format's own fields are plain (`"Gap": 4`). `Entries`, presets and drawings are the JSON of the Stage's commands, so what works on a running Stage can be copied into a Score. There an optional field may repeat its name (`"Gap": { "Gap": 4 }`), which Unreal's `FJsonObjectConverter` reads as 0: use the reader of the commands.

## Time

All arithmetic is in doubles. Work out each moment from the start of the Show, and never add up steps.

- **beats**: A Clip, its fades and its phasers lie in beats, so a change of tempo stretches them alike. To turn a length into seconds, convert both of its ends.
- **grid**: An anchor gives the second `s` of the sound at which its beat falls. Between two anchors the time goes in proportion: `track(b) = s1 + (b - b1) * (s2 - s1) / (b2 - b1)`. After the last it goes at `Tempo`: `track(b) = s + (b - b1) * 60 / Tempo`. At an anchor's own beat, the later stretch applies.
- **show-seconds**: `seconds(b) = track(b) - track(0)`. So the sound starts `-track(0)` seconds into the Show. Before beat 0 the first stretch goes on backwards.
- **show-end**: The Show ends with the sound, whatever the Acts say. A player that goes in steps ends at the first step at or after it. Nothing later is played. If the Acts end earlier, the last one goes on.
- **anchors-in-order**, **grid-tempo**, **sound-start**, **onsets-in-order**, **sound-length**, **slow-energy**: What the Schema refuses in the music.

## Acts

- **act-order**: Acts follow one another from beat 0. The palette of an Act applies from its first beat on, without a crossing.
- **phrases**: An Act is cut into phrases of `PhraseBeats` from its start. Its end cuts the last one short.
- **drops**: From `Drop.Beat` of each phrase to its end, the energy of the crowd is `Energy + Drop.Lift`. Before it, and without a `Drop`, it is `Energy`.
- **flames-cheered**: The crowd cheers the flames of a phrase if a Clip of the flames starts on its first beat.
- **drop-in-phrase**, **drop-lift**, **acts-length**, **one-act-id**: What the Schema refuses in the Acts.

## Which Clip plays

- **clip-span**: A Clip plays while `S <= b < E`.
- **one-beat**: Two beats of a Lane less than 0.002 apart are one, so three decimals are enough for a triplet. If a Clip ends that close to the start of the next, it ends exactly there.
- **clip-clock**: A Clip has its own clock, `c = b - S + OffsetBeats`. Each phaser, swing and cycle in it counts from `c = 0`. What has a speed in seconds runs on `seconds(b) - seconds(S - OffsetBeats)`. So a Clip that is moved plays the same. If one is cut at `b`, the second half gets the offset `b - S + OffsetBeats`.
- **clips-in-order**, **clip-in-show**, **fades-in-clip**, **one-clip-id**, **clip-count**: What the Schema refuses in the place of Clips.

## What the Stage shows at a beat

- **pure-moment**: The result depends on the music, the Score and the beat alone, never on how the player came there. If the Programmer holds the clock, all here holds.
- **order**: Start at rest. Take the Lanes in the order of the file. For each, work out the entries of its Clip, scale their light by its reaction, and fade that over what is below. After the last Lane come the Marks, the performer's Key light, the Programmer, the flicker limit and the mechanics.
- **rest**: What no Clip sets is at rest:

|                  | At rest                                                                                                           |
| ---------------- | ----------------------------------------------------------------------------------------------------------------- |
| Heads            | `Shutter`, `MoveSpeed` and `Iris` 1, `Zoom` 6, `FocusDistance` 20, `ShutterMode` Steady, `Prism` None, all else 0 |
| Lasers           | `Color` black, `Pattern` Line, `Beams` 1, `Fill` 1, all else 0                                                    |
| Strobes          | `Color` white, `Mode` Steady, `Segments` 4095, `FlashSeconds` 0.05, `Density` 0.05, all else 0                    |
| Pixel lines      | `Color` white, `SecondColor` black, `Source` Plain, `Length` 8, `Speed` 20, `Tail` 0.5, all else 0                |
| Trusses          | the height that the Rig hangs them at, `Tilt` and `Travel` 0                                                      |
| Screens, effects | black, off                                                                                                        |

### Entries

- **entries**: The entries of a Clip apply in order, channel by channel. A later one replaces the base (`Values` or `Phaser`) and the `Swing` of a channel together. One with a `Swing` alone keeps the base.
- **places**: Each head has a place `p` of `n`. Without a selection, that is its index among those the entry names. With one, its number is its index, its line or its cell, by `Order`. It is picked if `number >= Offset` and `(number - Offset) % Every = 0`. Then `q = floor((number - Offset) / Every / Blocks)`, and `m` is one more than the greatest `q`. A wing has `n = ceil(m / Wings)` places, and `p = q % n`. In every second wing, `p` counts back from its last head, and the head is mirrored. Last, `Groups` makes it `p % Groups` of `min(n, Groups)`.
- **spread**: `k` values lie over the places at `x = p * (k - 1) / (n - 1)`, or 0 if `n = 1`, in proportion between two neighbours. With `bIsStepped`, and for whole numbers, the value is number `floor(p * k / n)`.
- **phase**: With the phases `f` and `l`, a place runs `d = f/360 + (l - f)/360 * p / g` passes behind. `g` is `n` if `(l - f)/360` is a whole number other than 0, and else `n - 1`. One phase is both. If `g` is 0, `d = f/360`.
- **phaser**: `t = c / Beats - d` and `x = (t - floor(t)) * W`, where `W` is the sum of the widths. `x` falls in a step, and `u` is the share of that step that has passed. The value goes from the step before to this one by `min(u / Transition, 1)`, or by 1 if `Transition` is 0. Before the first step is the last. Whole numbers take the value of the step.
- **swing**: A swing adds to the base of the Clip, or to what is below if the Clip has none. The sum is held within the range of the channel.
- **mirrored**: On a mirrored head, `bIsPanMirrored` negates `Pan`, base and swing. `bIsTiltMirrored` negates a projector's `Tilt`, but only the swing of a head's.
- **colour**: A head's `Color` sets its three flags, and a flag beside it in the entry wins. With `h` the brightest channel, a flag is `min((1 - channel / h) / 0.98, 1)`: `Cyan` from red, `Magenta` from green, `Yellow` from blue. Black gives 0 for all. Phasers and spreads blend colours in linear RGB, before this.
- **names**: A preset or a drawing is the one that the Score brings, never one stored on the Desk. `Key` and `Accent` are the palette of the Act at `b`. Capitals do not matter.
- **known-names**, **palette-names**, **one-name-once**, **lane-group**, **one-lane-per-effect**, **one-confetti-shot**, **laser-lane**, **picture-budget**, **clip-crossing**, **cut-has-no-fade**, **clip-resync**: What the Schema refuses in Lanes, entries and presets.

### Reaction

A reaction scales the light of a Clip by `r`: `Dimmer` for heads, `Level` for lasers and Pixel lines, `Intensity` and `Plates` for Strobes, and the light of a picture. It scales the value of the channel, so a head's light goes by the square of `r`.

- **onset-beat**: An Onset falls on the beat `o` where `track(o) = Seconds`.
- **onset-in-clip**: An Onset up to 10 ms before `S` or `E` counts as on it. One on `S` is in the Clip, one on `E` is not.
- **strike**: `r` is the greatest `Strength * (1 - (b - o) / RingBeats)` of the Onsets of the kind with `o <= b < o + RingBeats`, or 0. Onsets before the Clip count.
- **strike-without-onset**: If no Onset of the kind lies within the Clip, `r = 1` all through it.
- **step**: `i` is the number of Onsets of the kind up to `b` and more than 10 ms after `c = 0`. Each phaser and swing of `K` steps stands on step `(i - floor(d * K + 0.5)) mod K`, never below 0. `Beats`, `Width` and `Transition` are not read.
- **energy**: At `t` seconds of the sound, the energy is at `x = t / LengthSeconds * (N - 1)` of its `N` values, held within them, in proportion between two. `r = QuietLevel + (LoudLevel - QuietLevel) * energy`.
- **reaction-has-light**, **step-has-phaser**: What the Schema refuses. A step of a screen preset without a phaser does nothing.

### Fade

- **fade**: `w = min((b - S) / FadeInBeats, (E - b) / FadeOutBeats, 1)`, where a fade of 0 beats counts as 1. A channel shows `from + (value - from) * w`, and `from` is what is below. A head's colours fade as flags, others in linear RGB.
- **fade-from-clip-before**: If the Clip before ends on `S` (**one-beat**) and has no fade out, it plays on past its end, on its own clock, until the fade in is over. Until then `from` is that Clip over what is below. A channel that only it sets goes to what is below.
- **steps-in-a-fade**: These do not blend and are the Clip's from `S` to `E`: `ShutterMode`, `StrobeRate`, `Prism`, all wheels and speeds, `Beams`, `Pattern`, and each field of a Strobe or a Pixel line but its light and colours.
- **dark-below**: If `from` has no light at `S`, only the light fades in, and all else is the Clip's at once. If what is below has none at `E`, only the light fades out. So a head does not sweep as its light comes up. A head has no light if `Dimmer` or `Shutter` is 0.
- **mark**: While no playing Clip sets the `Dimmer` of a head, its `Pan` and `Tilt` are those at the start of the next Clip that does. After the last such Clip they are what the Lanes give.
- **truss-target**: The pose of a truss is where its hoists go to. They take their time.

## Screens and effects

- **picture-order**: On a panel, a later entry covers an earlier one, and a Clip covers what is below. `r` scales a picture over black.
- **picture-crossing**: A picture comes in by its `Crossing`, whose progress is `(b - S) / FadeInBeats`, over `from`. It goes out as a fade, in linear light.
- **effect-span**: The devices of an effect run from `S` to `E`.
- **key-light**: Two of the Flown heads carry the performer's Key light. A Clip counts them in its places but does not change them.

## What only the Stage can refuse

- **stage-refuses**: A drawing whose SVG it cannot read or that needs more than one picture; pictures of several Lanes that are too many together; an effect that lasts longer than its device; and a selection that picks no head.

A Score may have more or fewer beats than its Track, on purpose: a corrected Grid keeps the Score.

## Identity and changes

- **document-id**: The ID of a document is the SHA-256 of its bytes as they are served, in small hexadecimal digits. The same content with other spaces has another ID. `Track` in both documents is the ID of the sound.
- **same-track**: A Score is refused over the music of another Track.
- **clip-identity**: A Clip keeps its ID if it is moved, trimmed or changed. If it is cut, the first half keeps the ID. A copy gets a new one. So a player that keeps prepared Clips compares their content, never the ID alone.
- **hand-mark**: A program that writes Scores leaves a Clip with `bIsChangedByHand` as it is, and the presets and drawings that it names.
- **renumbered-beats**: To halve or double the tempo, or to move beat 0, changes what each number of beats means. It is one change to both documents.

## Versions

- **version**: The version of a document goes up if a reader of the old one could refuse or misread the new one. That is each change to a field, a limit, a formula or a resting value, here or in the commands, and to how the Rig numbers its lights. [A test](tests/files/format-fingerprint.test.ts) fails if the fields change without it. Until version 1 is released, it changes in place.
- **version-conversion**: A player knows one version. The program that keeps the documents converts old ones, and refuses newer ones.
