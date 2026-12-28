# The roof's lights: a strobe field and pixel lines on the Rigging grid

A proposal for the issues #2771 (the strobe field) and #2772 (the pixel lines), from the stage's own code and design sheet as they stand on 23 December 2026 (`6c64fec12`, with the confetti cannons as `perihelion/smoke-confetti` has them) and from two research notes, `roof-strobes.md` and `pixel-lines.md`. Nothing here was built or rendered: every light level, count of what a View sees and cost is worked out, and marked where it is an **Estimate**. Positions are the stage plan's, metres, (x, y, z).

## The proposal in short

- **56 strobes** on the seven beams at x 0, ±12, ±24 and ±36: eight rows from z 4 to 63.5, 8.5 m apart, each strobe 12 m from the next across the hall, turned 20° toward the back of the hall.
- **638 m of pixel tube** in eight lines under the beams at x ±6, ±18, ±30 and ±42, at y 22.26. They take the place of the six spine LEDs that hang there now.
- **The two never meet:** strobes on every second beam, lines on the others, the strobes 1.2 m higher.
- **24 lights carry the flash and 30 the lines**, all of them hidden while dark; every face is drawn as its cells and lights nothing by itself.
- **The Score flashes the whole field six times in 90 seconds**, all in the drop, and never faster than once a beat.

## What the roof holds today

| What                        | Where                                                                                                                                                    | From                                       |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Rigging grid                | 15 beams at x = 6 j, j = −7 to 7, underside y 24.0, .3 m wide, along the whole hall                                                                      | `HallLayout::RiggingBeams`                 |
| Roof trusses                | z −14 to 66 every 8 m, y 22.70 to 23.30, on slings from the odd beams (x ±6, ±18, ±30, ±42)                                                              | `VenueLayout`, `RoofTrussSlings`           |
| Carrier beams               | z −12, −8, −5.2, −3.11, −1.36, .39, 3, 7.74, 17, 31, 39, 43.74, 49, 57, 61.74 and 69; y 22.79 to 23.21, on rods from the even beams (x 0, ±12, ±24, ±36) | `VenueLayout::Carriers`, `CarrierRods`     |
| Hoists of the Flown battens | z 7.74 and 43.74 at x ±1, ±9, ±11, ±19, ±21, ±29; z 25.74 and 61.74 at x ±6, ±14, ±16, ±24; bodies y 22.34 to 22.7, a chain bag down to 22.18            | `VenueLayout::Hoists`, `RiggingModels.cpp` |
| Hoists of the Rails         | x 10 i ± 4 for i = −3 to 3, z 2.14, .39, −1.36 and −3.11                                                                                                 | the same                                   |
| Flown battens               | banks at z 8, 26, 44, 62; between y 9 and 17.5 over the show, so everything here hangs above them                                                        | `Score/Trusses.cpp`                        |
| Baffles                     | z −12, −5.2 and 1.6, x ±32.5; the third from y 20.96 to 23.52 when it is down                                                                            | `VenueLayout::Baffles`                     |
| Spine LEDs                  | x ±6, ±18, ±30, z 28 to 70, y 22.255: lensed battens drawn at 20,000 nits, chasing in the act's colours, which no command reaches                        | `VenueLayout::Spines`, `StageSpineLed`     |
| Confetti cannons (#2750)    | under the roof trusses at z 2, 10 and 18, x ±7 and ±21, couplers at y 22.74, aimed down the hall and 20° down                                            | `ConfettiCannons.cpp` on its branch        |
| Working light               | lamps under the catwalks at y 25.4, over the grid, dark in a Show                                                                                        | `HallLayout::HouseLights`                  |
| Washes                      | canopies at y 14.9 to 16.4, z 17 to 69, on two rods each at .42 of their length                                                                          | `VenueLayout::Washes`                      |

- **"Nothing that lights" is not quite so.** The issues say the grid carries no light; the six spine LEDs hang from it on wires and shine through the whole Show. Two sets of lines on the same beams would be one too many (question 1).
- **What the Views see of the roof decides what is worth drawing.** Worked out by rays against the roof trusses, carrier beams, battens, washes, baffles and PA as boxes, for the layout below:

  | View                | Tubes seen, of 638 | Strobes' faces seen, of 56 | What it sees                         |
  | ------------------- | ------------------ | -------------------------- | ------------------------------------ |
  | Floor, acts 0 to 3  | 58 to 74           | 5                          | the lines over the stage, z −13 to 9 |
  | Floor, acts 4 and 5 | 133 to 144         | 14                         | the same and on to z 36              |
  | In crowd            | 20 to 50           | 0, in acts 4 and 5 5       | the lines over the stage             |
  | Crane               | 96 to 117          | 7 to 12                    | the lines as far as z 27             |
  | Booth               | 142 to 214         | 7 to 11                    | the back half, z 42 on               |
  | Hall                | 165 to 250         | 9 to 19                    | both, over the whole audience        |
  | Front row           | 152 to 162         | 0 to 4                     | the back half                        |
  | Stage               | 0                  | 0                          | none                                 |

- **So the field is seen as light far more than as lamps**, and the lines must reach upstage over the platform, or the Floor never sees one.

## The strobe field

### Where each hangs

- **Columns:** x −36, −24, −12, 0, 12, 24 and 36, numbered 0 to 6 from house left.
- **Rows:** z 4, 12.5, 21, 29.5, 38, 46.5, 55 and 63.5, numbered 0 to 7 from the stage. A strobe's index is 7 × row + column, 0 to 55.
- **Height:** the bracket on two beam clamps under the flange at y 24.0, the tilt axis at y 23.60, the lens at about 23.45. The lowest point stays 13 cm over the roof trusses' top, and no truss is within 2 m.
- **Turned** with its long side across the hall and its face 20° from straight down toward the back of the hall, so it lights faces and not only crowns, and nobody who faces the stage has it behind them. The angle is one number for all; no motor moves it in this piece (question 6).
- **On each:** a safety cable round the beam, power and data looped from strobe to strobe along the beam.

### Why so

- **The even beams**, since the lines take the odd ones, where the spine LEDs' clamps and wires hang already; a strobe over a line would throw the line's shadow on the crowd.
- **8.5 m** is the even pitch from the stage's lip to the back rows that keeps the most room to every roof truss, carrier beam and rod (of the pitches from 7 to 10 m, half a metre apart): .79 m to the nearest carrier's flange, 1.0 m to a rod, 1.76 m to a hoist, 5.6 m to a cannon. The 8 m of the trusses would put a row on the carrier at z 61.74.
- **12 m** is no gap: one strobe's fan is 60 m wide on the crowd, so every place is lit from several columns.
- **56** is what such shows own: 62 over the trusses of a London arena, 64 in a mother grid with 52 more on audience trusses ([How many hang over a crowd](roof-strobes.md#how-many-hang-over-a-crowd)).
- **The outer columns at ±36 are trimmed**, as a crew sets it: their bars at .3 and their plates in white beside them. They hang 3 to 11 m over the upper tiers, where a full bar would be six times as bright as on the floor, and where its narrow fan falls in stripes that the plates' wide light fills.

### What a full hit gives

**Inference**, from 47,000 lm a bar in a fan of 110° × 35° and 20,000 lm a pair of plates, 2.4 million lm in all, without what the battens, the washes and the balconies above one another shade:

| Where                            | Light from above, lx | On faces turned to the stage (floor) or the hall (stands), lx |
| -------------------------------- | -------------------- | ------------------------------------------------------------- |
| Floor at z 8, middle and side    | 270 and 190          | 50 and 30                                                     |
| Floor at z 20                    | 400 and 280          | 170 and 110                                                   |
| Floor at z 50                    | 490 and 330          | 170 and 120                                                   |
| First balcony, front row         | 210 to 350           | 90 to 160                                                     |
| Upper tier, sixth row            | 130 to 410           | 20 to 120                                                     |
| Upper tier, twelfth and last row | 40 to 220, 7 to 20   | 40 to 230, 20 to 55                                           |
| The performer                    | none                 | none                                                          |
| In crowd's and the Floor's lens  |                      | 180 and 185                                                   |

- **In the picture:** clothes at 20 to 30 nits and faces at 10 to 20 where the Floor View's white stands at 60: a room lit like a face in the wall's light, for one or two frames, out of a hall at a tenth of a nit and less. No View's exposure changes for it, as decision 18 has it for hits.
- **The last three rows of the upper tiers** stay dim: they sit 3 m under the grid's height and outside every fan. A real hall's do too, and no View looks at them.
- **One row** lights a stripe across the whole hall from its own depth to 17 m behind it, brightest 5 m behind, so a chase from row to row is a band of light that runs over the crowd.

## The pixel lines

### Where each runs

- **Lines:** x −42, −30, −18, −6, 6, 18, 30 and 42, numbered 0 to 7 from house left; the tube's middle at y 22.26, where the spine LEDs hang now.
- **Along the hall:** the inner six from z −13.5 to 73.5, the outer two from z 8.5 to 73.5, since the drapes hang under those beams before that. In lengths of 1.000 m, butted.
- **Left out, a length each**, so that no tube goes through anything:

  | Lines         | Lengths left out                                                  | For                                                |
  | ------------- | ----------------------------------------------------------------- | -------------------------------------------------- |
  | x ±6          | z −.5 to .5, .5 to 1.5 and 1.5 to 2.5; 25.5 to 26.5; 61.5 to 62.5 | hoists at z .39, 25.74 and 61.74; the third baffle |
  | x ±18 and ±30 | z 1.5 to 2.5                                                      | the third baffle's cloth at z 1.6                  |
  | x ±42         | none                                                              |                                                    |

- **Count:** 2 × 82 + 4 × 86 + 2 × 65 = 638 lengths, 638 m, 31,900 pixels.
- **Hung** on a rail from the beam's clamps by wires every 3 m or so, clear of every carrier beam and roof truss they pass, as `SpineWireDepths` keeps today's; a feed cable drops into each line every 20 m.

### Why so

- **Under the steel, not at the beams.** At y 23.62, right under the beams, the roof trusses and the sixteen carrier beams hide half of what a View would see: the Floor would see 36 to 43 m in place of 68 to 84. At y 22.26 the lines hang below all of it and the steel stands dark above them.
- **Along the hall**, so they run together toward the stage for whoever faces it, and the beams' own order shows. Across the hall the washes' canopies draw lines already.
- **12 m apart**, as the spine LEDs are: four pairs. Eight more on the even beams would double the light and leave no dark roof.
- **Upstage to z −13.5**, since the Floor, In crowd and most of the Crane's moves see the lines over the stage and hardly any other. In the finale the baffles hide the part behind them, as they hide the rig.

## What is a light and what is a lit face

What the stage has measured, all on the M2 Max:

- MegaLights costs 2.5 to 4 ms however many heads shine, 96 or 384, and shadows for all 498 heads .5 ms more (`research/unreal-5.9-on-apple-silicon.md`). Heads are narrow, so few cross any one pixel.
- Ten flames, which shine every way over 60 m, cost 11.5 to 15.5 ms more with shadows than without: 4.2 to 7.5 in MegaLights and 6.9 to 8 in Lumen's lighting of its scene (`EffectsPart.cpp`). A strobe is wide like a flame.
- A dark light is hidden and costs nothing. A frame takes 64 to 77 ms.

| Part                    | How                                                                                                                                                                                                                                                                                       | Cost expected (**Estimate**)                                 | What the eye loses                                                                               |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Strobes' bodies         | one Nanite mesh, 56 instances, opaque, in the ray-traced scene                                                                                                                                                                                                                            | under .1 ms                                                  | nothing                                                                                          |
| Strobes' faces          | a flat plane a strobe, not Nanite so that its cells can fade to their mean with distance (decision 5), its 12 cells and the plates' cells from each instance's own values; lights nothing itself                                                                                          | under .1 ms                                                  | the bar is drawn at 500,000 nits and not at 2.6 million, which no View can tell                  |
| The flash               | **24 shadowed spot lights**, three a row: one for the columns −12, 0 and 12, one for each side's −36 and −24 or 24 and 36. Each a source as long as its strobes stand apart, with the fan as an IES profile, its flux the sum of theirs: 141,000 lm in the middle and 81,100 at each side | 0 dark; 4 to 8 ms in the frames of a flash, under 2 s a Show | which of three strobes a shadow comes from; a single strobe's light comes from its zone's middle |
| The flash in the haze   | the same 24 lights in the engine's volumetric fog, whose history is dropped in the frames in which the light changes, as `FFogHistory` does for the flames (#2538)                                                                                                                        | in the above                                                 | fine wisps, which the fog's cells do not hold; a flash is too short to read them                 |
| The flash off the crowd | none by Lumen: the lights are kept out of its scene (`IndirectLightingIntensity` 0, which `LumenSceneDirectLighting.cpp` skips). It gathers over many frames, so a flash would arrive late and hang on after it                                                                           | saves the 7 to 8 ms                                          | about one nit on the roof steel, six stops under white                                           |
| Tubes                   | one mesh of a length, 638 instances, not Nanite, since the pixels need the screen's derivatives (decision 5); one material, lights nothing itself                                                                                                                                         | under .2 ms                                                  | nothing                                                                                          |
| The lines' light        | **30 shadowed lights**, four to each long line and three to each short one, 21 m long each, their colour the mean of their pixels, kept out of Lumen's scene                                                                                                                              | 1 to 2 ms while lit                                          | a runner's light moves in steps of 21 m, softened over the 22 m to the floor                     |

- **One light a strobe** is the honest design and may be affordable. The measurement that decides: `unreal:bench` at the Floor, the Crane and In crowd, a flash held, `base` against 56, 24 and 8 lights, and each with and without Lumen. Take the most lights that stay under the budget. More lights also mean more noise in the flash's one frame, which no history smooths.
- **Budget:** nothing measurable dark, 8 ms mid-flash (a tenth of a frame), 1.5 ms for the lines. Over that, the lines' lights go to 16 before the strobes' go to 8.
- **No light without a shadow.** #2587 rules out the flames' way: unshadowed, 56 strobes would shine through every batten and screen.
- **The crowd stays out of ray tracing.** The flash lights it all the same, 7,198 people with the same 24 lights as one; it shadows itself by the traces on the screen, and the battens' and trusses' shadows fall across it by the ray-traced scene.
- **If the roof goes black in a flash:** the light the crowd returns is some 300,000 lm over the floor. One wide light facing up from the floor with that flux stands in for it, from the same frame on. Only if a capture shows the need.
- **What must be told of the flash**, or it stays dark beside a lit crowd:
  - the smoke, whose part gathers its lights itself from the heads, flames and sparks (`SmokePart.cpp`, `LightsOf`): its columns stand in the air on the drop's first hit;
  - the CO2 jets' `JetLights::HallLight`, by the field's flux;
  - the confetti is lit by the engine's lights and needs nothing.
- **The reach check.** `LightReachLayout.ush` has 512 tiles for heads and 498 heads, so 24 zones do not fit the 14 left: sixteen rows more in the texture give 64 tiles, and the cause for them is only the check, since the fog and the engine shadow the flash themselves.
- **A flash is shorter than a frame.** At 64 to 77 ms a frame, one of 50 ms can fall between two. A frame shows the strongest level the field had since the last one, and a held moment the mean of its 1/120 s, as `FixtureOptics::StrobeLevel` takes it for the heads; what it shows stays a function of the clock and of the step.

## What the Score does with them

128 beats a minute; the six acts are 32 beats each. A **hit** is every bar at full, at its column's trim, with the outer columns' plates in white, for 50 ms.

| Beats                    | Seconds          | The strobe field                                                                                                                 | The pixel lines                                                                                                                      |
| ------------------------ | ---------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 0 to 32, opening         | 0 to 15          | dark                                                                                                                             | drawn on from the stage to the back over the first two bars to .03 of full in the act's first colour, then a slow wave once a phrase |
| 32 to 64, breakdown      | 15 to 30         | dark                                                                                                                             | .015 in the second colour; one runner of 8 m every eight beats, on one pair of lines after another, away from the stage              |
| 64 to 84, build          | 30 to 39.4       | dark                                                                                                                             | .03 to .08; runners toward the stage, one every four beats, then every two                                                           |
| 84, 88 and 90            | 39.4 to 43.1     | three chases from the stage to the back, over four, two and two beats, at .1, .15 and .25                                        | .1, a runner a beat                                                                                                                  |
| 91 to 93                 | 42.7 to 43.6     | a sparkle, at most three strobes at once                                                                                         | the same                                                                                                                             |
| 93 to 96, the breath     | 43.6 to 45       | dark                                                                                                                             | drawn off from the back to the stage: the roof breathes in                                                                           |
| **96, 97, 98, the drop** | 45, 45.5, 45.9   | **three hits**, the first with the columns' accent, the smoke's columns and the confetti's shot; the first with a tail of 200 ms | struck to .4 with the first, falling to .08 over a beat                                                                              |
| 104, 112, 120            | 48.8, 52.5, 56.3 | one hit each, with the gap columns' accents, at .8, 1 and .6                                                                     | .08 and a runner a beat away from the stage; under the act's two cues they carry the screens' picture at .15                         |
| 116                      | 54.4             | a chase from both sides to the middle over two beats, at .3                                                                      |                                                                                                                                      |
| 128 to 192, finale       | 60 to 90         | dark                                                                                                                             | .02, still, in the finale's two colours; over the last bar drawn off toward the back                                                 |

- **Six hits** in 90 seconds, all white, all in the drop. A designer keeps the full white hit for a couple of moments a show, and the note's sources say so.
- **A build by how many and how wide, never by how fast:** a rate that rises into the drop is the common way and the one the limit forbids.
- **The count holds**, by hand: in any one second three flashes at most (96, 97, 98), in any five seconds five (88, 90, 96, 97, 98). `Perihelion.Programme` counts it over the whole room, heads, field and lines in lumens, where it counts the heads today.
- **The kick** stays out of both. Decision 15 gives it to the LED strips alone, by a fifth; a line may join them by no more.
- **Nothing of it moves a camera's or an eye's exposure:** the field stays out of the brightness `FExposureRides` follows.

### Lines and screens

- **The picture runs on over the roof.** The LED canvas is defined over its whole plane, so a line can read it anywhere. A tube's place (x, z) reads the canvas at (x / 2, 10.4 + 7.6 s), s from 0 at the stage's end to 1 at the back: the wall's middle and upper half laid over the hall from the stage to the back, twice its size across, so the outer lines carry the outer wings' part.
- **What comes through:** the rings' pulse as bands that run back, the diagonals as runners, the wipe as lines that light one pair after another, the corona's drift as slow cloud. Its filaments and the wave are too fine or too narrow for eight lines.
- **What fits now:** the wall's part of the screens' texture (`StageScreenAtlas.ush`), read by the tubes' material at the footprint of a pixel, as a source beside the runner and the wave. Only the wall's own picture is there to read, so the lines carry that and not the outer wings' part.

## What the API needs

Two functions beside the ten, in the form of `SetLasers`: entries that name their lights and carry optional fields, a field left out keeping what was held. Two new channels to `Release`, `Strobes` and `PixelLines`, two new sources in the state, and the API's version raised by one over what #2750 leaves (4).

| Function        | Names                                                                                                | Fields (range, default)                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SetStrobes`    | the whole field, a `Row` (0 to 7), a `Column` (0 to 6), both for one strobe, or an `Index` (0 to 55) | `Intensity` (0 to 1) of the bar and `Plates` (0 to 1) with a `Color`; `Mode` (steady, flash, sparkle); `Rate` (0 to 3 flashes a second); `FlashSeconds` (.007 to .65; .05); `TailSeconds` (0 to 1; 0); `SpreadAlong` and `SpreadAcross` (−4 to 4 beats: how much later the last row or column flashes than the first, which is the chase); `Density` (0 to .05: the share of the field a sparkle lights at once); `Segments` (which of the 12) |
| `SetPixelLines` | all, or a `Line` (0 to 7), and a stretch of it `From` and `To` (0 at the stage to 1 at the back)     | `Level` (0 to 1), `Color`, `SecondColor`; `Source` (plain, wave, runner, screens); `Length` (.1 to 87 m), `Spacing` (0 to 87 m) and `Speed` (−60 to 60 m/s, away from the stage above 0) of a runner or a wave; `Tail` (0 to 1); `Drawn` (0 to 1: how far the line is drawn on, from its `From`)                                                                                                                                               |

- **Movement is a function of the show's clock**, in the shader and in C++ from one file, so a held moment holds, the zone lights know their mean, and the Director sends a look and not a stream of steps.
- **`Intensity` follows a square law** as a `Dimmer` does, or it follows none and the page says so. The square law keeps one meaning of a half across the desk.

### The limit on flicker

- **The rule:** a flash is a rise and a fall of the roof's light, strobes and lines together, by a tenth of the field's full light. From the start of one to the start of the next at least 334 ms pass, wherever the flashes came from; at most five start in any five seconds. The first is ITU-R BT.1702-3's own measure, which holds however bright and large the flash is; the second is decision 15's, from the same recommendation's warning about flashing that lasts longer than five seconds.
- **What it does:** it sits behind the desk, after the Score and the Programmer. A flash that comes too soon is left out whole, never delayed, so what is left stays on the beat. A sparkle and a chase pass, since the light in the room holds or rises once.
- **On by default, and read** in `GetState`: `MostFlashesASecond` (3), `MostFlashesInFiveSeconds` (5) and whether the limit held one back since the last read. No Remote Control command lifts it.
- **Specs:** a Programmer who asks for 16 flashes a second gets three; two halves of the field set out of step count as one room; no seam at the Show's loop.
- **Not covered today:** the heads' own `StrobeRate` runs to 20 a second on all 498 at once, with no limit, over Remote Control (question 3).

## The glossary's terms

In the glossary's form, to go under "The place" and "The desk":

**Strobe field**:
The fifty-six **Strobes** under the **Rigging grid**, eight rows of seven over the whole audience, that the **Score** fires together, by row, by column or singly.
_Avoid_: Strobe wall, blinders, matrix

**Strobe**:
One lamp of the **Strobe field**: a white bar of twelve segments between two plates of colour, on a fixed bracket. It is no **Fixture**: it has no **Pan**, no **Zoom** and no beam.
_Avoid_: Strobe (for a **Fixture**'s flashing **Shutter**), blinder, flasher

**Flash**:
One rise and fall of a **Strobe**'s light, full at once and gone at once, or with a tail where the **Cue** asks for one.
_Avoid_: Pulse, blink, hit (outside the code)

**Pixel line**:
One of eight lines of light along the **Hall** under the **Rigging grid**, from over the **Stage** to the back, that carry colour and movement along their length.
_Avoid_: Spine, LED strip (the **Rails**' and the balconies'), beam (the **Rigging grid**'s)

**Pixel tube**:
One metre of a **Pixel line**: a profile with fifty pixels under a round diffuser.
_Avoid_: Batten (a **Flown batten**), neon, bar

**Runner**:
A lit stretch that travels along a **Pixel line**.
_Avoid_: Chase (which goes from one lamp to the next), pulse, comet

**Flicker limit**:
How often the roof's light may flash: three times in any second and five in any five, held behind the **Desk** whatever asks for more.
_Avoid_: Safety mode, epilepsy filter

- **To change with them:** the **Rigging grid**'s entry (it now carries lamps of its own), **Accent** and **Shutter**, whose _Avoid_ lists use the word strobe, and the docs' page on the Rig, which tells a reader there is no separate strobe to look for.

## Which decisions they touch

| Decision                                        | How                                                                                                                                                                              |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 5, no screen-space derivatives on Nanite        | kept: the tubes' faces are not Nanite                                                                                                                                            |
| 12, every LED surface one panel                 | kept in spirit: the lines are another product with a pitch of its own, 20 mm beside 22.7; their pixels resolve and merge by the same rule (`StageDiodes`)                        |
| 14, light ends at the first solid thing (#2587) | holds for both; the reach texture grows for the check                                                                                                                            |
| 15, the programme                               | "No cue strobes" becomes: none but the field's hits, on the accents' beats; the three and the five hold for the whole room; two more accents (97 and 98)                         |
| 17, the hall                                    | the spine LEDs go; the wires and clamps stay for the lines                                                                                                                       |
| 18, exposure                                    | kept: no View answers a hit; the 500,000 nits bound the bars' faces                                                                                                              |
| 19, one air                                     | kept: the flash is in the fog by the effects' way, with the haze's own density                                                                                                   |
| 22, the crowd out of ray tracing                | kept                                                                                                                                                                             |
| 23, smoke and confetti (on its branch)          | the smoke takes the flash as a light; the first hit falls on the shot                                                                                                            |
| ADR 0037, ten functions                         | twelve, both guarded the same way                                                                                                                                                |
| The design sheet                                | the counts (a), the hall (b), the surfaces (d), light and air (e), the show (g); a new decision for the field and the lines with the measurement that chose the number of lights |

## Questions for the owner

1. **Do the pixel lines replace the six spine LEDs?** Recommended: yes. They hang on the same beams, cannot be programmed, and at 20,000 nits would outshine the lines beside them. The two at x ±6 also run through the chains of two hoists at z 61.74.
2. **Is the flicker limit fixed?** Recommended: yes, three a second and five in five seconds, on every machine and not only in a headset, readable and not to be lifted over Remote Control. The British guide's four a second would be the most to allow if a Show for screens ever asked.
3. **Should the limit take in the moving heads' shutters too?** Recommended: yes, as its own issue, since a Director can flash all 498 heads twenty times a second today, which is worse than anything the field could do.
4. **White hits, or coloured ones?** Recommended: white from the bars; the plates' colour for slow glows and as a tint a Director may add. White is what reads as a strobe, and the act's colours come from everything else.
5. **The Floor and In crowd hardly see the roof.** Recommended: leave both Views as they are and judge the roof at the Crane and the Hall, and at In crowd with the head tilted up 25° (`SetView`'s `Pitch`), which a person at a show does at the drop. A View that looks up would be a decision of its own.
6. **Do the strobes tilt by motor?** Recommended: not now. Real ones do, over 180°, but nobody sees them move in the dark, and one angle serves every cue above.
7. **The outer lines at x ±42**, three to four metres over the heads of the upper tiers' back rows. Recommended: keep them; they carry the pattern over the Stands and cost a fifth of the tubes.
8. **A warning before the first Show.** The British guide asks for one at the entrance. Recommended: a line on the Director's start screen and in the docs, filed as its own issue.
