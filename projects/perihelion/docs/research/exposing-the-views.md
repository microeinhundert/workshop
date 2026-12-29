# Exposing the Views: how a show's cameras are exposed, and what Unreal 5.9 offers

What decision 18 of the [design sheet](../design-sheet/views.md#decision-18) rests on: who sets the exposure of a concert's cameras and to what, what the eye does beside them, and how Unreal 5.9 behaves for each on the M2 Max. Written 2026-12-23, before each View had an exposure of its own: "today" below is that one exposure for all.

## The answer in short

- **A person shades a show's cameras, by hand, to faces.** A vision engineer (shader, "racks") in the truck controls each camera's iris and black level from a remote panel, watching a waveform and a matching monitor, five to eight cameras each; colour is matched at line-up and left alone; iris changes are made mostly on cameras that are not on air. Faces and the screens' picture are what must hold; a lens face, a beam's core, pyro and a strobe may go into the knee and clip. No camera's own automatic exposure is used on a show's main cameras.
- **Exposure cannot make a dark look's stands read.** At today's exposure the hall's surfaces in a dark look lie 9 to 15 stops under white, the wall's full white 3 stops over it, and a lens face up to 13 stops over it. A camera opened even 3 stops for the hall puts the wall 6 stops over white. A real broadcast lights the audience for its crowd shots; exposure only moves the window. Per-View exposure helps the Views that look away from the wall (Booth, Hall, Front row) by 1 to 2 stops, and the work light's moment by about 1.5 to 2.5 stops.
- **The cameras of one show sit within about 2 to 3 stops of each other** for what they frame, by this note's arithmetic (no source gives such a figure): a close-up of a lit performer is the most stopped down, a camera turned on the audience the most opened up, a wide between them.
- **A person adapts; a camera is ridden.** The eye sees about 3.7 orders of magnitude (12 stops) at once, adapts to more light within seconds and to less light over minutes. In crowd and Front row stand for a person and may adapt within limits; the camera Views are set per View and ridden slowly by the show's looks, never by a frame's meter.
- **Unreal 5.9 has every piece, and one trap.** Manual exposure per camera is a bias the stage writes; a change of it shows in full on the very frame it is set, with every temporal history (TSR, volumetric fog, MegaLights, Lumen's screen probes) rescaled by the change of pre-exposure, so nothing smears or flashes, and nothing eases either: easing is the stage's to do. Metered exposure (`AEM_Histogram`, `AEM_Basic`) has limits, speeds in stops a second, a compensation curve over the scene's EV100 and a metering mask.
  - **The trap:** the stage's configuration leaves the engine's legacy luminance range on, so the metered limits and histogram range are in luminance, not in EV100 as Epic's documentation describes them.
  - A second limit: the scene colour is half-float, and the stage draws a lens face at up to 500,000 nits, so no View may be exposed brighter than about EV100 2.9 while a lens faces it.

## Answers from the host

Run on the M2 Max on 2026-12-23. Luminances are the scene colour the engine hands its tone curve, divided by its pre-exposure.

1. **The faces' light.** At nine moments the performer's face returns 1 to 1.6 nits in six, before a wall of 60 to 170: 8 as the build opens in red, and 60 to 95 only while the pyro burns and under the finale's heads. In acts 0 to 3 no light is his from the front, so his face cannot set the Stage View's exposure. The front rows' lit faces return 3 to 5 nits in the full looks and 2 in the breakdown.
2. **The work light.** The hall reads from EV100 4 down, its stands and roof best at 3.6.
3. **The meter.** `AEM_Histogram` on In crowd is steady: held, the brightness of 60 frames moves by 0.05 of 255 in all; playing through the drop its largest step is 0.04 of a stop a frame, with two reversals in ten seconds. A held capture's meter gets to its target. It costs half a millisecond of the graphics card's 54, alternated in one run at 40 s. It was not taken, since its exposure depends on where a run began.
4. **Cuts.** A change of View the renderer is not told of smears the first frame along the way from the old View (Floor to In crowd, In crowd to Crane); marked, the first frame is clean. Floor to Stage, 76° apart, is a cut to the engine either way.
5. **An exposure step.** Two stops between two frames show in full on the first one, and nothing trails: the next 20 frames stay within 0.02 of a stop.
6. **Rides and adaptation.** By film into the breakdown, out of it and through the drop, neither reads as a camera moving.
7. **The half-float ceiling.** No infinite pixel in any View at EV100 3.0 and 3.5, nor with the camera inside a full beam: the temporal upscaler holds what it is given at 16,384, exposed, a quarter of a half float's largest. What is drawn before depth of field, a lens's own glow, has no such net, so the floor of 3.5 stays.
8. **Local exposure** was not tried: it is a change of the tone, which stays one for all.
9. **Where white falls.** 2^EV100 nits shows at 215 of 255 (220 with bloom), 1.2 times that at 219, three stops over it at 254 and four at 255; a quarter at 142, an eighth at 90 and a sixty-fourth at 19.

## Not found or not confirmed

- **No source gives stops between a show's cameras**, a speed for an iris ride, or how bright a concert's screens are run for broadcast.
- **Practice rests on forums and trade press.** The shading practice comes from forum posts by people who say they do the work (LiftGammaGain, DVXuser), a trade article (PLSN) and a sponsored one (CineD); ScreenSkills refused an automated fetch and is cited from a search summary. No camera maker's or broadcaster's operating guide for concert shading was found.
- **Read through search summaries only:** the HDC-3500 sensitivity (PDF data sheets), EBU R 103's ranges, BT.2408's level table (edition 9 not checked), Kunkel and Reinhard's and Pattanaik et al.'s abstracts, Jiang and Fairchild's figure, the concert photography guides, and the follow spot's photometrics.

## Sources

Read on 2026-12-23. The engine's and the stage's files are cited where they are used and not repeated here.

- Epic Games, [Auto Exposure in Unreal Engine](https://dev.epicgames.com/documentation/en-us/unreal-engine/auto-exposure-in-unreal-engine); [Local Exposure in Unreal Engine](https://dev.epicgames.com/documentation/en-us/unreal-engine/local-exposure-in-unreal-engine) (no text returned to the fetch).
- Sony, [BRC-AM7 help guide, knee](https://helpguide.sony.net/rc/brc-am7/v1/en/contents/cm_knee.html); [HDC-3500 data sheet](https://pro.sony/en_GB/pdf/hdc-3500) (search snippet; PDF not opened).
- EBU, [R 103, video signal tolerance in digital television systems](https://tech-qual.ebu.ch/publications/r103) (search snippet).
- ITU-R, [Report BT.2408, operational practices in HDR television production](https://www.itu.int/dms_pub/itu-r/opb/rep/R-REP-BT.2408-9-2026-TOC-HTM-E.htm) (contents page; the level table from a search snippet of editions 0 and 1).
- ScreenSkills, [vision supervisor](https://www.screenskills.com/job-profiles/roles/vision-supervisor) (refused an automated fetch; search snippet).
- LiftGammaGain forum, [Live concert camera shading & painting](https://www.liftgammagain.com/forum/index.php?threads/live-concert-camera-shading-painting.10061/) (forum).
- DVXuser forum, [Stage lights changing and iris setting](https://www.dvxuser.com/threads/stage-lights-changing-and-iris-setting.356346/) (forum).
- Cyanview, [Release 22.12 and company update](https://www.cyanview.com/release-22-12-company-update/) (trade; through the search summary).
- PLSN, [Coldplay's Music of the Spheres video and camera systems](https://plsn.com/articles/video-technology/music-of-the-spheres-video-and-camera-systems/) (trade).
- CineD, [ARRI 12 points: how Eurovision 2026 was shot on 24 ALEXA 35 Live cameras](https://www.cined.com/arri-12-points-how-eurovision-2026-was-shot-on-24-alexa-35-live-cameras/) (sponsored).
- LSi Online, [Eurovision Song Contest, Vienna 2026](https://www.lsionline.com/featured-articles/eurovision-song-contest-vienna-2026/) (trade).
- Chauvet Professional, [The camera is your friend when creating designs for live events](https://chauvetprofessional.com/news/the-camera-is-your-friend-when-creating-designs-for-live-events/) (trade interview).
- Adobe, [How to choose camera settings for concert photography](https://www.adobe.com/au/creativecloud/photography/hub/guides/how-to-choose-camera-settings-for-concert-photography.html); DIY Photography, [Camera settings and tips for concert photography beginners](https://www.diyphotography.net/camera-settings-tips-concert-photography-beginners/) (search snippets).
- Robert Juliat Lancelot data sheets, as distributors host them (search snippet; PDFs not opened).
- T. Kunkel and E. Reinhard, "A reassessment of the simultaneous dynamic range of the human visual system", APGV 2010, [dblp](https://dblp.org/rec/html/conf/apgv/KunkelR10) (abstract through the search summary).
- S. N. Pattanaik, J. Tumblin, H. Yee and D. P. Greenberg, "Time-dependent visual adaptation for fast realistic image display", SIGGRAPH 2000, [MPI Informatik page](https://resources.mpi-inf.mpg.de/tmo/pattanaik00/index.html) (abstract through the search summary).
- M. Kalloniatis and C. Luu, [Light and dark adaptation](https://www.webvision.pitt.edu/book/part-viii-psychophysics-of-vision/light-and-dark-adaptation/), Webvision.
