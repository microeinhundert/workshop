import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { printedText, temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, type Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { failureMessage, harnessKitIn } from '#tests/helpers/settings-project.ts';

/**
 * A configuration with one stop command that shortens its output as given.
 */
const stopCommandWith = (output: Schema.Json) => {
  return {
    policies: [
      {
        id: 'types',
        options: {
          output,
          run: 'npm run typecheck',
        },
        use: 'stop-command',
      },
    ],
  };
};

/**
 * What a configuration that still names `output.dedupe` is refused with.
 */
const REFUSAL = 'the options of types name `output.dedupe`, which harness-kit 3.0 removed from stop-command; "From 2.x to 3.0" says what replaces it (https://microeinhundert.com/harness-kit/docs/operate/migrating#from-2x-to-30)';

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Config command, options a major version removed', (it) => {
  it.effect('refuses a stop command that names output.dedupe, with the section of the migration guide that says what replaces it', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'harness.config.json': stopCommandWith({
          dedupe: 'tsc',
        }),
      });

      const message = yield* failureMessage(harnessKitIn(root, ['config', 'check']));

      assert.include(
        message,
        unindent`
          harness.config.json is invalid: ${REFUSAL}.
          Fix: Correct
        `,
      );
    });
  });

  it.effect('blames the extended configuration whose entry names it', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'central/harness.config.json': stopCommandWith({
          dedupe: 'none',
        }),
        'harness.config.json': {
          ...stopCommandWith({}),
          extend: './central/harness.config.json',
        },
      });

      const message = yield* failureMessage(harnessKitIn(root, ['config', 'check']));

      assert.include(message, `central/harness.config.json is invalid: ${REFUSAL}`);
    });
  });

  it.effect('blames the configuration whose entry names it where it overrides one of the extended configuration', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'central/harness.config.json': stopCommandWith({}),
        'harness.config.json': {
          ...stopCommandWith({
            dedupe: 'none',
          }),
          extend: './central/harness.config.json',
        },
      });

      const message = yield* failureMessage(harnessKitIn(root, ['config', 'check']));

      assert.include(message, `/harness.config.json is invalid: ${REFUSAL}`);
      assert.notInclude(message, 'central/harness.config.json is invalid');
    });
  });

  it.effect('leaves an unknown option to the decoder, and takes the options of the output that stayed', () => {
    return Effect.gen(function* () {
      const misspelt = yield* temporaryDirectory({
        'harness.config.json': stopCommandWith({
          deduped: 'tsc',
        }),
      });

      const kept = yield* temporaryDirectory({
        'harness.config.json': stopCommandWith({
          maxLineChars: 200,
          maxLines: 40,
        }),
      });

      yield* harnessKitIn(kept, ['settings', 'sync']);
      yield* harnessKitIn(kept, ['config', 'check']);
      const lines = yield* TestConsole.logLines;
      const message = yield* failureMessage(harnessKitIn(misspelt, ['config', 'check']));

      assert.include(printedText(lines), 'harness.config.json loads, with 2 Policies.');
      assert.include(message, 'the options of types do not decode (Expected no excess property');
    });
  });
});
