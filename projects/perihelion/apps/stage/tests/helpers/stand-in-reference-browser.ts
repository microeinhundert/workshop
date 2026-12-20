import { png } from '@microeinhundert/test-kit/images';
import { Effect, Layer, Ref, Tuple } from 'effect';

import { ReferenceBrowser } from '#src/features/reference/api/reference-browser.ts';
import type { BenchRun, ReferencePage, ReferenceSession } from '#src/features/reference/model/reference-browser-port.ts';

/**
 * The renderer string of Chrome's ANGLE on the M2 Max's Metal, the GPU the reference numbers are measured on.
 */
export const M2_MAX_RENDERER = 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Max, Unspecified Version)';

/**
 * The renderer string of Chrome's software renderer, as a headless browser without a GPU reports it.
 */
export const SOFTWARE_RENDERER = 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)';

/**
 * What the stand-in page was asked to do: the sessions opened, the frames drawn as (view index, seconds) and the
 * benchmark runs.
 */
export interface PageRecord {
  readonly benches: readonly BenchRun[];
  readonly frames: readonly (readonly [number, number])[];
  readonly sessions: readonly ReferenceSession[];
}

/**
 * The animation frames' timestamps every benchmark run answers: frame times of 10, 20 and 30 ms.
 */
export const BENCH_TIMESTAMPS = [1000, 1010, 1030, 1060];

/**
 * What the stand-in page answers: its renderer, and the timestamps of every benchmark run.
 */
interface PageAnswers {
  readonly renderer: string;
  readonly timestamps: readonly number[];
}

/**
 * The stand-in page of a session: it reports the renderer, records what it is asked, screenshots a grey PNG of the
 * session's size and answers its timestamps to every benchmark run.
 */
const recordingPage = (record: Ref.Ref<PageRecord>, answers: PageAnswers, session: ReferenceSession): ReferencePage => {
  return {
    bench: (run) => {
      return Effect.as(
        Ref.update(record, (recorded) => {
          return {
            ...recorded,
            benches: [...recorded.benches, run],
          };
        }),
        answers.timestamps,
      );
    },
    browser: '159.0.8154.108',
    frame: (view, seconds) => {
      return Ref.update(record, (recorded) => {
        return {
          ...recorded,
          frames: [...recorded.frames, Tuple.make(view, seconds)],
        };
      });
    },
    renderer: answers.renderer,
    screenshot: Effect.sync(() => {
      return png(session.resolution);
    }),
  };
};

/**
 * Opens the stand-in page that answers as given, recording the session.
 */
const openerOf = (record: Ref.Ref<PageRecord>, answers: PageAnswers) => {
  return (session: ReferenceSession) => {
    return Effect.as(
      Ref.update(record, (recorded) => {
        return {
          ...recorded,
          sessions: [...recorded.sessions, session],
        };
      }),
      recordingPage(record, answers, session),
    );
  };
};

/**
 * A reference browser whose page reports the given renderer, answers the given timestamps to every benchmark run
 * ({@link BENCH_TIMESTAMPS} by default) and records what it is asked: its layer, and the record.
 */
export const standInReferenceBrowser = Effect.fnUntraced(function* (renderer: string, timestamps: readonly number[] = BENCH_TIMESTAMPS) {
  const record = yield* Ref.make<PageRecord>({
    benches: [],
    frames: [],
    sessions: [],
  });

  const open = openerOf(record, {
    renderer,
    timestamps,
  });

  return {
    layer: Layer.succeed(
      ReferenceBrowser,
      ReferenceBrowser.of({
        open,
      }),
    ),
    record,
  };
});
