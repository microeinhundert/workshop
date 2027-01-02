# The design sheet: light, air and effects

## (e) Light, air and effects

- **Beams**: every fixture throws a narrow, hard-edged shaft visible in the haze, starting about .13 m in radius at the lens; lengths and far-end widths per group are in section 1(g).
- **Pools**: the downward beams leave bright oval pools on the deck (y 1.476).
- **Flares**: each lens glows with a soft flare when lit.
- **Lasers**: thin saturated rays from the projectors, ending where they meet the hall; the stage draws them as real projectors show them on camera (decision 14).
- **Dust**: fine motes drifting in the beams, lit where a beam crosses them, seen within a few metres of a camera (decision 19).
- **CO2 jets**: white columns of vapour from the nozzles, in acts 4–5 while `t mod 7.5 < 4.4`; in act 5 only the two nearest the centre line.
- **Pyro**: fireballs above 10 jets (at y 1.84) with 320 sparks, at the start of each 16-beat phrase in acts 0 and 3.
- **Smoke**: warm white smoke that the machines on the stage throw, a bed over the deck as the build begins and six columns of about 10 m as the drop lands. It rolls up into lobes, hides what is behind it, is lit only by light that reaches it, and hangs for most of a minute as it drifts toward the audience and thins into the haze (decision 23).
- **Confetti**: one shot of tissue and film from under the roof as the drop lands, which falls for a minute and more over the stage's front and the audience and lies where it landed (decision 23).
- **The strobe field** (decision 24): the whole roof flashes white over the audience, from the crowd's crowns and faces to the stands and the steel, for a frame or two out of a dark hall, or a band of light runs over the crowd from row to row.
  - A bar gives 47,000 lm at 5,600 K, 49,000 cd on its axis, in a fan of 110 by 35° to half of that and 140 by 45° to a tenth, wide across the hall. A strobe's plates give 20,000 lm at full white, in 110° each way. The whole field at full, as it is trimmed, gives 2.4 million lm, and a hit is all of it.
  - The bar is drawn at its 2.6 million nits, or as much of them as the View's picture holds, and a plate at full white at 78,000. Round each lit face the haze glows, and the lens flares.
- **The pixel lines** (decision 25): thin lines of colour that run together toward the stage under a roof that stays dark over them, and carry waves, runners and the screens' picture over the whole audience, in the dark between the spine LEDs. At what the show asks of them they glow and tint the steel over them and the crowns under them; at full they would light the hall.
  - A metre of tube gives 375 lm at full white, 125 cd straight down, from a diffuser of 2,500 nits: 181,000 lm in all, a thirteenth of the strobe field's.
- **Hall haze**: haze through the whole hall, from outer wall to outer wall and up to the roof's deck, folded into clouds, wisps and threads that drift, seen in the beams and hardly beside them (decision 19).
- **What a dark hall is never without**, lit whatever the show does:

  | Light                                          | Count | Level                                                                        |
  | ---------------------------------------------- | ----- | ---------------------------------------------------------------------------- |
  | Exit signs                                     | 42    | the white at 550 cd/m²                                                       |
  | Strips under the nosings of the stands' aisles | 816   | 215 cd/m² on 50 × 1.5 cm, a half aisle each: 2.2 lx on the step before it    |
  | The twin batten in each vomitory               | 6     | 9,000 lm at 4,000 K, out of the hall's sight (own figure)                    |
  | The panel behind each open door                | 7     | 3,600 lm at 4,000 K on .6 × .6 m: 160 lx under it, a corridor's 100 and more |
  | The panes of the shut doors                    | 51    | 9 cd/m², what the corridor's concrete returns of its light                   |
  | The control room's lamps                       | 3     | 1,300 lm at 4,000 K, some 40 lx in the room (own figure)                     |
  | The control room's screens                     | 8     | 100 cd/m², their backs to the hall (own figure)                              |

- **The working light**: every third house light along each catwalk, 43 of the 143, with 28,600 lm each in a reflector that is even over 24° and ends at 68°, a tenth of it up at the roof, and 96 battens of 2,500 lm under the balconies, all at 5,000 K. On the audience floor that is about 60 lx on the mean, in pools of about 100 lx with 20 between them, and half of what falls on a place comes from its nearest lamp, so what stands there throws a shadow. All 143 together would throw none: no lamp would give a place more than a twentieth of its light. The lamps' glass glows while they burn. They are dark in a show and not in the scene then (`Perihelion.WorkingLight`, a share of their full light).
- **The image**: strong bloom around every light, a contrast that rises with the frame's peak brightness, a vignette (.86), a filmic (ACES) tone curve; the bloom grows with the light round it, the pyro's included, as a lens's glare does.

## Decision 19

**One air for every light (#2450, #2600, #2721).** The owner: "Light beams from moving heads look too uniform. You should see particles in their light beam", and "You should see the mist in the beam". What a hall's haze is, with its sources, is in [`research/hall-air.md`](../research/hall-air.md); `StageAirLayout.ush` holds its figures.

- **One field.** The haze's density belongs to the hall, not to a light: every shaft, every laser, the fog the effects light and the dust read it where they stand, so a wisp moves from one beam into the next, and whatever a beam carries (a gobo, a prism, a colour, a strobe) shows through it.
- **How dense.** What four hazers keep up in a hall of 13,000: 0.004 a metre at the floor, 0.006 more from 16 m up, since the warm haze gathers under the roof, and up to 0.048 more round each hazer. They blow through the deck beside the booth (x ±12, z −8) and at the stage's ends (x ±32, z 1); no model of them stands on the stage. So the air over the stage's lip, where most beams rise, holds 0.021 a metre, and the air over the audience, which every View looks through, a quarter to a half of that.
- **How it is folded.** Three sizes of fold, in blocks of 17, 2.7 and 0.5 m: clouds, wisps and threads, with less contrast the smaller they are. No size lies along the hall or along another, so nothing reads as a pattern, in the white looks least of all.
- **How it moves.** As slowly as the air of a full hall: 0.19, 0.27 and 0.24 m/s off the stage toward the audience and a little up, each size at a speed of its own and pushed about by the one above. Each drifts whole blocks in 90 s. They are counted from the show's first beat, back through the Opening and on over every Track and pause, so the air goes round for as long as the show lasts without a jump, and one moment is always one picture.
- **How it throws light.** As droplets of oil or glycol 0.6 µm across do, in two lobes (0.77 forward and 3 % of −0.62 back): a beam is brightest seen toward its source and thin from the side, and what stands beside it stays dark.
- **The dust.** Up to 79,000 motes in the 3.6 m before the camera, a tenth of a millimetre across and larger, about a thousand to a cubic metre where the haze is dense. A mote takes the light of the very beams it hangs in, with their image, colour and shadow, and none outside them. The lens draws it: a point near the focus, a disc of the aperture before and behind it, a streak of 1/120 s along its way.
