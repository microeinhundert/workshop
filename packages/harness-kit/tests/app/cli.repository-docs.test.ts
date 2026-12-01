import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Path, Schema } from 'effect';

import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { SESSION_STATE_LAYER, withEnvironment } from '#tests/helpers/session-state.ts';
import { blockText } from '#tests/helpers/stop-answers.ts';
import { checkAnswer, touchedClone } from '#tests/helpers/stop-command-world.ts';

/**
 * The configuration of the repository the kit is built in, four folders above this file's folder.
 */
const REPOSITORY_CONFIG = ['..', '..', '..', '..', 'harness.config.ts'];

/**
 * The entries of a configuration module's default export, as data.
 */
const decodeEntries = Schema.decodeUnknownEffect(
  Schema.Struct({
    default: Schema.Struct({
      policies: Schema.Array(
        Schema.Struct({
          id: Schema.String,
          options: Schema.optionalKey(Schema.Json),
        }),
      ),
    }),
  }),
);

/**
 * The options of the repository configuration's reminder to update harness-kit's docs.
 */
const reminderOptions = Effect.gen(function* () {
  const path = yield* Path.Path;

  const loaded: unknown = yield* Effect.promise(() => {
    return import(path.join(import.meta.dirname, ...REPOSITORY_CONFIG));
  });

  const { default: config } = yield* decodeEntries(loaded);

  const entry = yield* Effect.fromOption(
    Array.findFirst(config.policies, (policy) => {
      return policy.id === 'harness-kit-docs';
    }),
  );

  return yield* Effect.fromNullishOr(entry.options);
});

/**
 * The reminder's answer to a stop of a session that changed the given files of a clone of the repository.
 */
const answerAfter = Effect.fnUntraced(function* (files: { readonly [File in string]: string }) {
  const options = yield* reminderOptions;
  const { root, tools } = yield* touchedClone('');

  yield* writeFiles(root, files);

  return yield* checkAnswer(root, tools, options);
});

layer(SESSION_STATE_LAYER)("The repository's reminder to update harness-kit's docs", (it) => {
  it.effect(
    "blocks a stop once harness-kit's public surface changed and its docs did not",
    () => {
      return Effect.gen(function* () {
        const decision = yield* answerAfter({
          'packages/harness-kit/src/app/cli/lint-command.ts': 'export {};',
        });

        assert.strictEqual(decision._tag, 'BlockStop');
        assert.include(blockText(decision), "harness-kit's public surface changed, but packages/harness-kit/docs did not");
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'lets a stop through once the docs changed with the public surface',
    () => {
      return Effect.gen(function* () {
        const decision = yield* answerAfter({
          'packages/harness-kit/docs/lint.md': '# Lint\n',
          'packages/harness-kit/src/features/lint/lib/lint-constructor.ts': 'export {};',
        });

        assert.strictEqual(decision._tag, 'Allow');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    "lets a stop through when only the kit's internals changed",
    () => {
      return Effect.gen(function* () {
        const decision = yield* answerAfter({
          'packages/harness-kit/src/features/hook/lib/hook-dispatch.ts': 'export {};',
        });

        assert.strictEqual(decision._tag, 'Allow');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
