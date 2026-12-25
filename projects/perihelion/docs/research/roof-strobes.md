# Strobes in an arena's roof: what they are, how much light they throw, how a show uses them and how often they may flash

What the strobe field of the stage is held to: the fixture as an object, its light on a floor 24 m below, how many hang over a crowd, how a programmer uses them, and what safety bodies say of flashing light. For the issue #2771; the layout that follows from it is in `roof-lights-proposal.md`.

Read on 23 December 2026. A claim taken from a search engine's summary, because the page refused to be read, is marked **(search snippet)**; what follows by arithmetic from a source is marked **Inference**, and what no source gives **Estimate**. Makers' documents are cited as sources only: no maker's name, mark or design goes onto a mesh. The sources are given in this note's own words, but for one short quotation. No file was saved.

## The answer in short

- **The object:** a flat box about 44 cm wide, 23 cm deep and 35 to 45 cm high with its yoke, 23.5 kg, with a white bar across the middle of its face and a colour plate above and below it. The face is black when it is off.
- **Its light:** 47,000 lm from the white bar and 20,000 lm from the colour plates. The bar throws a fan, 110° along itself and 35° across.
- **On a floor 22 m below its lens**, one strobe at full gives about 100 lx in the middle of its fan, and 56 of them 270 to 490 lx down the middle of the floor (**Inference**). A crowd so lit is about half as bright as the Floor View's white: a real flash does not burn the picture out, it is bright because all around it is dark.
- **A flash lasts 7 to 650 ms**, at 0.29 to 16.67 a second, by the makers' manuals. It is a rectangle in time: full at once, gone at once.
- **The flicker limit: three flashes a second**, so 334 ms and more from one full flash to the next (ITU-R BT.1702-3; the W3C has the same three). The British guide for music events allows four and wants several strobes to flash together. At 128 beats a minute that is one full hit a beat and never two.
- **How many:** 62 strobes covered the trusses of a rave in a London arena; an arena tour had 64 in a mother grid of 55 by 15 m and 13 more on each of four audience trusses.

## The object

| What         | The large hybrid strobe of 2026                                                | Its predecessor of 2017             | A plain LED strobe of 2015 |
| ------------ | ------------------------------------------------------------------------------ | ----------------------------------- | -------------------------- |
| Width, depth | 444 mm across the yoke, 230 mm                                                 | 390 mm, 154 mm                      | 425 mm, 245 mm             |
| Height       | 354 mm with the head straight up, 452 mm with the head vertical                | 284 mm with the head level          | 240 mm                     |
| Weight       | 23.5 kg                                                                        | 10.8 kg, 12 kg with its bracket     | 7.5 kg                     |
| White        | 84 LEDs of 10 W in 12 segments                                                 | 216 cool white LEDs in 12 segments  | 228 (**(search snippet)**) |
| Colour       | 1,728 RGB LEDs, 54 × 32 pixels at 7 mm, driven as 12, 24 or 48 cells or singly | 1,320 RGB LEDs in 12 cells of 2 × 6 | RGB behind the reflector   |
| Face         | two rectangles of 377 × 111 mm, 1,025 cm² lit in all                           | one bar between two plates          | a letterbox reflector      |
| Tilt         | 184°, a motor                                                                  | 185°, a motor                       | a fixed bracket            |
| Power        | 1,500 W                                                                        | 1,200 W                             |                            |
| Hung by      | 2 pairs of quarter-turn locks for a bracket, 2 eyelets for safety cables       | a bracket for two half couplers     | M12 holes in a bracket     |

Sources, column by column: [data sheet, May 2026](https://glp.de/files/products/jdc2-ip-product-data/JDC2-IP_datasheet_20260518.pdf) and [product data](https://glp.de/en/component/content/article/jdc2-ip-product-data?catid=55), with the 48 cells from the [manual](https://glp.de/files/products/jdc2-ip-product-data/GLP_JDC2_IP_V2-0-1_User_Manual_EN_Rev_20260504-1_1.pdf), section 3; [manual, August 2024](https://glp.de/files/products/jdc1-product-data/GLP_JDC1_User_Manual_EN_Rev20240830-01.pdf), pages 12, 20 to 23, 73 and 74; [data sheet, 2015](https://www.bax-shop.fr/downloads/products/9000-0021-2752/martin_atomic_3000_led_specs.pdf).

- **The white bar's size. Inference:** the lit surface is 1,025 cm² and the two plates take 837 of it, so 188 cm² are left for the bar: 377 × 50 mm, each of its 12 segments 31 mm long.
- **Off, the face is black.** The maker masks the space between the LEDs in black, so that the front looks black and other lights do not glint in it (data sheet, page 1).
- **Hanging.** An omega bracket locks into the base with quarter turns and carries two half couplers; a safety cable goes from an eyelet in the base round the truss or bar with as little slack as possible; power and data loop in and out of the base on locking connectors (2024 manual, pages 20 to 25). The head keeps 1 m from what it lights.
- **What the face looks like.**
  - Glowing: the plates are an even field of colour, the bar a row of 12 squares. **Estimate**, from the pitch: single pixels at 7 mm show within about 4 m of a lens.
  - At full: the bar is far past any camera's white and the plates beside it, at 78,000 nits by the data sheet, are too. **Inference:** 49,000 cd out of 188 cm² is 2.6 million nits on the axis.
  - From 6 to 8 m, the nearest rows of the upper tiers, a segment is four to five pixels of a 1080-line picture with the Views' 54° lens; from the floor it is 1.4 pixels, so the bar reads as one (**Inference**).

## The light

- **Flux.** 47,000 lm from the bar, 20,000 lm from the plates and 70,000 lm for both by the data sheet, which also names a peak of 80,000 cd. A smaller one of the same family gives 49,000 lm from the bar and 33,800 lm from the plates ([product page](https://glp.de/en/products/strobes-led/jdc-burst-1)).
- **Measured, not claimed:** a trade magazine measured the 2017 fixture with every LED lit at about 82,500 lm cold and 66,000 lm after 20 minutes, a loss of 20 % from heat ([SoundLightUp](https://en.soundlightup.com/archives-3/tests/glp-jdc1-the-led-strobe-that-tilts.html)). Short flashes do not heat it so.
- **Angles.** The bar: beam (half the light) 110° × 35°, field (a tenth) 140° × 45°. The plates: 110° × 110° and 150° × 150° (data sheet).
- **On the axis. Inference:** 47,000 lm spread as those angles say is 49,000 cd. The maker's 80,000 cd does not follow from its own lumens and angles; it may be the whole face, or a flash driven harder than the lumens were measured at. The stage takes the flux and the angles, which agree with each other, and so 49,000 cd.
- **On the floor. Inference**, for one strobe 21.8 m over the heads and turned 20°: 94 lx in the middle of its fan, half of that 10 m further on, nothing 14 m before it. Its fan is about 60 m wide at the heads and 17 m deep, so one row of strobes across the hall lights one stripe of the crowd.
- **The whole field. Inference**, for the proposal's 56 at full, on heads that look up: 270 lx at the front (z 8), 400 at z 20, 490 at z 50, seven tenths of that at the sides of the floor; on faces turned to the stage 50 lx at the front and 110 to 170 behind; on the side stands 40 to 410 but for the last rows.
- **What that is in the picture. Inference:** cloth that returns a fifth of 400 lx shows 25 nits where the Floor View's white stands at 60; a face in 150 lx shows 17, near the 20 its camera exposes a face for. The hall is dark at 0.05 to 2 lx, so a flash is two hundred times as bright and more.
- **In the haze. Inference:** with the stage's air (0.007 a metre at 10 m up, and little thrown sideways) the light of the field makes a veil of about 5 nits over 40 m of hall seen from the side, and up to 20 where rows ahead lean toward the viewer: three and a half to one and a half stops under white. The air goes milky for the flash and is black after it.

### A flash in time

- **Lengths and rates.** 7 to 650 ms and 0.289 to 16.67 flashes a second, the same in the [2017 fixture's manual](https://glp.de/files/products/jdc1-product-data/GLP_JDC1_User_Manual_EN_Rev20240830-01.pdf) (pages 33 to 60) and in the [2015 one's](https://cdn.shopify.com/s/files/1/0252/4646/6100/files/ATOMIC_3000_LED_STROBE_USER_MANUAL.pdf) (its DMX tables). The 2026 fixture's manual gives neither in numbers.
- **Its level.** Within one flash an LED holds one level, where a xenon lamp's light pulses at 50 Hz however long the flash is (2015 manual, the setting for the strobe's behaviour, which offers both). So a flash is as bright as the continuous light at the same setting, unless the fixture moves the plates' share of the power to the bar, which the 2017 one does in one of its three flash modes (its manual, page 18).
- **What the eye makes of a short one.** The 2026 manual advises to lengthen a flash that looks too dim, since a longer one looks much brighter (section 4.7). The eye adds up light over some tens of milliseconds, and perceived contrast peaks at 50 to 100 ms ([PNAS, 2012](https://ui.adsabs.harvard.edu/abs/2012PNAS..10919828R), **(search snippet)**).
- **What a camera makes of it. Inference:** the Views' shutter stands open for 8.3 ms, so any flash longer than that fills an exposure whole, and is as bright at 10 ms as at 100.
- **LED beside xenon.**
  - The old lamp: 0 to 650 ms on a 50 Hz supply, up to 25 flashes a second, 3,000 W, up to 33 A at the peak ([data sheet](https://www.theatrecrafts.com/archive/documents/Atomic-3000-DMX.pdf)).
  - Its light trembles at the mains' rate and, as a discharge does, starts and dies in a curve (**Estimate**, since no curve was read); the LED's maker advertises the steepness of its flash's two edges as what matches the lamp's punch (2026 data sheet). The LED has no afterglow, its colour is the same from the first to the last millisecond (5,600 K in the 2015 one), and it can hold: the same fixture is a strobe, a blinder and a colour wash.
  - **Not found:** a measured curve of either lamp's flash. No tail is drawn on the stage but one the cue asks for.

## How many hang over a crowd

| Where                                         | How many                                                                                    | Source                                                                                                                                            |
| --------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| An arena tour, stage in the round, 2023 on    | 64 spread over a mother grid of 180 × 50 ft, 25 smaller ones at its back, 62 in the stages  | [PRG](https://www.prg.com/en/news/drake)                                                                                                          |
| The same tour's four audience trusses         | 13 on each, between moving heads, on trusses of 100 and 70 ft along the arena's sides       | the same                                                                                                                                          |
| A drum and bass night in a London arena, 2021 | 62, over the whole of the trusses; the designer thought they alone would have made the show | [LCR](https://lcr-rental.com/andy-c-wembley/)                                                                                                     |
| A techno event for 18,000 in Dortmund, 2018   | almost 100, with 116 hybrid heads                                                           | [the maker's news](https://glp.de/en/news/news-stories/glp-s-market-leading-hybrids-out-in-force-on-mayday-2018), the 18,000 **(search snippet)** |
| A rock band's arena tour, 2023                | 122: a horseshoe round the stage, 32 under it, a few on a house truss for the audience      | [Chauvet](https://chauvetprofessional.com/news/setting-the-mood-for-muse/)                                                                        |
| A DJ in the round, 2024 or later              | 20 in a ring round the whole floor, turned on the crowd                                     | [Chauvet](https://chauvetprofessional.com/news/tony-caporale-immerses-on-bunt-tour-with-chauvet-professional/)                                    |

- **Pitch. Inference:** 64 on 55 × 15 m is one to 13 m², some 3.6 m apart, over a stage. Over an audience no source gives a pitch: 13 on a truss of 21 to 30 m, shared with 17 heads, is one every 1.6 to 2.3 m along two or four lines, not a field.
- **So a field of 50 to 65 over 4,300 m² of floor is what such shows own, hung wide.** One strobe's fan is 60 m across, so a wide pitch leaves no dark place; more strobes make the flash brighter, not more even.
- **Where they hang.** Both in the roof's own grid and on audience trusses, by the first show above.
- **Not found:** a lighting plot or a rider with a strobe grid's coordinates, pitch and tilt. The pages of the shows it would fit (an old gasholder in Amsterdam, a trade fair hall in Mannheim) name strobes and no numbers.

## How a programmer uses them

- **What a desk can ask of one**, from the 2026 fixture's [channel list](https://glp.de/files/products/jdc2-ip-product-data/GLP_JDC2_IP_V2-0-1_DMX_Channel_Index_Rev20260504-1_1.pdf) (pages 12 to 14), which is the trade's vocabulary in one place, for the bar and the plates apart:
  - a single flash at each change of a value; an even strobe; flashes spread in time from fixture to fixture;
  - random flashes between fixtures, or between a fixture's segments, which the manual calls a sparkle;
  - a pulse that swells and sinks, one that swells and cuts, one that strikes and dies away, each together or at random;
  - double and triple flashes; lightning; photographers' flashes; spikes, which are hard flashes over a low glow;
  - runs from left to right, right to left, out from the centre, in to it, and back and forth.
- **A chase over a line of fixtures** is one effect with each fixture's start a little later than its neighbour's, 10° of the effect's round apart in the maker's example (2015 manual, page 22).
- **Continuous, they are blinders and washes** (2017 manual, page 12). A tour with 48 uses them for base light, for clear fields of one colour, for the audience and for the strobe ([the maker's news](https://glp.de/en/news/glp-hybrid-strobes-ensure-dynamic-performance-for-bhz-in-clearly-defined-colour-spaces)).
- **What reads badly.** What designers and directors say:
  - Strobes are for accents and not for counting the beat, and no light should stand in a listener's eyes for more than five seconds ([PLSN](https://plsn.com/articles/ld-at-large/thank-you-for-using-restraint/)).
  - The rock tour with 122 of them varies the kind of flash, takes fewer fixtures or fewer pixels in the quieter passages, runs chases with a guitar line, and flashes them in white at full only a couple of times in a show ([Chauvet](https://chauvetprofessional.com/news/setting-the-mood-for-muse/)).
  - A guide by a seller of strobes has the rate rise through a build toward the drop, and 10 to 15 seconds as the longest use (**(search snippet)**, no name on it). The rising rate is what the limit below forbids over a whole field; the stage builds by how many flash instead.
- **Lengths by use. Estimate**, since no source gives them: a sparkle 20 to 40 ms, a hit 40 to 80 ms with or without a tail of 150 to 300 ms, a double hit half a beat apart (which the limit below forbids over a whole field), a glow 2 to 8 beats at 1 to 5 % of full.

## Flicker and safety

| Who                                                                                                                                                                                                                          | The number                                                                                                                                                                              | For                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Health and Safety Executive, [The event safety guide](http://for-sale.used-secondhand.co.uk/media/documents/hse_event_safety_guide_hsg195.pdf), HSG195, 1999, paragraphs 614 to 616                                          | "keep flicker rates at or below four flashes per second"; it estimates that one in twenty flicker-sensitive people is still at risk under that rate                                     | strobe lights at music events |
| ITU, [Recommendation BT.1702-3](https://www.itu.int/dms_pubrec/itu-r/rec/bt/R-REC-BT.1702-3-202311-I!!PDF-E.pdf), November 2023, in force, Annex 1                                                                           | no more than three flashes (six changes of luminance) within any one second where they fill more than a quarter of the picture                                                          | television pictures           |
| W3C, [WCAG 2.2, criterion 2.3.1](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html)                                                                                                          | nothing that flashes more than three times in any one second, unless it fills less than 0.006 steradian, a quarter of any 10° of the field of view                                      | web content                   |
| W3C, [XR Accessibility User Requirements](https://www.w3.org/TR/xaur/), requirement 16b                                                                                                                                      | as little flicker as can be, not more than three times a second, or a way to turn it off or down                                                                                        | headsets                      |
| Epilepsy Foundation, [Fisher and others 2022](https://repository.essex.ac.uk/34275/1/Epilepsia%20-%202022%20-%20Fisher%20-%20Visually%20sensitive%20seizures%20An%20updated%20review%20by%20the%20Epilepsy%20Foundation.pdf) | a risk are flashes brighter than 20 cd/m² at 3 to 60 a second, 15 to 20 most of all, that fill at least 10 to 25 % of what is seen; the UK, it says, holds public devices to 4 a second | everything seen               |

- **Several strobes.** HSG195, paragraph 615: the rate is that of all the lights in direct view taken together, and where there is more than one strobe they should flash in step. Two strobes at two a second out of step are four a second for whoever sees both.
- **How long.** HSG195, paragraph 616: no long continuous strobing, the lights as high over the heads as can be, and none in corridors or on stairs; a warning at the entrance (paragraph 614). BT.1702-3: a sequence of more than five seconds may be a risk even where it keeps to the rest. A technicians' reference names 30 seconds at one time as the most by British custom, without its origin ([techref](http://techref.info/web/ref/ref-strb.php)).
- **How far apart.** BT.1702-3 turns its three a second into a distance: flashes whose leading edges are at least 334 ms apart at 60 Hz (360 ms at 50 Hz) are acceptable however bright and however large. That is the rule to build, since it needs no window to count in.
- **What a flash is.** BT.1702-3: a rise and a fall of 20 cd/m² or more where the darker picture is under 160 cd/m². WCAG: two opposite changes of a tenth of the largest luminance. Red counts at any brightness in both.
- **At the stage's tempo. Inference:** a beat is 469 ms, so a full flash on every beat is 2.1 a second; on every half beat it is 4.3, over all four rules at once.
- **What it does to real crowds.** Of 400,343 visitors to 28 Dutch dance festivals, 39 had a seizure, 30 of them at night, a risk three and a half times the day's ([BMJ Open's own account](https://blogs.bmj.com/bmjopen/2019/06/11/strobe-lighting-at-dance-music-festivals-linked-to-tripling-in-epileptic-fit-risk/); the paper itself would not open, and the account names no rate).
- **Headsets.**
  - The Epilepsy Foundation's review: the few data raise no special worry about headsets as such, but bright flashes in one should provoke seizures as they do in the real world (section 8.5).
  - Apple gives no number. Its [accessibility guidelines](https://developer.apple.com/design/human-interface-guidelines/accessibility) ask for caution with fast and blinking animation and for video that answers the system's setting that dims flashing lights; the [headset's safety page](https://support.apple.com/guide/apple-vision-pro/c0c84db82a44/) sends people at risk of seizures to their doctor and names no flashes.
  - Apple's [paper on that setting](https://developer.apple.com/accessibility/downloads/Video-Flashing-Reduction-12.pdf) puts the greatest risk at 10 to 50 Hz and the greatest discomfort at 8 to 30 Hz, and says that the first flashes of a sequence get through before the filter sees them.
  - **Inference:** a full field fills far more than a quarter of a headset's view, so no exemption by area applies there, and the rate is all there is to hold.
- **Standing.** HSG195 has been replaced as the trade's reference by an industry guide **(search snippet)**, which was not read; a London council still writes its four a second and its synchronising into a park's licence **(search snippet)**. The copy read is the HSE's own free web edition on a third party's server; its address on the HSE's site was not found, nor the HSE's separate note on disco lights and epilepsy that it names. No German figure was found: the accident insurers' brochure on stage lanterns does not name strobes.

## How a camera sees a hit

- **Exposure.** A show's camera is set for its scene and not by a meter, so a hit clips the fixtures' faces and lights the room (the stage's decision 18 and its research). The crowd itself stays well under white (above). Nothing in the camera answers within a flash.
- **Bloom** grows with the light round the lens, as the stage's already does; the bars of the strobes ahead are the only thing in the frame bright enough to flare.
- **Bands.** A sensor that reads its lines one after another shows a flash as a bright belt, its edge across the picture and the rest of the belt in the next frame ([a patent on finding such belts](https://patents.google.com/patent/US10594912B2/en)). It takes a flash shorter than the read-out to show as a belt inside the picture. The system cameras a show is televised with have a global shutter, which Sony sells as free of such banding (**(search snippet)** of its HDC-3500 brochure).
- **So the stage should show no bands.** The Floor, the Crane, the Booth, the Stage and the Hall stand for such cameras; In crowd and Front row stand for eyes, which have none; and a band would be a fault the stage draws on purpose, where decision 14 already gave up the shutter's bite out of a laser for the same reason. **What may be shown** is a frame half exposed at a flash's start or end, and even that adds nothing at the stage's frame rate.

## What this means for the stage

| What                      | Number                                                             | From                                        |
| ------------------------- | ------------------------------------------------------------------ | ------------------------------------------- |
| Body                      | .444 × .230 m, .354 to .452 m high, 23.5 kg                        | the 2026 data sheet                         |
| Lit face                  | bar .377 × .050 m in 12 segments; two plates .377 × .111 m at 7 mm | the same; the bar **Inference**             |
| White flux, colour flux   | 47,000 lm, 20,000 lm                                               | the same                                    |
| Intensity on the axis     | 49,000 cd                                                          | **Inference**                               |
| Fan of the bar            | half at 110° × 35°, a tenth at 140° × 45°                          | the same                                    |
| Plates                    | half at 110°, a tenth at 150°, 78,000 nits                         | the same                                    |
| White                     | 5,600 K                                                            | the 2015 data sheet; the 2026 names none    |
| Flash                     | 7 to 650 ms; the stage's hit 50 ms                                 | manuals; the hit **Estimate**               |
| Ramp                      | none: full and dark within a step                                  | 2015 manual, 2026 data sheet                |
| Most flashes of the field | 3 in any second, 334 ms apart; 5 in any five seconds               | BT.1702-3; the five the stage's decision 15 |

- **The bar's face is too bright to draw.** 2.6 million nits is five times the 500,000 the engine's picture holds (decision 18, on the lowest exposure). Drawn at 500,000 it is thirteen stops over the Floor's white and its face looks the same, but the lens's glare round it is a fifth of what it should be, so the stage draws as much of the 2.6 million as the View's exposure lets the picture hold. The light it throws comes from the light and not from the face.
- **A frame lasts longer than a flash.** The stage plays at 64 to 77 ms a frame, so a flash of 50 ms can fall between two frames and never be seen. Each flash needs its one frame: where a flash began since the last frame, the frame shows it.

## Open points

- The curve of a real flash, LED or xenon, in milliseconds.
- A plot with a strobe field's pitch and tilt over an audience.
- Why the 2026 data sheet's 80,000 cd is higher than its lumens and angles give.
- The current British guide's words on strobes, and any German number.
- The fan's shape between its two published angles: the maker's photometric file was not opened, since that would have been a download.
