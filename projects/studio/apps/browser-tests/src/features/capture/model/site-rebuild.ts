import { Array, Effect, Option, Order, pipe, Record, Schema, String, Tuple } from 'effect';

import { CapturedLoadSchema, type CapturedPage } from '#src/features/capture/model/captured-page.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * The builds the captured pages loaded, each as its build hash and the pages that loaded it, in alphabetical order. A
 * page that loaded no `hydrate.js` says nothing of the build.
 */
const buildsLoaded = (captured: readonly CapturedPage[]) => {
  return pipe(
    captured,
    Array.filter(Schema.is(CapturedLoadSchema)),
    Array.flatMap(({ build, name }) => {
      return pipe(
        build,
        Option.map((hash) => {
          return Tuple.make(hash, name);
        }),
        Option.toArray,
      );
    }),
    Array.groupBy(([hash]) => {
      return hash;
    }),
    Record.map((entries) => {
      return pipe(entries, Array.map(Tuple.get(1)), Array.sort(String.Order), Array.join(', '));
    }),
    Record.toEntries,
    Array.map(([hash, pages]) => {
      return `hydrate.js?v=${hash}: ${pages}`;
    }),
    Array.sort(Order.String),
  );
};

/**
 * The builds the captured pages loaded when there is more than one, else none. The build hash is the `?v=` of
 * `hydrate.js`, a content hash of the whole build, so a Site that is not edited while it is captured gives every page the
 * same one; when two differ, the Site was rebuilt during the run and the later pages loaded the new build next to the old
 * one of the earlier.
 */
export const rebuiltBuilds = (captured: readonly CapturedPage[]) => {
  const builds = buildsLoaded(captured);

  if (builds.length < 2) {
    return [];
  }

  return builds;
};

/**
 * Fails when the Site was rebuilt while the capture ran, naming the two builds and the pages that loaded each and
 * telling the person not to edit the Site meanwhile; succeeds otherwise. Without it the later pages' second copy of
 * every chunk doubles the bundle totals and shows as a budget overrun that is not real.
 */
export const requireNoRebuild = (captured: readonly CapturedPage[]) => {
  const rebuilt = rebuiltBuilds(captured);

  if (Array.isReadonlyArrayEmpty(rebuilt)) {
    return Effect.void;
  }

  return Effect.fail(
    ToolFailed.make({
      message: 'The Site was rebuilt while the capture ran, so its pages loaded two builds of the same chunks and the totals would count both. Do not edit the Site while `capture` or `verify` run; run it again once the Site is left alone.',
      output: Array.join(rebuilt, '\n'),
    }),
  );
};
