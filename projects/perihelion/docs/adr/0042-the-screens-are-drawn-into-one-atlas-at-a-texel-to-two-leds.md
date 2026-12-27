# The screens are drawn into one atlas, a texel to two LEDs each way

- Status: accepted
- Date: 2026-12-26
- Issue: #2566 (spec #2564)

## Context

A programmed picture for the LED panels is a stack of layers, drawn anew in every frame. The research behind it ([`screen-content-model.md`](../research/screen-content-model.md)) proposed up to four canvases, one for each use of the screens, each laid out behind the whole stage, and two pitches: a texel to a diode (44 a metre) for the Views that stand close to a panel, half of that for all others. The stage has 59 LED faces on 39 panels, the flown battens having two each, and 44 LEDs to a metre of each.

## Decision

- **One atlas.** Every LED face has a rectangle of its own in one texture, `RT_Screens`, 1,536 × 672 texels in 16-bit floats (`StageScreenAtlasLayout.ush`, `ScreenAtlas.h`). A compute pass draws the picture of the use that covers a face into the face's rectangle.
- **One pitch, 22 texels a metre**, for every View: a texel to two LEDs each way. The LED material reads the atlas at each diode's centre and draws the diode itself, so the diodes are as sharp as they were and only the picture they carry is half as fine.
- **A gutter of 8 texels** round each face, into which its picture runs on, so the mips down to the fourth hold no light of a neighbour.

## Considered options

- **Up to four canvases, one a use.** Rejected.
  - A use may cover any panels and give each a whole picture of its own (`Frame` `Panel`) or a phase of its own (`PhaseAcross`), which one canvas behind the stage cannot hold: two panels at one place of it would share its texels.
  - A canvas of the whole stage is 0.68 million texels at half pitch, most of them in the gaps between the panels, and four of them would be 2.7 million. The atlas has 1.03 million for all uses together, however many there are.
  - The smoke, the confetti, the pixel lines and the jets are lit by the screens. They read one texture by region, at the mip that fits, and need not know which use covers a panel.
- **Full pitch, a texel to an LED.** Rejected for what it would mend and cost (#2985).
  - Stills of 26 December 2026 at 1,920 × 1,080, of thin hard rings, a glitch and the Starfield, from Stage and Floor and from Stage at zoom 4 turned to the booth's panel, show one flaw. On rings of a `Width` of 0.03 with no softness and no glow, the light swells and fades along the line like beads: faint from Stage at zoom 1, not to be seen on the wall from Floor. At zoom 4 such a ring climbs in steps of two LEDs, where a real panel would step by one. The glitch's edges, its colour fringes and the stars show no steps and no beating.
  - A still says nothing of motion: whether such a line crawls has not been looked at.
  - The cost is an estimate, the measured 6.1 to 7.2 ms of the fullest stack taken as growing with the texels: over the whole atlas 24 to 29 ms, 18 to 22 ms more, and about 44 MB in place of 11. Over only the faces whose texels a View sees 2 pixels wide or more, drawn in addition, 0.3 to 0.8 ms more, but 9 to 11 ms from Stage, where the LED wall is one of them. That way would also need a second atlas and a choice of faces for each View, and a face would change its pitch as a View moves.

## Consequences

- **A line finer than 4.5 cm** is drawn a texel wide and dimmer, so it keeps its light: the finest detail is twice as coarse as the LEDs could show.
- **A texel is wider than a pixel from every View** where it comes closest to a panel, by the geometry at zoom 1 and 1,920 pixels across, hidden parts included: 5.5 pixels from Stage (9.9 m), 4.2 from Floor (9.6 m), 3.5 from Booth (13.8 m), 2.6 from Hall (19.6 m), 2.5 from Crane (15.4 m), and 1.9 from Front row (22.2 m) and In crowd (19.8 m). At 3,840 across they are twice that, and a watcher's zoom multiplies them. An LED takes half of each.
- **The cost does not hang on the View**: the whole atlas is drawn, seen or not.
- **Measured** with `unreal:bench` on the Mac Studio (M2 Max, load average 2 to 4), the show playing at 1,920 × 1,080, medians of alternated rounds, at about 10 frames a second. Each pair is the graphics card's time and the game thread's, milliseconds:

  | View, from 31.5 s | The show's own look | One plain layer (`Lines`) | One layer of 24 pictures (`Smoke`, an echo of 8, a split) | One layer with a glitch (`Smoke`) |
  | ----------------- | ------------------- | ------------------------- | --------------------------------------------------------- | --------------------------------- |
  | In crowd          | 81.0 / 8.0          | 80.0 / 7.7                | 87.6 / 10.6                                               | 82.2 / 7.9                        |
  | Hall              | 90.2 / 7.3          | 88.6 / 7.1                | 97.0 / 10.0                                               | 89.2 / 7.3                        |
  | Floor             | 84.0 / 7.9          | not measured              | 90.1 / 10.2                                               | not measured                      |
  | Crane             | 80.4 / 7.4          | not measured              | 87.6 / 10.0                                               | not measured                      |

  A plain layer in place of the show's own look costs nothing the bench can tell. The most a stack may draw, 24 pictures at every texel, costs 6.1 to 7.2 ms more of the graphics card's time and 2.3 to 2.7 ms more of the game thread's, which takes the light of all faces at 839 places for the hall and the limit on flicker.

- **A mask over the whole atlas** costs 4.0 ms more of the graphics card's time (69.0 to 73.0) and 0.3 ms more of the game thread's (6.6 to 6.9). Measured on 27 December 2026 from Floor at zoom 3, the show playing, load average 2.3 to 2.5: means of 95 frames of one `Plasma` layer on every panel (`Frame` `Panel`), without a mask and with one of a logo of three paths, each twice; the two rounds differ by 0.02 ms or less on the card and 0.05 ms on the game thread.
- **A step of the desk on the processor** takes under 3 ms for every full stack with masks that was timed, but those of `Burst` (#3084). Masks were timed on `Flash`, `Starfield`, `Burst` and drawings; the other generators take 2.5 ms at most without one. A picture of a mask takes about 0.05 ms and a full stack that masks `Flash` or a drawing 1.8 ms at most, one of `Starfield` 2.6 ms. Four layers of `Burst` take 4.4 ms by themselves, about 0.15 ms a picture, and 4.2 ms where a mask takes two of the 24. Measured on 27 December 2026: the shortest of 20 rounds of 60 steps, each generator at its defaults with `Twirl` and `Warp`, load average 5 to 11.
- **Not measured:** a stack of four plain layers, for which #2566 asked under 1 ms, and the time of the drawing pass by itself: `GPU/PerihelionScreens` reads 4.6 ms with the mask and 0 without it, though the plain layer is drawn (#3040).
