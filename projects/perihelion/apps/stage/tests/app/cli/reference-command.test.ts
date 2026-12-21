import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSome, assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { readJson } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path, Schema, String, Tuple } from 'effect';

import { ReferencePageFailed, ReferenceRendererMismatch } from '#src/features/reference/model/reference-failures.ts';
import { ReferenceManifest } from '#src/features/reference/model/reference-manifest.ts';
import { asPrinted } from '#tests/helpers/command-runs.ts';
import { runReference } from '#tests/helpers/reference-runs.ts';
import { flagRefused } from '#tests/helpers/stage-runs.ts';
import { M2_MAX_RENDERER, SOFTWARE_RENDERER } from '#tests/helpers/stand-in-reference-browser.ts';

/**
 * The path of the reference capture, as its help is shown for.
 */
const REFERENCE_CAPTURE = ['reference', 'capture'];

/**
 * Decodes the manifest a capture wrote.
 */
const decodeManifest = Schema.decodeUnknownEffect(ReferenceManifest);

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

      deepStrictEqual(
        [viewRefused, timeRefused],
        [
          flagRefused(REFERENCE_CAPTURE, {
            expected: '"floor" | "in-crowd" | "crane" | "booth" | "solo" | "stage" | "hall" | "front-row"',
            option: 'view',
            value: 'sky',
          }),
          flagRefused(REFERENCE_CAPTURE, {
            expected: 'Expected 0 to 90',
            option: 'time',
            value: '90.5',
          }),
        ],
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
