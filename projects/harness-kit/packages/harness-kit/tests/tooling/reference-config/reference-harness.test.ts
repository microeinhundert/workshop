import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, Predicate, Result } from 'effect';

import { loadConfig } from '#src/features/config/lib/config-loading.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { resolveGates } from '#src/features/gate/lib/gates-resolve.ts';
import { hookInputOf } from '#src/features/testing/lib/hook-payloads.ts';
import { bashIn } from '#tests/helpers/command-guards.ts';
import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { referenceWorld } from '#tests/helpers/reference-harness.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { harnessKitIn, settingsIn } from '#tests/helpers/settings-project.ts';
import REFERENCE_HARNESS from '#tooling/reference-config/reference-harness.ts';

/**
 * The constructors of the kit the reference configuration needs none of: the external Policy, which runs a team's own,
 * the linters named one by one, where the reference runs its lint as one stop command, and the checks of this
 * repository's own harness (its session-start checks, its worktree and shell-edit notes).
 */
const OUTSIDE_THE_REFERENCE = ['codegraph', 'external', 'lint-on-stop', 'main-checkout-commands', 'shell-edits', 'workspace-links', 'worktree-health'];

layer(SESSION_STATE_LAYER)('The reference configuration', (it) => {
  it.effect(
    'loads and validates through the kit’s loader, with a Policy of every constructor that reproduces a reference primitive',
    () => {
      return Effect.gen(function* () {
        const world = yield* referenceWorld();
        const config = yield* loadConfig(BUILT_IN_CONSTRUCTORS, world.config).pipe(world.environment);

        // The entries name their constructors.
        const used: readonly string[] = Array.appendAll(
          Array.filterMap(REFERENCE_HARNESS.policies, (entry) => {
            if (!Predicate.hasProperty(entry, 'use')) {
              return Result.failVoid;
            }

            return Result.succeed(entry.use);
          }),
          Array.map(config.policies, (policy) => {
            return policy.id;
          }),
        );

        const unused = Array.filter(BUILT_IN_CONSTRUCTORS, (constructor) => {
          return !Array.contains(OUTSIDE_THE_REFERENCE, constructor.name) && !Array.contains(used, constructor.name);
        });

        assert.deepStrictEqual(
          Array.map(unused, (constructor) => {
            return constructor.name;
          }),
          [],
        );
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'answers a hook as a usable configuration: a read-only command passes without a word',
    () => {
      return Effect.gen(function* () {
        const world = yield* referenceWorld();
        const run = yield* world.run(bashIn('git status', world.root));

        assert.deepStrictEqual(run, {
          exitCode: 0,
          stderr: '',
          stdout: '',
        });
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'P18: resolves the gates of the application kind, then the translations gate its package.json calls for',
    () => {
      return Effect.gen(function* () {
        const world = yield* referenceWorld({
          repository: {
            'package.json': {
              name: 'web-app',
              scripts: {
                'check:translations': 'node scripts/check-translations.js',
              },
            },
          },
        });

        const gates = yield* resolveGates(Option.some(world.config)).pipe(world.environment);

        assert.deepStrictEqual(
          Array.map(gates, (gate) => {
            return [gate.name, gate.run, gate.exclusive];
          }),
          [
            ['test', 'bin/test', true],
            ['lint', 'bin/lint', false],
            ['translations', 'pnpm run check:translations', false],
          ],
        );
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'P20: a prompt and the stop that ends its turn pass the keep-awake Policy without a word in the context or a block',
    () => {
      return Effect.gen(function* () {
        const world = yield* referenceWorld();

        const prompt = yield* world.run({
          ...hookInputOf('UserPromptSubmit'),
          cwd: world.root,
        });

        const stop = yield* world.run({
          ...hookInputOf('Stop'),
          cwd: world.root,
        });

        assert.deepStrictEqual(
          [prompt, stop],
          [
            {
              exitCode: 0,
              stderr: '',
              stdout: '',
            },
            {
              exitCode: 0,
              stderr: '',
              stdout: '',
            },
          ],
        );
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    "writes its native deny rules into the project's settings: the read-only cluster CLIs, database resets, the git safety rules and the mirrored records",
    () => {
      return Effect.gen(function* () {
        const world = yield* referenceWorld();

        yield* harnessKitIn(world.root, ['settings', 'sync', '--root', world.root, '--config', world.config]).pipe(world.environment);

        const settings = yield* settingsIn(world.root, '.claude/settings.json');

        assert.includeMembers(
          [...(settings.permissions?.deny ?? [])],
          [
            'Edit(/.claude/settings.json)',
            'Bash(kubectl delete*)',
            'Bash(argocd app sync*)',
            'Bash(opsctl k8s secret*)',
            'Bash(bin/rails db:drop*)',
            'Bash(git push --force*)',
            'Bash(git stash drop*)',
            'Bash(git commit --no-verify*)',
            'Bash(gh pr merge*)',
            'Edit(/docs/decisions/**)',
          ],
        );
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
