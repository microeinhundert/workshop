import { assert, layer } from '@effect/vitest';
import { printedText, writeFiles } from '@microeinhundert/test-kit';
import { Effect, Path } from 'effect';
import { TestConsole } from 'effect/testing';

import { configProject } from '#tests/helpers/config-files.ts';
import { fileTextsBelow } from '#tests/helpers/rules-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { failureMessage, harnessKitIn } from '#tests/helpers/settings-project.ts';

/**
 * A configuration whose rules entry copies the rules of the project's `rules/` folder.
 */
const RULES_CONFIG = {
  policies: [
    {
      id: 'rules',
      options: {
        sources: [
          {
            from: 'rules',
            scope: 'always',
          },
        ],
      },
      use: 'rules',
    },
  ],
};

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Settings command rules', (it) => {
  it.effect('writes the rules of a rules entry into .claude/rules/ and names them, and the check then passes', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* configProject({
        'harness.config.json': RULES_CONFIG,
        'rules/style.md': 'Write short sentences.\n',
      });

      yield* harnessKitIn(root, ['settings', 'sync']);
      yield* harnessKitIn(root, ['settings', 'check']);

      const written = yield* fileTextsBelow(path.join(root, '.claude', 'rules', 'harness'));
      const lines = yield* TestConsole.logLines;

      assert.deepStrictEqual(written, ['style.md: Write short sentences.']);
      assert.include(printedText(lines), 'Wrote the new or changed rules style.md into .claude/rules/harness.');
    });
  });

  it.effect('the check reports a changed rule as out of date and writes nothing, until a sync writes it', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* configProject({
        'harness.config.json': RULES_CONFIG,
        'rules/style.md': 'Write short sentences.\n',
      });

      yield* harnessKitIn(root, ['settings', 'sync']);
      yield* writeFiles(root, {
        'rules/style.md': 'Write shorter sentences.\n',
      });

      const drift = yield* failureMessage(harnessKitIn(root, ['settings', 'check']));
      const unchanged = yield* fileTextsBelow(path.join(root, '.claude', 'rules', 'harness'));

      yield* harnessKitIn(root, ['settings', 'sync']);
      yield* harnessKitIn(root, ['settings', 'check']);

      const synced = yield* fileTextsBelow(path.join(root, '.claude', 'rules', 'harness'));

      assert.include(drift, '.claude/rules/harness is out of date: the rules style.md are new or changed.');
      assert.deepStrictEqual(unchanged, ['style.md: Write short sentences.']);
      assert.deepStrictEqual(synced, ['style.md: Write shorter sentences.']);
    });
  });

  it.effect('the check passes on a rules problem that is no drift, and prints it on standard error', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* configProject({
        'harness.config.json': {
          policies: [
            {
              id: 'rules',
              options: {
                sources: [
                  {
                    from: 'missing',
                    scope: 'always',
                  },
                ],
              },
              use: 'rules',
            },
          ],
        },
      });

      yield* harnessKitIn(root, ['settings', 'sync']);
      yield* harnessKitIn(root, ['settings', 'check']);

      const errors = yield* TestConsole.errorLines;

      assert.deepStrictEqual(errors, [`The rules folder ${path.join(root, 'missing')} does not exist, so its rules were not written.`]);
    });
  });
});
