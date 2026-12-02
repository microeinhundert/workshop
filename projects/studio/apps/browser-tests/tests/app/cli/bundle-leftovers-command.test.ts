import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { type BundleFile, bundleUnminifiedEntries, type UnminifiedBundle } from '@microeinhundert/studio-vite-plugins/browser-bundle';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Console, Duration, Effect, Record } from 'effect';
import { TestConsole } from 'effect/testing';

import { listBundleLeftovers, siteLeftovers } from '#src/app/cli/bundle-leftovers-command.ts';
import { sitePath } from '#src/shared/lib/package-paths.ts';
import { toolFailureMessage } from '#tests/helpers/tool-failure.ts';

/**
 * How long building a fixture's browser bundle may take.
 */
const BUILD_TIMEOUT = Duration.toMillis(Duration.seconds(30));

/**
 * The entries of {@link LEFTOVERS_PROJECT}, as the Site names its own.
 */
const ENTRIES = {
  document: './document.ts',
  hydrate: './hydrate.ts',
};

/**
 * A browser project whose `hydrate` entry reads one export of `tables.ts`, which also builds two tables nothing reads
 * with `register`, a function whose side effect keeps its calls in the bundle; the entry's own statement sets the
 * document's title.
 */
const LEFTOVERS_PROJECT = {
  'document.ts': 'export const page = 1;\n',
  'hydrate.ts': unindent`
    import { used } from './tables.ts';

    document.title = used;
  `,
  'registry.ts': unindent`
    export const register = <Value>(value: Value): Value => {
      globalThis.dispatchEvent(new Event('registered'));

      return value;
    };
  `,
  'tables.ts': unindent`
    import { register } from './registry.ts';

    export const used = 'used';

    export const unusedName = register('UNUSED_NAME');

    export const unusedTable = register(() => {
      return 'UNUSED_TABLE';
    });
  `,
};

/**
 * A stand-in for the build of the Site's bundle that prints the root and the entries it was asked to build, and builds
 * nothing.
 */
const recordingBuild = Effect.fnUntraced(function* ({ entries, root }: UnminifiedBundle) {
  const files: readonly BundleFile[] = [];

  yield* Console.log(`built ${root}: ${Array.join(Record.keys(entries), ', ')}`);

  return files;
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Bundle leftovers command', (it) => {
  it.effect(
    'lists each top-level statement the unminified bundle keeps that nothing reads, by its source module, with the first line of its code',
    () => {
      return Effect.gen(function* () {
        const root = yield* temporaryDirectory(LEFTOVERS_PROJECT);

        yield* listBundleLeftovers(
          {
            define: {},
            entries: ENTRIES,
            root,
          },
          bundleUnminifiedEntries,
        );

        const lines = yield* TestConsole.logLines;

        assert.deepStrictEqual(lines, ['hydrate.ts: document.title = used;', 'tables.ts: register("UNUSED_NAME");', 'tables.ts: register(() => { …', 'Top-level statements nothing reads: 3, in 2 modules.']);
      });
    },
    BUILD_TIMEOUT,
  );

  it.effect(
    'says so when the bundle keeps no top-level statement that nothing reads',
    () => {
      return Effect.gen(function* () {
        const root = yield* temporaryDirectory({
          'document.ts': 'export const page = 1;\n',
          'hydrate.ts': 'export const hydrate = (): number => 1;\n',
        });

        yield* listBundleLeftovers(
          {
            define: {},
            entries: ENTRIES,
            root,
          },
          bundleUnminifiedEntries,
        );

        const lines = yield* TestConsole.logLines;

        assert.deepStrictEqual(lines, ['The browser bundle keeps no top-level statement that nothing reads.']);
      });
    },
    BUILD_TIMEOUT,
  );

  it.effect("builds the Site's browser entries from the Site's root", () => {
    return Effect.gen(function* () {
      const site = yield* sitePath('.');

      yield* siteLeftovers(recordingBuild)();

      const lines = yield* TestConsole.logLines;

      assert.deepStrictEqual(lines, [`built ${site}: document, hydrate`, 'The browser bundle keeps no top-level statement that nothing reads.']);
    });
  });

  it.effect(
    "fails as a tool failure when the Site's bundle does not build",
    () => {
      return Effect.gen(function* () {
        const empty = yield* temporaryDirectory();

        const message = yield* toolFailureMessage(
          siteLeftovers((bundle) => {
            return bundleUnminifiedEntries({
              ...bundle,
              root: empty,
            });
          })(),
        );

        assert.include(message, "bundle-leftovers could not build the Site's browser bundle.");
      });
    },
    BUILD_TIMEOUT,
  );
});
