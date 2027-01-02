# The performer's key light, a camera's noise and a crane operator's hand

What the stage's key light (`apps/stage/Source/Perihelion/Private/Score/KeyLight.cpp`), the noise in its cameras' pictures (`Private/Image/SensorNoise.cpp`) and the Crane's moves (`Private/Stage/CraneFlight.cpp`) are held to: how much light a show puts on its performer's face and from where, how noisy a broadcast camera's picture is at a gain, and how an operator flies a camera crane. For the issues #2720 and #2722.

Read on 23 December 2026. A claim taken from a search engine's summary, because the page is a PDF or refused the fetch, is marked **(search snippet)**, one from a forum **(forum)** and one from the trade press or a maker **(trade)**; what follows by arithmetic from a source is marked **Inference**, and what no source gives **Estimate**. No file was downloaded and no picture kept.

## The answer in short

- **A televised show keys its performer at about 430 lx, warm of daylight, from in front at 30 to 45 degrees**, and lower than a concert without cameras would, so that the light does not beat the screens behind him.
- **A broadcast camera's noise is 62 dB under white at the gain it is rated at and comes 6 dB nearer with every stop of gain.** At ISO 3,200 it is a fourteenth of a shadow and at 8,000 a sixth, and in white it is hardly there at either.
- **A crane operator plans a move, starts it gently, lets the arm's weight carry it, lands it on one axis and holds.** Nothing about it is a sine.

## How much light a performer's face gets

- **With cameras.** At the 55th Grammy Awards the levels were set at 40 foot-candles, 430 lx, and 4,200 K, "the values by which the lighting and cameras are jointly calibrated", and the spotlights on single performers ran "at significantly lower levels of intensity than would be used at a typical live concert" ([PLSN, Lighting the Grammy Awards, March 2013](https://plsn.com/?p=245670), **(trade)**, the lighting director quoted).
- **Against the screens.** The same article: "if people are lit very brightly, it can underwhelm the video screens on stage".
- **For image magnification.** A guide asks for 70 to 90 foot-candles across the stage, 750 to 970 lx, "even", and warns that more blinds people; a reader runs 25, 270 lx, with today's cameras, and the author agrees that these need less ([On Stage Lighting, How to light for IMAG](https://www.onstagelighting.co.uk/learn-stage-lighting/how-to-light-for-imag-5-ways-to-improve-your-lighting-rig-for-the-camera), **(trade)**).
- **What it shows as. Inference:** 430 lx on skin that returns 0.3 is 41 nits, half a stop under the Floor's and the Crane's white (EV100 5.91, 60 nits) and half a stop over the Stage's (4.91, 30 nits); 300 lx is 29 nits, the Stage's white. The wall behind him stands at 60 to 170 nits, one to two stops over his face: an older rule let nothing large be more than a stop brighter than the face, and today's cameras leave "lots of leeway" ([TV Technology, Miscued lighting cues](https://tvtechnology.com/opinions/miscued-lighting-cues), **(trade)**).

## Where it comes from

- **How high.** At most 45 degrees over the horizon, since a steeper light puts harsh shadows under the eyes, the nose and the jaw ([ProSoundWeb, Key factors in a lighting design plot](https://www.prosoundweb.com/pro-production-key-factors-in-a-lighting-design-plot/), **(trade)**). About 45 is the theatre's own front light, which shapes the face with small shadows under the nose and the chin and drops the body's shadow on the floor; level with the eyes the face is flat and its shadow lands on the set ([ETC, Stage lighting design, part 5](https://blog.etcconnect.com/stage-lighting-design-part-5), **(trade)**).
- **From two sides.** 45 degrees from two points is the basic light for a face, the fill there to soften the key's shadows (On Stage Lighting, above).
- **The stage's rig. Inference:** the front flown bank hangs 10.6 m before the performer. From 8 to 9 m off the centre line its heads stand 36 to 40 degrees to either side of him, 36 degrees up while the bank is at its trim and 22 when it flies low over the build: inside what is asked of a key but for a few beats, when his face is a little flatter.
- **Key and fill.** Two to one is television's usual ratio for news and talk; four to eight to one is what photographers call low key **(search snippet**, study guides and [Envato Tuts+](https://photography.tutsplus.com/tutorials/high-key-low-key-an-introduction-to-lighting-ratios--photo-14768)**)**.
- **Its colour.** The colour temperatures on the skin should match, and a different one is an accent (On Stage Lighting, above). The Grammys' 4,200 K is where the stage starts from; that it goes cooler in the breakdown and against the drop's amber is the stage's own choice.

## What noise a camera shows at its gain

- **The figure.** Sony gives its live system cameras HDC-F5500 and HDC-5500 a signal-to-noise ratio of 62 dB, and a sensitivity of T10 and F10 at 2,000 lx on a card that returns 89.9 %, at 59.94p **(search snippet** of [the F5500's page](https://pro.sony/en_RW/products/4k-and-hd-camera-systems/hdc-f5500) and the data sheets, which refused the fetch**)**.
- **The gain it holds at. Inference:** 2,000 lx on that card is 572 nits. For that to show at the stage's white at f/10 and 1/60 s the camera works at an ISO of 1,050 in the stage's measure (`FCameraExposure::Ev100`): the stage takes 1,000. ISO 3,200, 6,400 and 8,000 are then 10, 16 and 18 dB of gain.
- **What gain does.** It raises the picture and its noise alike, so the noise comes up out of the black ([ProVideo Coalition, S/N ratios demystified](https://www.provideocoalition.com/s_n_ratios_demystified/amp/), **(trade)**). **Inference:** 6 dB of it, a stop, doubles the electronics' noise against white.
- **What light does.** Photons arrive at random, and their count strays by its square root, so the noise of the light grows more slowly than the light: ten thousand photons stray by a hundred, one in a hundred, and a hundred by ten, one in ten. The electronics' own noise does not depend on the light, and the two add by their squares ([E. Martinec, Noise, dynamic range and bit depth in digital SLRs](https://homes.psd.uchicago.edu/~ejmartin/pix/20d/tests/noise/index.html)). That is why noise lies in the shadows.
- **How many photons white is. Estimate:** no maker gives it. The stage takes 40,000 for a pixel of the HD picture at the rated gain, what four photosites of a large 4K sensor hold together at white, some 10,000 each.
- **What that makes. Inference**, a standard deviation as a share of the tone's own light:

  | Tone                              | ISO 3,200 | ISO 6,400 | ISO 8,000 |
  | --------------------------------- | --------- | --------- | --------- |
  | Two stops under a grey card, .045 | 0.070     | 0.128     | 0.156     |
  | A grey card, .18                  | 0.025     | 0.041     | 0.049     |
  | White, 1                          | 0.009     | 0.014     | 0.016     |

- **How the engine lays it.** Unreal multiplies the exposed picture, before its tone curve, by a grain texture of a mean of one, blended in by a share of its own for the shadows, the middle tones and the highlights (`Shaders/Private/PostProcessTonemap.usf`, `ComputeFilmGrainIntensity`). So it holds the table at three tones and blends between them, and black itself has none, where a real camera's has the electronics'.

## How a crane is flown

- **The start and the end.** The mark of a good operator is easing in and out of the move, harder than it looks; a heavy arm's weight helps, a nudge carries a move nearly to its end, and a fast one takes effort to stop. A planned move ends on a single axis, up or down, so the last of it is under control ([DVinfo, What are the keys to getting good results with a jib](https://www.dvinfo.net/forum/jibs-cranes-booms/275514-what-keys-getting-good-results-jib.html), **(forum)**, operators).
- **Between moves.** A move is followed by a reset before the next, longer after a fast one, since a fast arm needs room to slow down; slow songs take flowing moves, moves grow with the tempo and stay controlled, and the operator is in position before the moment comes ([Liberty broadcast experience, Jib](https://liberty-broadcast-experience.github.io/portal/video/camera/the-next-level/jib)).
- **How long and how fast. Estimate:** no source gives seconds. The stage keeps its crane's top speed of 2.2 m a second and gives a move 4 to 13 seconds and a hold 3 to 5, so it travels for two thirds of the show.
- **The hand. Estimate:** no source gives how far a held arm wanders. The stage lets it a few centimetres and a tenth of a degree, one or two pixels of an HD picture, over two to seven seconds.

## Not found

- **Lux on a performer at a concert without cameras**, but that it is more than a televised show's.
- **How a maker measures its 62 dB**, and a signal-to-noise figure at a raised gain.
- **An operator's account of a live concert's crane moves with times.**
