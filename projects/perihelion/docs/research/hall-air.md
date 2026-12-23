# The hall's air: how dense a show's haze is, how it moves and how it throws light

What the haze and the dust of the stage are held to (`apps/stage/Shaders/StageAirLayout.ush`, `StageMoteLayout.ush` and `apps/stage/Source/Perihelion/Public/StageHaze.h`): how much haze a hall of 13,000 holds, how its droplets scatter, how the air carries and folds it, and how much dust hangs in it. For the issues #2450, #2600, #2721 and #2434.

Read on 23 December 2026. A claim taken from a search engine's summary, because the page is a PDF or gave no text, is marked **(search snippet)**; what follows by arithmetic from a source is marked **Inference**, and what no source gives **Estimate**. No file was downloaded and no picture kept.

## The answer in short

- **An arena with four hazers holds about 2 mg of haze in a cubic metre**, a hundredth of the light lost in a metre: one sees some 400 m through it. The stage held nearly twice that, as dense over the audience as over the stage, which made every wide beam a fog bank.
- **Its droplets throw light forward and hardly sideways**: at a right angle to a beam a third less than the one-lobed function the stage used before, and three times as much straight back.
- **It is folded at every size**, from clouds metres wide to threads under a centimetre, and drifts at two to three tenths of a metre a second, as the air of a full hall does.
- **Beside a beam the air is dark.** What glows in a picture of a hazed hall is the inside of a beam, or air a large bright screen lights. A veil is a wide beam the camera stands in or looks through.

## The droplets

- **Size.** MDG names 0.5 to 0.7 µm for the haze of its ATMe ([product page](https://www.mdgfog.com/en/atme)) and of its theONE ([product page](https://www.mdgfog.com/en/theone)), the two an arena tour carries.
- **How they scatter. Inference:** Mie's scattering, by the routine of Bohren and Huffman's book (its appendix A, checked on its own case of a size parameter 3 and an index 1.33, an efficiency of 1.7534), for droplets of an index of 1.46 (glycerine and mineral oil lie at 1.47, triethylene glycol at 1.45) in a lognormal of a median of 0.6 µm and a geometric deviation of 1.5, over the visible band:

  | Angle from the light's way, degrees | 10   | 20    | 30    | 45    | 60    | 90     | 120    | 150   | 180   |
  | ----------------------------------- | ---- | ----- | ----- | ----- | ----- | ------ | ------ | ----- | ----- |
  | Mie, per steradian                  | 1.32 | 0.601 | 0.271 | 0.100 | 0.045 | 0.0144 | 0.0094 | 0.019 | 0.030 |
  | The stage's two lobes               | 1.49 | 0.565 | 0.239 | 0.088 | 0.043 | 0.0165 | 0.0109 | 0.015 | 0.032 |
  | One lobe of 0.7, as before          | 1.09 | 0.557 | 0.278 | 0.115 | 0.058 | 0.0223 | 0.0125 | 0.009 | 0.008 |
  - The stage's two are Henyey and Greenstein's, 97 % of 0.77 and 3 % of −0.62, an anisotropy of 0.73 together (Mie's is 0.73). Two lobes for a droplet's phase function are what Jendersie and d'Eon fit to fog too ([NVIDIA Research, 2023](https://research.nvidia.com/labs/rtr/approximate-mie): a blend that matches 95 % of Mie's function, **(search snippet)**).
  - The engine's volumetric fog takes one lobe, so it has the anisotropy of both.

- **How much a gram scatters. Inference:** the same sum gives 4.9 m² a gram for that spread of sizes, and 5.9 to 7.3 for narrower ones about 0.5 to 0.7 µm.

## How dense it hangs

- **What the hazers give.** MDG's ATMe takes 110 ml of fluid an hour at most (its product page), theONE 65 ml in its haze mode. Look Solutions' Unique 2.1 takes 1 ml a minute for every ten steps of its pump, which has 99 **(search snippet, the maker's own sheet)**, so 60 to 600 ml an hour.
- **What the ventilation takes.** Designs move 30 to 50 m³ of outdoor air an hour for each person (the trade journal tab, 11/2022, **(search snippet)**), for this hall's 13,126 people 390,000 to 660,000 m³ an hour, a little over once the hall's 318,000 m³.
- **Inference:** four hazers that give some 210 g an hour each, about a third of what a Unique's pump can, hold 2.1 mg in a cubic metre on the mean, an extinction of 0.0105 a metre. The stage's haze is that: 0.004 a metre at the floor, 0.006 more under the roof, where the warm haze gathers, and 0.048 more where a hazer's fan has just spread its own. As it stood (0.008, 0.012 and a bank over the stage of 0.008) it would have taken 1.5 kg an hour.
- **Where it hangs. Estimate:** no source maps a hall's haze. The stage's hazers blow through the deck beside the booth and at the stage's ends, and their haze is all but mixed into the hall's 12 m on, so the air over the stage's lip, where the most beams rise, holds 0.021 a metre, as dense as before, and the air over the audience, which every View looks through, 0.005 to 0.011, half as dense as before.
- **Beside measurements.** The range measured in the breathing zone at shows is 0.05 to 17 mg a cubic metre with a mean of 0.7 (the SHAPE study of British Columbia's entertainment industry, 2003), as the stage's code cited it before; it was not read again.
- **What a camera sees through it. Inference:** Koschmieder's 3.912 over the extinction is a visibility of about 980 m at the floor and 390 m under the roof. The middle of the LED wall keeps half its light on the way to the Floor's camera, 51 m away through the stage's own haze, where it kept 46 % before.
- **What one beam looks like. Inference:** a flagship head's narrowest beam at full (2,875,000 cd at 8°), seen square on 15 m from its lens under the roof, shows about 4 nits, four stops under the Floor View's white: a beam reads by the dark behind it, not by its own brightness.

## How it moves

- **Speeds.** Rooms with people hold mean air speeds of 0.1 to 0.5 m/s with a turbulence of 20 to 80 %, and a test room under 40 to 80 W/m² of heat had 0.15 to 0.2 m/s where people stand (Lestinen and others, [Building and Environment, 2018](https://doi.org/10.1016/j.buildenv.2017.11.020), **(search snippet)**).
- **What stirs a full hall. Inference:** ASHRAE 55 counts dancing at 2.4 to 4.4 met, 140 to 255 W a square metre of skin **(search snippet of a copy of its table)**, some 300 W a dancer, half of it warming the air. 7,198 dancers on 66 by 66 m so give the air about 250 W/m². Deardorff's velocity scale of convection, which the rms speeds of a layer heated from below follow ([arXiv 1908.05837](https://arxiv.org/pdf/1908.05837), **(search snippet)**), comes to about 0.55 m/s over the 24 m to the rig: eddies as wide as the hall is high, that turn over in a minute.
- **What the stage takes. Estimate within that:** the haze drifts off the stage toward the audience and a little up at 0.19, 0.27 and 0.24 m/s for its three sizes of fold, and each size's swirls carry the next one's fog to and fro by a tenth to a third of a metre, so the threads curl and part. A camera sees a wisp cross a beam in a few seconds.
- **The loop.** The show starts over every 90 s. Each size of fold is a block that repeats, and drifts a whole number of its own blocks in a loop, so no wisp jumps there.

## How it is folded

- **Sizes.** Turbulent air winds what it carries into sheets and threads at every size from the eddies that stir it down to about a millimetre, with less contrast the smaller they are (Obukhov 1949, Corrsin 1951: a scalar's variance falls as the 5/3 power of the wave number; from the textbooks, not opened here). The stage draws them down to a centimetre, in three layers of one block of folded fog, 17, 2.7 and 0.5 m wide.
- **Contrast.** Set by the owner's photograph of a moving head close up in dense fog (#2600; it stays out of the repository): how far the light in the beam strays from its trend, by size of fold in beam widths, beside a capture of the stage's head framed and coloured like it (`Perihelion.RigLights.Optics=17`, twice the haze, no dust):

  | Size of fold, beam widths | Whole | up to 0.03 | 0.06  | 0.12  | 0.25  | 0.5   |
  | ------------------------- | ----- | ---------- | ----- | ----- | ----- | ----- |
  | The photograph            | 0.28  | 0.028      | 0.028 | 0.046 | 0.071 | 0.080 |
  | The stage                 | 0.38  | 0.033      | 0.030 | 0.048 | 0.082 | 0.138 |
  - The stage's whole holds the beam's own fall-off across its width too: in an even haze it is 0.20.

- **A laser's sheet** shows a slice of the air a few centimetres thick, so nothing evens the folds out in it; the stage draws six tenths of their contrast there, an estimate by eye, since at the whole of it they drown the sheet's fine rays.

## The dust

- **How much.** Room air is ISO 14644-1's class 9 at best: 35.2 million particles of 0.5 µm and more a cubic metre and 293,000 of 5 µm and more ([a table of the classes](https://engineeringtoolbox.com/clean-rooms-iso-d_933.html), **(search snippet)**). **Inference:** they fall as the 2.08 power of their size, which leaves about 570 of a tenth of a millimetre and more. A floor with 7,198 dancers on it stirs up more than an empty room; no source for that was found.
- **Lint.** Indoor air held 1 to 60 textile fibres a cubic metre in two flats and an office (Dris and others, 2017, [record](https://researchportal.ip-paris.fr/en/publications/a-first-overview-of-textile-fibers-including-microplastics-in-ind/), **(search snippet)**).
- **When one is seen. Inference:** a mote shows where it is brighter than the haze round it in the same pixel. Seen square on at 1 m through the Floor's lens, one of 0.1 mm in a beam is about four times as bright as half a metre of the beam's haze in its pixel; at 2 m it is as bright, and one of 0.2 mm at 4 m. So motes show within a few metres of a camera, further through a long lens, and a View that has no beam near its lens has none.
- **What they look like.** A mote moves about 2 mm while the shutter is open for 1/120 s, two pixels at 1 m. In front of the focus it is a disc as wide as the lens's aperture lets it be, 3 mm at 24 mm and f/4. Estimates: a mote takes in two fifths of the light, throws half of the rest forward, and flashes as it tumbles.

## What lights the air in the Floor's pictures

Each source switched off in turn, on captures at 960 by 540 with the folds above and the densities as they stood (the mean of the picture's top fifth, of 255).

| Lit, beside the LED screens                                  | 18 s | 6.1 s | Over the wall, 6.1 s |
| ------------------------------------------------------------ | ---- | ----- | -------------------- |
| Everything                                                   | 51   | 47    | 150                  |
| No moving head and no laser                                  | 1    | 3     | 7                    |
| The flown banks alone                                        |      | 15    | 111                  |
| The second flown bank alone                                  | 51   |       |                      |
| The first, the third or the fourth alone                     | 1    |       |                      |
| Everything but the flown banks (at 6.1 s, but the first two) | 2    | 39    | 83                   |
| Everything but the lasers                                    |      | 33    | 116                  |

- **At 18 s** the green over the flown screens is the second flown bank alone: its wide open washes point down over the camera's place from 8 m before it, so the camera stands in them and looks up through them. No other light reaches the air there.
- **At 6.1 s** the pale band over the wall is the first two flown banks, turned on the audience: sixteen frosted washes that overlap, their light coming toward the camera, which is where the droplets throw it.
- **Beside the beams** the picture's top is black with the heads and the lasers off: neither the fog's own floor nor spill lights it. The LED screens light no haze on the stage (`r.Lumen.TranslucencyVolume.Enable=0`).
- **So the veil is real light in too much haze.** With the haze a hall holds and the droplets' own scattering it falls to under half, and the folds break up what is left into the washes it is made of.

## The LED wall's own light in the haze

Tried again in this air on 23 December 2026: a rectangle of light for each of the wall's regions and the wings, lighting the volumetric fog alone, captured at 33 s, with it and without it (means of 255).

| View  | Top of the picture | Middle band | The whole picture |
| ----- | ------------------ | ----------- | ----------------- |
| Floor | 9 to 34            | 69 to 136   | 35 to 72          |
| Crane | 6 to 27            | 52 to 135   | 34 to 68          |
| Hall  | 14 to 66           | 67 to 99    | 32 to 80          |
| Booth | 34 to 51           | 44 to 58    | 44 to 56          |

- **It still reads as a veil, not as air.** It lays an even pink sheet over the picture that shows none of the folds beside it, takes the black out of the hall, and from the Floor drowns the wall's own picture, whose brightness then varies by 18 where it varied by 68. The stage leaves it out.
- **What would have to change first.** The fog holds it in cells metres long, which even the folds out, and scatters it in one lobe; the lights cast no shadows, so the rig and the speakers cut nothing out of it.
