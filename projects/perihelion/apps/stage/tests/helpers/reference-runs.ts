import { provideBuilt } from '@microeinhundert/effect-kit';
import { forkUntilSleeping, printedBy } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber, Ref } from 'effect';
import { TestClock } from 'effect/testing';

import { referenceCommand } from '#src/app/cli/reference-command.ts';
import { runsOf } from '#tests/helpers/command-runs.ts';
import { gpuSamples } from '#tests/helpers/gpu-samples.ts';
import { referenceStageRoot } from '#tests/helpers/reference-fixtures.ts';
import { inStage, withScriptedProcesses } from '#tests/helpers/stage-fixtures.ts';
import { BENCH_TIMESTAMPS, M2_MAX_RENDERER, standInReferenceBrowser } from '#tests/helpers/stand-in-reference-browser.ts';

/**
 * The `reference` command line, run on the given arguments.
 */
const reference = runsOf(referenceCommand);

/**
 * How long apart the idle guard samples the GPU.
 */
const SAMPLE_SPACING = Duration.millis(500);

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
 * Runs the `reference` command line on the arguments in a stand-in stage project, with a stand-in browser and a GPU
 * idle from the first sample: what the page was asked, the processes started, the lines printed and how the run ended.
 */
export const runReference = Effect.fnUntraced(function* (args: readonly string[], { renderer = M2_MAX_RENDERER, root, timestamps = BENCH_TIMESTAMPS }: StandIns = {}) {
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
