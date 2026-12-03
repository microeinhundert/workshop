import { NodeFileSystem, NodePath } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Fiber, Layer, Predicate, Ref, Sink, Stream } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { exitStatusOf } from '#tests/helpers/exit-status.ts';
import { GH_DEADLINE, IssueStates } from '#tooling/coverage-matrix/issue-states.ts';

/**
 * What a fake run of GitHub's CLI prints and how it ends.
 */
interface FakeRun {
  readonly exitCode: Effect.Effect<ChildProcessSpawner.ExitCode>;
  readonly stderr: Stream.Stream<Uint8Array>;
  readonly stdout: Stream.Stream<Uint8Array>;
}

/**
 * A run that prints the given text on standard output and standard error and exits with the given code.
 */
const finishedRun = (stdout: string, stderr: string, exitCode: number): FakeRun => {
  return {
    exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(exitCode)),
    stderr: Stream.encodeText(Stream.make(stderr)),
    stdout: Stream.encodeText(Stream.make(stdout)),
  };
};

/**
 * A run that never answers.
 */
const HANGING_RUN: FakeRun = {
  exitCode: Effect.never,
  stderr: Stream.never,
  stdout: Stream.never,
};

/**
 * The command line of a command, as one line of text.
 */
const commandLineOf = (command: ChildProcess.Command) => {
  if (!ChildProcess.isStandardCommand(command)) {
    return 'a piped command';
  }

  return Array.join([command.command, ...Array.map(command.args, globalThis.String)], ' ');
};

/**
 * A spawner that hands out the given run for every command and records the command line of each.
 */
const fakeSpawner = (run: FakeRun, commandLines: Ref.Ref<readonly string[]>) => {
  return ChildProcessSpawner.make((command) => {
    const handle = ChildProcessSpawner.makeHandle({
      all: Stream.empty,
      exitCode: run.exitCode,
      exitStatus: exitStatusOf(run.exitCode),
      getInputFd: () => {
        return Sink.drain;
      },
      getOutputFd: () => {
        return Stream.empty;
      },
      isRunning: Effect.succeed(false),
      kill: () => {
        return Effect.void;
      },
      pid: ChildProcessSpawner.ProcessId(1),
      stderr: run.stderr,
      stdin: Sink.drain,
      stdout: run.stdout,
      unref: Effect.succeed(Effect.void),
    });

    return Effect.as(Ref.update(commandLines, Array.append(commandLineOf(command))), handle);
  });
};

/**
 * The issue states `IssueStates` builds (`IssueStates.layerNoDeps` is this, as a layer) on a spawner that hands out the given
 * run, for the repository of the package's real manifest.
 */
const issueStatesFrom = Effect.fn('issueStatesFrom')(function* (run: FakeRun, commandLines: Ref.Ref<readonly string[]>) {
  return yield* Effect.provideService(IssueStates.make, ChildProcessSpawner.ChildProcessSpawner, fakeSpawner(run, commandLines));
});

/**
 * The failure of reading an issue's state from the given run.
 */
const failureFrom = Effect.fn('failureFrom')(function* (run: FakeRun) {
  const commandLines = yield* Ref.make<readonly string[]>([]);
  const issueStates = yield* issueStatesFrom(run, commandLines);

  return yield* Effect.flip(issueStates.stateOf(664));
});

layer(Layer.merge(NodeFileSystem.layer, NodePath.layer))('Issue states', (it) => {
  it.effect('read the state of an issue of the manifest repository through gh api', () => {
    return Effect.gen(function* () {
      const commandLines = yield* Ref.make<readonly string[]>([]);
      const issueStates = yield* issueStatesFrom(finishedRun('closed\n', '', 0), commandLines);
      const state = yield* issueStates.stateOf(664);
      const ran = yield* Ref.get(commandLines);

      assert.strictEqual(state, 'closed');
      assert.match(Array.join(ran, '\n'), /^gh api repos\/[^/\s]+\/[^/\s]+\/issues\/664 --jq \.state$/u);
    });
  });

  it.effect('fail with what gh wrote, and an error that holds it, when gh exits with another code than 0', () => {
    return Effect.gen(function* () {
      const failure = yield* failureFrom(finishedRun('', 'HTTP 404: Not Found\n', 1));

      assert.strictEqual(failure.message, 'The state of issue #664 could not be read through gh: HTTP 404: Not Found');
      assert.deepStrictEqual(failure.cause, new Error('gh exited with 1: HTTP 404: Not Found'));
    });
  });

  it.effect('fail when gh prints no state of an issue', () => {
    return Effect.gen(function* () {
      const failure = yield* failureFrom(finishedRun('reopened\n', '', 0));

      assert.include(failure.message, 'The state of issue #664 could not be read through gh: ');
      assert.isTrue(Predicate.isTagged(failure.cause, 'SchemaError'));
    });
  });

  it.effect('fail when gh does not answer within its deadline', () => {
    return Effect.gen(function* () {
      const commandLines = yield* Ref.make<readonly string[]>([]);
      const issueStates = yield* issueStatesFrom(HANGING_RUN, commandLines);
      const fiber = yield* issueStates.stateOf(664).pipe(Effect.flip, Effect.forkChild);

      yield* Effect.yieldNow;
      yield* TestClock.adjust(GH_DEADLINE);

      const failure = yield* Fiber.join(fiber);

      assert.strictEqual(failure.message, 'The state of issue #664 could not be read through gh: no answer within 30s');
    });
  });
});
