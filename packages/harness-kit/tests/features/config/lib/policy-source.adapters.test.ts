import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Context, Duration, Effect, FileSystem, Function, Layer, Option, Path, Ref, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { forgeLayer, trackerLayer } from '#src/features/config/lib/adapter-layers.ts';
import { configuredPolicies, readyPolicies, type SourceServices } from '#src/features/config/lib/policy-source.ts';
import { ConfigAdapters } from '#src/features/config/model/config-adapters.ts';
import type { ConstructorServices } from '#src/features/config/model/policy-constructor.ts';
import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { hookInputOf } from '#src/features/testing/lib/hook-payloads.ts';
import { AccountIdSchema } from '#src/features/tracker/model/tracker-records.ts';
import { Tracker, type TrackerPort } from '#src/features/tracker/model/tracker.ts';
import { callFailureFields, ExternalSetupFailed } from '#src/shared/model/protocol-failures.ts';
import { inProject } from '#tests/helpers/config-files.ts';
import { fixtureExecutable, fixtureRecord } from '#tests/helpers/fixture-executables.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { STAND_IN_CONSTRUCTORS } from '#tests/helpers/stand-in-constructors.ts';

/**
 * A tracker executable that logs each operation to the file `calls` of its folder and creates issue T-9.
 */
const WRITABLE_TRACKER = unindent`
  cat > /dev/null
  echo "$1" >> "$(dirname "$0")/calls"
  case "$1" in
    capabilities) printf '{"protocol":1,"output":{"operations":["capabilities","create_issue"],"key_pattern":"T-[0-9]+","issue_url_template":"https://t.example/{key}","mcp_write_tools":[],"cli_write_patterns":[],"create_patterns":[]}}' ;;
    create_issue) printf '{"protocol":1,"output":{"key":"T-9","url":"https://t.example/T-9"}}' ;;
  esac
`;

/**
 * The services a policy source runs on, from the suite's layer.
 */
const sourceServices = Effect.map(Effect.context<SourceServices>(), Context.pick(ChildProcessSpawner.ChildProcessSpawner, FileSystem.FileSystem, Path.Path, SessionState));

/**
 * A Policy that gives the tracker's account as context at a session start.
 */
const ACCOUNT_POLICY: Policy<ConstructorServices> = {
  events: ['SessionStart'],
  failMode: 'open',
  id: PolicyIdSchema.make('account'),
  run: () => {
    return Tracker.use((tracker) => {
      return tracker.whoami({});
    }).pipe(
      Effect.map((person) => {
        return DecisionSchema.cases.Context.make({
          text: `The tracker knows you as ${person.name}.`,
        });
      }),
    );
  },
  timeout: Duration.seconds(5),
};

/**
 * The text of the context a Verdict gives, or nothing.
 */
const contextOf = (context: Option.Option<string>) => {
  return Option.getOrElse(context, Function.constant(''));
};

/**
 * The context a session start gets from the stand-in `tracker-writer` of a project whose tracker is the given
 * executable, with the given adapter access, and the operations the executable ran.
 */
const writerContext = Effect.fn('writerContext')(function* (access: 'read-only' | 'read-write') {
  const tracker = yield* fixtureExecutable(WRITABLE_TRACKER);

  const root = yield* temporaryDirectory({
    'harness.config.json': {
      adapters: {
        tracker: {
          executable: tracker.executable,
        },
      },
      policies: [
        {
          id: 'writer',
          use: 'tracker-writer',
        },
      ],
    },
  });

  const list = yield* configuredPolicies(STAND_IN_CONSTRUCTORS, Option.none(), access).pipe(inProject(root));
  const verdict = yield* dispatchHook(list.policies, hookInputOf('SessionStart'));
  const calls = yield* fixtureRecord(tracker, 'calls').pipe(Effect.orElseSucceed(Function.constant('')));

  return [contextOf(verdict.context), Array.filter(String.split(calls, '\n'), String.isNonEmpty)];
}, Effect.scoped);

layer(SESSION_STATE_LAYER)('Policy source adapters', (it) => {
  it.effect('keeps an adapter that holds a resource open while the Policies run in the caller’s scope, and releases it after', () => {
    return Effect.gen(function* () {
      const open = yield* Ref.make(false);
      const unconfigured = yield* Effect.map(Layer.build(trackerLayer([])), Context.get(Tracker));

      /**
       * The account, while the tracker's layer is open.
       */
      const whoami: TrackerPort['whoami'] = () => {
        return Effect.flatMap(Ref.get(open), (isOpen) => {
          if (!isOpen) {
            return Effect.fail(ExternalSetupFailed.make(callFailureFields('tracker', 'whoami', 'setup failed: the tracker was released')));
          }

          return Effect.succeed({
            accountId: AccountIdSchema.make('u-1'),
            name: 'Ada',
          });
        });
      };

      const held: TrackerPort = {
        ...unconfigured,
        whoami,
      };

      const heldTracker = Layer.effect(
        Tracker,
        Effect.acquireRelease(Effect.as(Ref.set(open, true), Tracker.of(held)), () => {
          return Ref.set(open, false);
        }),
      );

      const adapters = Layer.mergeAll(
        forgeLayer([]),
        heldTracker,
        Layer.succeed(
          ConfigAdapters,
          ConfigAdapters.of({
            adapters: [],
          }),
        ),
      );

      const services = yield* sourceServices;

      const verdict = yield* Effect.scoped(
        Effect.gen(function* () {
          const policies = yield* readyPolicies(
            {
              files: [],
              packageManager: Option.none(),
              policies: [ACCOUNT_POLICY],
            },
            services,
            adapters,
          );

          return yield* dispatchHook(policies, hookInputOf('SessionStart'));
        }),
      );

      const stillOpen = yield* Ref.get(open);

      assert.deepStrictEqual([contextOf(verdict.context), stillOpen], ['The tracker knows you as Ada.', false]);
    });
  });

  it.effect('lets a Policy write to the tracker in a hook, and refuses every write without running it under explain’s read-only access', () => {
    return Effect.gen(function* () {
      const hook = yield* writerContext('read-write');
      const explain = yield* writerContext('read-only');

      assert.deepStrictEqual(
        [hook, explain],
        [
          ['Created T-9.', ['capabilities', 'create_issue']],
          ['', []],
        ],
      );
    });
  });
});
