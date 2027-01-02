# The format of the music and the Score

A Show over a Track is two JSON documents: the music of the Track, which is measured, and the Score, which is written. This specification says what they mean and how a player works out what the Stage shows. The fields, types and limits are in the Schemas `Music` and `Score` alone. See [`READING.md`](READING.md) to read a file, and [`WRITING.md`](WRITING.md) to write a Score.

Each rule has a name in bold. If a rule refuses a document, the message ends with its name. `examples/moments.json` has worked moments of the Grid, the Acts and single heads: a beat, the values there and the rules that give them. A player gives those values to within 0.000001.

`b` is a beat of the Show, `S` the first beat of a Clip, `L` its length and `E = S + L`. "Below" is what the Lanes before a Clip's Lane give. A lamp is a head, a laser, a Strobe or a Pixel line.

## Time

All arithmetic is in doubles. Work out each moment from the start of the Show, and never add up steps.

- **beats**: A Clip, its fades and its phasers lie in beats, so a change of tempo stretches them alike. To turn a length into seconds, convert both of its ends.
- **grid**: An anchor gives the second `s` of the sound at which its beat falls. Between two anchors the time goes in proportion: `track(b) = s1 + (b - b1) * (s2 - s1) / (b2 - b1)`. After the last it goes at `Tempo`: `track(b) = s + (b - b1) * 60 / Tempo`. At an anchor's own beat, the later stretch applies.
- **show-seconds**: `seconds(b) = track(b) - track(0)`. So the sound starts `-track(0)` seconds into the Show. Before beat 0 the first stretch goes on backwards.
- **show-end**: The Show ends with the sound, whatever the Acts say. A player that goes in steps ends at the first step at or after it. If the Acts end earlier, the last one goes on.
- **anchors-in-order**, **grid-tempo**, **sound-start**, **onsets-in-order**, **sound-length**, **slow-energy**: What the Schema refuses in the music.

## Acts

- **act-order**: Acts follow one another from beat 0. The palette of an Act applies from its first beat on, without a crossing.
- **phrases**: An Act is cut into phrases of `PhraseBeats` from its start. Its end cuts the last one short.
- **drops**: From `Drop.Beat` of each phrase to its end, the energy of the crowd is `Energy + Drop.Lift`. Before it, and without a `Drop`, it is `Energy`.
- **flames-cheered**: The crowd cheers the flames of a phrase if a Clip of the flames starts on its first beat.
- **drop-in-phrase**, **drop-lift**, **acts-length**, **one-act-id**: What the Schema refuses in the Acts.

## Which Clip plays

- **clip-span**: A Clip plays while `S <= b < E`.
- **one-beat**: Two beats of a Lane less than 0.002 apart are one. If a Clip ends that close to the start of the next, it ends exactly there.
- **clip-clock**: A Clip has its own clock, `c = b - S + OffsetBeats`. Each phaser, swing and cycle in it counts from `c = 0`. What has a speed in seconds runs on `seconds(b) - seconds(S - OffsetBeats)`. The flashes of a Strobe do so on the clock of the Clip that sets its `Mode`, and what runs along a Pixel line on that of the Clip that sets its `Source`. So a Clip that is moved plays the same. If one is cut at `b` outside its fades, nothing changes: the second half gets the offset `b - S + OffsetBeats`, the first keeps the fade in and the second the fade out. Two halves cannot share a fade, so a cut inside one changes it.
- **clips-in-order**, **clip-in-show**, **fades-in-clip**, **one-clip-id**, **one-lane-id**, **clip-count**: What the Schema refuses in the place of Clips.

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
- **phaser**: `t = c / Beats - d` and `x = (t - floor(t)) * W`, where `W` is the sum of the widths. `x` falls in a step, which holds its start but not its end, and `u` is the share of that step that has passed. The value goes from the step before to this one by `min(u / Transition, 1)`, or by 1 if `Transition` is 0. Before the first step is the last. Whole numbers take the value of the step.
- **swing**: A swing adds to the base of the Clip, or to what is below if the Clip has none. The sum is held within the range of the channel.
- **mirrored**: On a mirrored head, `bIsPanMirrored` negates `Pan`, base and swing. `bIsTiltMirrored` negates a projector's `Tilt`, but only the swing of a head's.
- **colour**: A head's `Color` sets its three flags, and a flag beside it in the entry wins. With `h` the brightest channel, a flag is `min((1 - channel / h) / 0.98, 1)`: `Cyan` from red, `Magenta` from green, `Yellow` from blue. Black gives 0 for all. Phasers and spreads blend colours in linear RGB, before this.
- **names**: A preset or a drawing is the one that the Score brings, never one stored on the Desk. `Key` and `Accent` are the palette of the Act at `b`. A Clip that plays on past its end keeps the palette from just before its end. Capitals do not matter.
- **known-names**, **palette-names**, **one-name-once**, **lane-group**, **head-in-group**, **one-lane-per-effect**, **one-confetti-shot**, **laser-lane**, **picture-budget**, **clip-crossing**, **cut-has-no-fade**, **clip-resync**: What the Schema refuses in Lanes, entries and presets. By `picture-budget` the Stage also refuses Clips whose pictures are too many together on one panel.

### Stored positions

A stored position says where heads point, under a name. An entry of a Clip or a Look that has a `Position` in place of `Parameters` sends its heads there.

- **position**: Work out the `Pan` and `Tilt` of each head from the entries of the stored position for its group, by **entries**, **places**, **spread** and **mirrored**. These are the base of the head, as if an entry for this one head gave them as `Values`. A head or a channel that the stored position does not set stays as it was.
- **position-in-order**: A `Pan` in a later entry wins over the position, and a later `Swing` alone moves about it.
- **position-picks**: The `Selection` beside a `Position` picks heads by `Order`, `Offset` and `Every` alone. It changes neither their places nor their mirroring in the stored position.
- **position-is-still**, **position-has-group**: What the Schema refuses: a stored position that sets more than the `Values` of `Pan` and `Tilt`, stepped or not, and an entry whose group the position does not have.

### Looks

A Look stores what some or all of the Stage shows, under a name. Each of its lists is the entries for one part of the Rig. A Clip in a Lane of `Looks` plays one Look.

- **look**: The Clip plays all lists of its Look at once, on its own beats, fades, clock and reaction. For each lamp, truss and panel it is a Clip with these entries, at this place in the order.
- **look-leaves-free**: What the Look does not set comes from the other Lanes.
- **look-crossing**: The pictures of a Look come in by the `Crossing` of the Clip, or by `Cross` if it has none.
- **look-reaction**: The reaction scales all light of the Look. Its trusses do not answer.
- **look-is-set**: What the Schema refuses: a Look that sets nothing.

### Reaction

A reaction scales the light of a Clip by `r`: `Dimmer` for heads, `Level` for lasers and Pixel lines, `Intensity` and `Plates` for Strobes, and the light of a picture. It scales the value of the channel, so a head's light goes by the square of `r`.

- **onset-beat**: An Onset falls on the beat `o` where `track(o) = Seconds`.
- **strike**: `r` is the greatest `Strength * (1 - (b - o) / RingBeats)` of the Onsets of the kind with `o <= b < o + RingBeats`, or 0. Onsets before the Clip count. Those from 10 ms before `E` on do not, so at a cut they strike the second half alone. A Clip that none strikes is dark.
- **strike-without-onset**: If the whole music has no Onset of the kind, `r = 1`.
- **step**: `i` is the number of Onsets of the kind up to `b` and more than 10 ms after `c = 0`. Each phaser and swing of `K` steps stands on step `(i - floor(d * K + 0.5)) mod K`, never below 0. `Beats`, `Width` and `Transition` are not read.
- **energy**: At `t` seconds of the sound, the energy is at `x = t / LengthSeconds * (N - 1)` of its `N` values, held within them, in proportion between two. `r = QuietLevel + (LoudLevel - QuietLevel) * energy`.
- **reaction-has-light**, **step-has-phaser**: What the Schema refuses. A step of a screen preset without a phaser does nothing.

### Fade

- **fade**: `w = min(way((b - S) / FadeInBeats), way((E - b) / FadeOutBeats), 1)`, where a fade of 0 beats counts as 1. A channel shows `from + (value - from) * w`, and `from` is what is below. A head's colours fade as flags, others in linear RGB.
- **fade-ramp**: Without `FadeRampBeats`, `way(x) = x`. With it, a fade of `F` beats gathers pace over `r = min(FadeRampBeats / F, 1/2)` and loses it so at its end. Below `r`, `way(x) = r/(1-r) * k^3 * (1-k/2)` with `k = x/r`. Above `1-r`, `way(x) = 1-way(1-x)`. Between them, `way(x) = (x-r/2)/(1-r)`.
- **fade-from-clip-before**: If the Clip before ends on `S` (**one-beat**) and has no fade out, it plays on past its end, on its own clock, until the fade in is over. Until then `from` is that Clip over what is below. A channel that only it sets goes to what is below. Only such a Clip is "the Clip before" in the rules here.
- **light**: The light of a head is `Dimmer` and `Shutter`, and it has none if one of them is 0. The light of another lamp is its channels under "Reaction", and it has none if all are 0. A Clip lights a lamp if it sets its light, for a head its `Dimmer`. It does not if it only sets `Values` that are 0 for this lamp.
- **steps-in-a-fade**: These do not blend and are the Clip's from `S` to `E`: `ShutterMode`, `StrobeRate`, `Prism`, all wheels and speeds, `Beams`, `Pattern`, and each field of a Strobe or a Pixel line but its light and colours. One that only the Clip before sets goes to what is below at `S`.
- **light-left-behind**: If the Clip before lights a lamp and the Clip does not, and the lamp has no light at the end of the fade in, only the light fades. Until then all else is as `from`. So a lamp that the next Look does not have goes out as it was playing. This rule goes before **steps-in-a-fade** and **dark-below**.
- **dark-below**: If `from` has no light at `S`, only the light fades in. All else is at once what the Clip gives over what is below. If what is below has no light at `E`, only the light fades out.
- **mark**: While no Clip lights a head, its `Pan` and `Tilt` are those at the start of the next Clip that does. A Clip that plays on past its end still counts. After the last such Clip they are what the Lanes give.
- **truss-target**: The pose of a truss is where its hoists go to, in their own time. `Height` and `Tilt` move it. `Travel` moves nothing: it is what the heads of the built-in Score aim by.

## Screens and effects

- **picture-order**: On a panel, a later entry covers an earlier one, and a Clip covers what is below. `r` scales a picture over black.
- **picture-crossing**: A picture comes in by its `Crossing`, whose progress is `way((b - S) / FadeInBeats)` (**fade-ramp**), or 1 without a fade in, over `from`. It goes out as a fade, in linear light. On a panel that only the Clip before covers, that Clip's picture goes out as a fade over `FadeInBeats`.
- **effect-span**: The devices of an effect fire at `S` and stop at `E`. What they let out by then burns, flies and hangs on in its own time. The confetti cannons empty at `S`, however long the Clip lasts.
- **effect-level**: The fireballs rise with the burst and die after `E`. A `FlameLevel` is the share of their full light they give in between; without one it is 1.
- **jets-apart**: A jet that a Clip leaves out of its `JetMask` stays as the last Clip left it that had it.
- **key-light**: Two of the Flown heads carry the performer's Key light. A Clip counts them in its places but does not change them.

## What a player keeps and leaves

- **prepared-clips**: A Clip keeps its ID if it changes. So a player that keeps prepared Clips compares their content and all that they name, never the ID alone.
- **not-played**: `Song`, `ByHand`, `KeptEmpty`, each `bIsChangedByHand` and the ID of a Lane are for those who write Scores. A player checks them and shows nothing of them.
