import type { Effect, Scope } from 'effect';

import type { ReferencePageFailed, ReferencePageHung } from '#src/features/reference/model/reference-failures.ts';
import type { Resolution } from '#src/shared/model/resolution.ts';

/**
 * How to open the reference page: its URL (the patched copy), the size of its viewport, whether its window shows, and
 * whether the browser draws frames as fast as it can, past the display's refresh rate.
 */
export interface ReferenceSession {
  readonly headed: boolean;
  readonly resolution: Resolution;
  readonly uncapped: boolean;
  readonly url: string;
}

/**
 * A run of the page's own loop for the benchmark: the view's index, the time of the score it starts at, the seconds it
 * runs before it measures and the seconds it measures.
 */
export interface BenchRun {
  readonly from: number;
  readonly seconds: number;
  readonly view: number;
  readonly warmup: number;
}

/**
 * How a step of the reference page fails: it rejected, or it hung past its deadline.
 */
type ReferencePageFailure = ReferencePageFailed | ReferencePageHung;

/**
 * The open reference page, its own loop frozen, driven through the hook: the browser's version and the WebGL renderer
 * it draws with, one frame of a view (by index) at a time of the score, a screenshot of what it shows, and a benchmark
 * run that answers the timestamps of its animation frames, in milliseconds.
 */
export interface ReferencePage {
  readonly bench: (run: BenchRun) => Effect.Effect<readonly number[], ReferencePageFailure>;
  readonly browser: string;
  readonly frame: (view: number, seconds: number) => Effect.Effect<void, ReferencePageFailure>;
  readonly renderer: string;
  readonly screenshot: Effect.Effect<Uint8Array, ReferencePageFailure>;
}

/**
 * The browser the reference page runs in: it opens the page for a scope, which closes the browser when it ends.
 */
export interface ReferenceBrowserPort {
  readonly open: (session: ReferenceSession) => Effect.Effect<ReferencePage, ReferencePageFailure, Scope.Scope>;
}
