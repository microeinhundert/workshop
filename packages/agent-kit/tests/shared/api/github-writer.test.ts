import { assert, describe, it } from '@effect/vitest';
import { failing, HANGING, printing, type ProcessAnswer, scriptedSpawner, type StartedProcess } from '@microeinhundert/test-kit/shared/lib/scripted-processes.ts';
import { forkUntilSleeping } from '@microeinhundert/test-kit/shared/lib/sleeping-fiber.ts';
import { Array, Duration, Effect, Fiber, Function, Predicate, Ref, Schema, Stream } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { GitHubWriter } from '#src/shared/api/github-writer.ts';
import { GitHubFailed } from '#src/shared/model/gate-failures.ts';

/**
 * Decodes a comment's id.
 */
const decodeId = Schema.decodeUnknownEffect(
  Schema.Struct({
    id: Schema.Int,
  }),
);

/**
 * Decodes whatever `gh` printed.
 */
const decodeAnything = Schema.decodeUnknownEffect(Schema.Json);

/**
 * What a command was sent on standard input: its text, empty where it was sent nothing.
 */
const stdinOf = (command: ChildProcess.StandardCommand) => {
  const input = command.options.stdin;

  if (!Predicate.isObject(input) || !Stream.isStream(input)) {
    return Effect.succeed('');
  }

  return input.pipe(Stream.decodeText, Stream.runCollect, Effect.map(Array.join('')));
};

/**
 * A spawner that answers like the scripted one and records what each `gh` command was sent on standard input.
 */
const recordingSpawner = (answering: ChildProcessSpawner.ChildProcessSpawner['Service'], sent: Ref.Ref<readonly string[]>) => {
  return ChildProcessSpawner.make(
    Effect.fnUntraced(function* (command) {
      if (ChildProcess.isStandardCommand(command)) {
        const stdin = yield* stdinOf(command).pipe(Effect.orDie);

        yield* Ref.update(sent, Array.append(stdin));
      }

      return yield* answering.spawn(command);
    }),
  );
};

/**
 * The writer over a `gh` that answers as given, the command lines it was started with and what it was sent on standard
 * input.
 */
const writerOver = Effect.fnUntraced(function* (answer: ProcessAnswer) {
  const sent = yield* Ref.make<readonly string[]>([]);
  const started = yield* Ref.make<readonly StartedProcess[]>([]);
  const spawner = recordingSpawner(scriptedSpawner(started, Function.constant(answer)), sent);

  const writer = yield* GitHubWriter.make.pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));

  return {
    sent,
    started,
    writer,
  };
});

describe('The GitHub writes, through gh', () => {
  it.effect('send the method, the path and the JSON body on standard input, and answer the decoded JSON', () => {
    return Effect.gen(function* () {
      const { sent, started, writer } = yield* writerOver(printing('{"id":42}'));

      const comment = yield* writer.write(
        {
          body: {
            body: 'hello',
          },
          method: 'POST',
          path: 'repos/a/b/issues/1/comments',
        },
        decodeId,
      );

      const stdins = yield* Ref.get(sent);

      const startedProcesses = yield* Ref.get(started);

      const lines = Array.map(startedProcesses, (process) => {
        return process.line;
      });

      assert.deepStrictEqual(comment, {
        id: 42,
      });
      assert.deepStrictEqual(lines, ['gh api --method POST repos/a/b/issues/1/comments --input -']);
      assert.deepStrictEqual(stdins, ['{"body":"hello"}']);
    });
  });

  it.effect('answer null where gh prints nothing, as GitHub does with 204', () => {
    return Effect.gen(function* () {
      const { writer } = yield* writerOver(printing(''));

      const answer = yield* writer.write(
        {
          body: {},
          method: 'DELETE',
          path: 'repos/a/b/issues/comments/9',
        },
        decodeAnything,
      );

      assert.strictEqual(answer, null);
    });
  });

  it.effect('fail with the first line gh wrote to standard error where it exits non-zero', () => {
    return Effect.gen(function* () {
      const { writer } = yield* writerOver(failing('HTTP 403: Forbidden\nmore'));

      const failure = yield* Effect.flip(
        writer.write(
          {
            body: {},
            method: 'PATCH',
            path: 'repos/a/b/issues/comments/9',
          },
          decodeAnything,
        ),
      );

      assert.instanceOf(failure, GitHubFailed);
      assert.strictEqual(failure.message, 'gh api --method PATCH repos/a/b/issues/comments/9 exited with 1: HTTP 403: Forbidden');
    });
  });

  it.effect('fail with GitHubFailed once the deadline of a call has passed', () => {
    return Effect.gen(function* () {
      const { writer } = yield* writerOver(HANGING);
      const deadline = Duration.seconds(60);

      const fiber = yield* forkUntilSleeping(
        Effect.flip(
          writer.write(
            {
              body: {},
              method: 'PUT',
              path: 'repos/a/b',
            },
            decodeAnything,
          ),
        ),
        deadline,
      );

      yield* TestClock.adjust(deadline);

      const failure = yield* Fiber.join(fiber);

      assert.instanceOf(failure, GitHubFailed);
      assert.include(failure.message, 'did not finish');
    });
  });

  it.effect('fail where gh prints no JSON, and where the JSON is not the expected shape', () => {
    return Effect.gen(function* () {
      const text = yield* writerOver(printing('not json'));
      const mismatch = yield* writerOver(printing('{"id":"x"}'));

      const textFailure = yield* Effect.flip(
        text.writer.write(
          {
            body: {},
            method: 'POST',
            path: 'p',
          },
          decodeId,
        ),
      );

      const mismatchFailure = yield* Effect.flip(
        mismatch.writer.write(
          {
            body: {},
            method: 'POST',
            path: 'p',
          },
          decodeId,
        ),
      );

      assert.include(textFailure.message, 'did not print JSON');
      assert.include(mismatchFailure.message, 'not what the commands expect');
    });
  });
});
