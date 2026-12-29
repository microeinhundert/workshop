import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { failing, printing, type ProcessAnswer, scriptedSpawner, type StartedProcess } from '@microeinhundert/test-kit';
import { Array, Effect, Function, Option, Ref } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { publishArtifact, type PullRequestArtifact, removeArtifact } from '#src/shared/api/github-artifacts.ts';

/**
 * A page of pull request 7.
 */
const ARTIFACT: PullRequestArtifact = {
  name: 'menu',
  pullRequest: 7,
  repository: 'owner/name',
};

/**
 * Runs a call where `gh` answers so: gives the command lines and, where the call failed, what it says.
 */
const outcome = Effect.fnUntraced(function* <Failure extends Error>(call: Effect.Effect<void, Failure, ChildProcessSpawner.ChildProcessSpawner>, answer: ProcessAnswer) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);
  const refusal = yield* call.pipe(Effect.flip, Effect.option, Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, Function.constant(answer))));
  const processes = yield* Ref.get(started);

  return {
    lines: Array.map(processes, ({ line }) => {
      return line;
    }),
    refusal: Option.map(refusal, ({ message }) => {
      return message;
    }),
  };
});

layer(NodeServices.layer)('Artifacts of a pull request', (it) => {
  it.effect('publishes a page under its name', () => {
    return Effect.gen(function* () {
      const { lines, refusal } = yield* outcome(publishArtifact(ARTIFACT, '<p>Menu</p>'), printing(''));

      assert.deepStrictEqual(refusal, Option.none());
      assert.deepStrictEqual(lines, ['gh api --method PUT --header X-GitHub-Api-Version: 2026-03-10 repos/owner/name/pulls/7/artifacts/menu --silent --input -']);
    });
  });

  it.effect('fails with the name of a page that GitHub does not take', () => {
    return Effect.gen(function* () {
      const { refusal } = yield* outcome(publishArtifact(ARTIFACT, '<p>Menu</p>'), failing('gh: Validation Failed (HTTP 422)'));

      assert.deepStrictEqual(refusal, Option.some('GitHub did not take the artifact menu: gh failed with exit code 1.'));
    });
  });

  it.effect('removes a page, and is content where there is none', () => {
    return Effect.gen(function* () {
      const removed = yield* outcome(removeArtifact(ARTIFACT), printing(''));
      const missing = yield* outcome(removeArtifact(ARTIFACT), failing('gh: Not Found (HTTP 404)'));
      const refused = yield* outcome(removeArtifact(ARTIFACT), failing('gh: Forbidden (HTTP 403)'));

      assert.deepStrictEqual(removed.lines, ['gh api --method DELETE --header X-GitHub-Api-Version: 2026-03-10 repos/owner/name/pulls/7/artifacts/menu --silent']);
      assert.deepStrictEqual([removed.refusal, missing.refusal], [Option.none(), Option.none()]);
      assert.deepStrictEqual(refused.refusal, Option.some('GitHub did not remove the artifact menu: gh failed with exit code 1.'));
    });
  });
});
