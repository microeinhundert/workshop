import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Function, Option, pipe, type Schema, String } from 'effect';

import { Forge } from '#src/features/forge/model/forge.ts';
import { gitHubForge } from '#src/features/github/api/github-forge.ts';
import { FINISH_MARKER, GQL_PULL_REQUEST, GQL_THREADS } from '#tests/helpers/github-graphql-answers.ts';
import { argsOf, type GhCall, ghJson, type GhReply, runOnScriptedGh } from '#tests/helpers/scripted-gh.ts';

/**
 * The GitHub forge of a stand-in repository, with a finish marker.
 */
const FORGE = gitHubForge({
  finishMarker: Option.some(FINISH_MARKER),
  host: Option.none(),
  repository: Option.some('acme/app'),
  timeout: Duration.seconds(5),
});

/**
 * Runs an effect with the stand-in forge on a scripted `gh` that answers every call with the given reply.
 */
const withForge = <Success, Failure>(reply: Effect.Effect<GhReply, Schema.SchemaError>, use: (forge: Forge['Service']) => Effect.Effect<Success, Failure>) => {
  return runOnScriptedGh(Function.constant(reply), FORGE, Forge.use(use));
};

/**
 * A GraphQL answer with the given repository fields.
 */
const repositoryAnswer = (repository: Schema.Json) => {
  return ghJson({
    data: {
      repository,
    },
  });
};

/**
 * Runs an effect with the stand-in forge on a scripted `gh` that answers each call with `answer`.
 */
const withForgeAnswering = <Success, Failure>(answer: (call: GhCall) => Effect.Effect<GhReply, Schema.SchemaError>, use: (forge: Forge['Service']) => Effect.Effect<Success, Failure>) => {
  return runOnScriptedGh(answer, FORGE, Forge.use(use));
};

describe('GitHub pull requests', () => {
  it.effect('reads a pull request by its number through gh api graphql', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withForgeAnswering(
        () => {
          return repositoryAnswer({
            pullRequest: GQL_PULL_REQUEST,
          });
        },
        (forge) => {
          return forge.prGet({
            number: 7,
          });
        },
      );

      assert.deepStrictEqual(argsOf(calls, 0).slice(0, 2), ['api', 'graphql']);
      assert.includeMembers([...argsOf(calls, 0)], ['owner=acme', 'name=app', 'number=7']);
      assert.strictEqual(result.state, 'open');
      assert.strictEqual(result.headSha, 'abc1234def');
      assert.strictEqual(result.author, 'ghost');
      assert.deepStrictEqual(result.editedAt, Option.none());
      assert.deepStrictEqual(result.headCommittedAt, Option.some('2026-11-03T09:00:00Z'));
      assert.deepStrictEqual(
        Option.map(result.finish, (comment) => {
          return comment.id;
        }),
        Option.some('c2'),
      );
      assert.deepStrictEqual(
        Array.map(result.threads, (thread) => {
          return [thread.id, thread.resolved, thread.outdated, thread.line];
        }),
        [
          ['thread-1', false, false, Option.some(3)],
          ['thread-2', true, true, Option.none()],
        ],
      );
    });
  });

  it.effect('reads the newest pull request of a head branch', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withForgeAnswering(
        () => {
          return repositoryAnswer({
            pullRequests: {
              nodes: [
                {
                  ...GQL_PULL_REQUEST,
                  state: 'MERGED',
                },
              ],
            },
          });
        },
        (forge) => {
          return forge.prGet({
            branch: 'feature/t-1-thing',
          });
        },
      );

      assert.include([...argsOf(calls, 0)], 'branch=feature/t-1-thing');
      assert.strictEqual(result.state, 'merged');
    });
  });

  it.effect('says a branch without a pull request is not found', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        withForgeAnswering(
          () => {
            return repositoryAnswer({
              pullRequests: {
                nodes: [],
              },
            });
          },
          (forge) => {
            return forge.prGet({
              branch: 'feature/none',
            });
          },
        ),
      );

      assert.strictEqual(failure._tag, 'ExternalNotFound');
    });
  });

  it.effect('lists the newest open pull requests of a head branch', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withForge(
        ghJson({
          data: {
            repository: {
              pullRequests: {
                nodes: [
                  {
                    baseRefName: 'main',
                    headRefName: 'feature/t-1',
                    headRefOid: 'abc',
                    isDraft: false,
                    number: 3,
                    state: 'OPEN',
                    title: 'T-1',
                    url: 'https://github.com/acme/app/pull/3',
                  },
                ],
              },
            },
          },
        }),
        (forge) => {
          return forge.prList({
            head: Option.some('feature/t-1'),
            limit: 5,
            state: 'open',
          });
        },
      );

      assert.includeMembers([...argsOf(calls, 0)], ['limit=5', 'states[]=OPEN', 'head=feature/t-1']);
      assert.deepStrictEqual(result.pullRequests, [
        {
          base: 'main',
          draft: false,
          head: 'feature/t-1',
          headSha: 'abc',
          number: 3,
          state: 'open',
          title: 'T-1',
          url: 'https://github.com/acme/app/pull/3',
        },
      ]);
    });
  });

  it.effect('lists pull requests in every state without a state filter', () => {
    return Effect.gen(function* () {
      const { calls } = yield* withForge(
        ghJson({
          data: {
            repository: {
              pullRequests: {
                nodes: [],
              },
            },
          },
        }),
        (forge) => {
          return forge.prList({
            head: Option.none(),
            limit: 1,
            state: 'all',
          });
        },
      );

      assert.isFalse(
        Array.some(argsOf(calls, 0), (arg) => {
          return pipe(arg, String.startsWith('states[]=')) || pipe(arg, String.startsWith('head='));
        }),
      );
    });
  });

  it.effect('reads the review threads of a pull request', () => {
    return Effect.gen(function* () {
      const { result } = yield* withForge(
        repositoryAnswer({
          pullRequest: {
            reviewThreads: GQL_THREADS,
          },
        }),
        (forge) => {
          return forge.prThreads({
            number: 7,
          });
        },
      );

      assert.strictEqual(result.threads[0]?.comments[0]?.author, 'reviewer');
      assert.deepStrictEqual(result.threads[1]?.line, Option.none());
    });
  });
});
