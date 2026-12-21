import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSome, assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { forkUntilSleeping, printedBy, readJson } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, FileSystem, Path, Ref, Schema, String, Tuple } from 'effect';
import { TestClock } from 'effect/testing';

import { referenceCommand } from '#src/app/cli/reference-command.ts';
import { ReferencePageFailed, ReferenceRendererMismatch } from '#src/features/reference/model/reference-failures.ts';
import { ReferenceManifest } from '#src/features/reference/model/reference-manifest.ts';
import { asPrinted, runsOf } from '#tests/helpers/command-runs.ts';
import { gpuSamples } from '#tests/helpers/gpu-samples.ts';
import { referenceStageRoot } from '#tests/helpers/reference-fixtures.ts';
import { inStage, withScriptedProcesses } from '#tests/helpers/stage-fixtures.ts';
import { refusalsOf } from '#tests/helpers/stage-runs.ts';
import { BENCH_TIMESTAMPS, M2_MAX_RENDERER, SOFTWARE_RENDERER, standInReferenceBrowser } from '#tests/helpers/stand-in-reference-browser.ts';

/**
 * The `reference` command line, run on the given arguments.
 */
const reference = runsOf(referenceCommand);

/**
 * How long apart the idle guard samples the GPU.
 */
const SAMPLE_SPACING = Duration.millis(500);

/**
 * Decodes the manifest a capture wrote.
 */
const decodeManifest = Schema.decodeUnknownEffect(ReferenceManifest);

/**
 * What a run stands in: the renderer the page reports (the M2 Max's by default), the stage project (a new one by
 * default) and the timestamps every benchmark run answers ({@link BENCH_TIMESTAMPS} by default).
 */
interface StandIns {
  readonly renderer?: string;
  readonly root?: string;
  readonly timestamps?: readonly number[];
}

/**
 * Runs the command line on the arguments in a stand-in stage project, with a stand-in browser and a GPU idle from the
 * first sample: what the page was asked, the processes started, the lines printed and how the run ended.
 */
const runReference = Effect.fnUntraced(function* (args: readonly string[], { renderer = M2_MAX_RENDERER, root, timestamps = BENCH_TIMESTAMPS }: StandIns = {}) {
  const project = root ?? (yield* referenceStageRoot());
  const browser = yield* standInReferenceBrowser(renderer, timestamps);

  // The idle guard samples the GPU four times, 500 ms apart: past its first sample, the clock moves on past the rest.
  const fiber = yield* forkUntilSleeping(printedBy(withScriptedProcesses(reference(args).pipe(provideBuilt(browser.layer), inStage(project)), gpuSamples([0]))), SAMPLE_SPACING);

  yield* TestClock.adjust(Duration.seconds(2));

  const { logLines, value } = yield* Fiber.join(fiber);
  const record = yield* Ref.get(browser.record);

  return {
    lines: logLines,
    processes: value.processes,
    project,
    record,
    result: value.result,
  };
});

/**
 * The manifest of the reference frames in a stand-in project.
 */
const manifestIn = Effect.fnUntraced(function* (project: string) {
  const json = yield* readJson(project, 'Saved/Reference/manifest.json');

  return yield* decodeManifest(json);
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Reference command', (it) => {
  it.effect('capture draws the views at the times asked, writes each frame as frames/<view>_<seconds>s.png and records it in the manifest', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { lines, project, record, result } = yield* runReference(['capture', '--view', 'hall', '--view', 'floor', '--time', '2.109375', '--resolution', '160x90']);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(record.frames, [Tuple.make(6, 2.109375), Tuple.make(0, 2.109375)]);
      const written = yield* fileSystem.exists(path.join(project, 'Saved/Reference/frames/hall_2.109375s.png'));

      assert.isTrue(written);
      assert.deepStrictEqual(lines, [
        `captured ${path.join(project, 'Saved/Reference/frames/hall_2.109375s.png')}`,
        `captured ${path.join(project, 'Saved/Reference/frames/floor_2.109375s.png')}`,
        `recorded ${path.join(project, 'Saved/Reference/manifest.json')}`,
      ]);

      const manifest = yield* manifestIn(project);

      assert.deepStrictEqual(manifest.frames, [
        {
          renderer: M2_MAX_RENDERER,
          resolution: {
            height: 90,
            width: 160,
          },
          seconds: 2.109375,
          shot: 'floor_2.109375s',
          view: 'floor',
        },
        {
          renderer: M2_MAX_RENDERER,
          resolution: {
            height: 90,
            width: 160,
          },
          seconds: 2.109375,
          shot: 'hall_2.109375s',
          view: 'hall',
        },
      ]);
    });
  });

  it.effect('capture opens the patched page, frozen and headless, at 1920x1080 where nothing else is asked', () => {
    return Effect.gen(function* () {
      const { record } = yield* runReference(['capture', '--view', 'solo', '--time', '10']);

      assert.deepStrictEqual(
        Array.map(record.sessions, ({ headed, resolution, uncapped, url }) => {
          return {
            headed,
            page: String.endsWith(url, '/Perihelion.html') && String.startsWith(url, 'file:///'),
            resolution,
            uncapped,
          };
        }),
        [
          {
            headed: false,
            page: true,
            resolution: {
              height: 1080,
              width: 1920,
            },
            uncapped: false,
          },
        ],
      );
    });
  });

  it.effect('capture shoots every view at the main look of every act where no view and no time are asked: 48 frames', () => {
    return Effect.gen(function* () {
      const { project } = yield* runReference(['capture', '--resolution', '16x9']);
      const manifest = yield* manifestIn(project);

      const shots = Array.map(manifest.frames, ({ shot }) => {
        return shot;
      });

      assert.strictEqual(Array.length(shots), 48);
      assert.deepStrictEqual(Array.take(shots, 6), ['floor_2.109375s', 'floor_17.109375s', 'floor_32.109375s', 'floor_47.109375s', 'floor_62.109375s', 'floor_77.109375s']);
      assertSome(Array.last(shots), 'front-row_77.109375s');
    });
  });

  it.effect('capture keeps the frames of earlier captures in the manifest and replaces those it captures again', () => {
    return Effect.gen(function* () {
      const first = yield* runReference(['capture', '--view', 'crane', '--view', 'booth', '--time', '5', '--resolution', '16x9']);

      const again = yield* runReference(['capture', '--view', 'booth', '--time', '5', '--resolution', '32x18'], {
        root: first.project,
      });

      const manifest = yield* manifestIn(again.project);

      assert.deepStrictEqual(
        Array.map(manifest.frames, ({ resolution, shot }) => {
          return `${shot} ${resolution.width}`;
        }),
        ['crane_5s 16', 'booth_5s 32'],
      );
    });
  });

  it.effect('capture shows the page’s window with --headed', () => {
    return Effect.gen(function* () {
      const { record } = yield* runReference(['capture', '--view', 'stage', '--time', '1', '--headed', '--resolution', '16x9']);

      assert.deepStrictEqual(
        Array.map(record.sessions, ({ headed }) => {
          return headed;
        }),
        [true],
      );
    });
  });

  it.effect('capture refuses a view the page does not have and a time outside the 90 s score', () => {
    return Effect.gen(function* () {
      const view = yield* runReference(['capture', '--view', 'sky']);
      const time = yield* runReference(['capture', '--time', '90.5']);

      const viewRefused = yield* Effect.flip(Effect.fromResult(view.result));
      const timeRefused = yield* Effect.flip(Effect.fromResult(time.result));

      assert.deepStrictEqual(
        [...refusalsOf(viewRefused), ...refusalsOf(timeRefused)],
        ['InvalidValue: Invalid value for flag --view: "sky". Expected: "floor" | "in-crowd" | "crane" | "booth" | "solo" | "stage" | "hall" | "front-row"', 'InvalidValue: Invalid value for flag --time: "90.5". Expected 0 to 90'],
      );
    });
  });

  it.effect('bench waits for an idle GPU, runs the page uncapped in a window and writes the frame times of each view', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { lines, processes, project, record, result } = yield* runReference(['bench', '--view', 'crane', '--seconds', '5', '--resolution', '160x90']);
      const report = yield* readJson(project, 'Saved/Reference/bench-160x90.json');

      assertSuccess(result, undefined);
      assert.strictEqual(Array.length(processes), 4);
      assert.deepStrictEqual(
        Array.map(record.sessions, ({ headed, uncapped }) => {
          return [headed, uncapped];
        }),
        [[true, true]],
      );
      assert.deepStrictEqual(record.benches, [
        {
          from: 2.8,
          seconds: 5,
          view: 2,
          warmup: 2,
        },
      ]);
      assert.deepStrictEqual(report, {
        browser: '159.0.8154.108',
        renderer: M2_MAX_RENDERER,
        resolution: {
          height: 90,
          width: 160,
        },
        seconds: 5,
        views: [
          {
            intervalsMs: [10, 20, 30],
            statistics: {
              averageMs: 20,
              frames: 3,
              maxMs: 30,
              p50Ms: 20,
              p95Ms: 30,
              p99Ms: 30,
            },
            view: 'crane',
          },
        ],
      });
      assert.deepStrictEqual(lines, ['crane: 3 frames, average 20 ms, p99 30 ms, max 30 ms', `measured ${path.join(project, 'Saved/Reference/bench-160x90.json')}`]);
    });
  });

  it.effect('bench fails with ReferenceRendererMismatch, measuring nothing, where the page draws on another GPU than the M2 Max', () => {
    return Effect.gen(function* () {
      const { processes, record, result } = yield* runReference(['bench'], {
        renderer: SOFTWARE_RENDERER,
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        asPrinted(
          ReferenceRendererMismatch.make({
            message: `The reference page draws with ${SOFTWARE_RENDERER}, not the Apple M2 Max the reference numbers are measured on: run the benchmark on that Mac, with no other program using the GPU.`,
            renderer: SOFTWARE_RENDERER,
          }),
        ),
      );
      assert.deepStrictEqual(processes, []);
      assert.deepStrictEqual(record.benches, []);
    });
  });

  it.effect('bench fails with ReferencePageFailed, writing no report, where the page drew fewer than two frames of a view', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const { project, result } = yield* runReference(['bench', '--view', 'solo', '--resolution', '16x9'], {
        timestamps: [1000],
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));
      const written = yield* fileSystem.exists(path.join(project, 'Saved/Reference/bench-16x9.json'));

      deepStrictEqual(
        failure,
        asPrinted(
          ReferencePageFailed.make({
            message: 'The reference page drew fewer than two frames of view solo in 20 s.',
          }),
        ),
      );
      assert.isFalse(written);
    });
  });
});
