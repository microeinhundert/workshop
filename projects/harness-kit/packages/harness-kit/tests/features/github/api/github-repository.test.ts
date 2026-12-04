import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Function, Option } from 'effect';

import { ForgeTarget } from '#src/features/forge/model/forge-target.ts';
import { Forge } from '#src/features/forge/model/forge.ts';
import { gitHubForge } from '#src/features/github/api/github-forge.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { argsOf, type GhCall, ghFailure, ghJson, type GhReply, runOnScriptedGh } from '#tests/helpers/scripted-gh.ts';

/**
 * The GitHub forge of a configuration that names the given repository, or none.
 */
const forgeOf = (repository: Option.Option<string>) => {
  return gitHubForge({
    finishMarker: Option.none(),
    host: Option.none(),
    repository,
    timeout: Duration.seconds(5),
  });
};

/**
 * Whether a call is the one that infers the repository of a working copy.
 */
const infers = (call: GhCall) => {
  return Array.contains(call.args, 'view');
};

/**
 * A repository as `gh api repos/<repository>` answers it.
 */
const repositoryReply = (nameWithOwner: string) => {
  return ghJson({
    archived: false,
    default_branch: 'main',
    full_name: nameWithOwner,
    html_url: `https://github.com/${nameWithOwner}`,
    private: false,
  });
};

/**
 * A `gh` that infers `inferred` for a working copy and answers any other call with a repository.
 */
const answering = (inferred: string) => {
  return (call: GhCall) => {
    if (infers(call)) {
      return Effect.succeed<GhReply>({
        exitCode: 0,
        stderr: '',
        stdout: `${inferred}\n`,
      });
    }

    return repositoryReply('acme/app');
  };
};

/**
 * The endpoints of the `gh api` calls among the given calls.
 */
const endpoints = (calls: readonly GhCall[]) => {
  return Array.flatMap(calls, (call) => {
    if (infers(call)) {
      return [];
    }

    return Array.drop(argsOf([call], 0), 1);
  });
};

/**
 * The folders the repository was inferred in, one per inference.
 */
const inferredIn = (calls: readonly GhCall[]) => {
  return Array.flatMap(calls, (call) => {
    if (infers(call)) {
      return [call.cwd];
    }

    return [];
  });
};

/**
 * Two reads of the repository, in the working copy of the given Policy root.
 */
const readTwiceIn = (root: string) => {
  return Forge.use((forge) => {
    return Effect.andThen(forge.repoGet({}), forge.repoGet({}));
  }).pipe(
    Effect.provideService(
      PolicyRoot,
      PolicyRoot.of({
        root,
      }),
    ),
  );
};

/**
 * A read of the repository for a call whose target is the given one.
 */
const readTargeting = (folder: Option.Option<string>, repository: Option.Option<string>) => {
  return Forge.use((forge) => {
    return forge.repoGet({});
  }).pipe(
    Effect.provideService(
      PolicyRoot,
      PolicyRoot.of({
        root: '/work/root',
      }),
    ),
    Effect.provideService(
      ForgeTarget,
      ForgeTarget.of({
        folder,
        repository,
      }),
    ),
  );
};

describe('The GitHub forge’s repository', () => {
  it.effect('uses the configured repository without asking gh for one', () => {
    return Effect.gen(function* () {
      const { calls } = yield* runOnScriptedGh(
        answering('other/repo'),
        forgeOf(Option.some('acme/app')),
        Forge.use((forge) => {
          return forge.repoGet({});
        }),
      );

      assert.deepStrictEqual(endpoints(calls), ['repos/acme/app']);
      assert.deepStrictEqual(inferredIn(calls), []);
    });
  });

  it.effect('infers the repository from the working copy of the call, once per working copy', () => {
    return Effect.gen(function* () {
      const { calls } = yield* runOnScriptedGh(
        answering('acme/app'),
        forgeOf(Option.none()),
        Effect.gen(function* () {
          yield* readTwiceIn('/work/one');
          yield* readTwiceIn('/work/two');
          yield* readTwiceIn('/work/one');
        }),
      );

      assert.deepStrictEqual(inferredIn(calls), [Option.some('/work/one'), Option.some('/work/two')]);
      assert.deepStrictEqual(endpoints(calls), Array.replicate('repos/acme/app', 6));
    });
  });

  it.effect('prefers the folder a call names over the Policy root', () => {
    return Effect.gen(function* () {
      const { calls } = yield* runOnScriptedGh(answering('acme/app'), forgeOf(Option.none()), readTargeting(Option.some('/work/named'), Option.none()));

      assert.deepStrictEqual(inferredIn(calls), [Option.some('/work/named')]);
    });
  });

  it.effect('acts on the repository a command names with --repo, whatever is configured or inferred', () => {
    return Effect.gen(function* () {
      const configured = yield* runOnScriptedGh(answering('acme/app'), forgeOf(Option.some('acme/app')), readTargeting(Option.none(), Option.some('other/repo')));
      const inferred = yield* runOnScriptedGh(answering('acme/app'), forgeOf(Option.none()), readTargeting(Option.none(), Option.some('other/repo')));

      assert.deepStrictEqual(endpoints(configured.calls), ['repos/other/repo']);
      assert.deepStrictEqual(endpoints(inferred.calls), ['repos/other/repo']);
      assert.deepStrictEqual(inferredIn(inferred.calls), []);
    });
  });

  it.effect('fails as a forge that is not set up where the working copy has no GitHub remote', () => {
    return Effect.gen(function* () {
      const { result } = yield* runOnScriptedGh(
        Function.constant(ghFailure(1, 'none of the git remotes configured for this repository point to a known GitHub host')),
        forgeOf(Option.none()),
        Effect.flip(
          Forge.use((forge) => {
            return forge.repoGet({});
          }),
        ),
      );

      assert.strictEqual(result._tag, 'ExternalSetupFailed');
    });
  });

  it.effect('names the signed-in account without a repository, so a check outside a working copy passes', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* runOnScriptedGh(
        (call) => {
          if (infers(call)) {
            return ghFailure(1, 'failed to run git: fatal: not a git repository');
          }

          return ghJson({
            login: 'octocat',
            name: 'Mona Lisa',
          });
        },
        forgeOf(Option.none()),
        Forge.use((forge) => {
          return forge.whoami({});
        }),
      );

      assert.strictEqual(result.name, 'Mona Lisa');
      assert.deepStrictEqual(inferredIn(calls), []);
    });
  });
});
