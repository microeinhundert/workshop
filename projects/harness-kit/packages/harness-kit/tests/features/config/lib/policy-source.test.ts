import { assert, layer } from '@effect/vitest';
import { CONFIG_LOAD_DEADLINE } from '@microeinhundert/kit-foundation';
import { forkUntilSleeping, HANGING_MODULE, moduleStarted, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Fiber, Function, Layer, Option } from 'effect';
import { TestClock } from 'effect/testing';

import { configuredPolicies, PolicySource } from '#src/features/config/lib/policy-source.ts';
import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import type { HookPolicyList } from '#src/features/hook/model/hook-policies.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { inProject } from '#tests/helpers/config-files.ts';
import { managerCheckout } from '#tests/helpers/package-manager-checkouts.ts';
import { sessionNotice } from '#tests/helpers/protected-project.ts';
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
 * The Policies of a broken configuration.
 */
const BROKEN = ['harness-config-notice'];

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
              use: 'package-manager-notice',
            },
          ],
        },
      });

      const list = yield* configuredPolicies(STAND_IN_CONSTRUCTORS, Option.none()).pipe(inProject(root));
      const notice = yield* sessionNotice(list).pipe(inProject(root));

      assert.strictEqual(notice, 'installs with bun install --frozen-lockfile');
    });
  });

  it.effect('gives the broken configuration Policies when no configuration is found', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const list = yield* configuredPolicies(STAND_IN_CONSTRUCTORS, Option.none()).pipe(inProject(root));

      const notice = yield* sessionNotice(list);

      assert.deepStrictEqual(idsOf(list), BROKEN);
      assert.include(notice, 'No harness configuration was found');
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

      const notice = yield* sessionNotice(list);

      assert.deepStrictEqual(idsOf(list), BROKEN);
      assert.include(notice, 'the constructor is broken');
    });
  });

  it.effect('gives the broken configuration Policies when the configuration does not load within the deadline', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'harness.config.ts': HANGING_MODULE,
      });

      const fiber = yield* forkUntilSleeping(configuredPolicies(STAND_IN_CONSTRUCTORS, Option.none()).pipe(inProject(root)), CONFIG_LOAD_DEADLINE);

      yield* moduleStarted(root);
      yield* TestClock.adjust(CONFIG_LOAD_DEADLINE);
      const list = yield* Fiber.join(fiber);

      const notice = yield* sessionNotice(list);

      assert.deepStrictEqual(idsOf(list), BROKEN);
      assert.include(notice, 'it did not load within 5s');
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

        assert.deepStrictEqual(idsOf(list), ['touches']);
      });
    });
  });
});
