# The hall's air: how dense a show's haze is, how it moves and how it throws light

What the haze and the dust of the stage are held to (`apps/stage/Shaders/StageAirLayout.ush`, `StageMoteLayout.ush` and `apps/stage/Source/Perihelion/Public/StageHaze.h`): how much haze a hall of 13,000 holds, how its droplets scatter, how the air carries and folds it, and how much dust hangs in it. For the issues #2450, #2600, #2721 and #2434.

Read on 23 December 2026. A claim taken from a search engine's summary, because the page is a PDF or gave no text, is marked **(search snippet)**; what follows by arithmetic from a source is marked **Inference**, and what no source gives **Estimate**. No file was downloaded and no picture kept.

## The answer in short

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

## How it moves

- **Speeds.** Rooms with people hold mean air speeds of 0.1 to 0.5 m/s with a turbulence of 20 to 80 %, and a test room under 40 to 80 W/m² of heat had 0.15 to 0.2 m/s where people stand (Lestinen and others, [Building and Environment, 2018](https://doi.org/10.1016/j.buildenv.2017.11.020), **(search snippet)**).
- **What stirs a full hall. Inference:** ASHRAE 55 counts dancing at 2.4 to 4.4 met, 140 to 255 W a square metre of skin **(search snippet of a copy of its table)**, some 300 W a dancer, half of it warming the air. 7,198 dancers on 66 by 66 m so give the air about 250 W/m². Deardorff's velocity scale of convection, which the rms speeds of a layer heated from below follow ([arXiv 1908.05837](https://arxiv.org/pdf/1908.05837), **(search snippet)**), comes to about 0.55 m/s over the 24 m to the rig: eddies as wide as the hall is high, that turn over in a minute.
- **What the stage takes. Estimate within that:** the haze drifts off the stage toward the audience and a little up at 0.19, 0.27 and 0.24 m/s for its three sizes of fold, and each size's swirls carry the next one's fog to and fro by a tenth to a third of a metre, so the threads curl and part. A camera sees a wisp cross a beam in a few seconds.
- **The loop.** The show starts over every 90 s. Each size of fold is a block that repeats, and drifts a whole number of its own blocks in a loop, so no wisp jumps there.

## How it is folded

- **Sizes.** Turbulent air winds what it carries into sheets and threads at every size from the eddies that stir it down to about a millimetre, with less contrast the smaller they are (Obukhov 1949, Corrsin 1951: a scalar's variance falls as the 5/3 power of the wave number; from the textbooks, not opened here). The stage draws them down to a centimetre, in three layers of one block of folded fog, 17, 2.7 and 0.5 m wide.
- **Contrast.** How far the light in a beam strays from its trend was set beside a photograph of a moving head in dense fog (#2600): 0.28 of it in the photograph, by size of fold from 0.03 at a thirtieth of the beam's width to 0.08 at half of it. A laser's sheet shows a slice of the air a few centimetres thick, so nothing evens the folds out in it; the stage draws six tenths of their contrast there, an estimate by eye, since at the whole of it they drown the sheet's fine rays.
