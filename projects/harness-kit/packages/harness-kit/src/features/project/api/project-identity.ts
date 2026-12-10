import { originUrl, parseRepositorySlug } from '@microeinhundert/git';
import { Array, Duration, Effect, Function, Match, Option, Path, pipe, Predicate, String } from 'effect';

import type { ProjectIdentity } from '#src/features/project/model/project-settings.ts';
import { logGitReadFailed } from '#src/shared/api/git-failure-log.ts';

/**
 * How long reading the `origin` remote may take; git answers from its config file, far sooner.
 */
const REMOTE_DEADLINE = Duration.seconds(5);

/**
 * The URL of the `origin` remote of the repository at the given root; none when it has none, or git cannot tell.
 */
const originOf = (root: string) => {
  return originUrl(root, REMOTE_DEADLINE).pipe(Effect.tapError(logGitReadFailed), Effect.orElseSucceed(Option.none<string>));
};

/**
 * The last segment of an address, without a trailing `/` or `.git`.
 */
const lastSegment = (url: string) => {
  return pipe(url, String.replace(/\/+$/u, ''), String.replace(/\.git$/u, ''), String.split(/[/:]/u), Array.lastNonEmpty);
};

/**
 * The name a remote URL gives its repository: the name of the slug it names, so `https://host/team/api.git` and
 * `git@host:team/api.git` both give `api`, and the last segment of an address with no owner (`https://host/api.git`);
 * none for an address with no segment.
 */
export const remoteBasename = (url: string) => {
  return parseRepositorySlug(url).pipe(
    Option.map(({ name }) => {
      return name;
    }),
    Option.orElse(() => {
      return Option.liftPredicate(lastSegment(url), String.isNonEmpty);
    }),
  );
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
      return Effect.map(originOf(root), (url) => {
        return pipe(url, Option.flatMap(remoteBasename), Option.getOrElse(Function.constant(dirname)));
      });
    }),
    Match.when('remote-url', () => {
      return Effect.map(originOf(root), Option.getOrElse(Function.constant(dirname)));
    }),
    Match.when(Predicate.isObject, (explicit) => {
      return Effect.succeed(explicit.explicit);
    }),
    Match.exhaustive,
  );
});
