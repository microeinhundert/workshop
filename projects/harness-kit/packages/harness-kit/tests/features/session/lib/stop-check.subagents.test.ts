import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, withEnvironment, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Option, Ref, Schema } from 'effect';

import { AgentIdSchema, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { recordTouch, sessionTouches } from '#src/features/session/lib/touches.ts';
import { LaunchSchema } from '#src/features/session/model/background-agents.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { checkOf, stopIn, subagentStopIn, touchedRepository } from '#tests/helpers/stop-check-world.ts';

/**
 * Writes a background agent's launch as the transcript line Claude Code records.
 */
const encodeLaunch = Schema.encodeEffect(Schema.fromJsonString(LaunchSchema));

/**
 * The transcript of an agent that launched the agent with the given id in the background, which still runs.
 */
const launching = (agentId: string) => {
  return encodeLaunch({
    toolUseResult: {
      agentId: AgentIdSchema.make(agentId),
      status: 'async_launched',
    },
  });
};

layer(SESSION_STATE_LAYER)('stopCheck at the end of a subagent', (it) => {
  it.effect('judges a subagent that changed a branch and tells it to report again, since its caller reads only its last report', () => {
    return Effect.gen(function* () {
      const { judged, root, state } = yield* touchedRepository;
      const worker = subagentStopIn(root, 'worker-a');
      yield* recordTouch(worker, root);

      const decision = yield* checkOf('lint', state, judged).run(worker);

      assert.deepStrictEqual(
        decision,
        DecisionSchema.cases.BlockStop.make({
          fix: 'Clean up after lint.',
          reason: 'lint sees dirty.\n\nOnce this is cleared, give your whole report again: whoever started you reads only the last one.',
        }),
      );
    }).pipe(withEnvironment({}));
  });

  it.effect('never judges a subagent that changed nothing itself, whatever its session and the other agents changed', () => {
    return Effect.gen(function* () {
      const { judged, root, state } = yield* touchedRepository;
      yield* recordTouch(subagentStopIn(root, 'worker-b'), root);

      const decision = yield* checkOf('lint', state, judged).run(subagentStopIn(root, 'worker-a'));
      const runs = yield* Ref.get(judged);

      assert.deepStrictEqual([decision._tag, runs], ['Allow', 0]);
    }).pipe(withEnvironment({}));
  });

  it.effect('judges the main agent by what its subagents changed, though it changed nothing itself', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        '.git/HEAD': 'ref: refs/heads/main\n',
      });

      const judged = yield* Ref.make(0);
      const state = yield* Ref.make('dirty');
      yield* recordTouch(subagentStopIn(root, 'worker-a'), root);

      const decision = yield* checkOf('lint', state, judged).run(stopIn(root, false));

      assert.strictEqual(decision._tag, 'BlockStop');
    }).pipe(withEnvironment({}));
  });

  it.effect("keeps the session's Touch where the subagent's own cannot be written", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const root = yield* temporaryDirectory({
        '.git/HEAD': 'ref: refs/heads/main\n',
      });

      const outside = yield* temporaryDirectory();
      const session = `${root}/.git/harness-kit/session-1`;

      yield* fileSystem.makeDirectory(session, {
        recursive: true,
      });
      yield* fileSystem.symlink(outside, `${session}/touches.worker-a`);

      const refused = yield* Effect.flip(recordTouch(subagentStopIn(root, 'worker-a'), root));
      const touches = yield* sessionTouches(stopIn(root, false));

      assert.strictEqual(refused._tag, 'StateEntryRefused');
      assert.lengthOf(touches, 1);
    }).pipe(withEnvironment({}));
  });

  it.effect("judges a background subagent, which its session's transcript shows running until it has ended", () => {
    return Effect.gen(function* () {
      const { judged, root, state } = yield* touchedRepository;
      const worker = subagentStopIn(root, 'worker-a');
      yield* recordTouch(worker, root);

      yield* writeFiles(root, {
        'transcript.jsonl': yield* launching('worker-a'),
      });

      const decision = yield* checkOf('lint', state, judged).run(worker);

      assert.strictEqual(decision._tag, 'BlockStop');
    }).pipe(withEnvironment({}));
  });

  it.effect('waits while a background agent runs that the subagent launched itself', () => {
    return Effect.gen(function* () {
      const { judged, root, state } = yield* touchedRepository;
      const worker = subagentStopIn(root, 'worker-a');
      yield* recordTouch(worker, root);

      yield* writeFiles(root, {
        'agent-worker-a.jsonl': yield* launching('helper'),
      });

      const decision = yield* checkOf('lint', state, judged).run(worker);
      const runs = yield* Ref.get(judged);

      assert.deepStrictEqual([decision._tag, runs], ['Allow', 0]);
    }).pipe(withEnvironment({}));
  });

  it.effect('judges a subagent whose stop names no transcript of its own', () => {
    return Effect.gen(function* () {
      const { judged, root, state } = yield* touchedRepository;

      const worker = HookInputSchema.cases.SubagentStop.make({
        ...subagentStopIn(root, 'worker-a'),
        agentTranscriptPath: Option.none(),
      });

      yield* recordTouch(worker, root);

      const decision = yield* checkOf('lint', state, judged).run(worker);

      assert.strictEqual(decision._tag, 'BlockStop');
    }).pipe(withEnvironment({}));
  });

  it.effect('holds each agent for a state on its own, so what a subagent leaves behind still holds the main agent', () => {
    return Effect.gen(function* () {
      const { judged, root, state } = yield* touchedRepository;
      const worker = subagentStopIn(root, 'worker-a');
      yield* recordTouch(worker, root);
      const check = checkOf('lint', state, judged);

      const held = yield* check.run(worker);
      const letGo = yield* check.run(worker);
      const main = yield* check.run(stopIn(root, false));
      const mainAgain = yield* check.run(stopIn(root, true));

      assert.deepStrictEqual([held._tag, letGo._tag, main._tag, mainAgain._tag], ['BlockStop', 'Allow', 'BlockStop', 'Allow']);
    }).pipe(withEnvironment({}));
  });
});
