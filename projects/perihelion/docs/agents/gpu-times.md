# GPU times

`<Engine>` and `<Stage>` are the folders [`AGENTS.md`](../../AGENTS.md) names.

The Mac runs macOS 27, and what was read there stands in [the research note](../research/unreal-5.9-on-apple-silicon.md#on-macos-27) (#3448): the whole frame from the Floor and from the Crane, which takes what it took on macOS 15, and the Crane's without MegaLights. Every other GPU time in Perihelion's pages, ADRs and comments, each cost of a setting or a part among them, is from macOS 15: compare a new time with a new one, never with one of those.

- **Compare within one run.** GPU times on the M2 Max vary by up to two times between runs minutes apart, all passes alike, so times of two runs do not compare: `npm run unreal:bench -- --time 40 --variant base --variant Perihelion.Crowd.Show=0` alternates variants of the settings in one run, and is the way to say what a setting costs.
  - **When a difference counts.** Where it is larger than what the `rounds` of each variant lie between. Name `base` twice to see how large a difference nothing makes.
  - **On a held moment.** With `--playing` each variant plays other seconds of the show, so a difference can be the show's and not the setting's; the bench does not say so.
- **Read a profile with `npm run profile:gpu`**, never with a script of your own: a column is added to a CSV profile as its pass first runs, so only the header the engine writes at the end, as it closes the profile, names every one. A run that quits or crashes before leaves no such header.
  - **The total** is the profile's `GPUTime` column, which a capture's `.perf.json` holds as `gpu_ms`; there is no `GPU/Total`. The `GPU/<pass>` columns, `GPU/Unaccounted` among them, sum to the `GPUTime` of the row after (written a frame later) within about 1 ms, and the last two or three rows hold no pass.
  - **A pass inside a pass.** A `GPU/<name>` column leaves out a scope inside it that has a GPU stat of its own. A pass that carries only an event name has no column, and its time counts to the nearest scope around it that has one: the confetti's passes all count to `GPU/PerihelionConfetti`. To cost such a pass, switch it off in a bench.
- **Look for a single long frame** with `npm run unreal:capture -- --playing --time 40 --perf 20`: it prints the five longest frames, each with its moment in the measurement, and keeps them in the `longest_frames` of the capture's `.perf.json`. The medians and percentiles beside them hardly move for one frozen frame.
- **Alternate other commands.** Where a variant is more than console variables set to numbers, `-csvGpuStats -ExecCmds="csvprofile start, Perihelion.Alternate <seconds> <rounds> <variant> | <variant> | …"` on a direct `-game` command runs each variant's console commands (several joined by `&`), marks each in the CSV profile (`Variant <n>`) and quits.
  - It hands its commands to the engine, not to the game's window, so a command only the window knows (`HighResShot`, `Shot`) does nothing in a variant, without a word.
  - It ends by the clock, while `-AgentCaptureFrames=<n>` counts frames, so a run that alternates and captures may quit before the frame is written: take the capture in a run of its own.
