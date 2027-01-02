# The design sheet: the Views and their cameras

## (h) Views

The seven places a person watches from, at 16:9. Yaw 0 looks upstage at the LED wall; a positive yaw turns toward the audience's left. The field of view is vertical; a person's zoom (1 to 7) divides the tangent of its half angle.

| View      | Position                                    | Pitch          | Yaw                      | Vertical field of view |
| --------- | ------------------------------------------- | -------------- | ------------------------ | ---------------------- |
| Floor     | (0, 2.58, 34); in acts 4–5 (17.3, 2.25, 32) | 11.75°; 14.04° | 0°; 43.2°                | 54°; 65°               |
| In crowd  | (0, 1.67, 27)                               | 13.75°         | 0°                       | 54°; 65° in acts 4–5   |
| Crane     | flown from mark to mark (below), z 42       | .29°           | toward the plan's origin | 54°; 65°               |
| Booth     | (0, 4.995, −5.84)                           | −9.68°         | 180°                     | 59°                    |
| Stage     | (11.11, 2.35, 5.69)                         | −11.4°         | 75.86°                   | 53°                    |
| Hall      | (−12.6, 8.32, −12.1)                        | −6.53°         | 209.79°                  | 61°                    |
| Front row | (0, 1.78, 5.76)                             | −6.02°         | 180°                     | 68°                    |

- The Crane is flown by an operator in seven moves over the built-in show, each held where it lands (decision 21):

  | Move | Seconds of the show | Lands at (x, y) | Through                                      |
  | ---- | ------------------- | --------------- | -------------------------------------------- |
  | 1    | .4 to 12.4          | (6.5, 12.4)     | the opening's first phrase and cue           |
  | 2    | 15.2 to 28.6        | (11.5, 6.4)     | the breakdown, sinking under the low battens |
  | 3    | 31.2 to 43.6        | (−3, 10.4)      | the build; it holds across the drop          |
  | 4    | 46.4 to 54.6        | (−12, 12.8)     | the drop, up and away                        |
  | 5    | 57.4 to 68.4        | (−1, 8.2)       | the way into the finale                      |
  | 6    | 71.6 to 80.2        | (−8.5, 11.4)    | the finale                                   |
  | 7    | 83 to 87.4          | (−9.5, 9)       | the last bars, sinking                       |

- Over a loaded Score the Crane flies the same seven moves in their order, over and over, each to its mark and as long as in the table:
  - **When a move begins.** On a phrase: the first one that leaves the arm 2.4 s on its mark. Every act begins with a move, so the arm waits for it where a phrase's move would not be over and held by then. Where an act begins while the arm is still on its way, the arm lands first and goes on with the next phrase.
  - **Where it starts and ends.** Where move 7 lands, which is where the Opening leaves it. Before the end it is flown home from whichever mark it holds, in 8 s or more, and stays there, so the next Track takes it up without a jump. The built-in show under a Track ends so too.
  - **Between two Tracks** it holds there, and the wander of the hands goes on.

## Decision 6

**Manual exposure.** The camera's own numbers expose the picture and nothing meters it: the engine's physical camera, auto exposure off. Each View has its exposure (decision 18); the tone curve and bloom are the post-process volume's, one for all.

## Decision 7

**Every View watches the one stage (#2672).** No View has a set, colours or a show of its own, so a View changes the camera alone and no part asks which one is watched.

## Decision 18

**Each View is exposed as its camera's operator would set it (#2715).** A show's cameras are not exposed alike: a vision engineer shades each by hand for what it frames, and rides them through the show. What practice says, with its sources, is in [`research/exposing-the-views.md`](../research/exposing-the-views.md); the numbers below are the stage's own, chosen on captures.

- **What white is.** A surface of 2^EV100 nits shows at 215 to 220 of 255, one three stops over it at 254 and four at 255; an 18 % card at 117 (a grey card captured at EV100 5.97). A face reads at a third of 2^EV100.
- **The line-ups**, all at the one shutter of 1/120 s and at f/4, so a camera keeps a stop of its iris to open by:

  | View      | Stands for                           | Is exposed for                                                 | ISO   | EV100 |
  | --------- | ------------------------------------ | -------------------------------------------------------------- | ----- | ----- |
  | Floor     | a camera on the front-of-house riser | the wall's picture, its full white three stops over, and beams | 3,200 | 5.91  |
  | In crowd  | a person                             | the same, as an eye                                            | 3,200 | 5.91  |
  | Crane     | the wide                             | the same                                                       | 3,200 | 5.91  |
  | Booth     | a camera turned on the audience      | the audience in the wall's light                               | 8,000 | 4.59  |
  | Stage     | a camera on the deck                 | the deck, the heads beside it and the front rows               | 6,400 | 4.91  |
  | Hall      | a camera high over the hall          | the audience and the building                                  | 8,000 | 4.59  |
  | Front row | a person, facing the crowd           | faces in the wall's light: 5 nits in a full look, 2 in a dark  | 6,400 | 4.91  |

- **The cameras are ridden by the Score's acts**, never by what the frame meters. They stand at their line-ups through acts 0, 2 and 3 and open a stop for the dark ones, 1 and 5; for act 4, dark but for its wall, Booth, Stage and Hall open a stop and Floor and Crane, which look at that wall, half of one. A ride opens once the dark act has begun and is over before a bright one does (it starts eight beats ahead), at half a stop a second at most, eased at both ends. It goes by the iris, from f/4 to f/2.8, and by the gain past that.
- **A person's Views adapt like an eye**, by the show's light and not by a meter: the desk says how bright the walls and the rig are over the last two seconds, and the eye makes up for half of the change, by a stop open and half a stop closed at most. It closes at up to a stop a second and opens at a quarter, so the drop dazzles for a moment and the breakdown opens up slowly. The pupil holds; what adapts is the sensitivity. A hit, a strobe or a flame leaves it where it is, and the strobe field and the pixel lines are out of the brightness it goes by.
- **The working light** opens Floor, In crowd and Crane by two stops and the others by one, to EV100 3.9, and 3.6 for Booth and Hall.
- **The floor is EV100 3.5.** The engine keeps the picture in half floats, exposed, and a lit lens is drawn at up to 500,000 nits, which passes what one holds at 2.93.
- **A change of View is a cut.** It lands on the new View's exposure in its first frame, which the renderer is told is a cut, so nothing of the View before is smeared over it. That is what a vision mixer does between cameras that are each already shaded; an exposure that eased after a cut would look like a camera adjusted on air. The same holds where act 4 takes the Floor to the right and widens the crowd's Views. Within a View nothing steps.
- **Every View is ridden all the time**, watched or not, in the desk's own steps like its heads and hoists: a moment has one exposure however it was reached, a jump lands on it, a capture holds it and what the Director programs is ridden to.
- **Depth of field follows the iris**: the engine takes both from one aperture. A capture's close-up is stopped down to f/16 and makes up for it with its sensitivity.
- **One for all:** the shutter, the tone curve, the white balance, bloom, flares and the vignette. The noise is each camera's own (decision 21).
- **What exposure does not do.** Without a key the performer's face returns 1 to 1.6 nits in most looks before a wall of 60 to 170, so no exposure shows both; he has one since (decision 20). In a dark look the hall lies 9 stops and more under white. Both take light.

## Decision 21

**A camera shows its gain, and a hand flies the Crane (#2722).** Of the seven things that gave a film of the Crane away as rendered, these two were cheap and wrong; the owner wants the low-hanging fruit, not a simulated camera.

- **The noise follows the gain in use**, from one figure: a live system camera's 62 dB under white at ISO 1,000. At ISO 3,200, 6,400 and 8,000 it is 7, 13 and 16 % of a shadow (two stops under a grey card), 2.5, 4 and 5 % of a grey card and 0.9, 1.4 and 1.6 % of white. A ride that opens the iris adds none, as on a real camera; one that takes gain, in the working light, does. The two Views that stand for a person keep the faint grain they had, under a hundredth of every tone, which every View had before.
- **The Crane is flown in seven moves**, on the marks of [section 1(h)](#h-views): each starts gently, carries on its weight, lands a touch past its mark with its height the last to settle, eases back and holds for three to five seconds. It travels for two thirds of the show, at 2.2 m a second at most. Its head follows the arm a quarter of a second behind, and neither is ever quite still: they wander by a few centimetres and a tenth of a degree. The show starts over where it ended, and a loaded Score is flown by the same hand.
- **What stays as it was:** the lasers' straightness, the lens's little flare, the screens without pixels and the clean rig, which a broadcast shows too.
