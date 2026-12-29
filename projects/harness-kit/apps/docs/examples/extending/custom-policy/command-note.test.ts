import { assert, layer } from '@effect/vitest';
import { Effect, Layer, Path } from '@microeinhundert/harness-kit/effect';
import { NodeServices } from '@microeinhundert/harness-kit/effect/platform-node';
import { checkoutAt, inMemorySessionState, preToolUse, runHook } from '@microeinhundert/harness-kit/testing';

/**
 * What the hook needs to run in a test: Node's file system and processes, and a session state in memory, with the
 * session working on a branch of a repository at a made-up path.
 */
const SERVICES = Layer.merge(NodeServices.layer, inMemorySessionState([checkoutAt('/work/repository', 'feat/abc-1-infra')]));

/**
 * Answers a Bash call that runs the given line as the hook would, from the configuration beside this file.
 */
const answerLine = Effect.fn('answerLine')(function* (line: string) {
  const path = yield* Path.Path;

  return yield* runHook(path.join(import.meta.dirname, 'command-note.config.ts'), preToolUse(line));
});

layer(SERVICES, {
  buildPerTest: true,
})('production-apply', (it) => {
  it.effect.each(['cd infra/production && terraform apply', '(cd infra && cd production && CI=1 /usr/bin/terraform apply -auto-approve) | tee apply.log', "sh -c 'cd infra/production; terraform apply'"])('notes %s', (line) => {
    return Effect.gen(function* () {
      const run = yield* answerLine(line);

      assert.strictEqual(run.exitCode, 0);
      assert.include(run.stdout, 'This applies to the live environment. Compare the plan with the ticket before you report the change as done.');
    });
  });

  it.effect.each(['cd infra/staging && terraform apply', 'cd infra/production && terraform plan', 'cd "$ENVIRONMENT" && terraform apply', 'echo "cd infra/production && terraform apply"'])('says nothing of %s', (line) => {
    return Effect.gen(function* () {
      const run = yield* answerLine(line);

      assert.deepStrictEqual([run.exitCode, run.stdout], [0, '']);
    });
  });
});
