import { assert, layer } from '@effect/vitest';
import { Effect, Layer, Option, Path } from '@microeinhundert/harness-kit/effect';
import { NodeServices } from '@microeinhundert/harness-kit/effect/platform-node';
import { checkoutAt, inMemorySessionState, preToolUse, runHook } from '@microeinhundert/harness-kit/testing';

/**
 * What the hook needs to run in a test: Node's file system and processes, and a session state in memory, with the
 * session working on a branch of a repository at a made-up path.
 */
const SERVICES = Layer.merge(NodeServices.layer, inMemorySessionState([checkoutAt('/work/repository', 'feat/abc-1-env')]));

/**
 * Answers a `PreToolUse` call of the `Write` tool on the given file as the hook would, from the configuration beside
 * this file.
 */
const answerWrite = Effect.fn('answerWrite')(function* (filePath: string) {
  const path = yield* Path.Path;
  const call = preToolUse('true');

  return yield* runHook(path.join(import.meta.dirname, 'custom-policy.config.ts'), {
    ...call,
    toolInput: {
      ...call.toolInput,
      filePath: Option.some(filePath),
    },
    toolName: 'Write',
  });
});

layer(SERVICES, {
  buildPerTest: true,
})('no-env-files', (it) => {
  it.effect('refuses a write of a .env file, with the reason and the fix', () => {
    return Effect.gen(function* () {
      const run = yield* answerWrite('/work/repository/.env');

      assert.strictEqual(run.exitCode, 2);
      assert.include(run.stderr, 'An agent does not write .env files, which hold secrets.\nFix: Write the variable into .env.example and ask a person to set it.');
    });
  });

  it.effect('lets a write of any other file through', () => {
    return Effect.gen(function* () {
      const run = yield* answerWrite('/work/repository/.env.example');

      assert.strictEqual(run.exitCode, 0);
    });
  });
});
