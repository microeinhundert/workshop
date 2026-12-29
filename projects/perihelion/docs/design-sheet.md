# Perihelion: the design sheet

The working plan of the stage (issue #2317 and its sub-issues), under [ADR 0038](adr/0038-the-stage-is-built-with-the-engines-own-systems.md): the design sheet says what the stage is, and the engine's own system for each job builds it. Section 1 is the design sheet, section 2 says what builds each part, section 3 splits the work into packages and section 4 keeps the decisions that hold. A decision that changes while building is changed here in the same pull request.

## 0. How to read the design sheet

- **What, never how.** The sheet says what a designer hands over: what stands where, how large, what shape, what finish and colour, how the show moves, how it looks from the seven Views. How Unreal produces it is decided while building; an algorithm is on the sheet only where it is the design itself (a screen's pattern, the choreography's timing).
- **The design sheet is the single place for its numbers.** Section 1 writes each measurement once, in the stage plan's frame. Code takes the number from here and names it by what it is.
- **The Score's sample is design data.** The rig's plot and the Score's cues, colours, effects and lasers at given moments are kept in `apps/stage/Source/Perihelion/Private/Tests/DesignSample.tsv`, the expected values of the show's Specs, with tolerances a viewer could see.

## 1. The design sheet

**The stage plan's frame.** Metres; x across the stage to the audience's right, y up, z toward the audience; x = 0 on the centre line, y = 0 on the hall floor, z = 0 the plan's zero line, 16.9 m downstage of the LED wall. `StageSpace` converts it to Unreal's world (ADR 0035, amended by 0038). Angles are degrees, with the radians beside them where a number is a round one in radians. Colours are given in sRGB hex, and become linear through `FLinearColor::FromSRGBColor`.

### (a) Counts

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

### (b) Venue structure

- **The truss**, the box truss every hung and flown structure uses:
  - four chords 72 mm across (radius .036), at y ±.26 and z ±.28 about the truss's axis, so a section of .52 × .56 m;
  - one bay per metre of length (`ceil(length)` bays), each with a face diagonal (radius .019), a top or bottom diagonal on every second bay (radius .017) and a vertical every third bay (radius .021).
- **LED wall and wings.**
  - Wall: a 26 × 17 m screen centred at (0, 10, −16.9), its frame 26.076 × 17.085 m, with 7 floor pads. The stage lifts it by the 12.5 mm its frame stood in the deck, so the frame's foot stands on the deck's top (1.47): centre 10.0125 m up, a line the wings share (decision 13).
  - Wings: five per side at x = ±(15.6 + 4.9 i), z = −16.7 + 2.35 i for i = 0…4, each 4.35 m wide and 16.9 − .8 i m high; shown only in acts 4 and 5. The stage departs from this (decision 11): x = ±(15.25 + 3.5 i), 2.5 m wide and 17 − i m high, a gap of 1 m beside the wall and between wings.
  - Each wing has a frame and a tower: a truss of 18 m at x ± 2.47 from the wing, turned upright and scaled (1, .72, .68), with a foot pad, shelves at 4, 8, 12 and 16 m and a riser pad. On the stage the tower stands .19 m behind its wing's centre, leaving the gap to the gap column (decision 11).
- **Screen frames**: a backing pad, edge rods, and vertical and horizontal ribs every metre; finished like the fixtures on the ground and black when hung on a batten.
- **Hung trusses**: hang bars of 82 m at (y 19, z −8) and 66 m at (y 20.3, z −13.7). The sheet's ground truss of 80 m at (y 1.3, z 1) is left out (decision 17).
- **Roof trusses**: 11 at y 23, z = 2 + 8 i for i = −2…8, each 96 m: the rig's own, slung under the hall's rigging grid (Hall, below).
- **Rigging hardware**: carriers, picks, hang bars and suspension points, with hoist pins at x = ±4 from a batten's centre.
  - 54 hoist cables run from each moving batten's pins to its anchor at y 22.34 and follow the batten as it moves.
- **Rails**: 7 trusses of 9 m at x = 10 (i − 3), z = 2.4 − 1.75 |i − 3|, for i = 0…6 from the audience's left.
  - Each carries 7 fixtures and an LED strip of 9 × 1 m (whole tiles, decision 12) with a frame, at (0, .82, .3) from the truss, its bottom at .32 m.
  - Their motion is in section 1(g).
- **Flown battens**: 4 banks at z = 8 + 18 · bank; offsets 5, 15 and 25 m on banks 0 and 2, 10 and 20 m on banks 1 and 3; both sides of the centre line; 9 m long, at a base height of 16 m.
  - Each has two mirrored frames (±.55), ribbon screens at z ±.56 (9 × 1 m at y .15, whole tiles, decision 12), suspension at ±.78 and plates.
- **Platform**: 83 × 1.479 × 23 m, centred at (0, .73, −6), in black.
  - Booth block: 9 × 2 × 1.33 m with rounded edges (radius .047) at (0, 2.4, −2.365), and a booth LED panel of 9 × 2 m at (0, 2.4, −1.68), the block's whole front face (whole tiles, decision 12).
  - The stage stands the booth on the deck (decision 13): the panel's frame (9.076 × 2.085 m) foot on the deck's top, so the panel's top, the block's top and the desk's top rise to 3.5125 (the sheet's 3.4 and .1125 m of lift); the block reaches down to the deck (9 × 2.0425 × 1.33 m, centre y 2.49125), and the booth set, the riser (top 2.5595), the stairs and the performer rise with it.
- **Front of stage**:
  - fascia and trim, with the frame of the booth's LED panel;
  - 40 pit units with a perforated grille at x = 2 j − 39, z 5.08;
  - 54 barricade sections at x = (j − 26.5) · 1.18, z 6.51;
  - looms: 4 runs, plus 2 leads and a pad at each of the 55 apron fixtures;
  - 2 stairs at (±5.63, 0, −3), 6 treads each. Their steps are even: 7 rises of 15.6 cm, the step from the deck and the one onto the landing (2.5595) included, and a going of 32.2 cm. Each has a handrail on either side .87 m from the stair's centre line, welded up of three sizes of tube:
    - the **rail**, one tube 48.3 mm across, stands with its first leg on the first tread, rises along the flight, runs level over the landing and stands with its last leg on it. Its top is 1 m over every tread's front edge and over the landing, and its axis turns each bend on a radius of 145 mm, three times the tube.
    - The outer rail runs to the landing's back, turns the corner there (z −5.055) and closes the back edge as far as the riser's side, where its last leg stands (x ±4.56). The inner one stands beside the booth's block and ends at z −2.95. The landing is open only to the flight and to the booth's riser, over the riser's whole side (z −3.025 to −5.235).
    - The **posts** between the legs, 42.4 mm across, stand on the fourth tread and on the landing, their tops in the rail, two supports 1.2 m apart at most; the outer rail's stand 25 cm before its corner and halfway along the back edge.
    - A **knee rail**, 33.7 mm across, runs from leg to leg along half the rail's height.
    - **Sourced:** the height, a knee rail with no gap over 50 cm and a rail of 2.5 to 6 cm without a break along the flight (DGUV [Information 208-005](https://vorschriften.bgn-branchenwissen.de/daten/dguv/208_005/3.htm), 3.3 and 3.4); posts under 1.5 m apart (mk Technology's [railing guide](https://www.mk-group.com/fileadmin/media/ebook/en/profile-technology_60/page_336.html)); the three tubes, which handrail bends are sold in ([F.H. Brundle](https://www.fhbrundle.co.uk/handrailing-and-balustrade/handrail-bends)). The bend is the radius of a tube bender's former for that tube.
  - risers: 3 tiers at z = −9.85 − 2.49 j, width 46 − 5 j, height .42 (j + 1), from y 1.47, each with an edge-light strip;
  - deck edge rods at x = ±7.6 and ±18.3.
- **Hall**: an arena for about 13,000, of whom 7,198 stand on the floor and 5,928 have a seat (decision 17; `HallLayout.h` holds its measures). What each part follows is in [`research/arena-hall.md`](research/arena-hall.md).
  - **Shell**: outer walls 99 m apart in both directions, their inner faces at x ±49.5, z −20.6 and z 78.4, all to the deck at y 32.4: ribbed sheet (ribs upright, .25 m apart, 4.5 cm deep) on level rails every 2.7 m, before it 24 columns of .6 × .3 m at x ±49.2 under the ends of the roof's trusses and 22 posts in the upstage and the back wall, 9 m apart.
  - **Floor**: 99 × 99 m, its top at y 0; a rake from z 49 to 72.625 rising .076 m per metre, 66 m wide; a wall of fair-faced concrete at its end, 3.6 m high.
  - **Clear height**: 24 m, to the underside of the rigging grid. Over it the roof is open to its deck.
  - **Main trusses**: 12 of steel at z = −14 + 8 i, each over a roof truss of the rig and one more behind them; 98.4 m between the columns' axes, 7.4 m between the chords' (y 24.5 and 31.9), a post every 6 m at x = 6 j and one diagonal a panel at 51°, falling toward the middle. Chords .4 × .4 m, their webs level; posts and diagonals .3 × .35 m between the chords' flanges; all H sections, with a bolted plate over every node and four bolted splices a chord.
  - **Rigging grid**: 15 beams along the hall at x = 6 j for j = −7…7, H sections of .3 × .3 m bolted under the bottom chords, underside at y 24.0, 99 m long.
  - **What hangs from the grid**: the strobes (below); each roof truss of the rig by 8 slings at x = ±6, ±18, ±30 and ±42; each carrier beam by 7 rods at x = 0, ±12, ±24 and ±36; the spine LEDs by 8 wires each; the pixel lines by a wire every 3 m or so and a lead every 20; the drapes' tracks. Each on a clamp round the beam's flange.
  - **Strobe field** (decision 24): 56 LED strobes on the grid's beams at x 0, ±12, ±24 and ±36, in rows at z 4 + 8.5 j for j = 0…7. Each hangs in a bracket on two clamps round the beam's flange, a safety wire round the beam, its power and data led along the beam from strobe to strobe.
    - The head tilts about an axis at y 23.6 and is turned 20° from straight down toward the back of the hall, its long side across the hall. Its face, .15 m from the axis, is .4 × .212 m.
    - In the face a white bar of .377 × .05 m in twelve segments, between two plates of colour as wide as it and .074 m deep.
  - **Carrier beams**: 16, across the hall at y 23 wherever a pick hangs. At z −13.7, 1.6, 2.14 and 25.74 the roof truss that passes there takes the picks on its bottom chords instead.
  - **Bracing**: a crossed pair of tubes (radius .07 m) between neighbouring main trusses at x 0 and ±24, from chord to chord, and one in every panel of the top chords' plane in the two end bays.
  - **Deck**: trapezoidal sheet, .135 m deep at a pitch of .306 m, its ribs across the hall, on 17 purlins of .15 × .3 m along the hall at x = 6 j. 44 smoke vents of 2 × 1.5 m in it, four to a bay at x ±9 and ±27, their lids shut.
  - **Spine LEDs**: at x ±6, ±18 and ±30, y 22.255, 41.96 m long.
  - **Pixel lines** (decision 25): 7, along the hall at x 0, ±12, ±24 and ±36, midway between the spine LEDs and beside them, from z −13.2 to 73.8, the middle of their round diffuser at y 22.26, under every roof truss and carrier beam.
    - Each is a row of tubes a metre long, butted with a dark joint of 6 mm, clipped under a batten of 41 × 21 mm that hangs by wires clear of all they pass. A tube is an aluminium profile of 27 × 28 mm over a round opal diffuser of 50 mm with 50 pixels behind it, 2 cm apart.
    - Two tubes are left out under every strobe, where its light comes down: over the audience a line is a dash of 6 or 7 m from one strobe to the next, and over the stage it runs unbroken for 17 m.
    - Left out too, so that nothing goes through a tube: from z .8 to 1.8 at x 0, ±12 and ±24, for the third baffle; at x ±24 from z −2.2 to −1.2, 24.8 to 26.8 and 60.8 to 62.8, for the hoists at z −1.36, 25.74 and 61.74.
  - **Catwalks**: .9 m wide, walked on at y 26.2: four along the hall at x ±16.4 and ±34.4, and across it at z −2, 22 and 54 from each to the next. Where one joins another the rails stop at posts, 1.02 m apart; a rail closes each end. A grating of bars 3 cm deep at 3.3 cm between two channels, handrails at .55 and 1.1 m, toe boards, a cable tray underneath; they hang from the purlins. A **house light** under every 4 m of them, 143 in all, dark in a show.
  - **Ducts**: four of spiral duct, 1.25 m across, at x ±11.2 and ±29.2, y 28.6, from z −18 to 75 in lengths of 3 m with a nozzle every 6 m: black over the stage and the floor, bare zinc over the stands.
  - **Sprinklers**: a branch beside every purlin with a head every 3 m.
  - **Side stands**: three levels on each side, the fascias at y 4, 8 and 12 (1.3 m high, front at x ±32, an LED strip in each) from z 5 to 72.1. The rows run from z 8.1 in 8 bays of 8 m, each 13 seats at .52 m between half aisles of .6 m; from z 5.75 to 8.1 stands a closed stair tower of precast concrete panels, as high as the upper tier's guard beside it.
    - Balconies 1 and 2: 4 rows, .8 m deep and .32 m apart in height, the first row's floor .25 m under the fascia's middle, a way of 2 m behind the last row and a wall at x ±37.4.
    - Upper tier, over the third fascia: 16 rows, .8 m deep and .48 m apart in height (31°), floors from y 11.75 to 18.95, a way of 2 m, a wall of 2.5 m at x ±47 and on it a gallery of 1.7 m.
    - Steps of .16 m in the aisles: two to a row in the balconies, three in the upper tier, a zinc nosing on each edge and a strip of light under every row's. A handrail up the middle of each aisle of the upper tier, broken at every second row.
  - **Back stands**: three balconies between x ±32 at the same heights, front at z 72.1, 4 rows, 8 bays, a wall at z 77.5. Closed stair cores fill the corners.
  - **Control room**: 18 m wide about the centre line, on beams out of the back wall over the last balcony's way, from z 75.0 to the wall and from y 15.05 (2.34 m over the way) to 18.0. Its floor is at y 15.3; its window of 12 panes runs from y 15.9 to 17.5 and leans .3 m out over the hall. Behind it a desk with four places, each at the middle of a pane with a screen to either side of the look out, and a chair. Whoever sits there sees the booth, the stage's corners and the crowd past the last balcony's rail and under the last wash.
  - **Beside the floor**: a wall of fair-faced concrete at x ±33, y 0 to 3.6, with a pilaster to every bay.
  - **Exits from the floor**: 12 of 2.4 m, one in each of the first six bays a side, and four portals of 3.6 m through the first back balcony at x ±12 and ±28: 43.2 m in all.
  - **Vomitories**: 3 a side in the upper tier, in bays 2, 5 and 8 from the stage, 2.4 m wide between rows 6 and 10. Balconies 1 and 2 have three single doors a side, the back balconies two each. Seven of the side doors stand open in a show onto a piece of concourse, 3 m deep, 3 m wide and 2.7 m high, in fair-faced concrete; every shut door of the hall has a pane of .16 × .62 m that shows the lit corridor behind it.
  - **Exit signs**: 42, their faces .6 × .3 m, over every exit of the floor (16), every vomitory (6) and every balcony door (18), and 2 before the drapes at z −4.
  - **Drapes**: black wool serge, pleated, from a pipe at y 21 to the floor: across the hall at z −19.4 between x ±42, and along the stage at x ±42 from there to the stair towers at z 5.6, past the platform's ends and everything the rig hangs over it, straight under the grid's outermost beams.
- **Wing baffles**: 3 at z = −12 + 6.8 j, y = 18.9 + 1.67 j, 65 × 2.56 m, each on a hang bar; shown only in acts 4 and 5.
- **Washes**: 6 trusses at z 17, 31, 39, 49, 57 and 69, y = 14.9 + .74 · min(j, 2), length 21 + 1.1 · min(j, 2) + 2.8 · max(0, j − 2); each with 2 canopy strips and 3 curtains for j < 3 and 1 for j ≥ 3, 12 curtains in all.

### (c) Venue props

- **The moving head**: a real fixture of three parts, pan about the base's vertical axis and tilt about the yoke's cross axis, which passes through the head's centre.
  - Base: .68 × .146 × .414 m with rounded edges (radius .038), its centre .448 m below the tilt axis; a pan bearing of stacked discs (radius about .18) on top; feet, side vents, a lit control panel and connectors.
  - Yoke: two arms .255 m either side of the centre, each a rounded profile about .43 m high and .06 m thick, joined under the head by a bridge .553 × .081 × .235 m at .296 m below the tilt axis; tilt hubs of stepped discs (radius .1 to .058) on the outside of each arm.
  - Head: a revolved barrel .58 m long (from .28 behind to .30 in front of the tilt axis), at most .19 m in radius, waisted at the middle; 32 cooling fins, 12 rings, a front bezel, a lens of radius .139 under glass, a rear fan grille.
  - The head's finishes: coated body, machined trim, matte, lens glass.
- **Clamp**: a pair of rods and hooks on the hanging fixtures' base, with a safety cable.
- **Mounts**: groups 0 and 4 stand on a steel base pad; groups 1, 2, 3 and 5–8 hang upside down from a clamp.
- **Ladders**: 2 masts at x ±22.96, fixtures at y = 2.4 + 1.067 i, with shelves.
- **Laser projectors**, three banks, mirrored about the centre line:

| Bank | x                                                           | y    | z   | Rays per projector | Mount                         |
| ---- | ----------------------------------------------------------- | ---- | --- | ------------------ | ----------------------------- |
| 0    | ±8.4                                                        | 4.7  | 1.8 | 26                 | stand truss                   |
| 1    | ±21.9                                                       | 9.75 | 1   | 9                  | cantilever from the side mast |
| 2    | ±15.0                                                       | 19.9 | 1.6 | 9                  | hung under the front hang bar |
| 3    | in each gap column, a third and two thirds up (decision 11) |      |     | (decision 14)      | bracket to the column's mast  |

- **PA**: 60 cabinets of 1.52 × .553 × 1.02 m in 4 hung arrays of 15 at x = ±13.35 and ±28.5, top at y 17, z 3.
  - Cabinet i of an array splays by .67 (i / 14)³ rad (up to 38.4°) and sits .603 m below the one above.
  - Link rods between pairs, and a hang bumper with cables at (x, 17.36, 3).
- **CO2 jets**: nozzles at x ±4.2, ±9.0 and ±16.2, y 1.47, z 5.14, midway between two of the apron's slots (decision 16).
- **Pyro jets**: at x ±6, ±13.2, ±15.6, ±20.4 and ±25.2, y 1.63, z 5.3.
- **Smoke machines** (decision 23), all on the deck:
  - six vertical foggers at x ±7.8, ±18.6 and ±29.4, z 5.14, each .38 × .31 × .35 m, midway between two of the apron's slots;
  - four fan generators in touring cases of .47 × .87 × .94 m: at x ±9.5, z −7.9, turned 10° outward, and at x ±25.4, z −7.4, blowing downstage;
  - a fog machine of .39 × .40 × .60 m in each wing, at x ±34, z −4, facing the centre.
- **Confetti cannons** (decision 23): twelve under the roof's trusses at z 2, 10 and 18, at x ±7 and ±21 on each, their couplers on the lower chords at y 22.74. Each has two barrels of 80 mm bore and .62 m length, 20° apart, that aim down the hall and 20° below level.
- **Booth set**:
  - four players at x ±.476 and ±.958, scaled (.835, 1, .94); the outer pair with red rails (red anodised);
  - console at (0, 3.47, −2.57) with an edge rail; desk and booth boxes, the desk's top a worktop (on the stage .1125 m higher with the booth, decision 13);
  - two monitor stacks of 3 cabinets at (±1.78, 2.447, −3.79), aimed at the performer (on the stage on the riser, 2.5595, turned and tilted until the middle cabinet's axis meets the point between his ears, (0, 4.183, −3.093) as he bends over the decks);
  - a cloth skirt and accessories.

### (d) Finishes and surfaces

**The finishes**, each one material slot and one material instance:

| Finish              | What it looks like                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------ |
| Coated body         | the fixtures' coated body, roughness .32                                                   |
| Machined trim       | bare metal, reflectance (.52, .56, .63), roughness .155                                    |
| Matte               | matte, roughness .54                                                                       |
| Perforated grille   | punched sheet, 88 × 32 cells                                                               |
| Lit control, cyan   | a backlit control                                                                          |
| Lit control, amber  | a backlit control                                                                          |
| Lit control, green  | a backlit control                                                                          |
| Stage-tinted marker | a marker lit in the act's colours                                                          |
| Lens glass          | coated glass over the lens; in acts 4–5 an iris shows in it, except on some apron fixtures |
| Waveform screen     | a small screen showing a waveform                                                          |
| Meter bars          | a small screen showing level meters                                                        |
| Red anodised        | red anodised aluminium                                                                     |
| Brushed aluminium   | brushed aluminium                                                                          |
| Dark composite      | dark plastic composite                                                                     |
| Fine grille         | fine mesh, 141 × 130 cells                                                                 |
| Brass               | brass                                                                                      |

- Glass: lens glass and the two small screens; metal trim: machined trim, brushed aluminium and brass; matte: matte and both grilles.
- Whatever hangs above 18.5 to 22.4 m sits in the dark.

**The other surfaces:**

| Surface             | What it is                                                                                                             |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Rigging black       | the black of trusses, steel and cables, which the beams catch                                                          |
| LED wall and wings  | six act looks and six cue motifs; 22 diodes across each 0.5 m tile                                                     |
| Ribbon screens      | the flown battens' screens                                                                                             |
| Riser edge lights   | strips along the risers' edges                                                                                         |
| Deck and its rubber | the stage deck and its rubber edges                                                                                    |
| Hall floor          | sealed concrete, grey (.15), saw-cut in 2 m bays, polished where people walk and dull where the sealer has gone        |
| Roof steel          | satin basalt grey paint (albedo .10), dust on every upper face                                                         |
| Ceiling             | the roof deck's underside, anthracite coil coating gone matte (.05)                                                    |
| Liner sheet         | the outer walls' ribbed sheet, satin basalt grey (.10)                                                                 |
| Fair-faced concrete | light grey (.22), cast in panels of 2 × 2.5 m with their joints and tie holes, clouded and run, scuffed to knee height |
| Terrace concrete    | the stands' precast steps, darker (.20), trodden pale and scuffed                                                      |
| Side walls          | black acoustic panels behind the balconies' last rows                                                                  |
| Zinc                | ducts, gratings, trays, rails and nosings: hot-dipped steel, its crystals showing, dull, dusty on top                  |
| Seat shell          | basalt grey polypropylene (.10), scratched pale by use                                                                 |
| Door paint          | satin dark grey, scratched and handled                                                                                 |
| Drapes              | black wool serge, the baffles' cloth                                                                                   |
| Balcony strips      | light strips in channels along the stands' fascias                                                                     |
| Spine LEDs          | LED lines along the roof spines                                                                                        |
| Strobes' faces      | a bar of white in twelve cells between two plates of small colour cells under a clear pane, each its mean from afar    |
| Pixel tubes' faces  | a round opal diffuser with a soft bead of light for each pixel, one line of light from afar                            |
| Wing baffles        | fabric baffles over the wings                                                                                          |
| Canopies, curtains  | the washes' canopy strips and curtains                                                                                 |
| Glow panels         | backlit panels                                                                                                         |
| Crowd               | jersey, skin and hair, faces, phone screens                                                                            |
| Performer           | skin                                                                                                                   |
| Performer's clothes | fabric                                                                                                                 |
| Worktop             | the booth desk's top                                                                                                   |
| Black, dark         | plain near-black and blue-black                                                                                        |

### (e) Light, air and effects

How they look; section 2 says what produces each.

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

### (f) Crowd and performer

- **The crowd**: 81 rows at z = 7 + .79 j, columns at x = .69 i for i = −44…44, loosely jittered, the centre aisle left free, rising with the rake, each dancer turned toward the stage with a little random scale; near, mid and far tiers by distance.
- **A dancer**: legs, a torso of varied build, neck, head, ears on the nearer dancers, one of 9 hair styles, up to 2 raised arms with elbows, and a phone with a lit screen on some.
- **How the crowd moves**: each dancer has its own pace and drive; they move at half time, full time or stand listening; they jump with the beat except in acts 1 and 4.
- **How dense it stands** (from how a standing floor fills): the grid of the rows and columns above would stand everyone 1.83 a square metre (.69 m by .79 m); the stage keeps the sheet's 7,198 but packs the first metres behind the barrier to at least 2.5 a square metre and loosens the back (60–70 m) to at most 1.5, about four fifths of the grid's, the sides looser than the centre.
- **The front-of-house position (#2585)**: the island the show is mixed and lit from, on the centre line 33.5 m from the front of the stage (`FrontOfHouse.h`, an arena tour's own measures with their sources): 3.66 m across; the sound's floor 3.05 m deep from z 39.0, then the lighting's riser 2.44 m deep and .305 m high; barricade sections round it at x ±2.36 from z 38.4 to 45.48, one left out at the back; a DiGiCo Quantum 7 and a grandMA3 full-size with their three lamps, a table with two displays, racks and cases; four of the crew in black. The crowd keeps out of 5.42 by 7.78 m about it. It stands behind every camera that looks at the stage (the Crane passes over it), so the Hall, the Booth and the Stage Views see it, from its front.
- **How the crowd looks**: jerseys, skin and hair in varied palettes, faces, phone screens. On the stage: mostly dark and muted, at least two fifths of the tops darker than a quarter of white and between a twentieth and a tenth a vivid colour (saturation over .65 and value over .35, judged in sRGB as the eye sees it, since linear values overstate how saturated a dark colour looks); every albedo a real one: skin between the ColorChecker's skin patches' extended ends, red over green over blue, no fabric over .8 in a channel nor a pure primary (its weakest channel at least .06 of its strongest).
- **What the stage draws in the dancers' place (decision 22)**: people of twelve bodies, six men 1.80 m and six women 1.67 m tall on average, each person within .20 m of that by the spread of adults (a deviation of .068 m), a fifth of them with a phone; the clearing round the In crowd View, 1.9 m wide from z 25.35 to 27.95; and some of the first row, 1.05 m and more apart, at the barrier with both hands on its rail (1.127 m up, 28 mm in radius), which they let go of to raise their arms in a drop.
- **The performer**: stands in the booth at (0, 3.41, −3.325), his toes behind the desk's drape and his hips up to it (on the stage .1125 m higher with the booth, decision 13); torso and head with 36 hair locks; nods and grooves with the beat and cheers between beats 12.4 and 22.3 of each act (not in act 1); the arms reach the console with an upper arm of .32 m and a forearm of .29 m, the reach at most .609 m.

### (g) The show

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
- The sheet gives beams as a far-end width at a length; the show model states zoom as a beam angle in degrees, and package D derives it from these.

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

### (h) Views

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

- The Crane is flown by an operator in seven moves over the show, each held where it lands (decision 21):

  | Move | Seconds of the show | Lands at (x, y) | Through                                      |
  | ---- | ------------------- | --------------- | -------------------------------------------- |
  | 1    | .4 to 12.4          | (6.5, 12.4)     | the opening's first phrase and cue           |
  | 2    | 15.2 to 28.6        | (11.5, 6.4)     | the breakdown, sinking under the low battens |
  | 3    | 31.2 to 43.6        | (−3, 10.4)      | the build; it holds across the drop          |
  | 4    | 46.4 to 54.6        | (−12, 12.8)     | the drop, up and away                        |
  | 5    | 57.4 to 68.4        | (−1, 8.2)       | the way into the finale                      |
  | 6    | 71.6 to 80.2        | (−8.5, 11.4)    | the finale                                   |
  | 7    | 83 to 87.4          | (−9.5, 9)       | the last bars, sinking                       |

### (i) Sound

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

## 2. How it is built

The engine's own system for each job (ADR 0038); the files are the code's to decide, and a package's entry in section 3 names what it owns.

- **Geometry.** The Generator builds each shape from its design dimensions with the Geometry Script library on a `UDynamicMesh` (boxes and rounded boxes, cylinders and capsules, tori, revolves, sweeps along paths, extrusions, stairs; bevels, booleans, solidify, normals, UVs and material ids), with GeometryCore operators where it lacks something, at the detail the engine affords (real bevels, round sections, real perforation where it shows). Each mesh gets one material slot per finish and is saved as a Nanite static mesh by `MeshAssetWriter`, with deterministic ids (ADR 0034). Repeated shapes (fixtures, cabinets, barricades, pit units, dancers) are instanced.
- **Surfaces.** Material expression graphs and material functions built in code by `MaterialAssetWriter`: a parent per kind of surface and an instance per finish. A pattern that is a texture (perforation, brushing, the LED diode grid) is baked by the Generator into a texture, so it filters and mips. Custom HLSL (`Shaders/`, mapped at `/Project/Perihelion` once the runtime module loads in `PostConfigInit`) for what passes the test of [Building with the engine](conventions/building.md#the-engines-system-for-each-job): among the surfaces, the generative content of the booth's small screens. The LED wall, the wings, the booth's front and the ribbons sample one texture, which compute shaders draw layer by layer each frame (`Private/Screens/`). No surface lights itself: light comes from lights and Lumen, and emissive screens light the hall through Lumen.
- **The show model.** The stage's own model in a lighting desk's vocabulary, owned by the show package (D), in Unreal's types (`FVector`, `FRotator`, `FLinearColor`, `FMath`):
  - a **fixture** has pan and tilt (degrees), dimmer (0 to 1), colour (linear), zoom (beam angle, degrees) and strobe;
  - a **rail** and a **flown batten** have a height, a roll (degrees) and, for a batten, a drop;
  - a **laser** bank has a pattern, a colour and a level;
  - **pyro** and **CO2** have cues;
  - **the clock** gives seconds, beat, act and phrase.
  - The built-in show is a program on that model (section 1(g)); a frame of it is a pure function of the clock. The show's global values reach the materials through the parameter collection `MPC_Show` (`ShowParameters`). The exact types and names are the code's to decide; this plan fixes the vocabulary.
- **Light.** One movable spot light per fixture (384) in physical units under MegaLights, its cone angle from zoom, its intensity from dimmer, its colour, its strobe; a light function or IES profile gives the beam its texture. Every fixture casts ray-traced shadows, so no light passes through what stands in its way: with MegaLights that costs .5 ms a frame more than shadows for the 16 nearest the view.
- **Beams and air.** An exponential height fog with volumetric fog holds the haze, thickened by the volume material `StageHaze` into the hall's air (decision 19) and lit there by the effects. A head's shaft is its beam's: an additive cone (`RigLights::BeamMaterial`) that integrates along each view ray what the haze scatters out of the beam, from the same intensity as the spot light that draws the pool. The lights' own scattering in the fog, the cheaper design it was measured against, is coarser by the fog's froxels and blind to gobos (`Perihelion.RigLights.FogShafts 1` shows it).
- **Effects.** Niagara systems for haze, dust, CO2 jets, pyro fireballs and sparks; a burst may carry a short-lived light. A CO2 jet is a medium, marched in a box of its own (`JetFog`): its rim is seen through, and the heads whose beams cross it light it from inside in their colours, as the LED wall's picture and the hall do faintly from around it; what stands in the air of the jets is written into `MPC_Plumes` each frame (`PlumeBlock`) for a beam's material to read. What the real devices look like is in [`research/effect-devices.md`](research/effect-devices.md). How the lasers are drawn (Niagara beams or thin emissive meshes) is decided by package E by capture.
- **Smoke and confetti** (decision 23). Two passes of the stage's own on the graphics card, since no system of the engine does either: its fog has cells metres long, and its particles cannot put half a million pieces back where they were when the show jumps.
  - **Smoke** (`SmokeAir.usf`): the puffs a jet's own law lets out (`SmokePlume`) are gathered into a volume; every ray of the heads and lasers is followed through it; the light spreads in it from cell to cell; and each pixel looks through it. The materials of all that shines in the air read their share of what passes (`StageSmoke.ush`).
  - **Confetti** (`ConfettiAir.usf`): each piece's place is worked out in steps of a tenth of a second from the shot on, over a map of the ground drawn from the ray-traced scene, and the engine draws those in the picture as lit, solid slips, each bent over more quads the larger it is seen, through a vertex factory of the stage's own.
- **Crowd and performer.** People designed in code (decision 22): forms meshed by GeometryCore's marching cubes, cloth hung by Chaos, hair grown as locks, all skinned to the engine's mannequin's skeleton with a jaw, eyes and lids added. The crowd is instanced skinned meshes on the GPU's animation tracks, out of ray tracing; the people near the lens and the performer are skeletal meshes posed on the CPU.
- **Cameras and image.** Each View is a cine camera with real lens values (focal length and sensor from the design's field of view); its sensitivity, shutter and aperture expose the picture and set its depth of field (decision 18); the post-process volume sets bloom, lens flares, grain, vignette and tone mapping, one for all.
- **Sound.** The engine's audio mixer: one procedural source at the PA (`UPerihelionHallSoundComponent`) under its attenuation, and its own reverberation for the hall; the engine puts the listener at the View's camera (decision 27).
- **Randomness.** `FRandomStream` with fixed seeds wherever variety is wanted (crowd, dust, sparks), so every run is the same and the result has the design's density and variety.
- **Stage actor, director and Remote Control.** `APerihelionStage` owns every stage part (`UPerihelionStagePart`, found by class) and shows them one frame each tick; a director chooses between the built-in show and Remote Control. Remote Control reaches only the stage actor's functions (ADR 0037), each taking one struct in the desk's vocabulary, in the stage plan's metres and degrees. The command line holds a View and moment (`-PerihelionView=`, `-PerihelionTime=`, `-PerihelionPaused`), so captures are deterministic: `-PerihelionPaused` is a capture's hold, which freezes the rig's devices with the moment (`FDesk::Freeze`), where a desk's hold over Remote Control lets them run on in real time.
- **The kernel every package builds on**: `GeneratorStep` and `GeneratorContext` (steps run in order: Textures 150, Materials 200, Meshes 300, Crowd 400, Map 900, and a step a package registers), `MeshAssetWriter`, `MaterialAssetWriter`, `StageSpace`, `StagePart`, `StageAssets`, `ShowParameters` and `Finish`.

## 3. Work packages

**Order:** A2 lands first and alone. B1, B2, C, D, F and G then run in parallel; E builds on the show model D fixes first. H's tools exist.

### Package A2: Foundation (#2342)

- **Owns:** the `.uproject` (the `PostConfigInit` loading phase, the `GeometryScripting` plugin), both `.Build.cs`, the Generator's kernel (`GeneratorStep`, `GeneratorContext`, the writers), the glue from a Geometry Script `UDynamicMesh` to a saved Nanite static mesh with one slot per finish, and the helpers for material graphs.
- **Builds with:** Geometry Script, `FMeshDescription` conversion, `MeshAssetWriter`, `UMaterialEditingLibrary`.
- **Done when:** a Spec builds a rounded box of design dimensions through the glue and finds its bounds in centimetres and one section per finish; `unreal:generate` writes it as a Nanite mesh.

### Package B1: Venue structure (#2342)

- **Owns:** trusses, the LED wall's frame and the wings' towers, hung and roof trusses, rails and flown battens (structure and their moving roots), rigging hardware and the 54 cables, the hall (decision 17), the platform, deck, risers, stairs and front of stage, the wing baffles and the washes.
- **Builds with:** Geometry Script sweeps and boxes for the truss (chords, diagonals, verticals, at the section of 1(b)), instancing for repeated parts, one scene component per moving batten and rail, cable components or swept meshes re-aimed per frame.
- **Done when:** `Perihelion.VenueLayout` asserts the sheet's facts (LED wall frame at (0, 10, −16.9), 26.076 × 17.085 m; 11 roof trusses from z −14 to 66; 40 pit units, 54 barricades, the risers at their places) to the millimetre; every opaque mesh is Nanite; captures of the Hall and Stage Views.

### Package B2: Venue props (#2342)

- **Owns:** the moving head, designed as a real fixture (base, yoke, head as separate meshes whose pivots are the pan and tilt axes), its clamp and mounts, the ladders, the laser projectors, the PA, the CO2 and pyro nozzles and the booth set.
- **Builds with:** Geometry Script revolves for the head's barrel and lens, extrusions with bevels for the yoke, rounded boxes for the base; instancing for the 384 heads and 60 cabinets.
- **Done when:** a Spec places the pan axis through the base's centre and the tilt axis .448 m above it, through the head's centre; the 60 cabinets, 6 laser projectors, 6 CO2 and 10 pyro nozzles stand at the sheet's places; a close capture of one head.

### Package C: Surfaces and screens (#2343)

- **Owns:** the finish material and its 16 instances, the stage's other surfaces (section 1(d)), the screens (LED wall and wings, ribbons, rail strips, edge lights, balcony strips, spine LEDs, the pixel lines, the booth's panel and small screens), the baked textures, the screen shaders.
- **Builds with:** material graphs and functions; baked textures for perforation, brushing and the diode grid; the LED screens' content drawn once a frame into a texture their material samples (`Private/Screens/`); Custom HLSL for the small screens' content, driven by `MPC_Show`; emissive screens as Lumen light sources.
- **Done when:** `Perihelion.SurfaceMaterials`: every asset exists and compiles on SM6 with no error, with the usage flags its meshes need; captures of the LED wall in all six act looks and six cue motifs and a Front row close-up of the diode grid; the wall's colour visible on the crowd and the deck.

### Package D: Show model and built-in show (#2344)

- **Owns:** the show model (section 2), the rig layout (every fixture's slot: group, place, what it hangs from; the rails, battens and laser banks), the built-in show and its Specs, `ShowParameters`' fields.
- **Builds with:** plain C++ in Unreal's types; the design sample for the expected values.
- **Done when:** Specs assert 384 fixtures (55/65/49/26/29/160) and 88 rays; at 16.5 s beat 35.2, act 1, phrase 2 (halo, motif 3, backdrop .07, gel 69ffdf) with the cue not yet faded in; the colours of chosen fixtures at six or more moments within 1/255 of the design sample; the same moment always gives the same frame.

### Package E: Light, air, effects and image (#2344)

- **Owns:** the 384 spot lights and the lens glow driven by the show model, the fog, the Niagara systems (haze, dust, CO2 jets, pyro, sparks), the lasers, the post-process volume and exposure, `DefaultEngine.ini` keys these need.
- **Builds with:** MegaLights spot lights with light functions or IES profiles, volumetric fog, Niagara, the post-process volume.
- **Done when:** `Perihelion.RigLights`: 384 spot lights, each aimed along its fixture's head within .1°; captures of all seven Views with beams, pools, lasers, CO2, pyro and dust; the frame cost of lights, fog and effects recorded with `--perf`; the set of shadowed lights fixed by that measurement.

### Package F: Crowd and performer (#2345)

- **Owns:** the dancer variants, the crowd's layout and its motion, the crowd's surfaces, the performer's skeletal mesh, its animation and its surfaces, a `Perihelion.Crowd` console variable.
- **Builds with:** Geometry Script and `FRandomStream` for the variants and the layout, instanced meshes with world position offset and per-instance data, a skeletal mesh with the engine's IK for the performer. How many variants the variety needs is the code's to decide by capture.
- **Done when:** `Perihelion.CrowdLayout`: 7,198 dancers in near, mid and far tiers of 568, 4,049 and 2,581, the aisle free, rows and columns at the sheet's spacing; `Perihelion.PerformerPose`: upper arm .32 m and forearm .29 m, reach at most .609 m; frame time measured with and without the crowd.

### Package G: Stage actor, director, Views, Remote Control and map (#2346)

- **Owns:** `APerihelionStage` and its command structs, the director, the Views as cine cameras, the stage map's step (the stage actor, the fog and post-process actors E configures), `DefaultRemoteControl.ini`, `DefaultGame.ini`, the launch switches, `apps/stage/README.md`.
- **Builds with:** cine camera actors, `UFUNCTION(BlueprintCallable)` functions taking one struct each.
- **Done when:** `Perihelion.Views`: the Floor View stands at (−3400, 0, 258) cm with a 54° vertical field of view; `Perihelion.Director`: control passes to Remote Control and back; `Perihelion.PerihelionStage`: every function is `BlueprintCallable` with one struct parameter in the stage plan's metres and degrees.

### Package H: Tools (#2347, the #2346 script)

- **Owns:** the workspace's command line for captures and Remote Control (`unreal:capture`, `unreal:remote`).
- **Done when:** captures take `--view` and `--time`; `unreal:remote` changes the running stage over HTTP and WebSocket; 7 Views × 6 moments captured; frame times at 2560×1440 and 1920×1080 measured the same way.

## 4. Decisions

1. **One fixture, fully detailed.** All 498 heads are the detailed moving head of section 1(c), Nanite, with no swap to a simpler model near the camera.
2. **The crowd's motion stays light** (replaced by decision 22: the crowd plays animation tracks on the GPU and is out of ray tracing). Nanite instances with world position offset limited to about 50 cm; ray tracing sees the rest pose; where Nanite's normals miss the motion, the material rebuilds them from the pose.
3. **One material slot per finish.** A mesh carries one polygon group per finish, each a material slot with that finish's instance; no finish id is stored in a vertex.
4. **Moving parts.** One scene component per rail and batten, set each tick; the heads' base, yoke and head as three instanced meshes updated in one batch per frame; one movable spot light per head; if MegaLights is unstable on Metal, only the fixtures nearest the view are shadowed.
5. **No screen-space derivatives on Nanite.** Custom HLSL on a Nanite material uses no `ddx` or `fwidth`, since Nanite shades in compute on Metal; the screens are non-Nanite planes, so their derivatives stay valid.
6. **Manual exposure.** The camera's own numbers expose the picture and nothing meters it: the engine's physical camera, auto exposure off. Each View has its exposure (decision 18); the tone curve and bloom are the post-process volume's, one for all.
7. **Every View watches the one stage (#2672).** No View has a set, colours or a show of its own, so a View changes the camera alone and no part asks which one is watched.
8. **The stage actor is the director object.** Remote Control has no preset; it reaches the stage actor's functions (ADR 0037).
9. **The design sample is data.** The Score's expected values at given moments stay in one file beside the Specs that read them (`Private/Tests/DesignSample.tsv`, decision 15), never recomputed by the code under test; a change of the design changes the file in the same change.
10. **Determinism.** Everything that moves follows the show clock, randomness comes from fixed seeds, and the transport is set from the command line.
11. **Gap columns: the owner's departure from the sheet (#2406).** The owner asked for vertical arrays of moving heads, and two laser projectors, in every gap between the backdrop's screens, and for wider gaps. The sheet's gaps are .55 m, narrower than a head's pan sweep, so the wings change; the wall stays 26 × 17 m and the depth steps stay.
    - **Wings:** five a side, each 2.5 m wide (five whole .5 m tiles) at a pitch of 3.5 m, centres at x = ±(15.25 + 3.5 i), heights 17, 16, 15, 14 and 13 m (whole tiles) centred at y 10 (10.0125 on the stage, decision 13); the gap beside the wall and between wings is 1 m clear. The outermost edge stands at x ±30.5, 2.5 m inside the audience floor's sides (x ±33); the sheet's outermost wing (x 33.03 to 37.38) would stand wholly outside the hall.
    - **Columns:** one in each of the 10 gaps, its heads hung under shelves at the ladders' pitch of 1.067 m in the nearer screen's plane, as many as fit a hand (.1 m) inside the shorter neighbouring screen's top and bottom: 15, 14, 13, 13 and 12 places from the wall out. A Robin Forte's pan sweep (radius .380 m, from Robe's dimension drawing) leaves .12 m to each screen's edge.
    - **Lasers:** a projector takes the places a third and two thirds up each column, 20 in all, in their own bank; 114 heads remain.
    - **Steel:** each column hangs from a tower-section mast standing on the deck .571 m behind its heads, inside their sweep, and each wing's tower stands behind its wing.
    - **The show:** in acts 0 to 3 the columns are a wall of light behind the performer (fans opening in act 0, a slow crest up and down in act 1, pinning the booth with a chase in act 2, fanning and turning on the audience at each hit in act 3), the head at every fourth place (places 2, 6, 10 and 14) holds the booth in acts 4 and 5, and the gap projectors play every laser pattern and cue in shapes of their own.
12. **Every LED surface in whole tiles of one panel: the owner's departure from the sheet.** The owner asked for every LED wall to be consistent: the wall, the wings, the booth's front and the carriers' screens are one coarse-pitch panel of .5 m tiles with 22 diodes across a tile (22.7 mm pitch), so each surface is whole tiles and every tile edge falls between two diodes. The sheet's first sizes were no whole tiles and round to them: the booth's panel becomes 9 × 2 m (18 × 4 tiles, the block's whole front face, 2 cm proud of it), a rail's strip 9 × 1 m (its bottom kept at .32 m over the truss, so its centre rises to .82), a batten's screens 9 × 1 m each (centres kept).
    - **Level:** the LED walls' master level is the desk's (`Screens.WallLevel`, 0 to 1 of the panel's rated white), at `WallLevelIndoors` by default: .12 of the 5,000-nit panel (`ScreenLuminance::LedWall`), a full white of 600 nits, which `Perihelion.ScreenLuminance` holds between 500 and 800 nits; where that white sits on the tone curve is the exposure's of the View (decision 18).
13. **Nothing stands in the deck (#2417).** The sheet centres the wall 10 m up and the booth's panel 2.4 m up, so the wall's frame reaches 12.5 mm and the booth's panel frame 11.25 cm below the deck's top (1.47), and the booth block 7 cm. The stage lifts each by exactly its overlap, derived from the deck's top and the frame's own margin (`VenueLayout::ScreenCentreHeight`, `VenueLayout::BoothDeskTop`), never a literal: the wall and every wing share the centre line 10.0125 m (the outer wings, which never reached the deck, keep the line with the wall), and the booth, its panel kept 9 × 2 m and its block reaching down to the deck, rises .1125 m with everything on it. The flown battens' screens keep above head height (2.5 m) over the floor and the rake through the whole show.
14. **Every laser is a real projector (the owner's realism bar for every fixture).** The sheet counts fixed rays, each a bright line; the stage draws what a real 30 W RGB projector on galvanometer scanners shows (`LaserPersonality.h`, Laserworld's PL-30.000RGB MK3 by its data sheet). A projector has one beam, which its scanners carry along a figure: a sheet, a wave or a tunnel where it runs on, a fan or a cone of beams where it dwells and blanks the way between, so whatever it draws shares its 30 W, and its colour is the mix of three diode lines (638, 520 and 450 nm), a yellow being red and green at once.
    - **One shutter for the eye and the camera (#2466):** a laser shows the mean of its scans, never the part of a pass one exposure of 1/120 s catches. An eye sees a figure drawn more than 20 times a second stand still (Kvant's Spectrum manual, p. 5), the show's slowest figure comes round over 200 times a second (`Perihelion.Lasers`), and photographs of shows hold whole sheets, tunnels and fans; the short exposure made beams pop in and out of the picture, which a camera whose shutter stays open for the scanners' round never would. A captured moment is so the same in every world (#2423).
    - **The light:** a beam 6.5 mm wide that widens by a milliradian, smooth, since a slice of haze holds thousands of droplets; its light falls on the haze (`StageHaze`), lands on what it meets and glows at the projector's window, integrated along each view ray in closed form (`Shaders/StageLaser.ush`) as the heads' shafts are.
    - **Where the light ends (#2587):** at the first solid thing in its way, and nowhere in a gap, the owner's rule for every light. A sheet that crosses a truss runs on behind it in stripes, one shadow per tube.
      - **By the renderer's own scene:** a pass on the graphics card traces 64 rays over each degree of a sheet, one per beam and 16 by 16 over each moving head's beam through the ray-traced scene (`UPerihelionLightReach`, `Shaders/LightReach.usf`), which is the stage's real triangles where they stand in the frame, so nothing of the stage is described a second time and a new prop is in by itself. It runs before the lights, the fog and the lights' meshes are drawn, which so read the ends of the frame they draw, and writes them into one texture whose layout is `Shaders/LightReachLayout.ush`. A head's shaft reads its rays with an offset of its own per sample, so the edge of what stands in the way is soft across a ray's width. A lit strobe has 16 by 16 of its own, which only the check reads, since the engine shadows its light itself.
      - **What does not stop it:** the housing the light leaves, the haze's own meshes, the fire, fog and sparks of the effect devices, and the crowd. A masked material would stop light in its holes too: only the performer's hair is one, and it is kept out of the ray-traced scene; a Spec holds that no other mesh has one.
      - **Nothing is dropped for being small:** the engine leaves what fills less than a degree of the picture out of its ray-traced scene, a head from about 20 m on, which `r.RayTracing.Culling=0` ends.
      - **The safety zones** are judged by where the light would run in the empty hall (`LaserBeams::ReachInHall`), since a projector does not know where a batten hangs. The light also runs there where the renderer has no ray-traced scene, with an error.
      - **Proved by** `Perihelion.LaserBeams` and `Perihelion.LightReach` for what the lights ask, and by `compare:reaches` for what the graphics card answers.
    - **The haze in a sheet:** a sheet is a slice of the air a few centimetres thick, so it shows the folds that the metres of haze in a head's shaft average out. They are the hall's own (decision 19), so two sheets that cross show the same wisp where they meet, and a shaft beside them its next stretch. A sheet also stands in fine rays, one per point the controller sends, whose strength is read off photographs of scanned sheets.
    - **Scan field and safety zones:** a figure's part outside the 50° scan field about its projector's axis is not drawn, and light that would cross the audience less than 3 m over the floor or rake is blanked, as a real projector's stored safety zones do in every mode; the desk refuses no look for it. Each housing is turned on its mount to where its looks lie, and the Score's looks lie inside both, so nothing of them is lost.
    - **The upper pair hangs where its light is free (#2676).** The sheet had bank 2 on top of the hang bar at z −8 (±13.9, 19.61, −8), 2.8 m behind the baffles' middle bar (y 18.97, z −5.2), on which 71 % of its light ended. A rigger hangs a projector with nothing in front of its window, so the pair hangs upside down under the baffles' front bar (y 20.64, z 1.6), downstage of the rails:
      - **The hanger:** a steel base plate under the bar's two bottom chords, a half coupler near each of its corners, bolted through it, and a safety wire round the rear chord. The housing's centre is .48 m under the chords' middles.
      - **Across:** ±15.0, in the gap between two rails, and far enough out that the fans, which turn in to 27° off the line toward the audience, pass the PA's legs (x ±12.9 to ±13.8, z 3) by half a metre.
      - **The rule for every projector:** nothing stands in the first 3 m of the light it is programmed to draw, at any moment of the show (`Perihelion.LightReach`).
    - **The cameras' zones:** a beam into a lens damages the sensor and washes out the picture, so no laser shines into a View's camera.
      - **Sourced:** producers of televised shows have camera places avoided (ILDA, [camera sensor damage](https://ilda.com/camera-sensor-damage.htm), which gives no distance), and a projector's attenuation map is the tool: 64 by 64 cells over the scan field, each at a level of its own from 0 to 100 % (Pangolin, BEYOND's manual, [projection zones](https://wiki.pangolin.com/beyond:projection_zones-new)).
      - **The stage's own:** half a cell each way round a camera and 10 cm round its lens are dark, 0.37 m at 40 m, so no light at all enters there, and by the second cell the light is back at its full level. The cell is the map's own grain; the half, the 10 cm and the fade are the stage's choice. A wider dark middle cut a hole into sheets that only pass the Crane, and a harder edge turned a third of its picture black within one frame.
      - **The zone goes with the Crane:** every frame tells it where each View's camera stands (`FShowFrame::Cameras`), the same places the stage puts its own camera at. No source describes a map that follows a camera. The zones take 0.46 % of the show's laser light, all of it at the Crane, whose lens a sheet would otherwise meet (`Perihelion.Lasers`, at 60 frames a second).
      - **The Hall View** stands 4.6 m in front of a gap column, where a laser operator would sooner move the camera than blank around it. It stays: the Score's light passes its lens 0.305 m off at the nearest (33.0 s, sampled at 60 frames a second), and its zone ends at 0.23 m, so it takes no light from the show.
      - **Without a zone:** a camera placed by hand (`--camera`), whose lens a beam may hit, and nobody is taken to stand on the balconies, whose heads the 3 m over the floor and rake do not cover.
      - **To compare:** `Perihelion.Lasers.CameraZones 0` lets the light through, from the next frame of a playing show on.
    - **The programme is the stage's own.** The sheet's when stays: which acts and cues play lasers, and their colours. What plays is programmed for real projectors, a few figures at full power instead of 88 rays at once: beams, tunnels, rolling waves, chases, crossing fans and upright sheets for the acts; a ceiling of sheets 3 m over the heads, parting fans and tunnels for the cues (`Score/Lasers.cpp`). Haze throws a laser's light forward, so the figures run toward the audience and the camera.
15. **The show holds its looks and moves as real heads and hoists do: the owner's departure from the sheet (#2467, #2468, #2478).** The owner found the lights unrealistically fast and the programming flickering. What stays from section 1(g) is what makes it this show: the tempo, the acts and phrases, the twelve cues with their order, timing, aims, motifs, gels and laser looks, the palettes, the pyro and the CO2. The levels, the aims' paths, the zooms and the truss moves are the stage's own programme, and `Perihelion.Programme` and `Perihelion.Trusses` hold them by what a viewer and a rig can take, not by sampled values.
    - **Looks that hold.** Every group rests at a level of its own per act (`RowLevels`), on two of its four circuits; the circuits hand on once a phrase over eight beats, and a swell of a seventh runs out along each row once a phrase. The kick is in no head: it lifts the LED strips alone, by a fifth, over 75 ms. A lit head stays lit four beats or more at the median, no head's level steps by more than a tenth of full from one desk step (1/44 s) to the next, and the rig never rises and falls back by a tenth of its peak within a beat, but at an accent.
    - **Drawn on black.** At least half the rig is out at every moment but an accent's, and two thirds at the median. A row lights every second circuit, a gap column every second head, two of the four flown banks swell at a time, and the rows a cue does not take leave the stage to it over the beats before it, but for one that carries on below it (the rails under the open, the apron under the cross, the columns under the halo, the relay and the blade, none under the iris).
    - **Low on purpose.** The rows rest at 0.04 to 0.22 of a head's full output, the cues stand at 0.05 to 0.3, a hit at 0.4 and the most behind an image at 0.45, so there is always light to go to. Judge the hall's darkness on these levels, by the light on it and not by a View's exposure (decision 18). The hall's working light at its legal levels (exit signs at 500 nits, aisles at 2.2 lx) puts 0.05 to 2 lx on the crowd, and dark clothing leaves near black at about 9 lx: it gives the hall points, edges and depth and does not lift a dark look out of near black. What lights a real crowd in a dark look is the show itself, the light it sends into the audience: blinders, beams across the crowd, the wall's own light. Whether the programme sends more of it is the owner's to decide (#2434).
    - **The arc.** The opening opens up; act 1 is a breakdown under half the light of the acts around it; act 2 builds from half to full over seven bars and sinks to a third in the bar before the drop; act 3 is the drop; acts 4 and 5 are the nearly dark finale, whose last bars let go.
    - **Cues marked in black.** An aiming cue takes two or three rows: open the apron and the back row, cross the rear truss and the ladders, blade the apron and the rear truss, iris the rails, the ladders and the back row. The heads it takes go out with the cue before, move onto their marks over the six beats before it in the dark, open on the cue's beat, and ease back into the look over the first two bars of the next phrase in the light. Halo and relay aim nothing. Positions fade on pan and tilt, as a desk's do, so no beam is dragged across a head's own axis, where its yoke would have to spin; the rails' washes, the flown banks' centre pairs and the iris's point keep clear of the line straight down for the same reason.
    - **What stands in the beams (#2450).** Fans, cuts and hits are open, narrow and hard. The held, quiet looks stand in breakups that take half a minute for a turn, so the air holds separate rays: the flown banks and the rails through the breakdown, the flown banks and the picked apron heads in the finale. The drop's cross takes a prism, so the cue that was hard in the opening fills the room; the washes are frosted. Between a quarter and a half of the light has an image in it, and each gobo and prism changes while its head is dark (`Score/Wheels.cpp`, `Perihelion.Wheels`).
    - **Over the heads.** The fans of the rails and of the flown banks pass over the audience: no moment throws more than 900 lux into the Floor view's camera, half of what one head at full would.
    - **Accents, six in the show.** The strobe field hits on beats 96, 97, 98, 104, 112 and 120 (decision 24), and on four of them the gap columns with it. Every second head up the gap columns strikes on beats 96, 104, 112 and 120, to two fifths of full, five times its rest, held a third of a beat and rung out over a beat and a quarter; they turn from the booth and fan out over the audience in the dark under the iris before.
    - **The audience, lit twice.** A show lights its audience at its big moments, and a broadcast's shots of the crowd are lit by it. Under the first cue of the opening and of the build before the drop, which leave the flown banks dark, every second head of the two banks nearest the stage turns on the crowd in black and washes its first forty metres, frosted and in its bank's colour under the cue's gel, from the tenth beat of the phrase to its last. It comes from over the stage's side, so it falls on faces. No fixture was added for it (`Score/AudienceLight.h`).
    - **The jets, lit from behind.** Snow throws light forward, so two heads of the rear truss, 13 m above and behind each CO2 jet, shoot through its plume toward the audience while it blasts and go with the cloud it leaves. They find their marks in the dark under the drop's last cue and are out of the finale's looks and cues: the outer jets' until act 4's last blast, the middle two's, which blast through act 5, until the show's.
    - **Crossing acts.** Light, colours and the walls' pictures cross over an act's last bar and land on the next one's first beat; the heads that stay lit take its first two bars to move.
    - **What a head and a hoist can do.** The programme asks no head for more than its motors do (`FixturePersonality.h`: 185 °/s and 124 °/s² of pan, 110 °/s and 102 °/s² of tilt), and no truss's end for more than a CyberHoist II CH0500S's 0.467 m/s and 0.933 m/s² (`HoistPersonality.h`, Ampco Flashlight's product sheet). The desk holds what the Director sends a truss or the baffles to the same hoists. So the rails take two acts to rise and fall, and the battens fly halfway to their low trim, 4 to 5 m, over an act and back over the next (beats 30 to 96 and 124 to 191), and change between the crown and the fold while they hold their trim. The baffles, which the sheet shows from one frame to the next, come down over the phrase before the finale (beats 112 to 128) and go up over the opening's first.
    - **Photosensitive viewers: one limit on flicker over the whole room (#2773).** However the stage is asked to flash, over Remote Control or by the Score, its light flashes at most three times in any second, with at least 334 ms from the start of one flash to the start of the next, and at most five times in any five seconds. The sources are in [`research/roof-strobes.md`](research/roof-strobes.md): ITU-R BT.1702-3 (November 2023) and the W3C's guidelines (WCAG 2.2, 2.3.1) allow three a second over more than a quarter of a picture and a tenth of a screen, and the first gives the 334 ms and warns of flashing that goes on for more than five seconds. The British guide for venues (HSG195) allows four; the lower number holds here, since the stage is seen on screens as well as in a headset.
      - **What counts as one flash:** a rise and a fall of the light by a tenth of its peak, taken together over everything that can light a large part of the picture: the heads' shutters, the strobe field, the pixel lines and the LED walls. Halves of the rig set out of step count as one room. The spine LEDs are out of it: they light nothing, no one can program them, and their chase runs on over eight beats.
      - **The groups of LED panels count for themselves too.** The wall, the wings, the booth, the rails and the flown battens are each counted beside the room, and so is every combination of them, since a wall that flashes against all other panels leaves the room's light as it is. Their light is taken on the room's scale, by their share of the LED area: 35 % for the wall, 30 % for the wings, 29 % for the battens, 5 % for the rails and 1.4 % for the booth. A tenth is reached by a mean light of the wall's own of 5 % of its white, of the wings or the battens of 6 %, and of the rails of a third; the booth never reaches it alone. So what runs fast within a group or across them passes for as long as each group's light, and that of any of them together, swings by less. Of the panels only those that flashed are held, the fewest groups first.
      - **What it does.** The limit sits behind the desk (`FFlickerLimit`), after the Score and the Programmer. A flash that comes too soon is left out whole and never delayed, so what is left stays on the beat; a light switched on too soon after another flash waits until the room may brighten again. A chase and a sparkle pass, since the light in the room holds or rises once.
      - **No flash between two steps.** The limit takes the room's light 44 times a second. A frame shows the walls' picture and the pixel lines at its own moment, and as they were at the last step wherever they would give half a flash more or less light than the limit let pass there. So what is drawn stays with what was counted, at any frame rate.
      - **On in every world, and nothing lifts it:** no command, no console variable. `GetState` names its two numbers and counts what it left out, and a command that programs lights is answered with whether it leaves out a flash of what the stage is asked for.
      - **What it does not cover:** changes of colour alone, what moves within the picture of a group of panels while that group's brightness holds, and heads, strobes or pixel lines that flash against each other or against the panels, which only the room's count sees.
      - **Held by** `Perihelion.FlickerLimit` and `Perihelion.RoomLights`; `Perihelion.Programme` holds the Score to the same count, so the limit never has to leave out a flash of it. No cue strobes its heads: the field's hits, on the accents' beats, are the show's only flashes, and the pixel lines, struck with the first of them, are part of it.
    - **A warning first, and a Show without the flashes (#2774).** The limit makes flashing rarer and no viewer safe: the British guide for venues reckons that at its own limit, four a second, one in twenty flicker-sensitive people is still at risk, and asks for a warning at the entrance. The review for the Epilepsy Foundation counts flashes at 3 to 60 a second over 10 to 25 % of the view as a risk, a share the strobe field fills ([`research/roof-strobes.md`](research/roof-strobes.md)).
      - **The warning** stands before the first Show of every session. The Show waits behind it on its opening moment, and until it is answered every flash is softened, whoever asks for it. It is one panel over the blurred stage: a line of the strobes' light over time, whose peaks sink to low hills as the switch is turned on, one headline (28 px), one paragraph (16 px), the switch with its caption (14 px) and one button, all in the engine's own typeface at medium weight. The line stands still, so the warning never flashes itself.
      - **The setting** softens the flashes and leaves everything else of the Show as it is: a softened light swells and fades where it would flash. It is kept from one session to the next.
      - **A softened flash:** a Strobe gives 0.05 of the light its bar has at full, half the swing that counts as a flash, so the whole field together never makes one. It swells by 0.2 of full a second, holds for half a second after its last flash, longer than two flashes stand apart, so a row of them is one even glow, and fades with a time constant of a quarter of a second. A steady Strobe is held to the same 0.05.
      - **What else is softened:** a Fixture whose Shutter flashes stands open at the same 0.05, and a Fixture, a pixel line or a group of LED panels that is asked to brighten by more than a tenth of its full light within one desk step swells there by 0.2 of full a second. In the Score that is the gap columns' hits and the pixel lines' strike, and in the Opening the hit's pictures; no picture of the Score's own strikes, so the walls show the same with the setting on.
      - **What is not:** the flames, the sparks, the jets, the lasers, and the exposures.
      - **Held by** `Perihelion.SoftenedFlashes`, `Perihelion.RoomLights` and `Perihelion.Desk`, and the panel by `Perihelion.FlashWarning`.
    - **The design sample** (`Private/Tests/DesignSample.tsv`) keeps the rig's plot, the clock, the cues, the colours, the effects and the lasers, and no longer holds a head's pan, tilt, dimmer or zoom, a truss's pose or the kick's envelope: those would pin the programme this decision replaces.
16. **Every effect device stands clear of the moving heads: a departure from the sheet, for the owner to confirm (#2630).** Four of the six CO2 nozzles stood within 15 cm of an apron head, which the jet then blasted into. No crew rigs that. Taking the heads out would renumber the Fixtures a Director addresses, so the nozzles moved instead: midway between two of the apron's slots, at x ±4.2, ±9.0 and ±16.2 (`PropsLayout::Co2NozzleSlots`). `Perihelion.EffectClearance` holds a head's whole pan sweep and a hand's width between every jet, flame unit and fountain and every head it could reach.
17. **The hall is an arena whose steel carries the show (#2637).** The sheet's hall was a box: walls at x ±33 that the platform, a hang bar, the outer rails, the carrier beams and the roof trusses ran through, a flat ceiling at 24 m that carried nothing, and no wall behind the stage. The owner found that its walls and ceiling do not match the realism of the stage.
    - **The walls stand where the floor ends**, at x ±49.5, not at the balconies' fronts. The fascias with their strips stay where they were; behind them are now floors, rows, seats and ways out. Beside the stage, which is 83 m wide, a pleated drape closes the view past its ends.
    - **The clear height stays 24 m**, now the underside of a rigging grid instead of a ceiling. A roof that spans 98 m is 7.4 m deep, so its deck lies at y 32.4, and light that ended on the ceiling now ends among the steel or on the deck.
    - **The rig hangs from the roof.** The rig's own roof trusses are a mother grid: they are slung under a grid of beams that is bolted under the main trusses. No truss, rail, batten, Fixture or hoist moved for it, and no View.
    - **One law throughout**: the German ordinance on places of assembly gives the exits' widths, the steps, rows and guards. What it asks, with its sources and what no source gives, is in [`research/arena-hall.md`](research/arena-hall.md).
    - **Light stops at the hall's steel and passes its gaps**: a grating is bars, a railing is tubes, and no opening is a texture. The perforations real decks and sheets of this kind have are backed with fleece, so no light passes them and none are drawn.
    - **Where the lasers' zones are judged**, the room is still closed by the planes of the clear height and of the floor's sides (`VenueLayout::CeilingHeight`, `SideWall`), since a projector knows no steel; the light itself ends where the renderer's scene has it (decision 14).
    - **The building is grey, not black.** What stands behind the rows is seen by what it returns of the show's light, and black paint returns a twenty-fifth of it. So the fascias are fair-faced concrete, and the steel, the sheet and the seats basalt grey, each with the light reflectance its kind is measured to. No light was added to show them.
    - **The ground truss is left out: a departure from the sheet, for the owner to confirm.** At y 1.3 its lower half lay in the platform and its upper chords ran along the deck through the handrails of the booth's stairs. Nothing stands or hangs on it, and it has no other place: before the platform the pit units reach z 5.64 and the barricades' feet begin at 5.81, and on the deck it would bar the way before the booth.
    - **No two pieces wear alike.** What the hall repeats by the bay carries a number of its own, by which its stains lie elsewhere and its shade is a little lighter or darker, while the joints it was cast with stay. Dust runs down its concrete and its sheet in streaks laid out by the place in the hall, not by the piece.
    - **No real venue is copied**: every measure is one such halls share, or is the stage's own.
    - **The parts of it**: `HallLayout.h` holds the measures, `Source/PerihelionEditor/Private/Hall/` the meshes, and the hall part places them. `Perihelion.HallLayout` and `Perihelion.HallMeshes` hold them to this sheet.
18. **Each View is exposed as its camera's operator would set it (#2715).** A show's cameras are not exposed alike: a vision engineer shades each by hand for what it frames, and rides them through the show. What practice says, with its sources, is in [`research/exposing-the-views.md`](research/exposing-the-views.md); the numbers below are the stage's own, chosen on captures.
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
    - **Held by** `Perihelion.ViewExposure`, `Perihelion.ExposureRides`, `Perihelion.StageCamera` and `Perihelion.Views`.
19. **One air for every light (#2450, #2600, #2721).** The owner: "Light beams from moving heads look too uniform. You should see particles in their light beam", and "You should see the mist in the beam". What a hall's haze is, with its sources, is in [`research/hall-air.md`](research/hall-air.md); `StageAirLayout.ush` holds its figures.
    - **One field.** The haze's density belongs to the hall, not to a light: every shaft, every laser, the fog the effects light and the dust read it where they stand, so a wisp moves from one beam into the next, and whatever a beam carries (a gobo, a prism, a colour, a strobe) shows through it.
    - **How dense.** What four hazers keep up in a hall of 13,000: 0.004 a metre at the floor, 0.006 more from 16 m up, since the warm haze gathers under the roof, and up to 0.048 more round each hazer. They blow through the deck beside the booth (x ±12, z −8) and at the stage's ends (x ±32, z 1); no model of them stands on the stage. So the air over the stage's lip, where most beams rise, holds 0.021 a metre, and the air over the audience, which every View looks through, a quarter to a half of that.
    - **How it is folded.** Three sizes of fold, in blocks of 17, 2.7 and 0.5 m: clouds, wisps and threads, with less contrast the smaller they are. No size lies along the hall or along another, so nothing reads as a pattern, in the white looks least of all.
    - **How it moves.** As slowly as the air of a full hall: 0.19, 0.27 and 0.24 m/s off the stage toward the audience and a little up, each size at a speed of its own and pushed about by the one above. Each drifts whole blocks in the 90 s of the show, so the show starts over without a jump, and one moment is always one picture.
    - **How it throws light.** As droplets of oil or glycol 0.6 µm across do, in two lobes (0.77 forward and 3 % of −0.62 back): a beam is brightest seen toward its source and thin from the side, and what stands beside it stays dark.
    - **The veil from the Floor** was real light in too much haze: at 18 s the second flown bank's open washes, in which the camera stands, and at 6 s the sixteen frosted washes that light the audience. No other light reached that air. Both are the programme's and stay; in this air they leave the wall its contrast.
    - **The dust.** Up to 79,000 motes in the 3.6 m before the camera, a tenth of a millimetre across and larger, about a thousand to a cubic metre where the haze is dense. A mote takes the light of the very beams it hangs in, with their image, colour and shadow, and none outside them. The lens draws it: a point near the focus, a disc of the aperture before and behind it, a streak of 1/120 s along its way.
    - **Held by** `Perihelion.StageHaze`, `Perihelion.StageAir`, `Perihelion.AirVolume` and `Perihelion.Motes`; how it looks is held by no test.
20. **The performer is keyed (#2720).** The owner, asked for a key light on him: "yes". No exposure lifts a face that returns one nit before a wall of a hundred, and a real show lights it. How much light, from where and in which colour, with its sources, is in [`research/key-light-and-camera.md`](research/key-light-and-camera.md).
    - **Two heads of the front flown bank** stand on him through the whole show: the key on the outer end of the inner right batten, 8.8 m out, on the side the Stage View sees him from, and the fill on the inner left one, 7.7 m out. They play no look, cue or hit, light no audience and hold no gobo, as a show's specials do. The bank's other 46 play on.
    - **What his face gets**, turned to the audience:

      | Act  | Light  | Fill's share | Colour  | For                                                              |
      | ---- | ------ | ------------ | ------- | ---------------------------------------------------------------- |
      | 0    | 300 lx | a third      | 4,200 K | warm skin before the opening's blue                              |
      | 1    | 130 lx | a sixth      | 5,600 K | cool, thin and from one side, so the breakdown stays dark        |
      | 2    | 300 lx | a third      | 4,200 K | the build, held through the breath before the drop, he alone lit |
      | 3    | 430 lx | a third      | 5,000 K | the drop: a televised show's 40 foot-candles, neutral in amber   |
      | 4, 5 | none   |              |         | the finale is his silhouette and his backlight                   |

    - **It is a key, no wash.** The blades cut both beams to him, 1.1 m wide and from a hand over his head down to the decks under his hands, so nothing of them lands on the wall or on the booth's screens. As the battens fly, the heads follow him with their zoom and dimmer and the light on him stays as it is.
    - **It crosses with the acts** over their last bar and answers nothing else.
    - **He stands clear of the gap columns' beams in the build (#2720).** All of them on his head put 3,400 lx on his neck and the decks, three stops over the Booth's white at the blade, and drew a white cloud before him in the Stage View. They close a ring round him instead, 3 m from his head, from his shoulders over it, so he stands in a crown of light with his face free of it, and the LED wall alone rims him. In the finale every fourth head holds him as before.
    - **Held by** `Perihelion.KeyLight` and `Perihelion.GapColumns`; that he reads as a face is held by no test.
21. **A camera shows its gain, and a hand flies the Crane (#2722).** Of the seven things that gave a film of the Crane away as rendered, these two were cheap and wrong; the owner wants the low-hanging fruit, not a simulated camera.
    - **The noise follows the gain in use**, from one figure: a live system camera's 62 dB under white at ISO 1,000. At ISO 3,200, 6,400 and 8,000 it is 7, 13 and 16 % of a shadow (two stops under a grey card), 2.5, 4 and 5 % of a grey card and 0.9, 1.4 and 1.6 % of white. A ride that opens the iris adds none, as on a real camera; one that takes gain, in the working light, does. The two Views that stand for a person keep the faint grain they had, under a hundredth of every tone, which every View had before.
    - **The Crane is flown in seven moves**, on the marks of [section 1(h)](#h-views): each starts gently, carries on its weight, lands a touch past its mark with its height the last to settle, eases back and holds for three to five seconds. It travels for two thirds of the show, at 2.2 m a second at most. Its head follows the arm a quarter of a second behind, and neither is ever quite still: they wander by a few centimetres and a tenth of a degree. The show starts over where it ended.
    - **What stays as it was:** the lasers' straightness, the lens's little flare, the screens without pixels and the clean rig, which a broadcast shows too.
    - **Held by** `Perihelion.SensorNoise`, `Perihelion.StageCamera` and `Perihelion.Views`; how either looks is held by no test.
22. **The crowd is people, and near the lens they are people in every strand: the owner's departure from the sheet (#2671).** The sheet's crowd was dancers of simple shapes in three tiers of distance; the stage had drawn the engine's two faceless mannequins in their place. The owner asked for real people, their heads first, and for a crowd simple enough to carry them. What makes a person read as one, with its sources and what the measurements here found, is in [`research/real-people-close-up.md`](research/real-people-close-up.md).
    - **Who they are.** Twelve people, six men and six women, and the performer (`PersonDesign.h`), each with a skull, a face, a weight, a haircut and clothes of their own: shorn, cropped, swept up, parted, long, curled, in a tail and in a bun; one in a cap worn backwards, one in a beanie, two in glasses, two with grown beards, and the performer in headphones. Skin, hair and cloth take their colours from each person's look, so 7,198 people share twelve bodies and nobody stands beside their double.
    - **Made of code and the engine's own systems.** A head and a body are signed-distance forms, meshed by the engine's marching cubes. Hair grows lock by lock from the scalp to a cut and falls on the shoulders. Chaos hangs each top on its body for 1.8 s, once, in the Generator, so the folds are a cloth's own. Skin is shaded by the subsurface profile, hair and cloth by the engine's models for them. Nothing is bought, scanned or downloaded.
    - **Two tiers, one outline.** Up to 24 people within 4 m of the lens and in its view, or within an arm's reach beside it, are drawn with the body's near mesh (119,000 to 221,000 triangles): every strand of hair, brow and lash cut out, the lids and the mouth moving. Everyone else is an instance of the body's crowd mesh (15,000 to 20,000): the same outline and clothes, the hair as an eighth of its locks, broader and solid, over a scalp painted in the hair's colour, since cut-out hair on every head cost 25 ms a frame at the Floor.
    - **A life of their own.** The people drawn near blink about seventeen times a minute, look about with the eyes first and the head after, breathe and shout (`PersonLife`), over the motion their track shares with others. Two people who could touch are never on one track. The performer blinks and breathes too; the moves keep the head.
    - **Everyone joins in their own way (#2764).** At a drop some hold both hands high and open, some hold them loosely by the brow, some give one hand, a pointed finger, a fist or two, clap before the chin or over the head, and one track in each band films it; no one of these has more than a quarter of the floor. Each hand has a strength of its own from beat to beat, and at the barrier the three tracks reach with open hands, with fists or loosely.
    - **Room round the viewer.** In crowd has .95 m free to each side and 1.3 m ahead and behind of z 26.65, so nobody stands nearer than .95 m; within a View's nearest 4 m no two people wear one body with the same hair and top. Everyone but the few who look round or talk faces the stage, so In crowd sees backs and profiles, and Front row, from the barrier, sees 32 faces within 4 m.
    - **Nobody passes through anybody (#2767).** In the crowd as it first stood, 97 of 100 people did at some moment of the show, by more than 2 cm: an arm in a neighbour's trunk, a head in a forearm. Five things keep them apart now, and no person, motion or step of density was given up for it:
      - **The moves are a press of people's, and a change reaches no farther than its two moves (#2788).** Hands go up before the face and over the head, the elbows before the ears; a fist punches up and not out; who claps does it before the chin or over the head. Whoever films stands still while they do. Every change any track makes, left to the music or held at any energy by the desk, is measured on every body of the cast, and none reaches more than 3 cm farther than the two moves it joins.
      - **A lift of the arms is a clip of its own.** An arm gets from the chest or the rail to over the head, and a hand or a phone up from beside the hip, by a clip recorded for it, played forwards or backwards: the engine blends two poses joint by joint, and from an elbow before the ribs to one before the ear that path swings the arm up to 26 cm farther ahead than either move and 8 farther aside. Moves whose elbows are on the same side of the shoulder cross over by the blend alone. Which is which is said where a motion is added (`CrowdRepertoire.cpp`). A clip costs nothing: the GPU blends the same four layers for a person whatever they play, where a blend in the arm's own angles would be a shader of ours in place of the engine's, run for every person in every frame.
      - **The Generator settles the floor once.** Each track's whole loop on each body sweeps a room of its own, 24 directions in 48 layers of 6 cm. Whoever's room lies in a neighbour's, the barrier's or a lens's steps out of it, takes another track of their band or finds a gap near by, 16 cm from where the layout laid them on average (`CrowdSettlement`). The places are saved with the crowd: a frame reads them and works nothing out.
      - **Clothes hold where the skin does.** A cuff and the wrist in it follow the forearm alone, and the skin under a top lies deeper.
      - **A phone lies in the hand.** Three fingers rest flat behind it, the little finger goes round one edge and the thumb over the other. The Generator closes them so in the mesh of whoever holds one and gives them to the hand, so no move of an empty hand takes them through it; they went through the screen before.
    - **How deep is a touch.** The measure is made on the bodies as they are posed, each fitted with about sixty bars, at 128 moments a second, in which the fastest hand goes less than a hand's thickness. Two people may lie 1.5 cm in each other, as cloth gives where people press; an arm may lie 3 cm in its own body, where it presses a loose top flat; skin may stand .3 cm out of the cloth over it. Hair gives by 4 cm before it holds, so its bars are drawn in by as much, and the settling makes room for a full head of it. The hall, its barrier, desks, booth and trusses, is asked at the same 128 moments a second. Whoever stands near a View's lens is asked as the stage draws them, with the turns of the head, the breath and the lean that `PersonLife` lays over their track, at 32 a second (#2789).
    - **Shadows.** The crowd stays out of ray tracing (the owner's decision). MegaLights' and Lumen's traces on screen shadow the chin, the arms and the neighbours, and every body keeps how open each of its points lies. Virtual shadow maps would close the holes the traces leave, but no group of heads was moved to them: the measurement is in the research note.
    - **What it costs.** The crowd takes 12.0 ms of a frame of 97 ms at the Floor, 6.7 of 97 at In crowd, 7.6 of 87 at the Front row and 6.4 of 106 at the Crane (M2 Max, 1080p, 45 s, each set beside the same frame without a crowd in one run). The two mannequins took 6.0 at the Floor and 2.2 at In crowd. Of it the people near the lens are half a millisecond at the Floor and 2.7 ms at In crowd. Three quarters and more is Nanite's visibility buffer; the skin's scattering is 0.4 to 0.6 ms.
    - **Judged at a portrait's distance.** `Perihelion.Crowd.Lineup` stands twelve of them up behind the hall under one light (1 white, 2 blue, 3 red, 4 amber, 5 magenta), turned by `Perihelion.Crowd.LineupTurn`.
    - **What code does not reach.** Under show light a face reads as a person from about 1.4 m, and from behind and the side at 1 m. At 1 m under even light it still looks made: the features are too regular, the skin too smooth and the hairline too clean. A head that reads as nothing in a dark look mostly lacks light, not shape.
    - **Held by** `Perihelion.HeadForm`, `Perihelion.PersonDesign`, `Perihelion.PersonMeasures`, `Perihelion.PersonMesher`, `Perihelion.CrowdBodies`, `Perihelion.PersonLife`, `Perihelion.CrowdLayout`, `Perihelion.CrowdMotion`, `Perihelion.CrowdChanges`, `Perihelion.CrowdSettlement` and `Perihelion.CrowdContacts`.
23. **Twelve smoke machines stand on the stage and twelve confetti cannons hang in the roof: the owner's addition to the sheet (#2750).** The sheet has neither. What the machines are, how their smoke moves and throws light, and what a shot of confetti does in the air, with the sources, is in [`research/smoke-machines.md`](research/smoke-machines.md) and [`research/confetti.md`](research/confetti.md).
    - **Where the smoke comes from.** The stage alone, as the owner decided: none is flown and none stands in the hall. Six vertical foggers along the lip throw the columns; four fan generators upstage and a fog machine in each wing lay the bed. Of the plan the research proposes, the count, the kinds and the machines in the wings are kept, and two places are not. The columns stand in three pairs evenly along the whole lip, at x ±7.8, ±18.6 and ±29.4, where the inner pair frames the LED wall for the audience in the middle and covers none of it. The fan generators stand before the risers and not behind them, where they would blow against the risers' backs: the inner pair past the booth, the outer one past the risers' ends. Each is a mesh of its class, with no maker's design.
    - **Its smoke is a medium.** A jet slows and widens by the law of a buoyant plume (Morton, Taylor and Turner), writhes by eddies as wide as itself, which tear it from the nozzle's mouth on (they have rolled up 8 cm off it, throw the jet aside by nine tenths of its deviation and swell and pinch it by a third in its first 3 m, half as much from 6 m on; eddies of half the size ride on them while the jet is young, a fifth stronger than they at the nozzle and seven tenths as strong from 60 cm on, so that no edge of it runs straight for longer than a width and a half), is turned back by the deck where it meets it, leaves its machine as puffs that swell, tear and join, stands some 10 m high, drifts toward the audience and hangs for most of a minute before the haze has it. It is some 11 a metre dense where it is fresh, so it hides what is behind it. When a machine stops, the plume thins from its foot up; it does not switch off, as a CO2 jet does.
    - **Lit only by light that reaches it.** Every ray of the heads and the lasers is followed through it and dies in it; the light that strays in it spreads from cell to cell; and all that shines in the air behind it is dimmed by it, pixel by pixel. A beam lights the near face of a column, stops in it and leaves a shadow behind. Where a column hides what is behind it, it throws that light every way alike, since light that finds its way out of it has met many droplets, half of it at once and the rest after it has spread in the column; thin smoke before a light glares toward it as the haze does.
    - **What the confetti is.** Half a million pieces of 55 by 17 mm, three of tissue to one of metal-coated film, white, gold and silver, 10 kg together. None is flat: film keeps the curl of the roll it was cut from and turns by 45 to 95 degrees from end to end, tissue bows by 15 to 45, half of it with a corner turned up by as much as 9 mm, and both are twisted a little. A shot is a slug that crosses 4 m in under half a second and is spent after 6 to 7; there it comes apart, stack by stack as it was cut and loaded, so the cloud is thick here and thin there. Each piece then falls by itself, spinning about its long side five times a second, gliding a way of its own and riding the hall's air. Two in three are down after a minute, all but one in twenty-three after two, and the last few hundred of half a million fall for five.
    - **When it flies.** Once a show, as the drop lands: the act that follows is the brightest there is, and a piece shows only where light meets it. The bed is laid as the build begins and the columns are thrown at the drop, since smoke takes ten seconds to stand.
    - **Where it comes to rest.** On the first solid thing under it, by a map of heights drawn from the ray-traced scene, one every 2.25 cm: the floor, the deck, a riser, a console. On people it does not stay: tissue has no hold on hair or a shoulder that dances, so a piece that comes down on somebody slides off and falls on between them. What was thrown lies until the next shot's pieces come down on it, one by one, also when the show starts over, so the ground never empties; a jump to another moment sweeps it, as a show that starts there has it.
    - **How it catches up with a later moment.** The fall is worked out from the shot on, a tenth of a second at a time, so a show that starts or jumps 7.5 s past the shot is 75 steps behind and one 16 s past it 160. A frame works out 8 million steps of single pieces at most, sixteen steps of the show's half a million, and the next frames go on: five frames for 52.5 s, ten for 61 s (#2831). Until it is there the confetti is left out of the picture, and a capture waits for it and for 60 frames more, in which the picture settles. `Perihelion.Confetti.CatchUp=0` works the whole fall out in one frame, which gives the same picture. All of it is little work, 6 ms of the graphics card for 75 steps and 13 for 160 (M2 Max, 46.6 s, the steps worked out anew in every frame), so its length alone hangs no card.
    - **When it falls again.** The map of the ground is drawn three times as a show starts, in frames 2, 20 and 90, since a mesh may reach the ray-traced scene late, and a piece must come to rest on what stands there. The fall starts again only where a later map differs from the one before by more than 1 cm on more than a thousandth of it, 8 m². That is rare: a first start after a build did it, and 3 of 45 later ones.
    - **A speck has its light worked out for it.** Most pieces are a pixel or two wide. The engine samples its lights at half the picture's resolution and Lumen coarser still, so such a piece stayed black in a beam. The pass that picks the pieces lights each by every beam and every laser it is in, tissue from both sides and film as a mirror, and by the screens, the fires and the hall; the engine lights the pieces near the lens. In a close shot the two agree. Film is a mirror, and the engine's reflections hold the screens but neither the lit air nor the people between them, which left it black near the lens: the pass adds those, half as bright as the light round about is on the mean.
    - **Its shadow near the lens.** The pieces within 4 m of the camera, fewer and fewer of them up to 9 m, stand in the ray-traced scene for the rays of the lights' shadows alone, at most 16,384 of them: farther off a shadow is a pixel or two in the picture. No beam ends on one, no reflection shows one, and the crowd stays out of it all. A piece is lit through people only where none stands in the way, by where each of them stands.
    - **What it costs.** The smoke takes 5.8 ms of a frame of 87 at the Floor (56 s) and, with the columns standing, 7.0 of 94 at In crowd (50 s). Half a million pieces in the air take 4.7 ms of 87 at the Floor (56 s) and 5.2 of 74 at In crowd (57 s), half of it in the light the engine gathers for them, and 1.6 and 1.7 once they lie. The two together take 10.4 ms at the Floor and 11.2 at In crowd. Each is measured beside the same frame without it, alternated four times in one run (M2 Max, 2560 by 1440), whose medians lie within 1.1 ms of one another.
    - **Held by** `Perihelion.SmokePlume`, `Perihelion.SmokeMachines`, `Perihelion.SmokeAir`, `Perihelion.SmokeKept`, `Perihelion.SmokeLobes`, `Perihelion.BeamCut`, `Perihelion.ConfettiFall`, `Perihelion.ConfettiCatchUp`, `Perihelion.ConfettiCannons`, `Perihelion.ConfettiLight` and `Perihelion.Effects`. How either looks is held by no test.
24. **A field of strobes hangs under the roof: the owner's addition to the sheet (#2771).** The owner asked for a roof that flashes over the crowd as the largest shows' do. What such rigs hang and how they are used, with the sources, is in [`research/roof-strobes.md`](research/roof-strobes.md), and how the numbers here were found in [`research/roof-lights-proposal.md`](research/roof-lights-proposal.md).
    - **Where they hang.** On every second beam of the rigging grid, 12 m apart across the hall and 8.5 m along it, the pitch that keeps the most room to every truss, carrier beam and rod. One strobe's fan is 60 m wide on the crowd, so every place takes light from several columns.
    - **Turned 20° toward the back of the hall**, so a flash falls on faces and not on crowns alone, and nobody who faces the stage has it behind them. No motor moves them.
    - **The outer columns are trimmed**, as a crew sets it: they hang 3 to 11 m over the upper tiers, where a full bar would be six times as bright as on the floor.
    - **Rare and white.** Six hits in the show, all in the drop; the build grows by how many strobes and how wide, never by how fast (decision 15's limit). The plates' colour is for slow glows a Director may add.
    - **A flash is seen, however short it is.** It lasts 50 ms and a frame may take longer, so a frame shows the strongest level the field had since the one before it, and a held moment the light its own exposure catches.
    - **Real light, from the first frame to the last.** The flash is shadowed spot lights in the engine's scene and fog, so battens, trusses, screens and washes stand in its way; the smoke, the jets' clouds and the confetti are told of it, since they work out their own light. The lights stand outside Lumen's scene: it gathers light over many frames, so a flash would come late and hang on after it.
    - **Fifty-six lights, one before each strobe**, where the proposal had 24. With three to a row the haze glowed in patches that hung at no strobe, and one could count the lights in place of the fixtures.
    - **A hit is the whole field at full: the owner's choice**, from stills of the drop's first hit at 45, 70 and 100 % of its light and films at 45 and 100. It is also what fifty-six such fixtures give a camera exposed for the show ([the light of strobes in a roof](research/roof-strobes.md#the-light)): there light cloth shows at 25 nits and the haze at 5 to 20 under a white of 60, and here the brightest hundredth of the crowd, its phones' screens left out, at 19 and the haze over the stage at 17.
      - **What it does to the roof.** The haze under it goes pale: from the Floor the picture's top third shows 22 nits at the median, where 45 % left 10 and the same moment without the strobes has 2, and 5 % of the picture stays near black, where 45 % left 11 and no strobe 33. A tenth of the roof takes 30 nits and more of the flash.
      - **What it does to the reds.** Where the beams are red from the Floor, the hit leaves half of their saturation: .43 of 1, where 45 % left .59 and they have .85 without it.
      - It is the haze's own light, and neither the exposure (it is manual) nor the limit has a part in it. Between the hits the roof is dark and the reds are whole again.
    - **The lamps stand before that grey**, though a brighter flash makes none of them larger, since every face is past white at any level:
      - The haze glows right round each face (`StageStrobeGlow.ush`). The engine's fog works in cells metres long and leaves the light nearer than a cell out; the glow adds that part and no more.
      - The lens flares. A bar far off is finer than a pixel, and the engine's smoothing over frames loses its light and with it the glare, so a line some pixels wide carries it.
    - **What it costs.** While it flashes 7.0 ms of a frame of 98 at the Floor, 7.5 of 107 at the Crane and 6.6 of 99 at In crowd (M2 Max, 1920 by 1080, 45.02 s, held, each set beside the same frame with the faces lit alone, four rounds in one run, whose medians lie within .6 ms); 24 lights would take two thirds of it. Between hits nothing one can measure. A share of the light in Lumen's scene would add 0.4 to 0.7 ms and come late.
    - **Held by** `Perihelion.StrobeField`, `Perihelion.StrobeFieldPart`, `Perihelion.FlickerLimit`, `Perihelion.RoomLights` and `Perihelion.Programme`. How it looks is held by no test.
25. **Lines of pixels run along the roof between the spine LEDs: the owner's addition to the sheet (#2772).** The spine LEDs play one chase of their own; the owner asked for lines that draw, and keeps the spine LEDs beside them. What such lines are and how they are hung, with the sources, is in [`research/pixel-lines.md`](research/pixel-lines.md), and how the numbers here were found in [`research/roof-lights-proposal.md`](research/roof-lights-proposal.md), which had them take the spine LEDs' place.
    - **A place of their own.** On the strobes' beams, midway between two spine LEDs: 6 m from each, so the two never read as one doubled line, and six bright lines have seven thin ones between and beside them. Under the steel and not at the beams: over it the roof trusses and the carrier beams would hide half of them from the floor.
    - **Broken where a strobe shines down.** A tube there would hang in the lamp's light. The dashes and the lamps make one drawing: a strobe stands in each gap.
    - **A tube a metre is what the desk addresses**, by line and by its place along it; what travels is laid out along the whole line, in metres, so it runs on from tube to tube and through a gap.
    - **Dim by design.** Seven lines at full flatten the hall. The show keeps them at a tenth and under but for one beat, so the roof stays dark with lines in it.
    - **They carry the screens' picture**: a tube at x, a share s of the way from the stage's end to the back, shows what the LED wall has at (.358 x, 10.4 + 7.6 s) m, the wall's whole width and its upper half laid over the hall. When the screens take other content, the lines show it with them.
    - **Real light.** Twenty-eight shadowed lights stand for the lines, each for 21 or 22 m of one, in the colour and the brightness its pixels have on the mean. They stand outside Lumen's scene, as the strobes' do.
    - **What it costs.** The lights 1.2 ms of the same frames at each of the three Views, struck with the hit; half as many would save .4 to .5. The strobes' and the lines' lights together take 8.1 ms at the Floor, 8.6 at the Crane and 7.8 at In crowd.
    - **Held by** `Perihelion.PixelLines`, `Perihelion.PixelLinesPart` and `Perihelion.Programme`. How they look is held by no test.
26. **An Opening before the Show: the owner's addition to the sheet (#3074, #3077).** The owner asked for a short, epic opening before a track, as the largest festivals have, with the artist's name. It is a slow build out of the dark to one hit, and that hit is the Show's own first beat.
    - **A phase of its own.** It lasts 56 beats at 128 BPM, 14 bars or 26.25 s, on a clock that runs from 0 in real time whatever the Show's rate. It belongs to no Act, and the Show's clock stands at 0 meanwhile. Only a start from the beginning plays it (`StartShow`): a jump, a pause, the loop and the launch of the stage never do. Skipped, it jumps to 0.9 s before its end. A hold or a resume that names no second stops the Opening where it is and plays it on from there, as it does the Show, and a jump to any second ends it, 0 included.
    - **One thing at a time**, each where the one before it led the eye:

      | Beat | Before the hit | What happens                                                                                                                                                                                                                                                     |
      | ---- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
      | 0    | 26.25 s        | Black, but for a point of light in the wall's middle that beats like a heart.                                                                                                                                                                                    |
      | 6    | 23.4 s         | The fall: the point grows to a disc, dust streams past, and the lamps wake in its gold as it nears. Gold runners of 10 m travel the pixel lines to the stage, the middle line's first. A dark world, lit at its edge, passes close over the wings and canopies.  |
      | 14   | 19.7 s         | The battens leave the height they wait at, 4.5 m under the Show's first pose, the bank nearest the stage first, and the rails theirs, 1 m under it. The move takes 32 beats, at the hoists' own speed.                                                           |
      | 23   | 15.5 s         | The star is a large disc, and the body begins to move before it. The light narrows to a crescent, and the hall darkens with it.                                                                                                                                  |
      | 32   | 11.3 s         | Totality: a thin ring on the wall, its streamers far over the wings and canopies, breathing slowly. No lamp shines but the lasers, whose low fan opens from 3° to 42° over the audience. In the dark every head turns to its mark in the Show's first look.      |
      | 40   | 7.5 s          | The name rises inside the ring, whole and in its place, from black to its level over two beats, while its size settles from 104 % to 100 %. The corona swells once with it and is back at its breathing a bar later. The upper lasers open.                      |
      | 51   | 2.3 s          | A bead of light swells at the ring's edge, and the lasers close.                                                                                                                                                                                                 |
      | 55   | .5 s           | The held breath: every screen and every lamp black.                                                                                                                                                                                                              |
      | 56   | 0              | The hit, which is the Show's first beat: the star breaks free, and a front runs out from the wall's middle at 55 m a beat over every screen and lamp. The heads strike to .25 of full, the pixel lines to .4. It rings out over two bars into the Show as it is. |

    - **Its colours** are the star's gold (`#ffb347`), the pale blue of the lasers and of the corona's far ends (`#a9ccff`) and the white gold of the hit (`#ffd9a0`). The Show's own come as the hit rings out.
    - **One window.** The LED wall, the wings, the canopies and the flown screens show one picture, drawn as it is seen from the Floor's camera at (0, 2.58, 34) m, so the body passes from screen to screen without a break. Space is black: until the hit the star is the only light in it, whose rays thin out with the way from its disc, so the far screens stay dark. The star stands .08 of half the wall's height over the wall's middle, and the ring at .95 of it, or up to 1.35 where a long name asks for more. Its generators are `StageStar`, `StageHalo`, `StageBody`, `StageFront` and `StageDust`, which only the Opening uses.
    - **It asks for no flash before the hit.** No strobe, no shutter and no flame: its light only swells and fades, the name's included, so the flicker limit has nothing to hold back. The hit is one accent: the front lights each lamp once as it passes, the strobe field runs down the hall with it, and the Show's own fireballs go up. The lens's flares are held back for its first two beats, since the ghosts of the strobes would stand in a row on the dark body. Softened flashes turn it into a swell.
    - **Where it leaves the ticket.** The haze does not thicken: no channel of the desk moves the hall's air, whose thickness is one setting for the whole stage. The trusses fly from beat 14 and not from the name on, since a chain hoist needs the time. It is 1.25 s longer than the 25 s asked, to end on a bar.
    - **The name** is drawn from its letters' outlines, so it is sharp from every View. It stands inside the ring at half the panels' white, which leaves its edges hard, as large as the ring takes and at most .62 of half the wall's height each way, on up to eight lines. In the widest ring it keeps .22 of that height from the rim, about a letter's width. It goes dark with everything for the last beat, and from the third beat of the Show it stands black on the freed star for a bar. It is set as it is written: joined, marked and read from right to left where its script is. With no artist it is PERIHELION, the stage's own. A name has 120 characters at most.
      - **No letter is larger than in a name of two short words**, "Nova Kestrel": a name of one sign is as large as that sign is beside others, and fills no ring.
      - **It is drawn beside the game**, so the Show starts at once. A name that is not drawn by beat 34, where the ring begins to grow to it, gives way to PERIHELION, and the log says so.
      - **A letter no typeface has** is left out, and the log names it. Hebrew, Indian scripts and emoji are among them. Where nothing is left, PERIHELION stands there. A letter written in pieces, as in a file's name on the Mac, is the whole letter, and a character that shows nothing by Unicode's own word (`Default_Ignorable_Code_Point`), as the choice of a kanji's form, takes no letter with it.
    - **The typeface is Oswald Bold, the owner's choice**: `apps/stage/Fonts/Oswald-Bold.ttf`, named once, first in `Typefaces.h`. The Generator brings it and those below into `Content/` (step `Typefaces`), so the stage reads none from the engine's folder as it runs, and a packaged stage carries them.
      - **Where it is from.** `fonts/ttf/Oswald-Bold.ttf` of [googlefonts/OswaldFont](https://github.com/googlefonts/OswaldFont) at commit `89795261ac9eeb9aa8cd99f43982c4e4b0e53261`, 108,496 bytes, git blob `4314b91e6d54f2404a5f54415c7eb98d74d3d6a0`.
      - **Its licence** is the SIL Open Font License 1.1, copyright 2016 The Oswald Project Authors, with no reserved name. It lies beside the font as `OFL.txt` (git blob `4d4e319b6114be0174e6de5d8090408f78dc65b8`).
      - **What it covers:** Latin and Cyrillic, 737 characters. The engine's own fonts, from `<Engine>/Engine/Content/Slate/Fonts/`, set the rest, each asked in this order for a letter the ones before it lack. All four licences let a packaged stage carry the font:

        | Font                            | Sets                      | Bytes     | Licence and copyright                                                                             |
        | ------------------------------- | ------------------------- | --------- | ------------------------------------------------------------------------------------------------- |
        | `Roboto-BoldCondensed.ttf`      | Greek                     | 161,308   | Apache 2.0, `<Engine>/Engine/Source/ThirdParty/Licenses/ROBOTO_License.txt`. Google 2011          |
        | `NotoNaskhArabicUI-Regular.ttf` | Arabic                    | 146,548   | SIL Open Font License 1.1, stated in the font, `Noto_License.txt` in the same folder. Google 2013 |
        | `NotoSansThai-Regular.ttf`      | Thai                      | 39,128    | SIL Open Font License 1.1, stated in the font. Google 2016                                        |
        | `DroidSansFallback.ttf`         | Chinese, Japanese, Korean | 3,939,852 | Apache 2.0, stated in the font. Google 2006                                                       |

    - **When the voice speaks.** The greeting ("Ladies and gentlemen.") starts on beat 28, as the light narrows to a crescent, and has 3.75 s. The welcome starts on beat 36, a bar before the name, so that the artist is named as it rises. It has 5 s, the room the bed leaves it, and a quarter of a second over; all is dark 8.9 s after its beat. `StartShow` names the announcement by its ID, and `FDesk::Announcement` holds it for as long as the Opening plays.
    - **What a sound keys to.** The beats above stand in `Opening.h`, and the desk's state holds the Opening's own seconds (`FShowState::OpeningSeconds`), which run on without a step into the Show after it. How sound and light keep together is decision 27.
    - **Held by** `Perihelion.Opening`, `Perihelion.DeskOpening`, `Perihelion.WallNames` and `Perihelion.PerihelionStage`. How it looks is held by no test.
27. **The stage sounds, and its light follows its sound (#3074, #3076).** The Opening is the first thing on the stage that is heard; its numbers are in [section 1(i)](#i-sound), and what the engine does and does not do for it, with the measurements, is in [`research/stage-sound.md`](research/stage-sound.md).
    - **The sound's clock leads.** While an Opening plays with its sound, the desk moves on to the moment that is heard, by the audio device's own clock less the way to the loudspeaker. Small differences are taken out a tenth a frame, so no movement jerks; after a frame that took long the light goes to the sound at once. It never goes back. A Show has no sound yet and runs on the world's time, and so does an Opening from the hit on, whose sound rings out in real time whatever the Show's rate.
    - **The light waits for the sound, and not for long.** The Opening holds its first moment until its sound is heard, a few hundredths of a second. A sound that does not come within .6 s, or stops, is given up, the log says so, and the Opening plays on in silence.
    - **What the desk does, the sound does.** A hold silences it and a resume starts it at the moment the light stands at; a skip and a jump into the Opening start it at the new moment; a jump into the Show ends it. Each start and end within a sound is faded over 10 ms, so none clicks, and the hall rings on.
    - **Laid out as cues, rendered by one source.** An Opening's sound is a list of clips, each with its second and its gain, played by one source that never stops and is silent between runs. So any moment sounds as if it had been played to, and a run starts within two blocks of the device. A clip is a sound the Generator wrote or a WAV file fetched into memory; both play alike.
    - **Generated sounds are assets.** `HeartSynth` and `OpeningBedSynth` compute the samples and the Generator's step `Sounds` saves them uncompressed, as `S_Heart`, `S_OpeningBed` and `S_OpeningHit`, byte for byte alike in two runs. Nothing recorded is shipped. The bed is computed from the Opening's own beats (`OpeningSound::Marks`), so a beat that moves takes the bed with it.
    - **The bed and the hit are cues like the heart (#3078).** The bed lies at the Opening's start and the hit at its end, so a hold, a resume, a skip and a jump do to them what they do to the heart. A skip lands 0.9 s before the hit and leaves the last 0.43 s of the rise, nearly a beat, then the dark and the hit.
    - **A sound from outside comes by an ID** (ADR 0040). The stage builds the address itself, on the loopback address and the port the Launcher hands it as it starts it (`PERIHELION_ANNOUNCEMENTS_PORT`), and asks for nothing that is no ID: no path, no address. A redirection, a file that is no 16-bit WAV, one that is cut off and one longer than 30 s are refused, and a body larger than the longest such file is stopped as it arrives. A sound that is still being fetched when the Show is started again is dropped.
    - **The voice is spoken from the PA, and nothing waits for it (#3080).** As a Show starts with an announcement, the stage asks for its greeting and its welcome at once, and lays each over the Opening's cues at its beat (decision 26, "When the voice speaks") at 0.7 of the level it comes at, with the hall's answer like every other sound. A part is spoken only whole and only where it has room: one that is not ready a quarter of a second before its moment, that the Launcher refuses, that is no sound, or that is too long (a greeting of more than 3.75 s, which would run into the welcome, or a welcome of more than 5.25 s, which would run into the rise) is left out, the log says once which and why, and the Opening is as long as ever.
      - **What a run does to it.** A run that plays goes on untouched under a part that is laid over it. A hold holds the voice and a resume goes on where it stood; a skip, a jump, another Show and the stage's end end it as they end the rest, and let go of what is still being fetched. A stage no Launcher started has no port to ask and speaks nothing. Softened flashes change nothing of it.
      - **Ready** means fetched and brought to the output's rate, which a task does away from the game thread as the fetch ends, so the picture never stands still for a voice.
    - **Heard behind the Launcher.** The engine mutes an app that is not in front; the stage plays on.
    - **Held by** `Perihelion.SoundTimeline`, `Perihelion.SoundCueSheet`, `Perihelion.HallSound`, `Perihelion.SoundConductor`, `Perihelion.StageSound`, `Perihelion.SoundClip`, `Perihelion.AnnouncementFetch`, `Perihelion.OpeningVoice` and `Perihelion.SoundWriter`, on samples the engine renders without a loudspeaker. How it sounds is held by no test.
