import { assert, layer } from '@effect/vitest';
import { GitFailed } from '@microeinhundert/git';
import { inRealTime, temporaryDirectory, withEnvironment, writeFiles } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Schema } from 'effect';

import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { recordTouch } from '#src/features/session/lib/touches.ts';
import { STOP_COMMAND_CONSTRUCTOR } from '#src/features/stop-command/lib/stop-command-constructor.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { blockText, stopIn } from '#tests/helpers/stop-answers.ts';
import { callsIn, checkAnswer, DATED_TRANSCRIPT, optionsFor, toolsWith, touchedClone } from '#tests/helpers/stop-command-world.ts';

layer(SESSION_STATE_LAYER)('stop-command run', (it) => {
  it.effect('interrupts: one interruption then a pass passes', () => {
    return Effect.gen(function* () {
      const { root, tools } = yield* touchedClone('130\n0');
      yield* writeFiles(root, {
        'apps/web/form.ts': 'export {};',
      });

      const decision = yield* checkAnswer(root, tools, {
        ...optionsFor(tools),
        retryOnExit: [130, 143],
      });

      const calls = yield* callsIn(tools);

      assert.strictEqual(decision._tag, 'Allow');
      assert.strictEqual(calls.length, 2);
    }).pipe(withEnvironment({}));
  });

  it.effect('interrupts: two interruptions report the interruption and the command to run by hand', () => {
    return Effect.gen(function* () {
      const { first, root, tools } = yield* touchedClone('143\n143');
      yield* writeFiles(root, {
        'apps/web/form.ts': 'export {};',
      });

      const decision = yield* checkAnswer(root, tools, {
        ...optionsFor(tools),
        retryOnExit: [130, 143],
      });

      assert.include(blockText(decision), 'was interrupted twice (exit 143), so nothing was measured');
      assert.include(blockText(decision), `Run \`sh ${tools}/check.sh ${first}\` by hand`);
    }).pipe(withEnvironment({}));
  });

  it.effect('interrupts: 137 is not retried, and a real error blocks after one run', () => {
    return Effect.gen(function* () {
      const { root, tools } = yield* touchedClone('137\n0');
      yield* writeFiles(root, {
        'apps/web/form.ts': 'export {};',
      });

      const decision = yield* checkAnswer(root, tools, {
        ...optionsFor(tools),
        retryOnExit: [130, 143],
      });

      const calls = yield* callsIn(tools);

      assert.include(blockText(decision), 'failed (exit 137)');
      assert.strictEqual(calls.length, 1);
    }).pipe(withEnvironment({}));
  });

  it.effect('loop guard: the same failing state blocks once', () => {
    return Effect.gen(function* () {
      const { root, tools } = yield* touchedClone('1');
      yield* writeFiles(root, {
        'apps/web/form.ts': 'export {};',
      });

      const options = optionsFor(tools);
      const first = yield* checkAnswer(root, tools, options);

      yield* writeFiles(tools, {
        calls: '',
      });

      const again = yield* checkAnswer(root, tools, options);

      assert.strictEqual(first._tag, 'BlockStop');
      assert.strictEqual(again._tag, 'Allow');
    }).pipe(withEnvironment({}));
  });

  it.effect('the environment setup runs before the command, in its shell', () => {
    return Effect.gen(function* () {
      const { root, tools } = yield* touchedClone('1');
      yield* writeFiles(root, {
        'apps/web/form.ts': 'export {};',
      });

      const decision = yield* checkAnswer(root, tools, {
        ...optionsFor(tools),
        envSetup: 'export LINT_MODE=strict',
      });

      assert.include(blockText(decision), 'mode=strict');
    }).pipe(withEnvironment({}));
  });

  it.effect('the command is judged when it exits, though a program it started still holds its output open', () => {
    return Effect.gen(function* () {
      const { root, tools } = yield* touchedClone('');
      yield* writeFiles(root, {
        'apps/web/form.ts': 'export {};',
      });

      const decision = yield* checkAnswer(root, tools, {
        run: "set -m; sleep 25 & echo 'a failing test'; exit 1",
      }).pipe(inRealTime('the stop', Duration.seconds(15)));

      assert.include(blockText(decision), 'failed (exit 1). Fix these issues:\n\na failing test\n');
    }).pipe(withEnvironment({}));
  });

  it.effect('the output is bounded by the options and says it is shortened', () => {
    return Effect.gen(function* () {
      const { root, tools } = yield* touchedClone('1');
      yield* writeFiles(root, {
        'apps/web/form.ts': 'export {};',
      });
      yield* writeFiles(tools, {
        extra: Array.join(
          Array.makeBy(10, (line) => {
            return `problem ${line}`;
          }),
          '\n',
        ),
      });

      const decision = yield* checkAnswer(root, tools, {
        ...optionsFor(tools),
        output: {
          maxLines: 3,
        },
      });

      assert.include(blockText(decision), '(9 further lines hidden)');
      assert.include(blockText(decision), 'The output above is shortened.');
    }).pipe(withEnvironment({}));
  });

  it.effect('a folder git cannot read fails the check, which fails closed', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        '.git/HEAD': 'ref: refs/heads/feature/login\n',
      });

      const tools = yield* toolsWith('', DATED_TRANSCRIPT);
      yield* recordTouch(stopIn(root, tools), root);

      const failure = yield* checkAnswer(root, tools, optionsFor(tools)).pipe(Effect.flip);

      assert.isTrue(Schema.is(GitFailed)(failure));
      assert.strictEqual(STOP_COMMAND_CONSTRUCTOR.failMode, 'closed');
    }).pipe(withEnvironment({}));
  });

  it('is a built-in constructor', () => {
    assert.include(BUILT_IN_CONSTRUCTORS, STOP_COMMAND_CONSTRUCTOR);
  });
});
