import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@studio/effect-kit';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect } from 'effect';
import { TestConsole } from 'effect/testing';

import { listBundleLeftovers } from '#src/app/cli/bundle-leftovers-command.ts';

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

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
  timeout: BUILD_TIMEOUT,
})('Bundle leftovers command', (it) => {
  it.effect('lists each top-level statement the unminified bundle keeps that nothing reads, by its source module, with the first line of its code', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory(LEFTOVERS_PROJECT);

      yield* listBundleLeftovers({
        define: {},
        entries: ENTRIES,
        root,
      });

      const lines = yield* TestConsole.logLines;

      assert.deepStrictEqual(lines, ['hydrate.ts: document.title = used;', 'tables.ts: register("UNUSED_NAME");', 'tables.ts: register(() => { …', 'Top-level statements nothing reads: 3, in 2 modules.']);
    });
  });

  it.effect('says so when the bundle keeps no top-level statement that nothing reads', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'document.ts': 'export const page = 1;\n',
        'hydrate.ts': 'export const hydrate = (): number => 1;\n',
      });

      yield* listBundleLeftovers({
        define: {},
        entries: ENTRIES,
        root,
      });

      const lines = yield* TestConsole.logLines;

      assert.deepStrictEqual(lines, ['The browser bundle keeps no top-level statement that nothing reads.']);
    });
  });
});
