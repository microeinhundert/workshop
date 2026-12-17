import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { Array, Context, Duration, Effect, FileSystem, Function, Number, Option, Ref, Schema } from 'effect';

import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { AgentIdSchema, HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema, providePolicy } from '#src/features/hook/model/policy.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { stopCheck } from '#src/features/session/lib/stop-check.ts';
import { recordTouch } from '#src/features/session/lib/touches.ts';
import { LaunchSchema, NoticeSchema } from '#src/features/session/model/background-agents.ts';
import { hookInputOf } from '#src/features/testing/lib/hook-payloads.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * Writes a background agent's launch as the transcript line Claude Code records.
 */
const encodeLaunch = Schema.encodeEffect(Schema.fromJsonString(LaunchSchema));

/**
 * Writes a background agent's completion notice as the transcript line Claude Code records.
 */
const encodeNotice = Schema.encodeEffect(Schema.fromJsonString(NoticeSchema));

/**
 * The services a stop check runs on.
 */
type StopServices = FileSystem.FileSystem | SessionState;

/**
 * A `Stop` in the given working copy, after a stop hook blocked the last stop or not.
 */
const stopIn = (root: string, stopHookActive: boolean) => {
  return HookInputSchema.cases.Stop.make({
    agentId: Option.none(),
    agentType: Option.none(),
    cwd: root,
    lastAssistantMessage: Option.none(),
    sessionId: SessionIdSchema.make('session-1'),
    stopHookActive,
    transcriptPath: `${root}/transcript.jsonl`,
  });
};

/**
 * A stop of the main agent.
 */
type StopCall = typeof HookInputSchema.cases.Stop.Type;

/**
 * What the stand-in check named `name` objects to while the state in the given reference is not `clean`, counting how
 * often it judged.
 */
const judgeWith = Effect.fnUntraced(function* (name: string, state: Ref.Ref<string>, judged: Ref.Ref<number>) {
  yield* Ref.update(judged, Number.increment);

  const current = yield* Ref.get(state);

  return Option.liftPredicate(
    {
      fix: `Clean up after ${name}.`,
      reason: `${name} sees ${current}.`,
      state: current,
    },
    () => {
      return current !== 'clean';
    },
  );
});

/**
 * A stand-in stop check, named `name`, that objects while the state in the given reference is not `clean`, and
 * counts how often it judged.
 */
const checkOf = (name: string, state: Ref.Ref<string>, judged: Ref.Ref<number>) => {
  const run = stopCheck({
    id: PolicyIdSchema.make(name),
    judge: () => {
      return judgeWith(name, state, judged);
    },
  });

  return {
    events: ['Stop'],
    failMode: 'open',
    id: PolicyIdSchema.make(name),
    run,
    timeout: Duration.seconds(5),
  } as const satisfies Policy<StopServices>;
};

/**
 * A repository on `main`, touched by the session, and the stop checks' shared stand-in state.
 */
const touchedRepository = Effect.gen(function* () {
  const root = yield* temporaryDirectory({
    '.git/HEAD': 'ref: refs/heads/main\n',
    'transcript.jsonl': '',
  });

  yield* recordTouch(stopIn(root, false), root);

  return {
    judged: yield* Ref.make(0),
    root,
    state: yield* Ref.make('dirty'),
  };
});

/**
 * The Verdict the given Policies merge to at a stop, each run with the services of the test.
 */
const stopAnswer = Effect.fnUntraced(function* (policies: readonly Policy<StopServices>[], input: StopCall) {
  const services = yield* Effect.map(Effect.context<StopServices>(), Context.pick(FileSystem.FileSystem, SessionState));

  const provided = Array.map(policies, (policy) => {
    return providePolicy(policy, services);
  });

  return yield* dispatchHook(provided, input);
});

layer(SESSION_STATE_LAYER)('stopCheck', (it) => {
  it.effect('the stop checks of one hook call read the transcript once between them', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { judged, root, state } = yield* touchedRepository;
      const reads = yield* Ref.make(0);
      const input = stopIn(root, false);

      const counting: FileSystem.FileSystem = {
        ...fileSystem,
        readFileString: (file, encoding) => {
          return Effect.andThen(Ref.update(reads, file === input.transcriptPath ? Number.increment : Function.identity), fileSystem.readFileString(file, encoding));
        },
      };

      const checks = Array.map(['lint', 'references', 'status', 'tests', 'work'], (name) => {
        return checkOf(name, state, judged);
      });

      yield* stopAnswer(checks, input).pipe(Effect.provideService(FileSystem.FileSystem, counting));
      const runs = yield* Ref.get(judged);
      const read = yield* Ref.get(reads);

      assert.deepStrictEqual([runs, read], [5, 1]);
    }).pipe(withEnvironment({}));
  });

  it.effect('a session with no Touch is never blocked at Stop, and its check never runs', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        '.git/HEAD': 'ref: refs/heads/main\n',
      });

      const judged = yield* Ref.make(0);
      const state = yield* Ref.make('dirty');
      const check = checkOf('lint', state, judged);

      const decision = yield* check.run(stopIn(root, false));
      const runs = yield* Ref.get(judged);

      assert.deepStrictEqual(decision, DecisionSchema.cases.Allow.make({}));
      assert.strictEqual(runs, 0);
    }).pipe(withEnvironment({}));
  });

  it.effect('blocks once per state: the same state blocks once, a new state blocks again', () => {
    return Effect.gen(function* () {
      const { judged, root, state } = yield* touchedRepository;
      const check = checkOf('lint', state, judged);

      const first = yield* check.run(stopIn(root, false));
      const again = yield* check.run(stopIn(root, true));
      yield* Ref.set(state, 'dirtier');
      const changed = yield* check.run(stopIn(root, true));

      assert.deepStrictEqual(
        first,
        DecisionSchema.cases.BlockStop.make({
          fix: 'Clean up after lint.',
          reason: 'lint sees dirty.',
        }),
      );
      assert.deepStrictEqual(again, DecisionSchema.cases.Allow.make({}));
      assert.deepStrictEqual(
        changed,
        DecisionSchema.cases.BlockStop.make({
          fix: 'Clean up after lint.',
          reason: 'lint sees dirtier.',
        }),
      );
    }).pipe(withEnvironment({}));
  });

  it.effect('a passing check forgets its block, so the state it blocked on blocks again when it comes back', () => {
    return Effect.gen(function* () {
      const { judged, root, state } = yield* touchedRepository;
      const check = checkOf('lint', state, judged);

      yield* check.run(stopIn(root, false));
      yield* Ref.set(state, 'clean');
      const passed = yield* check.run(stopIn(root, true));
      yield* Ref.set(state, 'dirty');
      const back = yield* check.run(stopIn(root, false));

      assert.strictEqual(passed._tag, 'Allow');
      assert.strictEqual(back._tag, 'BlockStop');
    }).pipe(withEnvironment({}));
  });

  it.effect('stop_hook_active set by another Stop hook still blocks, and after this check’s own block passes', () => {
    return Effect.gen(function* () {
      const { judged, root, state } = yield* touchedRepository;
      const lint = checkOf('lint', state, judged);
      const references = checkOf('references', state, judged);

      const lintFirst = yield* lint.run(stopIn(root, false));
      const referencesAfterLint = yield* references.run(stopIn(root, true));
      const lintAfterOwnBlock = yield* lint.run(stopIn(root, true));

      assert.strictEqual(lintFirst._tag, 'BlockStop');
      assert.strictEqual(referencesAfterLint._tag, 'BlockStop');
      assert.strictEqual(lintAfterOwnBlock._tag, 'Allow');
    }).pipe(withEnvironment({}));
  });

  it.effect('several checks each keep their own marker: both block on one stop, neither blocks the next', () => {
    return Effect.gen(function* () {
      const { judged, root, state } = yield* touchedRepository;
      const policies = [checkOf('lint', state, judged), checkOf('work-saved', state, judged)];

      const first = yield* stopAnswer(policies, stopIn(root, false));
      const second = yield* stopAnswer(policies, stopIn(root, true));

      assert.deepStrictEqual(first.stopBlock, Option.some('lint sees dirty.\nFix: Clean up after lint.\n\nwork-saved sees dirty.\nFix: Clean up after work-saved.'));
      assert.deepStrictEqual(second.stopBlock, Option.none());
    }).pipe(withEnvironment({}));
  });

  it.effect('waits while a background agent runs, without marking the state, and checks again at the next stop', () => {
    return Effect.gen(function* () {
      const { judged, root, state } = yield* touchedRepository;
      const fileSystem = yield* FileSystem.FileSystem;
      const check = checkOf('lint', state, judged);

      const launch = yield* encodeLaunch({
        toolUseResult: {
          agentId: AgentIdSchema.make('agent-7'),
          status: 'async_launched',
        },
      });

      yield* fileSystem.writeFileString(`${root}/transcript.jsonl`, launch);
      const waiting = yield* check.run(stopIn(root, false));

      const notice = yield* encodeNotice({
        attachment: {
          prompt: '<task-notification>\n<task-id>agent-7</task-id>\n<status>completed</status>\n</task-notification>',
          type: 'queued_command',
        },
        type: 'attachment',
      });

      yield* fileSystem.writeFileString(`${root}/transcript.jsonl`, `${launch}\n${notice}\n`);
      const finished = yield* check.run(stopIn(root, true));

      assert.strictEqual(waiting._tag, 'Allow');
      assert.strictEqual(finished._tag, 'BlockStop');
    }).pipe(withEnvironment({}));
  });

  it.effect('a missing transcript runs the check', () => {
    return Effect.gen(function* () {
      const { judged, root, state } = yield* touchedRepository;
      const fileSystem = yield* FileSystem.FileSystem;
      const check = checkOf('lint', state, judged);

      yield* fileSystem.remove(`${root}/transcript.jsonl`);
      const decision = yield* check.run(stopIn(root, false));

      assert.strictEqual(decision._tag, 'BlockStop');
    }).pipe(withEnvironment({}));
  });

  it.effect('a planted symlink at the marker is no marker: the check fails by its fail mode and writes nothing through it', () => {
    return Effect.gen(function* () {
      const { judged, root, state } = yield* touchedRepository;
      const fileSystem = yield* FileSystem.FileSystem;

      const target = yield* temporaryDirectory({
        'target.txt': 'untouched',
      });

      const check = checkOf('lint', state, judged);

      yield* fileSystem.makeDirectory(`${root}/.git/harness-kit/session-1/stop`);
      yield* fileSystem.symlink(`${target}/target.txt`, `${root}/.git/harness-kit/session-1/stop/lint`);
      const failure = yield* Effect.flip(check.run(stopIn(root, true)));
      const targetText = yield* fileSystem.readFileString(`${target}/target.txt`);

      assert.strictEqual(failure._tag, 'StateEntryRefused');
      assert.strictEqual(targetText, 'untouched');
    }).pipe(withEnvironment({}));
  });

  it.effect('allows every event but a stop', () => {
    return Effect.gen(function* () {
      const { judged, state } = yield* touchedRepository;
      const check = checkOf('lint', state, judged);

      const decision = yield* check.run(hookInputOf('PostToolUse'));

      assert.strictEqual(decision._tag, 'Allow');
    }).pipe(withEnvironment({}));
  });
});
