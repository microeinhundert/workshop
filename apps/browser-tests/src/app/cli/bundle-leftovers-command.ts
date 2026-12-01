import { BROWSER_ENTRIES } from '@studio/site/tooling/vite/browser-bundle.ts';
import { type BundleFile, bundleUnminifiedEntries, type UnminifiedBundle } from '@studio/vite-plugins/browser-bundle';
import { lineModules } from '@studio/vite-plugins/bundle-modules';
import { Array, Console, Effect, Inspectable, Order } from 'effect';
import { Command } from 'effect/cli';

import { type LeftoverStatement, leftoverStatements } from '#src/features/capture/model/leftover-statements.ts';
import { sitePath } from '#src/shared/lib/package-paths.ts';
import { commandFailed, ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * The top-level statements nothing reads of every chunk of an unminified build, each with the module it starts in (see
 * `lineModules`), in the order of the module names and, within a module, of the code.
 */
const bundleLeftovers = Effect.fnUntraced(function* (files: readonly BundleFile[], root: string) {
  const leftovers = yield* Effect.forEach(
    files,
    (file) => {
      if (file.type !== 'chunk') {
        return Effect.succeed([]);
      }

      return Effect.map(lineModules(file, root), (modules) => {
        return leftoverStatements({
          code: file.code,
          fileName: file.fileName,
          lineModules: modules,
        });
      });
    },
    {
      concurrency: 1,
    },
  );

  return Array.sortWith(
    Array.flatten(leftovers),
    ({ module }) => {
      return module;
    },
    Order.String,
  );
});

/**
 * The line that sums up the statements listed: how many, in how many modules.
 */
const summary = (leftovers: readonly LeftoverStatement[]) => {
  const modules = Array.dedupe(
    Array.map(leftovers, ({ module }) => {
      return module;
    }),
  );

  return `Top-level statements nothing reads: ${leftovers.length}, in ${modules.length} modules.`;
};

/**
 * Builds a project's browser entries unminified, with the page build's config, and prints each top-level statement the
 * bundle keeps whose value nothing reads, as `<module>: <first line of its code>`, then their count.
 */
export const listBundleLeftovers = Effect.fn('listBundleLeftovers')(function* (bundle: UnminifiedBundle) {
  const files = yield* bundleUnminifiedEntries(bundle);
  const leftovers = yield* bundleLeftovers(files, bundle.root);

  if (Array.isReadonlyArrayEmpty(leftovers)) {
    return yield* Console.log('The browser bundle keeps no top-level statement that nothing reads.');
  }

  yield* Effect.forEach(
    leftovers,
    ({ module, statement }) => {
      return Console.log(`${module}: ${statement}`);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return yield* Console.log(summary(leftovers));
});

/**
 * Lists the Site's leftovers: its browser entries, built from its root with no defines, as the Worker embeds them.
 */
const listSiteLeftovers = Effect.fn('listSiteLeftovers')(
  function* () {
    const root = yield* sitePath('.');

    return yield* listBundleLeftovers({
      define: {},
      entries: BROWSER_ENTRIES,
      root,
    });
  },
  Effect.catchTag('BrowserBundleError', ({ cause }) => {
    return Effect.fail(
      ToolFailed.make({
        message: "bundle-leftovers could not build the Site's browser bundle.",
        output: Inspectable.toStringUnknown(cause),
      }),
    );
  }),
  Effect.catchTag(['BadArgument', 'IllegalArgumentError'], commandFailed('bundle-leftovers')),
);

/**
 * `bundle-leftovers`: the top-level statements the Site's browser bundle keeps while nothing reads them, each a side
 * effect the page needs or a saving.
 */
export const bundleLeftoversCommand = Command.make('bundle-leftovers', {}, listSiteLeftovers).pipe(Command.withDescription("List the top-level statements the Site's browser bundle keeps while nothing reads them, by source module"));
