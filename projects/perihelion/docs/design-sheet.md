# Perihelion: the design sheet

What the stage is, in numbers, and the decisions that shaped it: the design sheet says what a thing is, and the engine's own system for each job builds it ([ADR 0038](adr/0038-the-stage-is-built-with-the-engines-own-systems.md)). A decision that changes while building is changed here in the same pull request.

## 0. How to read the design sheet

- **What, never how.** The sheet says what a designer hands over: what stands where, how large, what shape, what finish and colour, how the show moves, how it looks from the seven Views. How Unreal produces it is decided while building; an algorithm is on the sheet only where it is the design itself (a screen's pattern, the choreography's timing).
- **The design sheet is the single place for its numbers.** Section 1 writes each measurement once, in the stage plan's frame. Code takes the number from here and names it by what it is.
- **The Score's sample is design data.** The rig's plot and the Score's cues, colours, effects and lasers at given moments are kept in `apps/stage/Source/Perihelion/Private/Tests/DesignSample.tsv`, the expected values of the show's Specs, with tolerances a viewer could see.

## 1. The design sheet

**The stage plan's frame.** Metres; x across the stage to the audience's right, y up, z toward the audience; x = 0 on the centre line, y = 0 on the hall floor, z = 0 the plan's zero line, 16.9 m downstage of the LED wall. `StageSpace` converts it to Unreal's world. Angles are degrees, with the radians beside them where a number is a round one in radians. Colours are given in sRGB hex, and become linear through `FLinearColor::FromSRGBColor`.

## The parts of the sheet

Section 1 and the decisions lie in one file per topic. A section keeps its letter and a decision its number, by which code and documents name them.

| Part                                                               | Sections      | Decisions      |
| ------------------------------------------------------------------ | ------------- | -------------- |
| [The stage structure](design-sheet/structure.md)                   | (b)           | 11, 12, 13     |
| [The hall](design-sheet/hall.md)                                   | (b), the hall | 17             |
| [Props, finishes and surfaces](design-sheet/props-and-finishes.md) | (c), (d)      | 3, 5           |
| [Light, air and effects](design-sheet/light-and-air.md)            | (e)           | 19             |
| [The effect devices](design-sheet/effect-devices.md)               | none          | 16, 23         |
| [The lights under the roof](design-sheet/roof-lights.md)           | none          | 24, 25         |
| [Lasers](design-sheet/lasers.md)                                   | none          | 14             |
| [The crowd and the performer](design-sheet/crowd-and-performer.md) | (f)           | 2, 20, 22      |
| [The show](design-sheet/show.md)                                   | (g)           | none           |
| [How the show is programmed](design-sheet/programme.md)            | none          | 15             |
| [The Views and their cameras](design-sheet/views.md)               | (h)           | 6, 7, 18, 21   |
| [The Opening](design-sheet/opening.md)                             | none          | 26             |
| [The Opening's name](design-sheet/opening-name.md)                 | none          | 26             |
| [Sound](design-sheet/sound.md)                                     | (i)           | 27             |
| This file                                                          | (a)           | 1, 4, 8, 9, 10 |

## (a) Counts

- **384 fixtures** in nine groups, and the owner's 114 of the gap columns (decision 11), 498 in all:
  - group 0, apron: 55 (65 slots minus the 10 that fall on pyro positions)
  - group 1, high rear row: 65
  - group 2, rails: 7 × 7 = 49
  - group 3, side ladders: 2 × 13 = 26
  - group 4, back row: 29
  - groups 5–8, flown battens: 20 battens × 8 = 160 (banks of 6, 4, 6 and 4 battens)
  - group 9, gap columns: 114 (decision 11)
- **The rest:**

| Item                     | Count                                                                                                    |
| ------------------------ | -------------------------------------------------------------------------------------------------------- |
| Laser rays               | 88: 26, 9 and 9 per projector of three mirrored banks; 26 projectors' figures on the stage (decision 14) |
| Crowd                    | 7,198 dancers: 568 near, 4,049 mid, 2,581 far; the centre aisle left free                                |
| Hoist cables             | 54                                                                                                       |
| Trusses in the main hall | 64                                                                                                       |
| Pyro jets                | 10, with 32 sparks each                                                                                  |
| CO2 jets                 | 6                                                                                                        |
| Smoke machines           | 12: 6 vertical foggers, 4 fan generators, 2 fog machines (decision 23)                                   |
| Confetti cannons         | 12 of two barrels, 500,000 pieces in their one shot (decision 23)                                        |
| Dust motes               | about 79,000 in the beams' air                                                                           |
| Strobes under the roof   | 56: 8 rows of 7 (decision 24)                                                                            |
| Pixel lines              | 7, of 482 tubes a metre long: 24,100 pixels (decision 25)                                                |

## 2. Why it is built so

- **Every Fixture casts ray-traced shadows**, so no light passes through what stands in its way: with MegaLights that costs .5 ms a frame more than shadows for the 16 nearest the view.
- **A head's shaft is an additive cone** that integrates along each view ray what the haze scatters out of the beam. The lights' own scattering in the fog, the cheaper design it was measured against, is coarser by the fog's froxels and blind to gobos (`Perihelion.RigLights.FogShafts 1` shows it).
- **Smoke and confetti have passes of the stage's own**, since no system of the engine does either: its fog has cells metres long, and its particles cannot put half a million pieces back where they were when the show jumps.
- **No surface lights itself**: light comes from lights and Lumen, and emissive screens light the hall through Lumen.
- **What the real effect devices look like** is in [`research/effect-devices.md`](research/effect-devices.md).

## Decision 1

**One fixture, fully detailed.** All 498 heads are the detailed moving head of section 1(c), Nanite, with no swap to a simpler model near the camera.

## Decision 4

**Moving parts.** One scene component per rail and batten, set each tick; the heads' base, yoke and head as three instanced meshes updated in one batch per frame; one movable spot light per head.

## Decision 8

**The stage actor is the director object.** Remote Control has no preset; it reaches the stage actor's functions (ADR 0037).

## Decision 9

**The design sample is data.** The Score's expected values at given moments stay in one file beside the Specs that read them (`Private/Tests/DesignSample.tsv`, decision 15), never recomputed by the code under test; a change of the design changes the file in the same change.

## Decision 10

**Determinism.** Everything that moves follows the show clock, randomness comes from fixed seeds, and the transport is set from the command line.
