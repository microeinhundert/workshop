import type { StageView } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Console, Duration, Effect, FileSystem, Number, Path, Result, Schema } from 'effect';

import { frameIntervals, frameTimeStatistics } from '#src/features/reference/lib/frame-times.ts';
import { awaitIdleGpu } from '#src/features/reference/lib/idle-gpu.ts';
import { openedReferencePage } from '#src/features/reference/lib/patched-page.ts';
import { unusableFiles } from '#src/features/reference/lib/unusable-files.ts';
import { BenchReport } from '#src/features/reference/model/bench-report.ts';
import type { ReferencePage } from '#src/features/reference/model/reference-browser-port.ts';
import { ReferencePageFailed, ReferenceRendererMismatch } from '#src/features/reference/model/reference-failures.ts';
import { benchReportFile, type ReferenceLayout } from '#src/features/reference/model/reference-layout.ts';
import { viewIndex } from '#src/features/reference/model/reference-views.ts';
import { counted } from '#src/shared/model/counted.ts';
import type { Resolution } from '#src/shared/model/resolution.ts';

/**
 * The GPU the reference numbers are measured on, as Chrome's ANGLE on Metal names it in its renderer string.
 */
const MEASURED_GPU = /Apple M2 Max/u;

/**
 * Where in the score a benchmark run starts: the page's own start.
 */
const SCORE_START = 2.8;

/**
 * How long the score runs before the frames are measured, so shader compilation and the first uploads are past.
 */
const WARMUP = Duration.seconds(2);

/**
 * Encodes a benchmark report as its file's text, indented by two spaces.
 */
const encodeReport = Schema.encodeEffect(
  Schema.fromJsonString(BenchReport, {
    space: 2,
  }),
);

/**
 * What a benchmark of the reference page is asked for: the views, how many seconds each is measured and the size of the
 * page.
 */
interface ReferenceBench {
  readonly resolution: Resolution;
  readonly seconds: number;
  readonly views: readonly StageView[];
}

/**
 * Measures one view once the GPU is idle: the page's loop runs the score from its start, uncapped, and every interval
 * between its animation frames after the warm-up is a frame time. Prints what they sum up to.
 */
const benchView = Effect.fnUntraced(function* (page: ReferencePage, seconds: number, view: StageView) {
  yield* awaitIdleGpu;

  const timestamps = yield* page.bench({
    from: SCORE_START,
    seconds,
    view: viewIndex(view),
    warmup: Duration.toSeconds(WARMUP),
  });

  const intervalsMs = frameIntervals(timestamps);

  const statistics = yield* Effect.fromOption(frameTimeStatistics(intervalsMs), () => {
    return ReferencePageFailed.make({
      message: `The reference page drew fewer than two frames of view ${view} in ${seconds} s.`,
    });
  });

  yield* Console.log(`${view}: ${counted(statistics.frames, 'frame')}, average ${Number.round(statistics.averageMs, 2)} ms, p99 ${Number.round(statistics.p99Ms, 2)} ms, max ${Number.round(statistics.maxMs, 2)} ms`);

  return {
    intervalsMs,
    statistics,
    view,
  };
});

/**
 * Fails with `ReferenceRendererMismatch` where the page draws on another GPU than the M2 Max.
 */
const requireMeasuredGpu = (renderer: string): Result.Result<void, ReferenceRendererMismatch> => {
  if (MEASURED_GPU.test(renderer)) {
    return Result.void;
  }

  return Result.fail(
    ReferenceRendererMismatch.make({
      message: `The reference page draws with ${renderer}, not the Apple M2 Max the reference numbers are measured on: run the benchmark on that Mac, with no other program using the GPU.`,
      renderer,
    }),
  );
};

/**
 * Writes a benchmark report as `bench-<width>x<height>.json` into the reference output, printing where. Fails with
 * `ReferenceFilesUnusable` where it cannot be written.
 */
const writeReport = Effect.fnUntraced(
  function* (layout: ReferenceLayout, report: BenchReport) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const text = yield* encodeReport(report);
    const file = benchReportFile(path, layout, report.resolution);

    yield* fileSystem.makeDirectory(layout.output, {
      recursive: true,
    });
    yield* fileSystem.writeFileString(file, `${text}\n`);
    yield* Console.log(`measured ${file}`);
  },
  Effect.mapError(unusableFiles('The report of the benchmark could not be written')),
);

/**
 * Measures the reference page's frame times: a patched copy of the vendored page in a Chrome window on the GPU, drawing
 * uncapped, each view in turn once the GPU is idle, then writes `Saved/Reference/bench-<width>x<height>.json`. Fails
 * with `ReferenceRendererMismatch` before it measures where the page draws on another GPU than the M2 Max.
 */
export const benchReference = Effect.fn('benchReference')(function* ({ resolution, seconds, views }: ReferenceBench) {
  const { layout, page } = yield* openedReferencePage({
    headed: true,
    resolution,
    uncapped: true,
  });

  yield* Effect.fromResult(requireMeasuredGpu(page.renderer));

  const measured = yield* Effect.forEach(
    views,
    (view) => {
      return benchView(page, seconds, view);
    },
    {
      concurrency: 1,
    },
  );

  yield* writeReport(layout, {
    browser: page.browser,
    renderer: page.renderer,
    resolution,
    seconds,
    views: measured,
  });
}, Effect.scoped);
