# The stage beside the three.js original

How the Unreal stage compares with the original, the three.js study it is designed from (`apps/stage/reference/Perihelion.html`, its design reference, ADR 0038): the same shots side by side, and the frame times of both on the same Mac. The stage is rebuilt with the engine's own systems, so the frames are compared by eye, View by View, for the design (what stands where, its colour, light and motion), never pixel for pixel. Every number here comes from a run of the commands below; a section without one says when it is filled.

## Method

- **Machine.** One Apple M2 Max, on power, with nothing else drawing. Both engines render on its GPU: the original in Google Chrome (ANGLE on Metal), the stage in Unreal Engine 5.9 on Metal SM6.
- **Shots.** Each of the eight Views (floor, in-crowd, crane, booth, solo, stage, hall, front-row) at the main look of each of the six Acts: beat `32·act + 4.5` at 128 beats a minute, so 2.109375 s, 17.109375 s, 32.109375 s, 47.109375 s, 62.109375 s and 77.109375 s. A shot is named `<view>_<seconds>s`, the same name on both sides.
- **Frames.** Both sides hold the Score at the shot's moment and render at 1920×1080.
- **Frame times.** Each side runs uncapped for 20 s per View, after 2 s of warm-up and once the GPU is idle, and the two engines alternate within one sitting, since GPU times on this Mac drift by up to two times between runs minutes apart. The tables give the median (p50; the mean of the two in the middle where their number is even) and the 95th percentile (p95) of the frame intervals, in milliseconds.

## Reproduce

From `apps/stage`, with the stage built and generated (`npm run unreal:build`, `npm run unreal:generate`):

```sh
npm run reference:capture                                    # the original's 48 shots
npm run unreal:capture -- --view crane --time 17.109375 --name crane_17.109375s
npm run compare:frames                                       # each pair side by side
npm run reference:bench                                      # the original's frame times per View
npm run unreal:capture -- --view crane --playing --perf 20 --name crane_bench
```

What a setting of the stage costs is measured in one run, never between two: `npm run unreal:bench -- --time 40 --variant base --variant Perihelion.Crowd.Show=0` alternates the variants round after round and prints the median frame and GPU times of each with what its rounds lie between.

`compare:frames` writes each pair to `Saved/Comparison/frames/<shot>.png` and lists every shot, with a side that is missing, in `Saved/Comparison/manifest.json`. `reference:bench` waits for the GPU to fall below 5 % before each View, and stops after five minutes of another program keeping it busy.

## Frames

Filled once the stage actor places a capture at a View and moment, from `Saved/Comparison/frames/`.

| Shot               | Original | Stage | Notes |
| ------------------ | -------- | ----- | ----- |
| `crane_17.109375s` |          |       |       |

## Frame times

Filled once the stage plays the Score from `unreal:capture -- --playing`, from one sitting of `reference:bench` and the stage's `.perf.json` files.

| View      | Original p50 (ms) | Original p95 (ms) | Stage p50 (ms) | Stage p95 (ms) |
| --------- | ----------------- | ----------------- | -------------- | -------------- |
| floor     |                   |                   |                |                |
| in-crowd  |                   |                   |                |                |
| crane     |                   |                   |                |                |
| booth     |                   |                   |                |                |
| solo      |                   |                   |                |                |
| stage     |                   |                   |                |                |
| hall      |                   |                   |                |                |
| front-row |                   |                   |                |                |

### The parts' game-thread steps

Each part's step of a frame is a timer of the CSV profile, `PerihelionParts/GameThread/<part>`, written by a `-game` run with `-csvGpuStats` (`AGENTS.md`, "Alternate other commands"). Four runs of Floor at 40 s, 20 s each at 1920×1080, alternated in one sitting (22 December 2026, #2422), the show playing and held (`-PerihelionPaused`); medians over the frames after the first 60, in milliseconds:

| Run       | RigLights | Lasers | Effects | Air   | Game thread |
| --------- | --------- | ------ | ------- | ----- | ----------- |
| Playing 1 | 0.479     | 0.064  | 0.005   | 0.000 | 5.84        |
| Held 1    | none      | none   | none    | none  | 1.06        |
| Playing 2 | 0.447     | 0.060  | 0.004   | 0.000 | 4.55        |
| Held 2    | none      | none   | none    | none  | 1.18        |

Held, no part's step runs at all: the stage hands its parts a frame only when the desk's revision has changed since the last (`APerihelionStage::ShowFrame`), so a held moment writes nothing. Playing, the rig's lights take about half a millisecond, a tenth of the game thread's time over a held frame; nearly every head changes every frame while the show plays (chases on the dimmers, moving looks, the pools' reach).

## What the numbers do not cover

- The original's frame times are Chrome's animation-frame intervals; the stage's are the engine's frame times. Both include the whole frame, not the GPU alone.
- Only this Mac: neither side has been measured on another GPU.
