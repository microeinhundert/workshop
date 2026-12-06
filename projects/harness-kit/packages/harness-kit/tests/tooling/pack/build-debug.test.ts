import { assert, layer } from '@effect/vitest';
import { printedBy } from '@microeinhundert/test-kit/features/logs/lib/console-output.ts';
import { structuredLogs } from '@microeinhundert/test-kit/features/logs/lib/structured-logs.ts';
import { Effect, Inspectable } from 'effect';

import { withEnvironment } from '#tests/helpers/session-state.ts';
import { withBuildDebug } from '#tooling/pack/build-debug.ts';

/**
 * A step of the build that notes something only as a debug line, as the socket mutex notes a system without abstract
 * names.
 */
const noting = Effect.logDebug('build_step_noted').pipe(Effect.as(true));

/**
 * The log lines a run of the noting step writes under the given environment, as one text.
 */
const linesUnder = Effect.fn('linesUnder')(function* (env: { readonly [Name in string]: string }) {
  const printed = yield* printedBy(noting.pipe(withBuildDebug, withEnvironment(env)));

  return Inspectable.toStringUnknown(printed.logLines);
});

layer(structuredLogs)('The build’s debug lines', (it) => {
  it.effect('shows them under HARNESS_KIT_DEBUG=1, the switch of the hooks’ debug log', () => {
    return Effect.gen(function* () {
      const text = yield* linesUnder({
        HARNESS_KIT_DEBUG: '1',
      });

      assert.include(text, 'build_step_noted');
    });
  });

  it.effect('leaves them out without the switch, or with a value that is not true', () => {
    return Effect.gen(function* () {
      const unset = yield* linesUnder({});

      const off = yield* linesUnder({
        HARNESS_KIT_DEBUG: '0',
      });

      assert.notInclude(unset, 'build_step_noted');
      assert.notInclude(off, 'build_step_noted');
    });
  });
});
