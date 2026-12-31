# Captures

`<Engine>` and `<Stage>` are the folders [`AGENTS.md`](../../AGENTS.md) names.

A claim about how the stage looks rests on a capture: `npm run unreal:capture -- --view crane --time 16.25 --name crane_16.25s` writes `Saved/Agent/<name>.png` and its record `<name>.json` (`-- --help` lists the flags). Compare two with `npm run compare:images`, frames of a sequence with `npm run compare:sequence`, never with a script of your own, so that two agents' numbers mean the same. The pictures and films a pull request rests on stay in `Saved/Agent/`, each beside its record, whose `taken` says the View and the second.

## Comparing two captures

- **One variable, two values.** Alternate the values with `--set <name>=<number>` within one sitting. The engine passes over a misspelt name, so confirm `LogConfig: Set CVar [[<name>:<value>]]` in the run's own log, which it writes where the value changed.
- **How fine a difference can be read.** At 30 settled frames two captures of one held moment differ by about 0.1/255 from the temporal history, at 240 by 0.006 to 0.05. That says nothing of how steady the picture is from frame to frame: `--sequence` does, where noise raises the change and leaves the brightness, and a flash moves both.
- **How far two starts part.** Two starts of one version do not give the same light (#3047, 28 December 2026). With the same moments, Views and frames, the Booth's curtain agrees within 0.2 %; with other stills before it, it parts by up to 2 %. The dark lower parts of Floor, InCrowd and Crane part by 2 to 15 % even with the same plan, and nearly black fields by up to 38 %. So send both versions through the same plan, take each in at least two starts, and read a smaller difference as none. One earlier start showed the finale 9 % brighter on the curtain and 22 % on the performer's back, which none of five later ones repeated and no reading explains: a single pair proves no change of the light.
- **The light after a jump.** Lumen's light still changes long after the picture looks at rest. In a stage that runs on and is sent to another moment, wait at least 360 frames before a still: at 160 the desk's curtain in the Booth is about 5 % too dark in the finale (62.5 s) and 6 % at the drop (47.34 s), and from 360 to 560 it gains 0.3 % more.

## Traps

- **The world stands still for a capture** from the first frame it lets settle. What is read only as the show moves on, such as `Perihelion.Lasers.CameraZones`, then changes nothing when a console command sets it: give it to the run from its start with `--set`.
- **An unbound shader buffer is named once.** The engine reports it only in the run that compiles the shader; later runs take the compiled shader from the cache and say nothing. Read the log of the first run after a shader change, since a clean later run proves nothing about it.
- **Where a direct command writes.** A direct `-game` command that names a map (`Perihelion.uproject /Game/Maps/Stage -game …`), or that starts its profile with `-csvCaptureFrames=`, writes its captures and `-csvGpuStats` profiles to the engine's own `Saved`, on a Mac `~/Library/Application Support/Epic/UnrealEngine/5.9/Saved/`: that switch asks for the project's `Saved` before the engine knows its project (`FPaths::ProjectSavedDir` keeps its first answer). Start a profile with `-ExecCmds="csvprofile start"` (or `csvprofile frames=<n>`).
- **`HighResShot`** in `-ExecCmds` writes one of the run's first frames, unsettled and with none of the capture's checks: take a larger picture with `unreal:capture -- --resolution 2560x1440`.
- **No haze** is `Perihelion.Air.Haze=0`: it clears the air, and with it the heads' shafts and the lasers' beams, and keeps the passes that draw them. `r.VolumetricFog 0` drops the fog's pass as well, a different pipeline. `Perihelion.Air.Mist=0` leaves an even haze of the same density: what the mist's folds cost.
- **How dark a thing is** is judged by the light on it, not by one View's picture, since each View is exposed for what it frames. Judge the noise at 100 %: a smaller picture averages it away.
- **Show a loaded Score.** `npm run unreal:examples -- <folder>` writes the examples of `packages/score`, each with a sound, and `npm run unreal:capture -- --serve <folder> --score moments --time 14` takes a moment of one, or of a Score of your own laid out the same way. It takes no `--request`.
- **Show what Remote Control changed.** `npm run unreal:capture -- --request <file>` sends the stage the request, or the list of them, in a JSON file before the frame, and the record's `requests` holds them. Many pictures, each with its own requests, are one run of `npm run unreal:sitting -- --plan <file>`, a minute each.
  - **A device that has fired burns on in a held Show**, so sparks, jets, smoke and confetti held at a second look long burnt out: give the picture a `playedFrom` in a plan, a little before they fire. The Show then plays into it, and the record's `seconds` says where it stood, up to about a second beside the one asked.

## Checks only a capture can make

- **The heads' shafts.** After a change to the beams, their images or how the rig builds them, run `npm run compare:shafts` on the two captures of [its recipe](../../apps/stage/README.md#the-beams-shafts).
- **The lights' ends.** After a change to a light, to what stands on the stage or to the ray-traced scene, run `npm run compare:reaches`: it fails, naming the ray and the piece, where a light runs through something solid or ends in the air. A new light that should end at what it meets asks for its rays in `UPerihelionStagePart::ShowLight`. A new mesh stops light by its opaque material alone, and is out of it only with `bVisibleInRayTracing` off, which a Niagara system needs, since the engine puts its sprites in.
- **The hall** is judged in its working light with the haze out of the way: `--set Perihelion.WorkingLight=1 --set Perihelion.Air.Haze=0`.
- **The crowd's people** are judged in [the portrait](../../apps/stage/README.md#the-crowds-portrait).
