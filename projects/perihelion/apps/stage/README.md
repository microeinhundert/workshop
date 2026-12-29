# @microeinhundert/perihelion-stage

The Unreal Engine 5.9 project of Perihelion's stage (`Perihelion.uproject`) and the command line that builds, generates, tests, runs and drives it on a Mac, and measures its captures. It is private.

## Usage

It needs, on an Apple silicon Mac:

- **Unreal Engine 5.9**, installed by the Epic Games Launcher to `/Users/Shared/Epic Games/UE_5.9`, or anywhere `UNREAL_ENGINE_ROOT` names.
- **Xcode 15.2 to 27.9** (27.3 is what the host runs, on macOS 27.3.1), selected with `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer` and its license accepted with `sudo xcodebuild -license accept`.
- **Xcode's Metal toolchain**, which Xcode 26 downloads separately: `xcodebuild -downloadComponent metalToolchain`.
- **Homebrew's LLVM**, for `unreal:lint` alone: `brew install llvm`, whose clang-tidy must have the major version of the pinned clang-format (the version of `@wasm-fmt/clang-format` in this workspace's `package.json`, which is LLVM's); `unreal:lint` names it where the installed one differs.

Each command checks what it needs and fails with the command that fixes it. From a fresh checkout:

```sh
npm run unreal:build      # build the editor and the project's modules
npm run unreal:generate   # write the stage's meshes, materials and map into Content/
npm run unreal:game       # play the stage in a window
```

## Reference

Every command is a script of the workspace; `npm run <script> -- --help` lists its flags. Each script in the table links to its entry below it.

| Script                                           | What it does                                                            |
| ------------------------------------------------ | ----------------------------------------------------------------------- |
| [`unreal:build`](#unrealbuild)                   | Builds the editor target for the Mac.                                   |
| [`unreal:global-shaders`](#unrealglobal-shaders) | Compiles the global shaders with the engine's own compiler.             |
| [`unreal:generate`](#unrealgenerate)             | Runs the Generator headless, which writes every asset under `Content/`. |
| [`unreal:test`](#unrealtest)                     | Runs the Automation tests below `Perihelion` headless.                  |
| [`unreal:editor`](#unrealeditor)                 | Opens the project in the editor, with the Unreal MCP server.            |
| [`unreal:mcp`](#unrealmcp)                       | Lists the toolsets of the editor's MCP server and calls its tools.      |
| [`unreal:game`](#unrealgame)                     | Plays the stage in a window, with Remote Control.                       |
| [`unreal:capture`](#unrealcapture)               | Captures a settled frame, its frame times or a sequence of frames.      |
| [`unreal:remote`](#unrealremote)                 | Drives and reads the running game over Remote Control.                  |
| [`compare:images`](#compareimages)               | Prints how two images of one size differ.                               |
| [`compare:reaches`](#comparereaches)             | Fails where a light runs through something or ends in the air.          |
| [`compare:sequence`](#comparesequence)           | Prints how the frames of a folder change from each to the next.         |
| [`compare:shafts`](#compareshafts)               | Fails where a head's beam through its images goes dark in the haze.     |
| [`film`](#film)                                  | Writes the frames of a capture's `--sequence` as a film.                |
| [`unreal:bench`](#unrealbench)                   | Compares what variants of the stage's settings cost.                    |
| [`profile:gpu`](#profilegpu)                     | Prints what the frames of a CSV profile took.                           |
| [`shaders`](#shaders)                            | Holds the HLSL to the conventions.                                      |
| [`fmt:source`](#fmtsource)                       | Lays out the shaders, the C++ and the C# with clang-format.             |
| [`comments`](#comments)                          | Holds the comments of the C++, C# and HLSL to the conventions.          |
| [`unreal:sentry`](#unrealsentry)                 | Puts Sentry's plugin for Unreal into `Plugins/Sentry`.                  |
| [`unreal:lint`](#unreallint)                     | Checks the C++ with clang-tidy.                                         |

Every `unreal:*` command but `unreal:build`, `unreal:lint`, `unreal:mcp` and `unreal:remote` needs `unreal:build` to have run, `unreal:remote` needs `unreal:game` running, `unreal:global-shaders`, `unreal:generate`, `unreal:test`, `unreal:capture` and `unreal:bench` give up after an hour, or after ten minutes without progress, and `unreal:lint` gives the build tool half an hour to write the compile database and clang-tidy ten minutes per translation unit. `unreal:lint` takes no turn on the engine line (below): it starts no `UnrealEditor`, and the build tool waits for any other with `-WaitMutex`. It leaves the build's own files as they were, so an `unreal:build` after it compiles only what has changed.

Every `unreal:*` command and `compare:reaches` ends with how long it ran, on standard error and in one form: `unreal:lint ran for 13m 54s.` The time holds the wait on the engine line, which the command tells apart above it.

### `unreal:build`

Builds the editor target `PerihelionEditor` for the Mac.

### `unreal:global-shaders`

Compiles every global shader of `Shaders/` (the `.usf` files, with what they include) for the Mac, headless and without rendering, with the engine's `CookGlobalShaders` commandlet, and fails with the compiler's own message, file and line.

- It ends with how many shaders it compiled, each a type the C++ registers with `IMPLEMENT_GLOBAL_SHADER`, and fails naming a type the engine left out, as where a setting switches it off for the Mac, and a `.usf` file that no C++ registers.
- A shader whose source is the same as in an earlier run comes from the engine's cache, which keeps only shaders that compiled.
- It checks each type, not each permutation: one that `ShouldCompilePermutation` leaves out while others of its type compile is not named.
- It compiles no material and no vertex factory: `unreal:generate` does.
- It does not see an error in a function that no shader calls: the engine takes unused code out before it compiles.
- The engine's output, 200 MB in `Saved/CookGlobalShaders`, is removed as the command ends.

### `unreal:generate`

Runs the Generator headless: it writes every asset under `Content/`, which git ignores, and fails where the engine's result file reports an error. Where a material does not compile, or the vertex factory of the confetti, it names the material and ends with the compiler's own message, file and line: each error once, with the materials it is in where it breaks several, and the first ten where there are more.

- `npm run unreal:generate -- --only Materials,StageMap` runs only the steps named and the steps they need, each one that `-- --list` prints from the C++ (any other fails before the engine starts).
- `--twice` runs them a second time and fails, naming each file, where the second run saves a file otherwise than the first or does not save it (the first run's `Content/` is kept in `Saved/Generator/FirstRun`), and where the first run saves nothing, counting only the files each run lists as saved (`Saved/Generated.txt`); where both saved the same, it ends with how many files they are.

### `unreal:test`

Runs the Automation tests below `Perihelion` headless, without rendering, and fails naming each test that did not pass, or where none ran; where the engine crashes, it names the test that ran, the assertion or the fatal error and the run's log. Where the engine crashes only as it exits, after the tests have written their report, the report is still the verdict, and a line on standard error says so and names the run's result file.

`npm run unreal:test -- --filter Perihelion.PlanModel` runs only the tests whose full names start with the prefix, with the same verdict.

### `unreal:editor`

Opens the project in the editor, with the Unreal MCP server on port 8111.

### `unreal:mcp`

Waits for the editor's MCP server, lists its toolsets and, with `--call <tool> --arguments <json object>`, calls one and prints its answer.

### `unreal:game`

Plays the stage in a window (`--resolution 2560x1440`, 1920x1080 by default), with Remote Control. The show waits behind the flash warning until someone answers it in the window or over Remote Control; `--warned` starts it without.

### `unreal:capture`

Captures one settled frame to `Saved/Agent/<name>.png` (`--name`, `front` by default) and, with `--perf <seconds>`, its frame times to `<name>.perf.json`, or with `--sequence <frames>` that many frames in a row to `<name>.frames/`; where it watches from, how long it settles and when it fails: [below](#taking-a-capture).

### `unreal:remote`

Drives and reads the running game over Remote Control, in a lighting desk's words: [below](#driving-the-stage).

### `compare:images`

Prints how two images of one size differ, as JSON: the mean difference of every channel in 255ths and the share of pixels over `--threshold` (8 by default), for the whole image and each region of a `--grid` (3 by default), with nothing installed.

### `compare:reaches`

Holds the show at 30 moments in the built game, sets where the graphics card ends each of the lights' rays beside where the stage's own triangles do, prints what each moment's rays did as JSON, and fails where a light runs through something or ends in the air: run it after a change to a light, to what stands on the stage or to the ray-traced scene ([below](#the-lights-ends)).

### `compare:sequence`

Prints how the frames of a folder change from each to the next, as JSON in 255ths: the mean and the largest difference of every channel, as `compare:images` gives it for a pair, with the frame the largest leads to, and the brightness (its mean, lowest, highest and largest step), for the whole frame and each region of a `--grid` (3 by default).

### `compare:shafts`

Prints, as JSON, how bright a head's beam through its images is in the haze against the same beam open, and fails where it goes dark along the beam: run it after a change to the beams, their images or how the rig builds them ([below](#the-beams-shafts)).

### `film`

Writes the frames of a capture's `--sequence` as a film the Mac, a browser and GitHub play (`npm run film -- Saved/Agent/<name>.frames`, into `Saved/Agent/<name>.mp4`): [below](#taking-a-capture).

### `unreal:bench`

Compares what variants of the stage's settings cost, in one run of the game that alternates them (`npm run unreal:bench -- --time 40 --variant base --variant Perihelion.Crowd.Show=0`), and prints as JSON, for each, the median frame time, GPU total and time of every GPU pass, with what its rounds' medians lie between.

### `profile:gpu`

Prints what the frames of a CSV profile took (`npm run profile:gpu -- "Saved/Profiling/CSV/<profile>.csv"`, written by a run of the game with `-csvGpuStats`), as JSON in milliseconds: the median frame time, GPU total and time of every GPU pass, the costliest first, for each variant of a run that alternated its settings, or for the whole profile. It fails where fewer than `--frames` frames hold the passes, and where the run ended before the engine closed the profile.

### `shaders`

Holds the HLSL of `Shaders/` and of the C++ that builds the materials to the [conventions](../../docs/conventions/hlsl.md): how a file opens, names, constants, parameters, numbers, casts, braces and the like. It prints each problem as `file:line rule: what is wrong and what to write` and fails on any. It reads the text alone, of the files `comments` reads, and compiles nothing.

### `fmt:source`

Lays out the shaders of `Shaders/` and the C++ and C# below `Source/`, with the HLSL in it that says it is some (`R"hlsl(…)hlsl"`), with the pinned clang-format.

- It fails with `SourceTokensChanged`, naming the place, and writes nothing where that would change more than the white space of any HLSL, with `SourcePlaceholderHeld` where that HLSL is to be printed (it holds a `%d`), which clang-format takes apart, and with `SourceUndecodable` where a file it would change is not UTF-8.
- `-- <files or folders>`, named as for `comments`, lays out those alone and passes over a name of no source; `-- --check <files>` checks them.
- By itself it reads what `comments` reads, and like it and `shaders` fails where `Source/` or `Shaders/` is not there.
- `fmt:source:check` only checks the layout, then runs `shaders`, `comments` on `Shaders/`, whose problems fail it, and `comments` on the whole source, which counts them. `fmt` and `fmt:check` run them after the TypeScript.

### `comments`

Holds the comments of the C++, C# and HLSL of `Source/` and `Shaders/` to the [conventions](../../docs/conventions/comments.md), printing each problem as `file:line rule: what is wrong and what to write` and failing on any: `npm run -s comments -- --since <base>` on the lines changed since a commit, committed or not, and `npm run -s comments -- <files or folders>`, named from this folder or from the repository's root, on whole files.

- `--fix` first writes doc comments as blocks and wraps wide lines, with `--since` only in comments that lie wholly on changed lines, and never in C#, whose comments are written by hand; `(--fix)` marks what it would settle.
- `--since` fails on a changed file whose name git quotes, and passes over one that only lost lines.
- Given neither, it reads the whole source and only counts what is wrong, by rule.
- It leaves out what git ignores (so it needs a checkout) and what the reflection tool writes; a link that git does not ignore fails it.

### `unreal:sentry`

Downloads Sentry's plugin for Unreal (353 MB, of which 9 MB are kept) from its release on GitHub, holds it to the size and the hash pinned in `src/features/plugin/model/sentry-plugin.ts`, applies `tooling/sentry/sentry-unreal.patch` and puts it into `Plugins/Sentry`, which git ignores. It fetches nothing where that plugin is there already, and leaves the earlier one where it fails. Run `unreal:build` after it, and one of it at a time in a checkout.

### `unreal:lint`

Checks the C++ with clang-tidy in the checks of [`.clang-tidy`](.clang-tidy), prints each finding as `file:line:column check message`, then each unit it did not finish or fix, and fails on any. `--fix` applies the fixes that only rewrite in place; run `fmt:source` after it. `--since <commit>` checks only what has changed since a commit, and `--if-built` and `--at-most <units>` fit it to a stop, where a check runs unasked: below.

`npm run unreal:lint -- --since <commit>` checks the translation units that changed since the commit, or since the one its branch shares with `HEAD`: committed, not committed and unknown to git, and the units that include a file that did. It says first how many of how many it checks and why, then reports and fails as the whole lint does, and passes where there is nothing to check.

- **What a unit includes** stands in the dependency file (`.d`) the build wrote as it compiled the unit, which the build tool's compile database names. Run `unreal:build` first: where the file is missing, or older than a file it names, what the unit includes now cannot be told, so the unit is checked and counted as such, and where nothing is built every unit is.
- **Every unit** is checked where `.clang-tidy`, a `*.Build.cs`, a `*.Target.cs`, the `.uproject` or a `.uplugin` changed, since it decides how each is analysed.
- **What it does not see** is a change outside the stage's folder, such as another version of the engine or of clang-tidy: the whole lint does.

Two more flags are for a lint that runs unasked and has little time, as at the end of an agent's turn (`-- --since <commit> --if-built --at-most <units>`). Neither goes with `--fix`:

- **`--if-built`** passes with one line where the checkout holds no built stage, as in the cloud, in CI and in a fresh worktree, without looking for the engine, Xcode or LLVM. A stage counts as built once a build has compiled one source: `Intermediate/Build` then holds the source's dependency file, which no lint writes.
- **`--at-most <units>`** checks nothing where there are more translation units to check than that, and fails, saying how many of how many there are and why, with the command that checks them all. The build tool has written its compile database by then, without which the units cannot be counted.

### The engine line

An engine run (`unreal:global-shaders`, `unreal:generate`, `unreal:test`, `unreal:capture`, `unreal:bench`, `unreal:game`, `unreal:editor`) takes many gigabytes, and the host has no memory to spare for a second one, so each takes its turn on the host's engine line, one run at a time across every checkout of the host, in the order they asked:

- **Waiting.** A run that has to wait says so on standard error, naming the runs ahead of it and their checkouts, and how long it waited once its turn comes; it waits three hours at most, then fails with `EngineLineBusy`, naming them again.
- **The line.** The line is the folder `~/Library/Caches/Perihelion/EngineLine-3`, whose number is the version of its protocol, with a ticket per run that waits or runs and a permit beside the ticket of the one that runs; a run that was killed leaves its files there, and the next run passes them over and removes them, also where the system has given the killed process's id to another, so nothing needs clearing by hand. A folder of an earlier version (`EngineLine`) holds nothing any more once no checkout uses it, and may be deleted. A line that cannot be read or written fails with `EngineLineUnusable`, naming the folder.
- **A program that outlives its command.** Stopping a command (Ctrl-C, or the end of its terminal) stops its engine program with it: a command that waits ends at once, one that runs gives its program five seconds to end before it kills it, and then asks the process list whether it is gone.
  - A command killed with `SIGKILL` cannot stop its program, and one whose program's end the system does not tell cannot know: either keeps its place on the line while the program runs, and the next run says so (`its command line has ended, but its program still runs`).
  - The next run asks an unattended program to end, kills it after five seconds, and waits for an editor or a game, which a person may be at, until that person closes it.
  - Where the process list (`ps`) does not answer, a run counts as running, and the runs behind it say why (`could not be looked for: …`).
- **A run that hangs.** An unattended run that hangs is stopped after 65 minutes (`EngineRunTimedOut`).
- **What it does not cover.** `unreal:mcp` takes no turn, since it talks to the editor that holds one. The build (`unreal:build`, `npm ci`), a workspace's tests and an engine program started by hand take none either: run them with no engine run beside them. A run the system ended for want of memory fails with `EngineRunSignalled`, naming `SIGKILL` and that cause; run it again alone.

### Taking a capture

`unreal:capture` takes the frame as its flags say, and judges the run as `unreal:generate` does:

- **Where from and when.** `--view crane --time 16.25` holds that View and moment (`--playing` plays on), `--screen-percentage 50` renders at half resolution, and `--camera=-7.6,2.1,2.8 --target=-1,1.5,0.25` takes the frame through a camera standing at the first point of the stage plan, in metres (across, up, toward the audience), looking at the second, with a `--focal-length` of 4 to 1000 mm (50 by default); a point that starts with a minus is joined to its flag with `=`.
  - The capture's record (`<name>.json`) says where and when under `taken`, each value as its flag takes it: `{"playing": false, "seconds": 16.25, "view": "crane"}`, or `camera`, `target` and `focal_length` in place of `view` where the camera was placed by hand.
  - `seconds` is the moment asked, or where none is, the one the stage opens at (2.8, a sequence with `--playing` included; `--time 0` is the start of the Score). Where `playing` is true the Show runs on from it until the engine freezes the world, so the frame shows a later moment, which the record does not give.
  - `--opening 20.5` takes the place of `--time` and holds the Opening so many seconds after its start, 0 to 26.25, with `--artist "Nova Kestrel"` on the LED wall or the stage's own name; the record then has `opening`, and `artist` where one was given, in place of `seconds`. A film of the whole is `--opening 0 --playing` with a `--sequence`.
- **Which settings.** `--set r.Lumen.Reflections.Allow=0` sets a console variable for this run alone, as a line of the engine's `[ConsoleVariables]` settings (`-ini:Engine:[ConsoleVariables]:<name>=<value>`), and `--set` repeats for more; the capture's record (`<name>.json`) lists every variable the run set under `set_cvars`, `--screen-percentage` as `r.ScreenPercentage` among them.
  - Use it to compare two values of one variable in captures taken one after the other in one sitting (alternated, since GPU times drift between runs minutes apart), where a direct engine command would lose the checks below.
  - Only a variable of the renderer (`r.`), the scalability groups (`sg.`), the effects (`fx.`), the frame's timing (`t.`) or the stage (`Perihelion.`) set to a number is taken, so no setting can move a listener off the loopback address (ADR 0037), and one variable set twice fails with `CaptureSettingRepeated`.
  - The engine passes over a name it does not know (it keeps the value for a variable a module may register later, `CVar [[<name>:<value>]] deferred - dummy variable created`) and does not set one marked as a cheat (`ConfigUtilities.cpp`), so read the run's own log for `LogConfig: Set CVar [[<name>:<value>]]`, which it writes where the value changed.
- **For whose eyes.** `--soft-flashes` softens the flashes, as for a viewer sensitive to them, and `--warning start` or `--warning choice` shows the flash warning over the stage, opened on its button or on its switch. A capture without them shows the flashes and no warning, whatever the last viewer chose.
- **At which size.** The record's `internal_resolution` is the size the view rendered at before the upscaler brought it to `back_buffer`, read from the renderer by the stage, which logs `The view renders at <w>x<h> and is upscaled to <w>x<h>.` once per size: `[1400, 788]` for 1920 × 1080 at the engine's own scale (`r.ScreenPercentage` 0), `[960, 540]` at `--screen-percentage 50`.
- **How long it settles.** `--frames <n>` lets the image settle for that many frames before it is written (`-AgentCaptureFrames=`, 30 by default): at 30 two captures of one held moment differ by about 0.1/255 from the temporal history, at 240 by 0.006 to 0.05, so raise it where a comparison needs differences finer than that.
- **Frames in a row.** `--sequence 60` also writes 60 consecutive frames, once the image settled, as `MovieFrame00000.png` and on into `Saved/Agent/<name>.frames/`, whose change from frame to frame `npm run compare:sequence -- Saved/Agent/<name>.frames` measures.
  - Held, as a capture is unless told otherwise, the world stands still from the first frame to the last, so what changes is the renderer's noise alone; with `--playing` the show runs, its first frame at `--time`.
  - Every frame is one step of `--frame-rate` (30 a second by default), however long it takes to render and write, so a sequence reads the same on a busy Mac; its frame times mean nothing, and `--perf` beside it fails with `CaptureSequenceRefused`, as a `--warning` does, which the engine leaves out of a sequence's frames, and a `--frame-rate` without a sequence.
  - A frame of 1080p takes 2 to 3 MB; the next capture of the name removes the folder.
- **A film of them.** `npm run film -- Saved/Agent/<name>.frames` writes the frames, in the order of their names, into `<name>.mp4` beside the folder (`--output` names another file), each shown for one frame of `--frame-rate` (30 by default; give the rate the sequence was captured at). It needs no engine and no turn on the engine line, and writes about as fast as the film plays.
  - The film is H.264 in an MPEG-4 file, which QuickTime Player, every browser and GitHub play, in the captures' own sRGB. `tooling/film/WriteFilm.swift` writes it with the encoder of macOS (AVFoundation), run by the Swift of the Xcode the build needs already, so nothing is installed for it: `ffmpeg` would be one more tool to install, and `avconvert`, the only film tool macOS brings, reads films and no pictures.
  - `--megabits` sets how many million bits a second of it takes on average, 12 by default: ten seconds then take about 15 MB. GitHub takes a film of up to 10 MB in a comment, 100 MB on a paid plan, so give a longer one fewer, or fewer frames.
  - It fails with `SequenceTooShort` where the folder holds fewer than two frames, and with `FilmUnwritten`, naming the reason and leaving an earlier film as it was, where a frame is no image or of another size.

### The beams' shafts

`compare:shafts` holds what no Automation test can, since those render nothing: that a gobo, a prism or a split colour wheel leaves a head's shaft in the haze, from the lens on (#2464, #2530). It takes two captures from one place, of the apron's middle head alone, its beam rising through the middle of the picture from just above the lens, once with its gate open and once through a gobo and a prism, and compares them in nine places from the top of the picture to its foot. Both are taken in air eight times as thick as the show's, where the shaft outshines the balconies' strips and the lasers behind it:

```sh
npm run unreal:capture -- --camera=-4,3.5,5 --target=0,3.5,5 --focal-length 24 --time 40 --set Perihelion.Air.Haze=8 --set Perihelion.RigLights.Optics=15 --name shafts_open
npm run unreal:capture -- --camera=-4,3.5,5 --target=0,3.5,5 --focal-length 24 --time 40 --set Perihelion.Air.Haze=8 --set Perihelion.RigLights.Optics=16 --name shafts_images
npm run compare:shafts -- Saved/Agent/shafts_open.png Saved/Agent/shafts_images.png
```

It takes any captures of one place, the open one first, then as many through other images as there are, and measures the shaft in the middle ninth of the picture's width, less the hall behind it (the median of the other eight, the mean of the two in their middle). An image takes the same share of its beam's light at every distance, so that share stays even along the shaft. The JSON holds the verdict on each shaft, and the command fails:

- with `ShaftsDark`, naming the picture, its darkest place and what should show there, where a shaft's share falls under 63 % of its own upper quartile, where every image measured keeps at least 79 %, or under 8 % of the open shaft, where the darkest gobo of the heads' wheels leaves 10 % (a closed iris leaves 2 %, so the check does not take one);
- with `OpenShaftDark` where the open shaft shows less than 5/255 at a place, and with `OpenShaftOffCentre` where something beside it is more than half as bright: either way the picture shows no shaft to measure against;
- with `ShaftBrighterThanOpen` where a shaft is more than a twentieth brighter than the open one, as two pictures given the wrong way round show it;
- with `ImagesUnlike` where the pictures are not of one size, with `ShaftPictureTooSmall` where they have fewer than nine pixels a side, and with `ImageUnreadable` where a file is no image.

### The crowd's portrait

What the crowd's people look like is judged in a portrait: `Perihelion.Crowd.Lineup` stands twelve of them up in two rows far behind the hall, where no light of the show reaches, under one light (1 white, 2 blue, 3 red, 4 amber, 5 magenta), and `Perihelion.Crowd.LineupTurn` turns them, 0 to the camera, 90 to their left side and 180 to their backs. `Perihelion.Crowd.LineupMotion` lays the arms of a motion over them, by its number in `EPerihelionCrowdMotion` (3 is both hands up), which shows what a sleeve and a shoulder do on a raised arm. All are read as the game starts. The camera stands 6 m before them, so a change to a head is set beside the head before it at one distance and in one light:

```sh
npm run unreal:capture -- --camera=0,1.86,206.2 --target=0,1.86,199.7 --focal-length 58 --time 42 --frames 240 --set Perihelion.Crowd.Lineup=1 --set Perihelion.Crowd.LineupTurn=45 --name crowd_portrait
```

### The lights' ends

`compare:reaches` holds the other thing no Automation test can: that light ends at the first solid thing in its way, and passes where there is a gap. A pass on the graphics card traces every light's rays through the renderer's ray-traced scene in each frame (`UPerihelionLightReach`), and the command asks the same rays of the triangles of the stage's collision (`FLightStops`) as the stage stands in that very frame. It holds the show at 30 moments, 1.5 s apart from its 4th to its 48th second, from the Floor, the Crane and the Hall in turn, frozen as a capture freezes it and without the confetti, which no ray meets and which has hung the graphics card in runs held after its shot (#2831), and goes on to the next once the last is compared, by the frames it draws and not by the clock: every run compares the same rays, and nothing moves between the two looks at them.

- **The same:** the two ends lie within 10 cm of each other. The collision and the ray-traced copy are both the engine's simplified copies of a mesh, each within 3 mm of it (`FMeshAssetSettings::RayTracingError`), which a ray that meets a face at a slant sees as centimetres. The performer has no collision: their skin is worked out from their bones.
- **Grazing:** they lie apart at an edge the ray passes on one side in the one and on the other in the other. Each surface the graphics card's ray runs on past is passed by a ray within 2 cm beside it, and it ends on the next surface the triangles have on the same ray, or where a ray within 2 cm beside it ends.
- **Apart:** nothing explains it. The stage logs an error with the ray, both ends and the piece, and the command fails with `EngineRunUnclean`: a piece is missing from the ray-traced scene (`bVisibleInRayTracing`, `r.RayTracing.Culling`), or the rays start or stand elsewhere than the stage does.

It fails with `ReachesIncomplete` where the run's log does not hold one line for each of those moments, and with `ReachesUncompared` where no ray was compared. Where the renderer builds no ray-traced scene, every light runs to the hall's own surfaces, and the stage says so in one error, on which a capture fails.

### Light, air and exposure

A head's image is drawn into the rig's atlas only when it changes, so on a held moment once, and the engine draws a texture that is still compiling as black. The rig therefore waits for the images' material and the textures it reads before its first draw (`CanvasMips::MakeReady`), and logs an error naming a texture that still compiles after the wait, on which a capture fails. It waits once per run: the game starts to compile the textures as it loads them, they never stream, and nothing changes an asset while the game runs. A texture changed by hand in the editor while the stage plays there is not covered.

The haze is one air for the whole hall (`Shaders/StageHaze.ush`): the heads' shafts, the lasers, the fog the effects light and the dust near the camera all read it, so a wisp that leaves one beam goes on in the next. Its figures are in [`Shaders/StageAirLayout.ush`](Shaders/StageAirLayout.ush) and `StageHaze.h`, and where they come from in [`research/hall-air.md`](../../docs/research/hall-air.md):

- **How dense it is.** A thin fill that thickens under the roof, and the fresh haze of four hazers that drifts from the stage, together what the hazers of such a hall keep up.
- **Its folds.** One block of folded fog (`AirVolume`, 128 voxels a side, which the Generator writes as `T_StageAir`), laid through the hall in three sizes, 17, 2.7 and 0.5 m, each turned another way. Each size drifts off the stage at a speed of its own and pushes the next one's fog about as it turns.
- **The show's time alone moves it**, a whole number of its own blocks in the show's 90 s, so a held moment repeats and no wisp jumps where the show starts over.
- **How it throws light.** As droplets of oil or glycol do: mostly forward, little to the side.
- **The dust.** Up to 79,000 motes in the few metres before the camera (`Shaders/StageMotes.ush`, `Motes.h`), as many in a cubic metre as the haze is dense there, each lit by the very beams that cross it and dark outside them. The mesh is drawn only while a beam crosses those metres.

`--set Perihelion.Air.Mist=0` leaves an even haze, `--set Perihelion.Air.Motes=0` leaves out the dust, and `--set Perihelion.Air.Haze=<share>` thins or thickens the whole air. `--set Perihelion.RigLights.Groups=<sum>` lets only some rows of heads shine, to see which of them lights what (the sum of 1 for the apron, 2 the rear truss, 4 the rails, 8 the ladders, 16 the back row, 32, 64, 128 and 256 the flown banks from the front and 512 the gap columns). With every head lit from the Floor at 2560x1440 the shafts cost 48 ms, 21 ms of it their folds, and the dust 1.6 ms; at 47.5 s of the show at 1920x1080 the shafts and the lasers cost 21 ms, 10 ms of it their folds, and the dust 2.7 ms, of the frame's 68 ms. Reading its finest voxels in beams far off as well cost 100 ms, so from 5 m from the camera on a read takes in more of the air (`StageBeamInScattering`).

What a lit head's front lens looks like from outside its beam rests on two estimates, since no maker publishes either: the share of the beam its optics scatter (`RigLights::LensScatter`, 0.9 %, which makes the lit face about six times as bright as the shaft beside it, as a close photograph of a lit head shows it) and how bright, how large and how deep each part behind the glass is (`Shaders/StageLens.ush`). A photograph of the unit's lit face from the side at a known exposure, with its dimmer and its zoom noted, would replace both. By calculation, for open white at full, at 8° and seen 35° off the beam, at the Floor View's exposure, where 60 nits are a bright white (215 of 255) and 500 clip, they give:

| Part                                                         | Nits           |
| ------------------------------------------------------------ | -------------- |
| Rim of the glass                                             | 870            |
| Middle of the glass                                          | 2,000          |
| The tube's inner wall                                        | 2,500          |
| The group behind the glass                                   | 3,900 to 4,500 |
| The bright edge of that group                                | 9,300          |
| The source's image, where it is seen                         | 14,000         |
| The shaft before all of them (no estimate of the lens in it) | 700            |

The glass shows through the shaft from there: 21,900 lm at 8° through an 18 cm lens are 859,000 lx, of which the haze over the stage's lip (0.016 a metre) throws 0.165 a steradian toward that viewer over the 0.31 m he looks through the beam, about 700 nits, clipped white. The beam starts as a column of the lens's width, its cone's apex behind the glass, so nothing near the lens is brighter than that.

Each View's camera is exposed for what it frames, and ridden with the show, as the [design sheet](../../docs/design-sheet.md#4-decisions) has it (decision 18). What its picture and the performer in it look like follows from that:

- **Where the numbers are.** The sensitivity and aperture a View is lined up at are in `ViewExposure`, how it opens and closes with the acts and the show's light in `FExposureRides`. The engine's physical camera takes the picture's brightness and its depth of field from them.
- **What a capture shows.** A held moment is exposed as playing up to it would leave it, so two captures of one moment are alike; `--view` chooses the exposure of a close-up placed with `--camera` too, the Floor's where it names none.
- **How noisy it is.** By the gain in use, as a broadcast camera's picture is (`SensorNoise`, decision 21): more at the Hall's ISO 8,000 than at the Floor's 3,200, and more in the shadows than in white. A ride that opens the iris adds none, the working light's, which takes gain, does, and a close-up placed with `--camera` is as noisy as the View it is exposed for. The In crowd and Front row Views stand for a person and keep one faint grain. Judge it at 100 %: a smaller picture averages it away.
- **Where the performer's light comes from.** Two heads of the front flown bank key him through acts 0 to 3, by the lux on his face (`Score/KeyLight.cpp`, decision 20); `--set Perihelion.RigLights.Groups=32` shows that bank alone.
- **Where the Crane stands.** An operator flies it from mark to mark over the show and holds it on each (`Stage/CraneMoves.cpp`), a function of the show's moment, so a held moment repeats. From 12.4 to 15.2, 28.6 to 31.2, 43.6 to 46.4, 54.6 to 57.4, 68.4 to 71.6 and 80.2 to 83 s it holds.
- **How bright a surface shows.** By a grey card captured in the stage: 2^EV100 nits, 60 from the Floor in a full look, shows at 215 of 255, a quarter of it at 142, an eighth at 90, and eight times it is all but white. Judge how dark a thing is by the light on it, not by one View's picture.

`--set Perihelion.WorkingLight=1` turns on the hall's working light, a third of the house lights on the roof's catwalks and the battens under the balconies, which a show leaves dark (0 to 1 is a share of their full light, and the Views open for it as a camera would, by one or two stops). The hall is judged in it with the haze out of the way (`--set Perihelion.Air.Haze=0`). Without it those lights are not in the scene and cost nothing.

The hall's 42 exit signs are lit whatever the show does, as a real hall's are, and so are the step lights in the stands' aisles, the light in the upper tier's six vomitories and the corridor behind the balconies' doors, which shows through the seven that stand open and the panes of the others.

A sign shows the escape sign E002 of ISO 7010 with the arrow for the movement of people of ISO 3864-3 (its type D) pointing down, drawn in `ExitSign.cpp` and baked as `T_ExitSign`, 60 by 30 cm, white at 550 nits on green at 55 (`ScreenLuminance::ExitSignWhite`). The outlines follow Wikimedia Commons' drawings of both ([the arrow](https://commons.wikimedia.org/wiki/File:ISO_3864_-_Arrow_D_-_Movement_of_Persons_-_90_Degree.svg), [the sign](https://commons.wikimedia.org/wiki/File:ISO_7010_E002_%2B_arrow_2.svg)). DIN 4844-1 asks for 500 nits of the white, 200 of the whole sign and a white 5 to 15 times its green, by licht.de's slides on lighting for safety signs; the standard itself is sold and not read. They are emissive only: no light of the rig's kind stands for them.

A head's housing is lit by the hall and the other heads only: its own shaft is drawn, not a light, so it lights nothing beside it. A real head at full gets a little from its shaft, about 6 of 255 on the arm of its yoke in a capture from 2 m, and at a tenth nothing a viewer could see.

### Comparing settings' costs

`unreal:bench` places the stage by the same flags and judges the run the same way, but writes no picture. The GPU's times drift by up to two times between runs minutes apart, so it compares within one run:

- **Variants.** `--variant`, two or more: `base` for the stage as the run began, or console variables set to numbers, joined by commas (`r.MegaLights.Allowed=0,Perihelion.Air.Haze=0`), each of a name `--set` takes. Every variant starts from the values the run began with, so none carries into the next. A variable the engine did not set, as it knows none of the name, fails with `BenchSettingUnset`, since the times would compare the stage with itself.
- **Rounds.** Each variant runs for `--seconds` (2.5 by default) in each of `--rounds` rounds (8 by default), after one round more in which the game starts and which counts for nothing. `rounds` in the output holds the lowest and the highest median of a variant's rounds: a difference between two variants counts where it is larger than that. A profile without every round fails with `BenchIncomplete`.
- **The profile.** The run's CSV profile stays in `Saved/Profiling/CSV/<name>.csv` (`--name`, `bench` by default) until the next bench of the name; `profile:gpu` reads it, or one of a run of your own, the first round included.
- **When either fails.** A capture and a bench fail with `EngineRunUnclean` where the result file it gave its run reports a reason other than ok or a logged error (the stage logs one for a material that did not compile) or records a fallback to the engine's grey default material, and where the log it gave its run warns of one, in place of a material that did not compile or that misses a usage flag, naming each one (with its usages); with `RunFilesUnwritable` where the folder for those files, `Saved/Logs/Runs/`, cannot be made; with `EngineResultUnreadable` where the run left either file unreadable or not at all.
  - A bench also fails with `BenchSettingUnset` and `BenchIncomplete` (above), and with `ProfileUnreadable` where the run left no profile, one the engine did not close, or one with a time that is no number (`nan`), as `profile:gpu` does.
  - A capture also fails with `CaptureIncomplete`, naming each file the engine did not write, or `CaptureRecordUnreadable` where the record it wrote is no JSON object or the run's log names no size the view rendered at.

### Driving the stage

`unreal:remote` drives the stage as a lighting desk does: playback plays the built-in Score, and what the programmer sets holds on its channel (show, fixtures, trusses, lasers, strobes, pixel lines, screens) until it is released. Each subcommand takes `--websocket` to go over port 30020 instead of 30010, and `-- <subcommand> --help` lists its flags with their units and ranges:

| Subcommand               | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get-api`                | Prints the stage's API as JSON, whatever its version: the version, and the stage's own WebSocket messages. Every other subcommand but `info` refuses a stage of another version than the client's (`STAGE_API_VERSION`), naming both.                                                                                                                                                                                                                                                 |
| `get-state`              | Prints the stage's state as JSON: whether the Opening plays and how long it still does, the transport, the tempo, beat and Act, the View, whether each channel plays back or holds the programmer's, the colour and screen presets, the drawings, what the LED panels are programmed to show, and how it has the flashes.                                                                                                                                                             |
| `watch`                  | Prints the state as JSON each time it changes, at most ten lines a second, until Ctrl-C; always over WebSocket.                                                                                                                                                                                                                                                                                                                                                                       |
| `set-view`               | Shows the stage from a View (`--view crane`), turned (`--yaw`) and tilted (`--pitch`) in degrees, and zoomed (`--zoom`, 1 to 7).                                                                                                                                                                                                                                                                                                                                                      |
| `start-show`             | Starts the Show from its beginning, the Opening before it with an artist's name on the LED wall (`--artist "Nova Kestrel"`) or the stage's own and the Launcher's announcement by its ID (`--announcement`), or on its first beat (`--no-opening`).                                                                                                                                                                                                                                   |
| `skip-opening`           | Ends the Opening that plays: the Show's first beat comes within a second.                                                                                                                                                                                                                                                                                                                                                                                                             |
| `set-transport`          | Holds the transport where it stands, or plays it on with `--playing`; `--time 16.25` (0 to 90 seconds) jumps to a moment first and ends the Opening, and `--rate` sets how fast the Show plays, 0 to 8.                                                                                                                                                                                                                                                                               |
| `next-act`               | Jumps the transport to the start of the next Act.                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `set-show`               | Programs the show's state: `--act`, `--tempo`, `--beat`, `--primary 1,0.1,0.05` or a colour preset's name, the screens (`--screen-primary`, `--wall-level`), the effects (`--flames-at 61`) and `--baffles`.                                                                                                                                                                                                                                                                          |
| `set-fixtures`           | Programs moving heads by `--id` (0 to 497), or by `--group` with or without `--index`, with a flag for each of a head's channels: `--pan`, `--dimmer`, `--color`, `--rotating-gobo 2`, `--prism`, `--blade-top 0.4 --blade-top-angle=-10` …                                                                                                                                                                                                                                           |
| `set-trusses`            | Programs where a `--rail` or `--flown` batten hangs: `--height` in metres, `--tilt` in degrees, and a Flown batten's `--travel` from 0 to 1 (a Rail takes none).                                                                                                                                                                                                                                                                                                                      |
| `set-lasers`             | Programs projectors by `--index` (0 to 25), `--bank` or gap column (`--gap`, 0 to 9): a figure (`--pattern line`) as `--beams` or scanned whole, placed (`--pan`, `--tilt`), sized and moved (`--phase`), its `--color` and `--level`.                                                                                                                                                                                                                                                |
| `set-strobes`            | Programs the strobes under the roof, all of them or by `--row` (0 to 7), `--column` (0 to 6) or `--index`: what they do (`--mode flash --rate 0`), how bright (`--intensity`, `--plates`, `--color`) and how they chase. Says where the limit on flicker leaves out a flash of the room, as `set-show` and `set-fixtures` do.                                                                                                                                                         |
| `set-pixel-lines`        | Programs the pixel lines under the roof, all of them or one (`--line`, 0 to 6), whole or a stretch (`--from 20 --to 40`, metres from the stage): what they draw (`--source runner --speed -50`), in what colours and how bright. Says what `set-strobes` says of the limit on flicker.                                                                                                                                                                                                |
| `set-screens`            | Shows a picture on the LED panels, all of them or a group (`--surfaces wall`): a stored one (`--preset House`) or one to four layers of its own (`--layer '{"name": "Rings", "generator": "rings"}'`, repeatable, the lowest first), laid out (`--frame`, `--fit`, `--phase-across 360`) and brought in (`--crossing cross --crossing-beats 8`). Says what `set-strobes` says of the limit on flicker, and where to read it while the stage is still looking at a picture that moves. |
| `set-screen-presets`     | Stores a picture (`--layer`, repeatable) under a `--name`, which `set-screens --preset` shows, and which every panel that shows it changes with.                                                                                                                                                                                                                                                                                                                                      |
| `remove-screen-presets`  | Removes the screen presets of each `--name` (repeatable); what showed one keeps the layers it had last.                                                                                                                                                                                                                                                                                                                                                                               |
| `set-screen-drawings`    | Stores the SVG of a file (`--svg`) under a `--name`, which a layer of the generator `drawing` shows (`--layer '{"name": "Mark", "generator": "drawing", "drawing": "Logo"}'`) or has as its mask (`"mask": {"drawing": "Logo"}`). It can take about a second; a file the stage cannot draw is refused with its line and element.                                                                                                                                                      |
| `remove-screen-drawings` | Removes the drawings of each `--name` (repeatable); what shows one goes on showing it.                                                                                                                                                                                                                                                                                                                                                                                                |
| `set-color-presets`      | Stores a `--color` under a `--name`, which every colour flag takes in place of its channels, and which everything that follows it changes with.                                                                                                                                                                                                                                                                                                                                       |
| `remove-color-presets`   | Removes the presets of each `--name` (repeatable); what followed one keeps its last colour.                                                                                                                                                                                                                                                                                                                                                                                           |
| `set-flashes`            | Softens the flashes for a viewer sensitive to them (`--soften`, `--no-soften`), which the stage keeps for its next session, and answers the flash warning in the viewer's place (`--warned`, or `--no-warned` to warn the next one); prints how the stage has both.                                                                                                                                                                                                                   |
| `release`                | Releases the programmer's values on the `--channel` named (repeatable), or on every channel.                                                                                                                                                                                                                                                                                                                                                                                          |
| `get-property`           | Prints the stage actor's `--property` (`Seconds`, `View` or `ControlSource`) as JSON, in the words `get-state` prints it in (`"floor"`), the three the stage's guard lets a client read.                                                                                                                                                                                                                                                                                              |
| `info`                   | Lists the routes Remote Control serves.                                                                                                                                                                                                                                                                                                                                                                                                                                               |

A laser shows what a real projector would, whatever `set-lasers` asks for: light that would cross the audience under 3 m is blanked, and so is light into the camera of any View. A camera's zone is counted in cells of the projector's attenuation map, 64 by 64 over its scan field, the grain a real one has. That half a cell each way and 10 cm round the lens lie dark is this stage's own choice (decision 14 of the [design sheet](../../docs/design-sheet.md)), and takes 0.46 % of the show's laser light. So a sheet that sweeps across a View's lens dims over its last metre there, where the light of an unguarded one would flood the picture and be gone: it shows a projector that keeps out of the camera, not what a camera would record of one that does not.

### Ports

What the stage serves, on this machine only:

| Port  | Server                                                                                                                                                                          |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 30010 | Remote Control over HTTP: reads of the stage actor's state and calls of its functions only ([how to use them](../docs/README.md), [what passes](../../docs/remote-control.md)). |
| 30020 | Remote Control over WebSocket, as above, and the stage's state push.                                                                                                            |
| 8111  | The editor's MCP server at `/mcp`, while `unreal:editor` runs.                                                                                                                  |

### Reports

The game can report what goes wrong to Sentry, where whoever starts it asks for that in its environment. The Launcher does so once the person has agreed ([ADR 0044](../../docs/adr/0044-faults-are-reported-to-sentry-once-a-person-agrees.md)). It takes a build with Sentry's plugin, which `npm run unreal:sentry` puts into `Plugins/Sentry` before `unreal:build`; a build without it reports nothing. The editor, a test, a capture and every other unattended run report nothing either.

| Variable                         | What it says                                                                                                                                 |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `SENTRY_DSN`                     | The address reports go to. Without it nothing of Sentry's starts, and what an earlier run left to send is deleted.                           |
| `SENTRY_CONSENT`                 | The id of the person's yes, a UUID. What was left to send under another is deleted. Runs without a well-formed one share a yes of their own. |
| `SENTRY_ENVIRONMENT`             | The environment they are filed under, `development` where it is not set.                                                                     |
| `SENTRY_RELEASE`                 | The version they are filed under, `perihelion-stage@development` where it is not set.                                                        |
| `SENTRY_TRACES_SAMPLE_RATE`      | The share of starts that send a trace, from 0 to 1; none where it is not set or no such number.                                              |
| `SENTRY_TRACE`, `SENTRY_BAGGAGE` | The trace the start goes on with, as Sentry's headers of the same names write it. Without a well-formed one the start has its own trace.     |

- **What is sent**: crashes, failed checks and ensures, and hangs of more than 5 seconds after the first frame, with their stacks; the warnings and errors of the log, as lines of their own and beside each fault; and one trace of the start, with a part for each step of it. Each says the version of the API, the **Act**, the **View** and the second of the **Show** it happened in, and, with the tag `app`, that it comes from the `stage`: the Launcher reports to the same project.
- **What a report says of the Mac**: each fault and each start names the chip and its number of cores, the memory, the graphics processor and its maker, the version and the build of macOS and its kernel's version, and beside them the versions of the engine and of Sentry's plugin and the kind of build. A line of the log names macOS and its version alone.
- **What is never sent**: screenshots, what is in the person's files, the log's file, dumps of memory, the command line and the state of the game.
- **What is taken out**: every text is cleaned before it leaves of the names of the person and the machine, home folders, the names of disks, the temporary folder, IP addresses, the id of the yes and, in the address of a page, what follows its `?` or `#` and a name and password. The version and the environment a report is filed under stay as they were given. A name in a form the Mac does not know may stay, such as a nickname, a single initial or a name grown together with other words ([ADR 0044](../../docs/adr/0044-faults-are-reported-to-sentry-once-a-person-agrees.md) lists them).
- **A crash is sent by the next start**, which cleans it first, if that start has the same `SENTRY_CONSENT`. Until then it lies in `Saved/Sentry/<id>`, or in `Saved/Sentry/by-hand` where the run was given no id. A start deletes everything in `Saved/Sentry` that lies outside its own folder. So a crash from before a no is never sent after a later yes, whenever its report was written.
- **A Stage that hangs before its first frame** reports nothing itself. The Launcher ends it after three minutes and reports as an error of its own that it never answered.
- **The log is bounded**: ten lines of a category at once and then one a minute, and none of the categories the engine fills on every start (`LogSieve.cpp` names each with its reason).

## Limits

- The project does not build in CI: no runner has the engine. CI runs the workspace's gates; the C++ is built, tested and linted on the Mac.
- Mac only: the project targets Metal SM6, and no other platform.
- Nothing under `Content/` is committed: a fresh checkout has an empty stage until `unreal:generate` has run.
- One port is open beyond this machine while the engine runs: the launcher build binds its trace control port, 1985, on every interface, and no setting closes it.

## Development

The gates need no engine: `npm run fmt:check` also checks the layout of the shaders and of the C++ and C# below `Source/` with clang-format, which `npm run fmt` applies, holds the shaders to their style, and counts what is wrong with the comments of the source; `npm run test:models` checks the model of the engine line, which `npm run test` leaves out. [`AGENTS.md`](../../AGENTS.md) of the project says how to work on the project, and its [`CONVENTIONS.md`](../../CONVENTIONS.md) how its Unreal code is written.
