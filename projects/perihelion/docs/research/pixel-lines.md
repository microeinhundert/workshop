# Pixel lines over an arena: the tubes, their light, how runs are laid and how they are programmed

What the pixel lines of the stage are held to: the pixel batten or tube as an object, how it is joined and hung, how bright it is and how it reads from the floor, how shows lay long runs of it, and how they play them. For the issue #2772; the layout that follows from it is in `roof-lights-proposal.md`.

Read on 23 December 2026. A claim taken from a search engine's summary, because the page refused to be read, is marked **(search snippet)**; what follows by arithmetic from a source is marked **Inference**, and what no source gives **Estimate**. Makers' documents are cited as sources only: no maker's name, mark or design goes onto a mesh. The sources are given in this note's own words. No file was saved.

## The answer in short

- **The object:** an aluminium profile 27 × 28 mm and exactly one metre long, with a row of RGB LEDs in resin and a clip-on diffuser. With the round tube diffuser it is 50 mm wide and 74 mm high and weighs some 1.4 kg.
- **Pixels:** 100, 50 or 25 a metre. The stage takes 50, a pitch of 20 mm, near the 22.7 mm of its LED walls.
- **Brightness:** at 50 a metre 125 cd and 375 lm a metre, which the maker gives as 4,166 nits over 30 mm of width; over the 50 mm of the tube diffuser that is 2,500 nits (**Inference**).
- **From 20 m on it is a line, not a row of points.** At 30 m the tube is under two pixels wide in a View and its pixels are under one.
- **How much a show hangs:** an arena tour had over 650 battens, a festival's stage over 900, a London hall of 120 × 30 m added over 180 m, a London club's room has 350 m.
- **What the lines light:** 640 m at full white throw 18 to 28 lx on the floor, a twentieth of what the strobe field does, and at a show's tenth 2 to 3 lx. They tint a dark hall and do not flatten it.

## The object

| What          | Touring pixel batten                                                                           | Two-sided pixel tube | Film and event tube, 1 m and 2 m    |
| ------------- | ---------------------------------------------------------------------------------------------- | -------------------- | ----------------------------------- |
| Length        | 1,000 mm and 320 mm                                                                            | 1,951 mm             | 1,035 mm and 2,031 mm               |
| Section       | 27 × 28 mm bare, 27 × 42 mm with a square or round diffuser, 50 × 74 mm with the tube diffuser | 27 mm                | 43 mm round                         |
| Weight        | 1.2 kg bare, 1.4 kg with the square diffuser                                                   | .56 kg               | 1.35 kg and 2.9 kg, batteries in    |
| Pixels        | 100, 50 or 25 a metre (10, 20 or 40 mm)                                                        | 54 a side, 35 mm     | 16 and 32, 63 to 65 mm              |
| Light         | 750, 375 or 187 lm a metre; 250, 125 or 62 cd a metre                                          | 1,020 lm, both sides | 2,900 lm and 5,800 lm at 4,000 K    |
| Viewing angle | 120° × 120°                                                                                    | 130° on each side    | beam 135° × 115°, field 175° × 160° |
| Power         | 30, 15 or 7.5 W a metre                                                                        | 41 W (**Inference**) | 48 W and 92 W                       |
| Protection    | IP65                                                                                           | not read             | IP65                                |

Sources: [the batten family's sheet, 2021](https://goknight.com/content/documentation/Martin_VDO_SceptronFamily_SpecSheet_A4.pdf), pages 2 to 7, and its [manual](https://adn.harmanpro.com/site_elements/resources/21511_1607966625/UM_VDO-Sceptron_EN_G%20_original.pdf), pages 4 to 16 and 48 to 50; [the two-sided tube's page](https://www.sgmlighting.com/products/lt%c2%b7200); the film tubes' sheets, [1 m](https://astera-led.com/goto/titan_tube_datasheet) and [2 m](https://astera-led.com/wp-content/uploads/Datasheet_Hyperion_Tube_V4-1.pdf).

- **Round tubes that shine all round** are the clubs' kind: 40 mm across, .5 or 1 m long, 24 pixels a metre as sold and up to 72, 26 W a metre, with a clear, a milky or a black cover ([a seller's page](https://www.superlightingled.com/programmable-dmx512-led-tube-lights-24v-360-degree-lighting-p-3358.html), which gives no lumens).
- **Diffusers of the batten:** open, flat, round, square, tube, each clear-white or smoked; one that keeps each pixel apart from the next; two arrays of narrow lenses and an asymmetric lens for walls (the sheet, page 3). Smoked ones keep the line black when it is off.
- **Colour.** 16 bits a colour, every pixel calibrated, so that neighbours match (the sheet, page 6).

### How lengths join, hang and are fed

- **End to end.** A metre is exactly a metre, so the pitch runs on over the joint. A coupler slides into the channels on both backs and pulls the ends together; it holds them straight and carries no weight, unless they hang down in a chain (the manual, pages 14 and 15).
- **Hung.** A bracket slides along a channel in the back, two for each metre, and takes an M12 bolt to a half coupler or to a bar. Each length has a safety cable of its own; one cable may hold several where it is rated for them. 10 mm of air is left round the profile (pages 10 to 16).
- **Fed.** One flat cable carries 48 V and data from length to length. At 50 pixels a metre 20 m hang on one output, with 50 m of cable and battens in all from the power supply to the last of them (pages 6 to 8). **Inference:** 640 m need 32 such chains, so a cable drops into the line every 20 m from the roof.
- **What shows of it. Estimate:** a thin dark line of 5 to 10 mm at each joint, where two end caps meet, seen from under 10 m and never from the floor; brackets and cable lie behind the profile and are seen from the catwalks only.
- **Not found:** how thick the end caps are, or the dark gap between the last pixel's light and the next length's first.

## Its light

- **Luminance.** The manual gives 8,333, 4,166 and 2,083 nits for the three pitches over a width of 30 mm (page 50), so without a diffuser's loss. Through 50 mm of tube diffuser the 125 cd of a metre are 2,500 nits. **Inference.** What the diffuser takes is not given; an opal one takes a fifth to a third (**Estimate**), and the stage's own soft strips stand at 4,000 nits for the same reason.
- **For comparison, on the stage:** the LED wall's white is 600 nits as the show runs it, the edge lights and strips are drawn at 4,000 and the roof's present spine LEDs at 20,000 (`ScreenLuminance.h`). A line at a tenth of full, 250 nits, is two stops over the Floor View's white, so it reads as light and keeps its colour; at full, five stops over, its middle goes white.

### How it reads

| From | The tube, 50 mm: pixels of a 1080-line View at 54°, and minutes of arc | A pixel of 20 mm: the same | It reads as                                       |
| ---- | ---------------------------------------------------------------------- | -------------------------- | ------------------------------------------------- |
| 10 m | 5.3, 17′                                                               | 2.1, 7′                    | a bar whose pixels show where the diffuser is off |
| 20 m | 2.7, 9′                                                                | 1.1, 3.4′                  | a line; the nearest a View comes                  |
| 30 m | 1.8, 6′                                                                | .7, 2.3′                   | a line                                            |
| 60 m | .9, 3′                                                                 | .35, 1.1′                  | a thin line                                       |

- **Inference**, all of it. An eye parts two points a minute of arc from each other, so in a lit room it could still part bare 20 mm pixels at 60 m; bright points on black smear into each other well before that, and a tube diffuser closes them at once. A run of light that moves by one pixel a step moves smoothly for everyone.
- **So the pitch need not be drawn beyond the nearest lengths**, as the walls do it: single pixels where the picture can hold them, their mean where not.

### What it does to what is round it

- **The floor. Inference:** eight lines of 640 m in all, at 125 cd a metre, all white and full: 23 lx at the front of the crowd, 28 in the middle, 18 at the back, 40 on the highest seats. A clean wash of one colour from everywhere, with no shadow to speak of.
- **Steel.** Half a metre from a line at full, what faces it gets 390 lx, and paint that returns a tenth shows 12 nits; at a tenth of full 1.2 (**Inference**). A batten throws its light down over 120°, so the truss above it gets only what the tube diffuser lets out sideways and up, which no source gives.
- **Haze.** The stage's air throws little light sideways. The air just beside a line at full, two degrees off it, glows at about one nit (**Inference**), six stops under white. The glow a photograph shows round such a line is the lens's bloom, which grows with the light; a halo drawn into the air would be a fault.

## How runs are laid over a hall

| Where                                               | How much                                                                    | How                                                                                                                                           | Source                                                                                                                      |
| --------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| An arena tour, 2017                                 | over 650 battens at 10 mm, in lengths cut to the surfaces                   | as the outline of the set and of the ship hung over the stage                                                                                 | [SoundLightUp](https://en.soundlightup.com/news/650-vdo-sceptrons-martin-helps-electrify-the-weeknds-world-tour.html)       |
| A festival stage in Toronto, 2018                   | over 900 battens of 1,000 and 320 mm, over 600 couplers                     | six rows a side on a sign, along the claws that hold the roof, round the video cubes, so that a movement runs from the cubes up into the roof | [LSi](https://lsionline.com/news/vdo-sceptron-dazzles-veld-music-festival)                                                  |
| A band's back wall                                  | 120 battens in ten rows                                                     | level, across the whole stage and round its ends                                                                                              | [Show Technology](https://www.showtech.com.au/rufus-du-sol-embrace-martin-vdo-sceptrons/)                                   |
| A rave act's arena tour                             | 136 battens                                                                 | on zigzag trusses over the stage                                                                                                              | [Access All Areas](https://accessaa.co.uk/inside-the-retinal-onslaught-of-the-prodigys-new-tour-light-show/)                |
| A London hall for 5,000, 120 × 30 m and 16.8 m high | over 180 m of battens, in 17 strips down each side and 8 in the moving pods | upright along the walls and in the roof's pods                                                                                                | [LSi](https://lsionline.com/news/digital-insanity-turns-to-green-hippo); the 180 m and the hall's size **(search snippet)** |
| A London club's main room, 2020s                    | 350 m of round tube                                                         | over the ceiling and the architecture                                                                                                         | [InDepth](https://indepth-creative.co.uk/blog/nightclub-lighting-installation-xoyo-london)                                  |
| A club in Heinsberg                                 | 256 tubes over 4 × 4 m, 10 strips of 240 pixels in the ceiling              | upright, 16 by 16, as a block of light                                                                                                        | [Madrix](https://www.madrix.com/downloads/press/MADRIX_CaseStudy_Himmerich_EN_Small.pdf)                                    |

- **Three ways lines are used:** as an outline, which draws a shape in the dark; as a parallel set, which gives depth and carries movement; and as a block, which is a picture. The first two are what the issue asks for.
- **Why along the hall.** Parallel lines that run from the stage to the back meet at the stage's vanishing point for whoever faces it, so they lead the eye there: the perspective tunnel. **Inference**, from geometry; no designer was found saying it of an arena's roof.
- **Not found:** a show that ran pixel lines the length of an arena over the audience, with metres and spacing. The nearest are the London hall and the club. The spacing in the proposal comes from the stage's own steel.

## How they are programmed

- **From video.** A media server sends the same picture to the battens as to the walls: on the 2017 tour one server fed projectors and battens, which switched between neon looks and video content as the music asked ([SoundLightUp](https://en.soundlightup.com/news/650-vdo-sceptrons-martin-helps-electrify-the-weeknds-world-tour.html)). The band's back wall did the same with its ten rows, cued by timecode for nine tenths of the show ([Show Technology](https://www.showtech.com.au/rufus-du-sol-embrace-martin-vdo-sceptrons/)). The mapping tells each length where it lies in the picture.
- **From the desk.** Without video a batten is seven channels and three more a pixel, with built-in effects (its manual, "Pixel Mode"), and the two can be crossed over in the show (the sheet, page 2).
- **What they play. Estimate**, in the words of the trade: a dim static line that shows the building; a slow wave of level; a runner, a lit stretch of 2 to 10 m that travels, with or without a tail; a wipe that draws the line on or off; runners on neighbouring lines in step, or one after another; a sparkle of single pixels.
- **Restraint.** The tour's designer dropped matching every note: it grew messy and took the eye from the picture (SoundLightUp, the same).
- **Tied to the screens.** Two forms exist: the same content carried on over the lines, or the lines in the screens' colours with a movement of their own on the same beat. A line is one pixel wide, so of a picture it can show only what moves along it and how bright the picture is there; fine drawing is lost.
- **Flashing.** A line fills little of what is seen, and its light on the crowd is a twentieth of a strobe hit's; still, all eight lines struck together count as a flash of the room and fall under the same limit ([Flicker and safety](roof-strobes.md#flicker-and-safety)). Regular stripes are a trigger of their own where more than five pairs fill a quarter of a picture and reverse or jump, by [BT.1702-3](https://www.itu.int/dms_pubrec/itu-r/rec/bt/R-REC-BT.1702-3-202311-I!!PDF-E.pdf), Attachment 1; ones that flow smoothly one way are exempt. So a runner glides and never blinks on the spot.

## What this means for the stage

| What                    | Number                                                                 | From                                            |
| ----------------------- | ---------------------------------------------------------------------- | ----------------------------------------------- |
| Length                  | 1.000 m, butted                                                        | the sheet                                       |
| Section                 | profile .027 × .028 m, tube diffuser .050 m across, .074 m high in all | the sheet, page 7                               |
| Pixels a metre          | 50 (20 mm)                                                             | the sheet; the choice is the stage's            |
| Light at full white     | 125 cd and 375 lm a metre                                              | the sheet                                       |
| Luminance at full white | 2,500 nits on the diffuser                                             | **Inference**                                   |
| Levels in a show        | .02 to .2 of full, 50 to 500 nits                                      | **Estimate**, from the Views' exposures         |
| Joint                   | 6 mm dark                                                              | **Estimate**                                    |
| Brackets                | two a metre, on a rail; the rail on a wire every 3 m or so             | the manual; the rail and its wires **Estimate** |
| Feed                    | a cable from the roof every 20 m                                       | **Inference** from the manual                   |
| Metres                  | about 640                                                              | `roof-lights-proposal.md`                       |

## Open points

- The light a tube diffuser takes and how much of it goes up.
- End caps and the dark gap at a joint, which a close photograph would settle.
- A plot of an arena show with lines over the audience.
- What levels designers run them at: every source names the product and none its level.
