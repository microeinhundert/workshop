import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { forkUntilSleeping } from '@microeinhundert/test-kit/shared/lib/sleeping-fiber.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Duration, Effect, Fiber, Layer, Option, Result, type Schema } from 'effect';
import { TestClock } from 'effect/testing';

import { configuredAdapterLayer } from '#src/features/config/lib/configured-adapters.ts';
import { configuredPolicies } from '#src/features/config/lib/policy-source.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import type { ConfigAdapters } from '#src/features/config/model/config-adapters.ts';
import { Forge } from '#src/features/forge/model/forge.ts';
import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { hookInputOf, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { inProject } from '#tests/helpers/config-files.ts';
import { fixtureExecutable } from '#tests/helpers/fixture-executables.ts';
import { TEST_CONFIG } from '#tests/helpers/jira-http.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { STAND_IN_CONSTRUCTORS } from '#tests/helpers/stand-in-constructors.ts';

/**
 * A tracker executable that lists `capabilities` and `whoami` and answers `whoami` as Ada.
 */
const ADA_TRACKER = unindent`
  cat > /dev/null
  case "$1" in
    capabilities) printf '{"protocol":1,"output":{"operations":["capabilities","whoami"],"key_pattern":"T-[0-9]+","issue_url_template":"https://t.example/{key}","mcp_write_tools":[],"cli_write_patterns":[],"create_patterns":[]}}' ;;
    whoami) printf '{"protocol":1,"output":{"account_id":"u-1","name":"Ada"}}' ;;
  esac
`;

/**
 * An external Policy's executable that denies every call it decides.
 */
const DENYING_POLICY = `cat > /dev/null; printf '{"protocol":1,"output":{"decision":{"_tag":"Deny","reason":"The guard refuses it.","fix":"Ask first."}}}'`;

/**
 * A project whose `harness.config.json` names the given adapters and Policy entries.
 */
const projectWith = (adapters: Schema.Json, policies: Schema.Json = []) => {
  return temporaryDirectory({
    'harness.config.json': {
      adapters,
      policies,
    },
  });
};

/**
 * Runs an effect on the adapters of the configuration of the project in the given folder.
 */
const onAdaptersOf = Effect.fnUntraced(function* <Success, Failure>(root: string, use: Effect.Effect<Success, Failure, ConfigAdapters | Forge | Tracker>) {
  const context = yield* Option.none<string>().pipe(configuredAdapterLayer, Layer.build, inProject(root));

  return yield* Effect.provideContext(use, context);
});

layer(SESSION_STATE_LAYER)('Configured adapters', (it) => {
  it.effect('runs the executable the configuration names as its tracker', () => {
    return Effect.gen(function* () {
      const tracker = yield* fixtureExecutable(ADA_TRACKER);

      const root = yield* projectWith({
        tracker: {
          executable: tracker.executable,
          timeoutMillis: 5000,
        },
      });

      const person = yield* onAdaptersOf(
        root,
        Effect.flatMap(Effect.service(Tracker), (port) => {
          return port.whoami({});
        }),
      );

      assert.deepStrictEqual(person, {
        accountId: 'u-1',
        name: 'Ada',
      });
    });
  });

  it.effect('gives the configuration’s Policies the tracker its executable answers', () => {
    return Effect.gen(function* () {
      const tracker = yield* fixtureExecutable(ADA_TRACKER);

      const root = yield* projectWith(
        {
          tracker: {
            executable: tracker.executable,
          },
        },
        [
          {
            id: 'account',
            use: 'tracker-account',
          },
        ],
      );

      const list = yield* configuredPolicies(STAND_IN_CONSTRUCTORS, Option.none()).pipe(inProject(root));
      const verdict = yield* dispatchHook(list.policies, hookInputOf('SessionStart'));

      assert.deepStrictEqual(verdict.context, Option.some('The tracker knows you as Ada.'));
    });
  });

  it.effect('runs an external Policy whose executable the configuration names as an adapter', () => {
    return Effect.gen(function* () {
      const guard = yield* fixtureExecutable(DENYING_POLICY);

      const root = yield* projectWith(
        {
          guard: {
            executable: guard.executable,
          },
        },
        [
          {
            id: 'guard',
            options: {
              adapter: 'guard',
              events: ['PreToolUse'],
              tools: ['Bash'],
            },
            use: 'external',
          },
        ],
      );

      const list = yield* configuredPolicies(BUILT_IN_CONSTRUCTORS, Option.none()).pipe(inProject(root));
      const verdict = yield* dispatchHook(list.policies, preToolUse('git push'));

      assert.deepStrictEqual(verdict.denial, Option.some('The guard refuses it.\nFix: Ask first.'));
    });
  });

  it.effect('denies by its closed fail mode an external Policy whose adapter is not configured, naming it', () => {
    return Effect.gen(function* () {
      const root = yield* projectWith({}, [
        {
          id: 'guard',
          options: {
            adapter: 'guard',
            events: ['PreToolUse'],
          },
          use: 'external',
        },
      ]);

      const list = yield* configuredPolicies(BUILT_IN_CONSTRUCTORS, Option.none()).pipe(inProject(root));
      const verdict = yield* dispatchHook(list.policies, preToolUse('git push'));

      assert.include(Option.getOrElse(verdict.denial, String), 'no executable adapter named guard is configured');
    });
  });

  it.effect('gives the GitHub forge and the GitHub Issues tracker the configuration chooses', () => {
    return Effect.gen(function* () {
      const root = yield* projectWith({
        forge: {
          options: {
            repository: 'acme/app',
          },
          use: 'github',
        },
        tracker: {
          options: {
            repository: 'acme/app',
          },
          use: 'github',
        },
      });

      const [classified, capabilities] = yield* onAdaptersOf(
        root,
        Effect.gen(function* () {
          const forge = yield* Forge;
          const tracker = yield* Tracker;

          return yield* Effect.all(
            [
              forge.classifyCommand({
                argv: ['gh', 'pr', 'merge', '12'],
              }),
              tracker.capabilities({}),
            ],
            {
              concurrency: 1,
            },
          );
        }),
      );

      assert.deepStrictEqual([classified.kind, capabilities.issueUrlTemplate], ['merge', 'https://github.com/acme/app/issues/{key}']);
    });
  });

  it.effect('gives the Jira tracker the configuration chooses', () => {
    return Effect.gen(function* () {
      const root = yield* projectWith({
        tracker: {
          options: TEST_CONFIG,
          use: 'jira',
        },
      });

      const capabilities = yield* onAdaptersOf(
        root,
        Effect.flatMap(Effect.service(Tracker), (port) => {
          return port.capabilities({});
        }),
      );

      assert.include(capabilities.issueUrlTemplate, TEST_CONFIG.site);
    });
  });

  it.effect('fails every call of a contract the configuration names no adapter for, naming the missing adapter', () => {
    return Effect.gen(function* () {
      const root = yield* projectWith({});

      const failure = yield* onAdaptersOf(
        root,
        Effect.flatMap(Effect.service(Forge), (port) => {
          return Effect.flip(port.repoGet({}));
        }),
      );

      assert.strictEqual(failure._tag, 'ExternalSetupFailed');
      assert.include(failure.message, 'forge repo_get: setup failed: no forge is configured; name one as `adapters.forge`');
    });
  });

  it.effect('refuses a configuration that chooses a built-in adapter for a contract it does not answer, or with options it cannot read', () => {
    return Effect.gen(function* () {
      const root = yield* projectWith({
        forge: {
          options: {},
          use: 'jira',
        },
        tracker: {
          options: {
            repository: 'not a repository',
          },
          use: 'github',
        },
      });

      const failure = yield* Effect.flip(onAdaptersOf(root, Effect.service(Tracker)));

      assert.strictEqual(failure._tag, 'ConfigInvalid');
      assert.include(failure.message, 'the adapter forge uses jira, which is no forge; the forge may use github');
      assert.include(failure.message, 'the options of the github tracker adapter do not decode');
    });
  });

  it.effect('times an external Policy out by its own decide timeout, so the call’s ExternalTimedOut answers a slow executable', () => {
    return Effect.gen(function* () {
      const guard = yield* fixtureExecutable('cat > /dev/null; exec sleep 5');

      const root = yield* projectWith(
        {
          guard: {
            executable: guard.executable,
            timeoutMillis: 60_000,
          },
        },
        [
          {
            id: 'guard',
            options: {
              adapter: 'guard',
              events: ['PreToolUse'],
              timeoutMillis: 300,
            },
            use: 'external',
          },
        ],
      );

      const list = yield* configuredPolicies(BUILT_IN_CONSTRUCTORS, Option.none()).pipe(inProject(root));

      const timeouts = Array.filterMap(list.policies, (policy) => {
        if (policy.id !== 'guard') {
          return Result.failVoid;
        }

        return Result.succeed(policy.timeout.pipe(Duration.toMillis));
      });

      const dispatch = yield* forkUntilSleeping(dispatchHook(list.policies, preToolUse('git push')), Duration.millis(300));

      yield* TestClock.adjust(Duration.millis(300));
      const verdict = yield* Fiber.join(dispatch);

      assert.deepStrictEqual(timeouts, [2300]);
      assert.include(Option.getOrElse(verdict.denial, String), 'decide: no answer within 300ms');
    });
  });
});
