import { runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Option, pipe, Redacted, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { currentRepository } from '#src/shared/api/current-repository.ts';
import type { RunPlace } from '#src/shared/api/github-connection.ts';
import { setVariable } from '#src/shared/api/set-variable.ts';
import { RepositoryUnknown } from '#src/shared/model/repository-failures.ts';

/**
 * The process spawner the lookups run on.
 */
type Spawner = ChildProcessSpawner.ChildProcessSpawner['Service'];

/**
 * How long a lookup on a maintainer's machine (`gh auth token`, `git remote get-url origin`) may take: both answer at
 * once.
 */
const LOOKUP_TIMEOUT = Duration.seconds(10);

/**
 * How long a stopped lookup has to end before it is killed.
 */
const LOOKUP_GRACE = Duration.seconds(1);

/**
 * A GitHub remote's address, over HTTPS or SSH, with the owner and the name as its last two segments.
 */
const REMOTE_ADDRESS = /[:/](?<owner>[^/:\s]+)\/(?<name>[^/\s]+?)(?:\.git)?\/?$/u;

/**
 * What a command printed, trimmed, where it ran and succeeded with output; none where it is missing, failed or printed
 * nothing, which leaves the lookup to the variable it stands in for.
 */
const printedBy = (spawner: Spawner, command: string, args: readonly string[]) => {
  return runProcess(
    ChildProcess.make(command, args, {
      forceKillAfter: LOOKUP_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.timeout(LOOKUP_TIMEOUT),
    Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
    Effect.option,
    Effect.map((ended) => {
      return pipe(
        ended,
        Option.filter((run) => {
          return run.exitCode === ChildProcessSpawner.ExitCode(0);
        }),
        Option.map((run) => {
          return String.trim(run.stdout);
        }),
        Option.filter(String.isNonEmpty),
      );
    }),
  );
};

/**
 * The token `gh` is signed in with on a maintainer's machine (`gh auth token`), none where `gh` is missing or signed
 * out.
 */
export const ghToken = (spawner: Spawner) => {
  return Effect.map(printedBy(spawner, 'gh', ['auth', 'token']), Option.map(Redacted.make));
};

/**
 * The `owner/name` of a GitHub remote's address, none for an address of another shape.
 */
const repositoryOfAddress = (address: string) => {
  return pipe(
    address,
    String.match(REMOTE_ADDRESS),
    Option.flatMapNullishOr((match) => {
      return match.groups;
    }),
    Option.flatMap((groups) => {
      return Option.all([Option.fromNullishOr(groups.owner), Option.fromNullishOr(groups.name)]);
    }),
    Option.map(([owner, name]) => {
      return `${owner}/${name}`;
    }),
  );
};

/**
 * The repository of the checkout's `origin` (`git remote get-url origin`), none where the checkout has none on GitHub.
 */
const originRepository = (spawner: Spawner) => {
  return Effect.map(printedBy(spawner, 'git', ['remote', 'get-url', 'origin']), Option.flatMap(repositoryOfAddress));
};

/**
 * The fix of a repository release-kit cannot tell on a maintainer's machine: both variables a command there reads.
 */
const MAINTAINER_REPOSITORY_FIX = "Run the command in a checkout whose `origin` is the repository on GitHub, or export `GITHUB_REPOSITORY=<owner>/<name>` and a token in `GITHUB_TOKEN` (such as `gh auth token`'s).";

/**
 * The repository release-kit releases from, as `owner/name`: `GITHUB_REPOSITORY`, which every GitHub Actions job sets;
 * on a maintainer's machine (outside a job), where it is not set, the checkout's `origin`.
 */
export const repositoryOn = (spawner: Spawner, inJob: boolean) => {
  if (inJob) {
    return currentRepository;
  }

  return Effect.catch(
    currentRepository,
    Effect.fnUntraced(function* (failure) {
      const origin = yield* originRepository(spawner);

      if (Option.isSome(origin)) {
        return origin.value;
      }

      return yield* RepositoryUnknown.make({
        fix: MAINTAINER_REPOSITORY_FIX,
        message: failure.message,
      });
    }),
  );
};

/**
 * Who release-kit acts as on GitHub and for which repository, read where it runs: in a GitHub Actions job
 * (`GITHUB_ACTIONS=true`) the workflow token (`GITHUB_TOKEN`) and `GITHUB_REPOSITORY`; on a maintainer's
 * machine, where these are not set, `gh`'s token and the checkout's `origin`. Each is looked up once, when first
 * needed, so that reading it cannot fail the layer.
 */
export const gitHubIdentity = Effect.fnUntraced(function* (spawner: Spawner) {
  const actions = yield* setVariable('GITHUB_ACTIONS');
  const givenToken = yield* setVariable('GITHUB_TOKEN');
  const inJob = Option.contains(actions, 'true');
  const workflowToken = Option.map(givenToken, Redacted.make);
  const token = inJob || Option.isSome(workflowToken) ? Effect.succeed(workflowToken) : ghToken(spawner);
  const cachedToken = yield* Effect.cached(token);
  const repository = yield* Effect.cached(repositoryOn(spawner, inJob));
  const place: RunPlace = inJob ? 'job' : 'machine';

  return {
    place,
    repository,
    token: cachedToken,
  };
});
