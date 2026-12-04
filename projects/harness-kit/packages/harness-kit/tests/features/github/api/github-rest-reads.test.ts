import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Function, Option, type Schema } from 'effect';

import { Forge } from '#src/features/forge/model/forge.ts';
import { gitHubForge } from '#src/features/github/api/github-forge.ts';
import { argsOf, ghJson, type GhReply, runOnScriptedGh } from '#tests/helpers/scripted-gh.ts';

/**
 * The GitHub forge of a stand-in repository, without a finish marker.
 */
const FORGE = gitHubForge({
  finishMarker: Option.none(),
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
 * A commit as GitHub's REST API lists it.
 */
const restCommit = (sha: string, message: string) => {
  return {
    commit: {
      author: {
        date: '2026-11-03T09:00:00Z',
        name: 'Dev',
      },
      message,
    },
    sha,
  };
};

describe('GitHub REST reads', () => {
  it.effect('reads every page of the files a pull request changes', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withForge(
        ghJson([
          [
            {
              additions: 3,
              deletions: 1,
              filename: 'src/app.ts',
              status: 'modified',
            },
          ],
          [
            {
              additions: 0,
              deletions: 0,
              filename: 'docs/new.md',
              previous_filename: 'docs/old.md',
              status: 'renamed',
            },
          ],
        ]),
        (forge) => {
          return forge.prFiles({
            number: 3,
          });
        },
      );

      assert.deepStrictEqual(argsOf(calls, 0), ['api', 'repos/acme/app/pulls/3/files', '--paginate', '--slurp']);
      assert.deepStrictEqual(
        Array.map(result.files, (file) => {
          return [file.path, file.previousPath];
        }),
        [
          ['src/app.ts', Option.none()],
          ['docs/new.md', Option.some('docs/old.md')],
        ],
      );
    });
  });

  it.effect('reads the commits of a pull request, oldest first', () => {
    return Effect.gen(function* () {
      const { result } = yield* withForge(ghJson([[restCommit('a1', 'First'), restCommit('b2', 'Second')]]), (forge) => {
        return forge.prCommits({
          number: 3,
        });
      });

      assert.deepStrictEqual(
        Array.map(result.commits, (commit) => {
          return commit.sha;
        }),
        ['a1', 'b2'],
      );
      assert.strictEqual(result.commits[0]?.author, 'Dev');
    });
  });

  it.effect('compares a head with a base', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withForge(
        ghJson({
          ahead_by: 1,
          behind_by: 2,
          commits: [
            {
              commit: {
                author: null,
                message: 'Fix',
              },
              sha: 'c3',
            },
          ],
          status: 'diverged',
        }),
        (forge) => {
          return forge.compare({
            base: 'main',
            head: 'feature/t-1',
          });
        },
      );

      assert.deepStrictEqual(argsOf(calls, 0), ['api', 'repos/acme/app/compare/main...feature/t-1']);
      assert.deepInclude(result, {
        aheadBy: 1,
        behindBy: 2,
        files: [],
        status: 'diverged',
      });
      assert.strictEqual(result.commits[0]?.author, '');
    });
  });

  it.effect('reads the repository', () => {
    return Effect.gen(function* () {
      const { result } = yield* withForge(
        ghJson({
          archived: false,
          default_branch: 'main',
          full_name: 'acme/app',
          html_url: 'https://github.com/acme/app',
          private: true,
        }),
        (forge) => {
          return forge.repoGet({});
        },
      );

      assert.deepStrictEqual(result, {
        archived: false,
        defaultBranch: 'main',
        nameWithOwner: 'acme/app',
        private: true,
        url: 'https://github.com/acme/app',
      });
    });
  });

  it.effect('names the signed-in account by its login when it has no name', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withForge(
        ghJson({
          login: 'dev',
          name: null,
        }),
        (forge) => {
          return forge.whoami({});
        },
      );

      assert.deepStrictEqual(argsOf(calls, 0), ['api', 'user']);
      assert.deepStrictEqual(result, {
        accountId: 'dev',
        name: 'dev',
      });
    });
  });
});
