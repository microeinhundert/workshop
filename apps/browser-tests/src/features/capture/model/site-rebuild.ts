import { Array, Effect, Option, Order, pipe, Record, Schema, String, Tuple } from 'effect';

import { type CapturedAsset, CapturedLoadSchema, type CapturedPage } from '#src/features/capture/model/captured-page.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * A built file's path as `<name>-<hash>.<extension>`, with the 8-character content hash the bundler puts into every
 * file name.
 */
const HASHED_PATH = /^(?<name>.+)-[\w-]{8}(?<extension>\.(?:css|js))$/u;

/**
 * The name of a built file without its hash, `/assets/shared-AbCd1234.js` as `/assets/shared.js`; none when the path
 * carries no hash.
 */
const chunkName = (path: string) => {
  return pipe(
    path,
    String.replace(HASHED_PATH, '$<name>$<extension>'),
    Option.liftPredicate((name) => {
      return name !== path;
    }),
  );
};

/**
 * What one page loaded of each chunk name, as the name and the paths it loaded under it, in alphabetical order: one
 * build can hold several chunks of one name (the Site's `shared` chunks), which a page loads together.
 */
const chunksOfLoad = (assets: readonly CapturedAsset[]) => {
  return pipe(
    assets,
    Array.flatMap(({ path }) => {
      return Option.toArray(
        Option.map(chunkName(path), (name) => {
          return Tuple.make(name, path);
        }),
      );
    }),
    Array.groupBy(([name]) => {
      return name;
    }),
    Record.toEntries,
    Array.map(([name, entries]) => {
      return Tuple.make(name, pipe(entries, Array.map(Tuple.get(1)), Array.sort(String.Order), Array.join(', ')));
    }),
  );
};

/**
 * The chunk names that two captured pages loaded as different files, each with the different sets of paths, in
 * alphabetical order. A Site that is not edited while it is captured builds every chunk once, so every page that loads
 * a chunk name loads the same files under it; when one does not, the Site was rebuilt during the run and the later
 * pages loaded the new build next to the old one of the earlier.
 */
export const rebuiltChunks = (captured: readonly CapturedPage[]) => {
  const loads = Array.filter(captured, Schema.is(CapturedLoadSchema));

  return pipe(
    Array.flatMap(loads, ({ assets }) => {
      return chunksOfLoad(assets);
    }),
    Array.groupBy(([name]) => {
      return name;
    }),
    Record.map((entries) => {
      return Array.dedupe(Array.map(entries, Tuple.get(1)));
    }),
    Record.filter((variants) => {
      return variants.length > 1;
    }),
    Record.toEntries,
    Array.map(([name, variants]) => {
      return `${name}: ${Array.join(variants, ' | ')}`;
    }),
    Array.sort(Order.String),
  );
};

/**
 * Fails when the Site was rebuilt while the capture ran, naming the chunks that two pages loaded as different files and
 * telling the person not to edit the Site meanwhile; succeeds otherwise. Without it the later pages' second copy of
 * every chunk doubles the bundle totals and shows as a budget overrun that is not real.
 */
export const requireNoRebuild = (captured: readonly CapturedPage[]) => {
  const rebuilt = rebuiltChunks(captured);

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
