import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Array, ConfigProvider, Context, Duration, Effect, FileSystem, Function, Option, Path } from 'effect';

import { withOverride } from '#src/features/config/lib/policy-override.ts';
import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema, type PolicyOverride } from '#src/features/hook/model/policy.ts';
import { preToolUse } from '#tests/helpers/hook-inputs.ts';
import type { SessionVariables } from '#tests/helpers/protected-project.ts';

/**
 * A stand-in Policy that refuses every Bash call, with the given override.
 */
const refusing = (id: string, override: PolicyOverride): Policy => {
  return {
    events: ['PreToolUse'],
    failMode: 'closed',
    id: PolicyIdSchema.make(id),
    override,
    run: () => {
      return Effect.succeed(
        DecisionSchema.cases.Deny.make({
          fix: 'Do something else.',
          reason: `${id} refuses it.`,
        }),
      );
    },
    timeout: Duration.seconds(1),
  };
};

/**
 * The environment a stand-in session started with: its project folder and home folder, and the given variables.
 */
const environment = (home: string, variables: SessionVariables = {}) => {
  return ConfigProvider.fromUnknown({
    CLAUDE_PROJECT_DIR: '/work/repository',
    HOME: home,
    ...variables,
  });
};

/**
 * What the given Policies, each with its override applied, answer a Bash call with the given command in the given
 * environment: the denial, else the context.
 */
const answer = Effect.fn('answer')(function* (policies: readonly Policy[], command: string, provider: ConfigProvider.ConfigProvider) {
  const services = yield* Effect.map(Effect.context<FileSystem.FileSystem | Path.Path>(), Context.pick(FileSystem.FileSystem, Path.Path));

  const overridden = Array.map(policies, (policy): Policy => {
    const loosened = withOverride(policy);

    return {
      ...loosened,
      run: (input) => {
        return loosened.run(input).pipe(Effect.provideContext(services), Effect.provideService(ConfigProvider.ConfigProvider, provider));
      },
    };
  });

  const verdict = yield* dispatchHook(overridden, preToolUse(command));

  return Option.getOrElse(verdict.denial, () => {
    return Option.getOrElse(verdict.context, Function.constant('allowed'));
  });
});

layer(NodeServices.layer)('Policy overrides', (it) => {
  it.effect('an environment variable the session started with lets through what its Policy refuses, noted in the output', () => {
    return Effect.gen(function* () {
      const home = yield* temporaryDirectory();

      const text = yield* answer(
        [
          refusing('guard', {
            env: 'ALLOW_GUARD',
          }),
        ],
        'rm -rf build',
        environment(home, {
          ALLOW_GUARD: '1',
        }),
      );

      assert.strictEqual(text, 'Override: the environment variable ALLOW_GUARD lets through what Policy guard refuses (guard refuses it.).');
    });
  });

  it.effect('an override set in the command being refused is never read', () => {
    return Effect.gen(function* () {
      const home = yield* temporaryDirectory();

      const texts = yield* Effect.forEach(
        ['ALLOW_GUARD=1 rm -rf build', 'export ALLOW_GUARD=1 && rm -rf build', 'env ALLOW_GUARD=1 rm -rf build'],
        (command) => {
          return answer(
            [
              refusing('guard', {
                env: 'ALLOW_GUARD',
              }),
            ],
            command,
            environment(home),
          );
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(texts, ['guard refuses it.\nFix: Do something else.', 'guard refuses it.\nFix: Do something else.', 'guard refuses it.\nFix: Do something else.']);
    });
  });

  it.effect('an environment variable set to nothing or 0 is no override', () => {
    return Effect.gen(function* () {
      const home = yield* temporaryDirectory();

      const texts = yield* Effect.forEach(
        ['', '0'],
        (value) => {
          return answer(
            [
              refusing('guard', {
                env: 'ALLOW_GUARD',
              }),
            ],
            'rm -rf build',
            environment(home, {
              ALLOW_GUARD: value,
            }),
          );
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(texts, ['guard refuses it.\nFix: Do something else.', 'guard refuses it.\nFix: Do something else.']);
    });
  });

  it.effect("a user-level allow file that lists the Policy's id lets it through, in the home folder named by ~/", () => {
    return Effect.gen(function* () {
      const home = yield* temporaryDirectory({
        '.config/harness-kit/allow': '# loosened on purpose\nguard\n',
      });

      const text = yield* answer(
        [
          refusing('guard', {
            allowFile: '~/.config/harness-kit/allow',
          }),
        ],
        'rm -rf build',
        environment(home),
      );

      const path = yield* Path.Path;

      assert.strictEqual(text, `Override: the allow file ${path.join(home, '.config/harness-kit/allow')} lets through what Policy guard refuses (guard refuses it.).`);
    });
  });

  it.effect('a junk line in the allow file changes nothing', () => {
    return Effect.gen(function* () {
      const home = yield* temporaryDirectory({
        allow: 'production: -prod\n# guard\nguards\n',
      });

      const text = yield* answer(
        [
          refusing('guard', {
            allowFile: '~/allow',
          }),
        ],
        'rm -rf build',
        environment(home),
      );

      assert.strictEqual(text, 'guard refuses it.\nFix: Do something else.');
    });
  });

  it.effect('an allow file inside the project is never read', () => {
    return Effect.gen(function* () {
      const project = yield* temporaryDirectory({
        allow: 'guard\n',
      });

      const path = yield* Path.Path;

      const text = yield* answer(
        [
          refusing('guard', {
            allowFile: path.join(project, 'allow'),
          }),
        ],
        'rm -rf build',
        ConfigProvider.fromUnknown({
          CLAUDE_PROJECT_DIR: project,
          HOME: project,
        }),
      );

      assert.strictEqual(text, 'guard refuses it.\nFix: Do something else.');
    });
  });

  it.effect('an override loosens only its own Policy', () => {
    return Effect.gen(function* () {
      const home = yield* temporaryDirectory();

      const text = yield* answer(
        [
          refusing('first', {
            env: 'ALLOW_FIRST',
          }),
          refusing('second', {
            env: 'ALLOW_SECOND',
          }),
        ],
        'rm -rf build',
        environment(home, {
          ALLOW_FIRST: '1',
        }),
      );

      assert.strictEqual(text, 'second refuses it.\nFix: Do something else.');
    });
  });

  it.effect('a missing allow file and an unset variable change nothing', () => {
    return Effect.gen(function* () {
      const home = yield* temporaryDirectory();

      const text = yield* answer(
        [
          refusing('guard', {
            allowFile: '~/missing',
            env: 'ALLOW_GUARD',
          }),
        ],
        'rm -rf build',
        environment(home),
      );

      assert.strictEqual(text, 'guard refuses it.\nFix: Do something else.');
    });
  });
});
