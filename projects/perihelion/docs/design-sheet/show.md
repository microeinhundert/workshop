# The design sheet: the show

## (g) The show

The stage plays its cues, colours and timing; the levels, the aims' paths and the truss moves are the stage's own programme (decision 15).

**Timing**: 128 beats a minute; the show loops every 90 s, 192 beats.

- An act is 32 beats: act = floor(beat / 32) mod 6. A phrase is 16 beats: each opens with the act's main look and answers it with a cue for its last eight beats.
- The kick is 1 on each beat and decays as exp(−5 · fraction of the beat).
- The cue fades in over the first 1.35 beats of the phrase's second half and out over its last 1.15 beats (smootherstep both ways).

**The cues**, one per phrase, in order (aim, LED motif, backdrop level, laser pattern, gel):

| Phrase | Aim   | LED motif | Backdrop | Lasers | Gel    |
| ------ | ----- | --------- | -------- | ------ | ------ |
| 0      | open  | 1         | .26      | sheet  | c2ffff |
| 1      | cross | 2         | .16      | split  | b28aff |
| 2      | halo  | 3         | .07      | off    | 69ffdf |
| 3      | relay | 4         | .23      | off    | b4eaff |
| 4      | blade | 5         | .29      | split  | ffe6db |
| 5      | iris  | 6         | .08      | orbit  | ff396a |
| 6      | cross | 4         | .34      | sheet  | ffd685 |
| 7      | open  | 3         | .18      | orbit  | fffaf0 |
| 8      | relay | 1         | .12      | off    | ffb562 |
| 9      | halo  | 6         | .05      | off    | ffe9cf |
| 10     | blade | 2         | .11      | sheet  | ff72ce |
| 11     | iris  | 5         | .15      | split  | e8ecff |

- The six aims: open, cross, halo, relay, blade and iris, each a shape the whole rig draws together.

**The palettes**, two colours per act:

| Act | First  | Second |
| --- | ------ | ------ |
| 0   | 4abaff | 6a22ff |
| 1   | 24eece | 1252cd |
| 2   | ff3f19 | b4043e |
| 3   | ffb054 | f21b45 |
| 4   | ff9f48 | 9056fa |
| 5   | ff65cf | b63bff |

**The fixtures**, per group: the beam's length and far-end width in metres, its level and its palette colour:

| Group        | Length | Width | Level           | Colour |
| ------------ | ------ | ----- | --------------- | ------ |
| 0, apron     | 32     | 1.72  | .88 × .58       | first  |
| 1, high rear | 45     | 1.82  | .88 × .26       | second |
| 2, rails     | 39     | 1.75  | .59 × .35       | first  |
| 3, ladders   | 45     | 1.44  | .29 × .54 × .45 | second |
| 4, back row  | 45     | 1.75  | .88 × .58       | second |

- The flown banks chase along their battens; the rows hand the look on to each other.
- The wash on rail 2: length 23 m, width 5.1 + .73 cos(.63 t) m.
- A shutter lights one of four interleaved circuits of each row at a time.
- In acts 4–5 everything is dark but every second fixture of group 4, every third of group 0 (the second of each three), the rail-2 wash (act 4 only) and every sixth of group 1.
- How a fixture turns to its aim: pan about the base's vertical axis, tilt about the yoke; a hanging fixture is the same fixture upside down.
- The lens glow falls off as the level drops below .22.
- The sheet gives beams as a far-end width at a length; the show model states zoom as a beam angle in degrees, derived from these.

**Rails and battens:**

- Each rail rises and falls 1.45 m about 17.6 m, one cycle about every 32 beats (11.23° of phase per beat), offset by .95 rad (54.4°) per step from the centre rail, and rolls up to 5.44° (.095 rad) about its length.
- The flown battens move through three poses, crown, fold and arch, over a 192-beat cycle with smooth blends, and drop in banks at beats 32–61, 87–106 (a ripple) and 144–186, each bank a little after the one before.

**Lasers**: the pattern changes every 8 beats within an act; dark in acts 1, 4 and 5, at 1.55 in act 2 and 2.1 otherwise; the cue's laser pattern (sheet, split or orbit) selects a bank; the base colour per act is 00ffac, ff1221 or ff8709.

**Pyro**: fires at the start of each phrase in acts 0 and 3, its fireball rising over .19 s and dying between .54 and 1.06 s.

**The strobe field** (decision 24): dark but in the build's last bars and the drop. A hit is every bar at full for 50 ms, the two outer columns' bars at .3 with their plates in white beside them.

| Beats       | What it does                                                                                              |
| ----------- | --------------------------------------------------------------------------------------------------------- |
| 84, 88, 90  | a chase from the stage to the back, over four, two and two beats, at .1, .15 and .25                      |
| 92 to 93    | a sparkle, at most three strobes at once                                                                  |
| 96, 97, 98  | three hits, the first with the columns' accent, the columns of smoke and the confetti, and a tail of .2 s |
| 104 and 112 | a hit each with the columns' accents, at .8 and 1                                                         |
| 116         | a chase from both sides to the middle over two beats, at .3                                               |
| 120         | a hit with the last accent, at .6                                                                         |

**The pixel lines** (decision 25), their level a share of the pixels' full light:

| Beats       | What they do                                                                                                                                                      |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0 to 32     | drawn on from the stage to the back over two bars to .03 in the act's first colour, then a wave of 43.5 m between it and a third of it, one a phrase              |
| 32 to 64    | .02 in the second colour, and a runner of 8 m away from the stage every eight beats at 25.5 m/s, on the middle line first, then on one pair after another outward |
| 64 to 93    | from .03 to .1, with runners toward the stage at 50 m/s on every line: one every four beats, from 76 every two, from 84 every one                                 |
| 93 to 95.5  | drawn off from the back to the stage: the roof breathes in                                                                                                        |
| 96          | struck to .4 with the first hit, falling to .08 over a beat                                                                                                       |
| 104 and 120 | the screens' picture at .15, for eight beats                                                                                                                      |
| 112 to 120  | .08, and a runner a beat away from the stage                                                                                                                      |
| 128 to 192  | .02, still, from the first colour over the stage to the second at the back; over the last bar drawn off toward the back                                           |

**Smoke and confetti** (decision 23): the bed of smoke from beat 64 (30 s) for 12 s, and from beat 96 (45 s), the drop's, the columns for 8 s and the confetti's one shot.
