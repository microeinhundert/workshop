import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { AnswerRecord } from '@microeinhundert/effect-kit';
import { commandRuns } from '@microeinhundert/test-kit';
import { Effect, Function, Layer, Runtime, Sink, Stdio, Stream } from 'effect';

import { commitSubjectCommand } from '#src/app/cli/commit-subject-command.ts';

/**
 * The command, run in this process in this package's folder, so with the scopes of this repository.
 */
const commitSubject = commandRuns(commitSubjectCommand);

/**
 * Runs the command with a text on standard input.
 */
const withInput = (text: string, args: readonly string[] = []) => {
  return commitSubject(args).pipe(
    Effect.provideService(
      Stdio.Stdio,
      Stdio.make({
        args: Effect.succeed([]),
        stderr: Function.constant(Sink.drain),
        stdin: Stream.encodeText(Stream.make(text)),
        stdout: Function.constant(Sink.drain),
      }),
    ),
  );
};

layer(Layer.merge(NodeServices.layer, AnswerRecord.layer))('commit-subject', (it) => {
  it.effect.each([
    {
      name: 'one line without a break',
      text: 'fix(harness): keep the log',
    },
    {
      name: 'one line',
      text: 'fix(harness): keep the log\n',
    },
    {
      name: 'a message with a body and the line breaks of Windows',
      text: 'fix(harness): keep the log \r\n\r\nThe body: any text.\r\n',
    },
  ])('passes a right subject on standard input: $name', ({ text }) => {
    return withInput(text);
  });

  it.effect('refuses a wrong subject with the exit code of a refusal, quoting its first line alone', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(withInput('Keep the log\n\nfix: in the body\n'));

      assert.strictEqual(Runtime.getErrorExitCode(failure), 65);
      assert.match(failure.message, /^"Keep the log" does not follow/u);
    });
  });

  it.effect('refuses with --title what it passes without it, a form git writes itself', () => {
    return Effect.gen(function* () {
      yield* withInput("Merge branch 'main'");
      const failure = yield* Effect.flip(withInput("Merge branch 'main'", ['--title']));

      assert.strictEqual(failure._tag, 'SubjectRefused');
      assert.include(failure.message, 'git writes this form itself');
    });
  });
});
