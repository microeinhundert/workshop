import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Order, Struct } from 'effect';

/**
 * The exports of the package's entry that the browser entry leaves out: what runs a child process, which only Node can.
 */
const BROWSER_LEFT_OUT = ['ownProcessId', 'PROCESS_GRACE', 'ProcessLost', 'ProcessNotStarted', 'ProcessSignalled', 'ProcessTimedOut', 'ProcessUnfinished', 'runBoundedProcess', 'runProcess', 'signalProcess', 'streamProcessLines'];

/**
 * The names an entry of the package exports, in alphabetical order, as a module that imports it reads them.
 */
const exportNames = Effect.fnUntraced(function* <Entry extends object>(load: () => Promise<Entry>) {
  const entry = yield* Effect.promise(load);
  const names: readonly string[] = Struct.keys(entry);

  return Array.sort(names, Order.String);
});

layer(NodeServices.layer)('The browser entry', (it) => {
  it.effect('exports everything the package’s entry exports but what runs a child process', () => {
    return Effect.gen(function* () {
      const full = yield* exportNames(() => {
        return import('#src/app/effect-kit.ts');
      });

      const browser = yield* exportNames(() => {
        return import('#src/app/effect-kit-browser.ts');
      });

      assert.includeMembers(full, BROWSER_LEFT_OUT);
      assert.deepStrictEqual(browser, Array.difference(full, BROWSER_LEFT_OUT));
    });
  });
});
