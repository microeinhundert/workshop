import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Array, Duration, Effect, Fiber, Function, Layer, Option } from 'effect';
import { TestClock } from 'effect/testing';

import { CONFIG_LOAD_DEADLINE, configuredPolicies, PolicySource } from '#src/features/config/lib/policy-source.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { HookPolicyList } from '#src/features/hook/model/hook-policies.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { inProject } from '#tests/helpers/config-files.ts';
import { managerCheckout } from '#tests/helpers/package-manager-checkouts.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { STAND_IN_CONSTRUCTORS } from '#tests/helpers/stand-in-constructors.ts';

/**
 * The ids of the given Policies.
 */
const idsOf = (list: HookPolicyList) => {
  return Array.map(list.policies, (policy) => {
    return policy.id;
  });
};

/**
 * What the given Policies answer a Bash call that writes: the denial's text, if any.
 */
const denialOf = Effect.fn('denialOf')(function* (list: HookPolicyList) {
  const verdict = yield* dispatchHook(list.policies, preToolUse('rm -rf build'));

  return Option.getOrElse(verdict.denial, Function.constant(''));
});

/**
 * How long the test waits on the real clock between two advances of the test clock, while the configuration is looked
 * up on the real file system.
 */
const POLL_INTERVAL = Duration.millis(5);

/**
 * Advances the test clock past the load deadline again and again: the deadline starts only once the configuration has
 * been found on the real file system, which takes an unknown time, so one advance could come too early. Raced against
 * the fiber that waits for the deadline, it stops as soon as that fiber ends.
 */
const advancing = TestClock.adjust(CONFIG_LOAD_DEADLINE).pipe(Effect.andThen(POLL_INTERVAL.pipe(Effect.sleep, TestClock.withLive)), Effect.forever);

/**
 * The Policies of a broken configuration.
 */
const BROKEN = ['harness-config', 'harness-config-notice'];

layer(SESSION_STATE_LAYER)('Policy source', (it) => {
  it.effect('gives the configured Policies of a configuration that loads', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'harness.config.json': {
          policies: [
            {
              id: 'guard',
              options: {
                deny: ['rm -rf'],
              },
              use: 'deny-commands',
            },
          ],
        },
      });

      const list = yield* configuredPolicies(STAND_IN_CONSTRUCTORS, Option.none()).pipe(inProject(root));

      const denial = yield* denialOf(list);

      assert.deepStrictEqual([idsOf(list), denial], [['guard'], 'rm -rf build is denied.\nFix: Run another command.']);
    });
  });

  it.effect('gives its Policies the configuration’s packageManager in place of the detected one', () => {
    return Effect.gen(function* () {
      const root = yield* managerCheckout('pnpm', {
        'harness.config.json': {
          packageManager: 'bun',
          policies: [
            {
              id: 'package-manager',
              options: {
                preset: 'package-manager',
              },
              use: 'command-policy',
            },
          ],
        },
      });

      const list = yield* configuredPolicies(BUILT_IN_CONSTRUCTORS, Option.none()).pipe(inProject(root));

      const denials = yield* Effect.forEach(
        ['pnpm add left-pad', 'bun add left-pad'],
        (command) => {
          const input = HookInputSchema.cases.PreToolUse.make({
            ...preToolUse(command),
            cwd: root,
          });

          return dispatchHook(list.policies, input).pipe(
            inProject(root),
            Effect.map((verdict) => {
              return Option.isSome(verdict.denial);
            }),
          );
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(denials, [true, false]);
    });
  });

  it.effect('gives the broken configuration Policies when no configuration is found', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const list = yield* configuredPolicies(STAND_IN_CONSTRUCTORS, Option.none()).pipe(inProject(root));

      const denial = yield* denialOf(list);

      assert.deepStrictEqual(idsOf(list), BROKEN);
      assert.include(denial, 'No harness configuration was found');
    });
  });

  it.effect('gives the broken configuration Policies when a constructor dies', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'harness.config.json': {
          policies: [
            {
              id: 'broken',
              use: 'throwing',
            },
          ],
        },
      });

      const list = yield* configuredPolicies(STAND_IN_CONSTRUCTORS, Option.none()).pipe(inProject(root));

      const denial = yield* denialOf(list);

      assert.deepStrictEqual(idsOf(list), BROKEN);
      assert.include(denial, 'the constructor is broken');
    });
  });

  it.effect('gives the broken configuration Policies when the configuration does not load within the deadline', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'harness.config.ts': 'await new Promise(() => {});\nexport default { policies: [] };\n',
      });

      const fiber = yield* configuredPolicies(STAND_IN_CONSTRUCTORS, Option.none()).pipe(inProject(root), Effect.forkChild);
      const list = yield* Effect.race(Fiber.join(fiber), advancing);

      const denial = yield* denialOf(list);

      assert.deepStrictEqual(idsOf(list), BROKEN);
      assert.include(denial, 'it did not load within 5s');
    });
  });

  it.layer(PolicySource.layerNoDeps.pipe(Layer.provide(SESSION_STATE_LAYER)))((withSource) => {
    withSource.effect("reads the configuration through its layer, followed by the kit's own Policies", () => {
      return Effect.gen(function* () {
        const root = yield* temporaryDirectory({
          'harness.config.json': {
            policies: [],
          },
        });

        const policySource = yield* PolicySource;

        const list = yield* policySource.policiesFor(Option.none()).pipe(inProject(root));

        assert.deepStrictEqual(idsOf(list), ['self-protection', 'hook-bypass', 'touches']);
      });
    });
  });
});
