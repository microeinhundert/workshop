import { Array, Effect, Option, Result } from 'effect';

import { deployedReleasesAt } from '#src/shared/api/deployed-site.ts';
import { releasedVersion } from '#src/shared/api/npm-registry.ts';
import type { DeployedRelease } from '#src/shared/model/covered-release.ts';
import { DocsBehindRelease, ReleasedVersionUnknown } from '#src/shared/model/released-build-failures.ts';
import { ReleasedVersion } from '#src/shared/model/released-version.ts';

/**
 * How a deployed sub-site stands to the version npm's `latest` names: none where it describes that version, a line
 * saying how it drifted otherwise; fails where the registry could not tell.
 */
export const requireDrift = (deployed: DeployedRelease, answer: ReleasedVersion): Result.Result<Option.Option<string>, ReleasedVersionUnknown> => {
  const described = `${deployed.project} describes ${deployed.package}@${deployed.version}`;

  return ReleasedVersion.match(answer, {
    RegistryUnreachable: ({ reason }) => {
      return Result.fail(
        ReleasedVersionUnknown.make({
          message: `The version npm's latest names for ${deployed.package} could not be read (${reason}): run the check again once the registry answers.`,
        }),
      );
    },
    Released: ({ version }) => {
      return Result.succeed(
        Option.liftPredicate(`${described}, but npm's latest is ${version}`, () => {
          return version !== deployed.version;
        }),
      );
    },
    Unreleased: () => {
      return Result.succeed(Option.some(`${described}, but npm holds no release of it`));
    },
  });
};

/**
 * Checks that the deployment served at `site` describes the versions npm's `latest` names at the registry: fails with
 * `DocsBehindRelease`, listing each sub-site that drifted, where one describes another version, and gives a line per
 * sub-site where none does.
 */
export const docsDrift = Effect.fn('docsDrift')(function* (site: string, registry: string) {
  const deployed = yield* deployedReleasesAt(site);

  const drifts = yield* Effect.forEach(
    deployed,
    (release) => {
      return Effect.flatMap(releasedVersion(registry, release.package), (answer) => {
        return Effect.fromResult(requireDrift(release, answer));
      });
    },
    {
      concurrency: 1,
    },
  );

  const drifted = Array.getSomes(drifts);

  if (Array.isReadonlyArrayNonEmpty(drifted)) {
    return yield* DocsBehindRelease.make({
      message: `The docs online describe other versions than npm's latest:\n${Array.join(drifted, '\n')}\nMerge the docs' release pull request, whose follow-on release builds each package's docs from its latest release; where it has none for a package, add the package to follows in apps/docs/release.config.ts.`,
    });
  }

  return Array.map(deployed, ({ package: name, project, version }) => {
    return `${project} describes ${name}@${version}, as npm's latest`;
  });
});
