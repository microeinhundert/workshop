import { assert, layer } from '@effect/vitest';
import { LookupTable } from '@microeinhundert/effect-kit';
import { failing, printing, type ProcessAnswer, scriptedSpawner, type StartedProcess } from '@microeinhundert/test-kit/shared/lib/scripted-processes.ts';
import { Effect, Layer, Option, Ref, Schema } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { GitHub } from '#src/shared/api/github.ts';
import { GitHubFailed } from '#src/shared/model/gate-failures.ts';

/**
 * Decodes a pull request's title.
 */
const decodeTitle = Schema.decodeUnknownEffect(
  Schema.Struct({
    title: Schema.String,
  }),
);

/**
 * What the stand-in `gh` answers to the command line `gh api <path>`; any other path is a 404.
 */
const ANSWERS = LookupTable.make({
  'gh api repos/a/b/pulls/1': printing('{"title":"Fold"}'),
  'gh api repos/a/b/pulls/2': printing('not json'),
  'gh api repos/a/b/pulls/3': printing('{"title":7}'),
});

/**
 * What the stand-in `gh` answers to a command line.
 */
const answerTo = (line: string): ProcessAnswer => {
  return Option.getOrElse(ANSWERS.lookup(line), () => {
    return failing('HTTP 404: Not Found\nsecond line');
  });
};

/**
 * The service over a spawner that starts no process and answers as `gh` would.
 */
const standIn = GitHub.layerNoDeps.pipe(
  Layer.provide(
    Layer.effect(
      ChildProcessSpawner.ChildProcessSpawner,
      Effect.map(Ref.make<readonly StartedProcess[]>([]), (started) => {
        return scriptedSpawner(started, answerTo);
      }),
    ),
  ),
);

layer(standIn)('The GitHub reads, through gh', (it) => {
  it.effect('answer the JSON a path prints', () => {
    return Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const pull = yield* gitHub.read('repos/a/b/pulls/1', decodeTitle);

      assert.deepStrictEqual(pull, {
        title: 'Fold',
      });
    });
  });

  it.effect('fail with the first line gh wrote to standard error where it exits non-zero', () => {
    return Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const failure = yield* Effect.flip(gitHub.read('repos/a/b/pulls/9', decodeTitle));

      assert.instanceOf(failure, GitHubFailed);
      assert.strictEqual(failure.message, 'gh api repos/a/b/pulls/9 exited with 1: HTTP 404: Not Found');
    });
  });

  it.effect('fail where gh prints no JSON, and where the JSON is not the expected shape', () => {
    return Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const text = yield* Effect.flip(gitHub.read('repos/a/b/pulls/2', decodeTitle));
      const mismatch = yield* Effect.flip(gitHub.read('repos/a/b/pulls/3', decodeTitle));

      assert.include(text.message, 'did not print JSON');
      assert.include(mismatch.message, 'not what the commands expect');
    });
  });
});
