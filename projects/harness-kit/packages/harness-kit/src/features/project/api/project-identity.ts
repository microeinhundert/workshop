import { runProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Function, Match, Option, Path, pipe, Predicate, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import type { ProjectIdentity } from '#src/features/project/model/project-settings.ts';
import { SHUTDOWN_GRACE } from '#src/shared/api/external-call.ts';

/**
 * How long reading the `origin` remote may take; git answers from its config file, far sooner.
 */
const REMOTE_TIMEOUT = Duration.seconds(5);

/**
 * The URL of the `origin` remote of the repository at the given root; none when it has none, or git cannot tell.
 */
const originUrl = (root: string) => {
  return runProcess(
    ChildProcess.make('git', ['-C', root, 'remote', 'get-url', 'origin'], {
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.timeout(REMOTE_TIMEOUT),
    Effect.map((run) => {
      const url = String.trim(run.stdout);

      if (run.exitCode !== ChildProcessSpawner.ExitCode(0) || String.isEmpty(url)) {
        return Option.none<string>();
      }

      return Option.some(url);
    }),
    Effect.orElseSucceed(Option.none<string>),
  );
};

/**
 * The name a remote URL gives its repository: the last segment after `/` or `:`, without a trailing `/` or `.git`, so
 * `https://host/team/api.git` and `git@host:team/api.git` both give `api`.
 */
export const remoteBasename = (url: string) => {
  const trimmed = pipe(url, String.replace(/\/+$/u, ''), String.replace(/\.git$/u, ''));

  return pipe(trimmed, String.split(/[/:]/u), Array.lastNonEmpty);
};

/**
 * The name a repository is looked up by in the catalog, from its root and the configured identity: the remote's
 * basename or URL fall back to the root folder's name when there is no `origin`.
 */
export const projectName = Effect.fn('projectName')(function* (root: string, identity: ProjectIdentity) {
  const path = yield* Path.Path;
  const dirname = path.basename(root);

  return yield* Match.value(identity).pipe(
    Match.when('dirname', () => {
      return Effect.succeed(dirname);
    }),
    Match.when('origin-basename', () => {
      return Effect.map(originUrl(root), (url) => {
        return Option.match(url, {
          onNone: Function.constant(dirname),
          onSome: remoteBasename,
        });
      });
    }),
    Match.when('remote-url', () => {
      return Effect.map(originUrl(root), Option.getOrElse(Function.constant(dirname)));
    }),
    Match.when(Predicate.isObject, (explicit) => {
      return Effect.succeed(explicit.explicit);
    }),
    Match.exhaustive,
  );
});
