import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Fiber, Function, Option, type Schema } from 'effect';
import { TestClock } from 'effect/testing';

import { Forge } from '#src/features/forge/model/forge.ts';
import { gitHubForge } from '#src/features/github/api/github-forge.ts';
import type { ExternalRefused } from '#src/shared/model/protocol-failures.ts';
import { type GhCall, ghFailure, ghJson, type GhReply, hangingGh, missingGh, runOnScriptedGh, runOnSpawner } from '#tests/helpers/scripted-gh.ts';

/**
 * The repository the forge works on.
 */
const REPOSITORY = 'acme/app';

/**
 * The GitHub forge of the stand-in repository.
 */
const FORGE = gitHubForge({
  finishMarker: Option.none(),
  host: Option.none(),
  repository: Option.some(REPOSITORY),
  timeout: Duration.seconds(5),
});

/**
 * Runs an effect with the GitHub forge of the stand-in repository on a scripted `gh` that answers with `answer`, and
 * returns its result beside the calls `gh` received.
 */
const withForge = <Success, Failure>(answer: (call: GhCall) => Effect.Effect<GhReply, Schema.SchemaError>, use: (forge: Forge['Service']) => Effect.Effect<Success, Failure>) => {
  return runOnScriptedGh(answer, FORGE, Forge.use(use));
};

/**
 * Reads the stand-in pull request by its number from a `gh` that answers with the given reply.
 */
const failedPrGet = (reply: Effect.Effect<GhReply, Schema.SchemaError>) => {
  return Effect.flip(
    withForge(Function.constant(reply), (forge) => {
      return forge.prGet({
        number: 7,
      });
    }),
  );
};

/**
 * What `gh` writes for each kind of refusal.
 */
const GH_REFUSALS: readonly {
  readonly kind: ExternalRefused['kind'];
  readonly stderr: string;
}[] = [
  {
    kind: 'auth',
    stderr: 'gh: Bad credentials (HTTP 401)',
  },
  {
    kind: 'invalid',
    stderr: 'gh: Validation Failed (HTTP 422)',
  },
  {
    kind: 'network',
    stderr: 'error connecting to api.github.com',
  },
];

describe('GitHub forge', () => {
  it.effect('says a pull request GitHub cannot resolve is not found, apart from every other failure', () => {
    return Effect.gen(function* () {
      const failure = yield* failedPrGet(ghFailure(1, 'GraphQL: Could not resolve to a PullRequest with the number of 7. (repository.pullRequest)'));

      assert.strictEqual(failure._tag, 'ExternalNotFound');
      assert.strictEqual(failure.message, 'gh pr_get: not found: GraphQL: Could not resolve to a PullRequest with the number of 7. (repository.pullRequest)');
    });
  });

  it.effect.each(GH_REFUSALS)('refuses as $kind when gh says $stderr', ({ kind, stderr }) => {
    return Effect.gen(function* () {
      const failure = yield* failedPrGet(ghFailure(1, stderr));

      assert.strictEqual(failure._tag, 'ExternalRefused');
      assert.deepInclude(failure, {
        kind,
      });
    });
  });

  it.effect('fails as a setup failure when gh is not signed in', () => {
    return Effect.gen(function* () {
      const failure = yield* failedPrGet(ghFailure(4, 'To get started with GitHub CLI, please run:  gh auth login'));

      assert.strictEqual(failure._tag, 'ExternalSetupFailed');
    });
  });

  it.effect('fails as a protocol violation when gh prints an answer it cannot read', () => {
    return Effect.gen(function* () {
      const failure = yield* failedPrGet(ghJson('not a pull request'));

      assert.strictEqual(failure._tag, 'ExternalProtocolViolated');
    });
  });

  it.effect('classifies a command line without calling gh', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withForge(Function.constant(ghJson(null)), (forge) => {
        return forge.classifyCommand({
          argv: ['gh', 'pr', 'merge', '3', '--squash'],
        });
      });

      assert.strictEqual(result.kind, 'merge');
      assert.isEmpty(calls);
    });
  });

  it.effect('lists the operations it supports', () => {
    return Effect.gen(function* () {
      const { result } = yield* withForge(Function.constant(ghJson(null)), (forge) => {
        return forge.capabilities({});
      });

      assert.includeMembers([...result.operations], ['pr_get', 'pr_list', 'pr_threads', 'pr_files', 'compare', 'pr_commits', 'repo_get', 'whoami', 'classify_command']);
    });
  });

  it.effect('fails as a setup failure when gh cannot be started', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        runOnSpawner(
          missingGh,
          FORGE,
          Forge.use((forge) => {
            return forge.whoami({});
          }),
        ),
      );

      assert.strictEqual(failure._tag, 'ExternalSetupFailed');
    });
  });

  it.effect('stops a gh call that runs out of time', () => {
    return Effect.gen(function* () {
      const call = runOnSpawner(
        hangingGh,
        FORGE,
        Forge.use((forge) => {
          return forge.whoami({});
        }),
      );

      const fiber = yield* call.pipe(Effect.flip, Effect.forkChild);

      yield* TestClock.adjust(Duration.seconds(6));

      const failure = yield* Fiber.join(fiber);

      assert.strictEqual(failure.message, 'gh whoami: no answer within 5s');
    });
  });
});
