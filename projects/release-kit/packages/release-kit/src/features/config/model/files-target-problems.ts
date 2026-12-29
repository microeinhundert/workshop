import { Array, Function, Match, Option, pipe, Result } from 'effect';

import { runnerOf, windowsLabel } from '#src/features/config/model/file-runner.ts';
import { nameClash } from '#src/features/config/model/name-clash.ts';
import type { FilesTarget, ReleaseConfig, Target } from '#src/features/config/model/release-config.ts';
import { siteAssetName } from '#src/features/kinds/model/target-kind.ts';
import { tarballName } from '#src/shared/model/npm-records.ts';

/**
 * A `files` target with its place in the configuration's `targets`.
 */
export interface PlacedFiles {
  readonly index: number;
  readonly target: FilesTarget;
}

/**
 * Whether two targets ship the same workspace.
 */
export const isOfWorkspace = (target: Target) => {
  return (other: Target) => {
    return other.workspace === target.workspace;
  };
};

/**
 * The problems of the files that take the name of an earlier file of their target.
 */
const repeatedNameProblems = ({ index, target }: PlacedFiles): readonly string[] => {
  return Array.flatMap(target.files, ({ name }, place) => {
    const clash = Array.findFirst(Array.take(target.files, place), (other) => {
      return nameClash(name, {
        taken: other.name,
        whose: 'the name of an earlier file of the target',
      });
    });

    return Option.toArray(
      Option.map(clash, (words) => {
        return `\`targets[${index}].files[${place}].name\` ${words}; rename one`;
      }),
    );
  });
};

/**
 * What a target attaches to its GitHub Release by itself: the name, as a template of the version, and what it is. None
 * for a `files` target, whose files are named in the configuration.
 */
export const ownAsset = (target: Target) => {
  return Match.value(target).pipe(
    Match.discriminatorsExhaustive('kind')({
      files: () => {
        return Option.none();
      },
      npm: ({ workspace }) => {
        return Option.some({
          name: tarballName(workspace, '{version}'),
          what: 'npm tarball',
        });
      },
      pages: ({ workspace }) => {
        return Option.some({
          name: siteAssetName(workspace, '{version}'),
          what: 'site build',
        });
      },
    }),
  );
};

/**
 * The problems of the files that take the name another target of the workspace attaches its own artifact under.
 */
const takenNameProblems = ({ index, target }: PlacedFiles, targets: readonly Target[]): readonly string[] => {
  return Array.flatMap(targets, (other, otherIndex) => {
    const asset = Option.filter(ownAsset(other), () => {
      return isOfWorkspace(target)(other);
    });

    return Option.match(asset, {
      onNone: Function.constant([]),
      onSome: ({ name, what }) => {
        return Array.flatMap(target.files, (file, place) => {
          const clash = nameClash(file.name, {
            taken: name,
            whose: `the name \`targets[${otherIndex}]\` attaches its ${what} under`,
          });

          return Option.toArray(
            Option.map(clash, (words) => {
              return `\`targets[${index}].files[${place}].name\` ${words}; rename the file`;
            }),
          );
        });
      },
    });
  });
};

/**
 * The problems of the files a person builds beside a Pages target of the same workspace,
 * whose site is deployed from the published release in the run that makes it.
 */
const personBesideSiteProblems = ({ index, target }: PlacedFiles, targets: readonly Target[]): readonly string[] => {
  const site = Array.findFirstIndex(targets, (other) => {
    return other.kind === 'pages' && isOfWorkspace(target)(other);
  });

  return Option.match(site, {
    onNone: Function.constant([]),
    onSome: (siteIndex) => {
      return Array.filterMap(target.files, ({ builder }, place) => {
        if (builder !== 'person') {
          return Result.failVoid;
        }

        return Result.succeed(
          `\`targets[${index}].files[${place}].builder\` is \`person\`, but \`targets[${siteIndex}]\` deploys the same workspace’s site from the release, which would wait for the file: let the workflow build it, or ship it from a workspace of its own`,
        );
      });
    },
  });
};

/**
 * The problem of a `files` target beside both an npm and a Pages target of its workspace: the three would share one
 * GitHub Release, which the site needs published in the run that makes it and npm's approval holds back.
 */
const npmBesideSiteProblems = ({ index, target }: PlacedFiles, targets: readonly Target[]): readonly string[] => {
  /**
   * Where the workspace's target of a kind is in the configuration, none where it has none.
   */
  const placeOf = (kind: Target['kind']) => {
    return Array.findFirstIndex(targets, (other) => {
      return other.kind === kind && isOfWorkspace(target)(other);
    });
  };

  return Option.match(Option.all([placeOf('npm'), placeOf('pages')]), {
    onNone: Function.constant([]),
    onSome: ([npm, site]) => {
      return [
        `\`targets[${index}]\` adds files to a GitHub Release that \`targets[${npm}]\` and \`targets[${site}]\` would share with it, but the site is deployed from the published release, which waits for the approval on npm: ship the files, or the site, from a workspace of their own`,
      ];
    },
  });
};

/**
 * The problems of the files built on a Windows runner, on which release-kit does not run (`SUPPORTED_ENVIRONMENT`), so
 * the job could not even install it. A runner whose labels do not say its system is refused by the job itself.
 */
const windowsRunnerProblems = ({ index, target }: PlacedFiles): readonly string[] => {
  return Array.getSomes(
    Array.map(target.files, (file, place) => {
      return pipe(
        runnerOf(file),
        Option.flatMap(windowsLabel),
        Option.map((label) => {
          return `\`targets[${index}].files[${place}].builder.runsOn\` names the Windows runner \`${label}\`, and release-kit runs on macOS and Linux only: build the file for Windows on one of those`;
        }),
      );
    }),
  );
};

/**
 * The configuration's `files` targets, each with its place in `targets`.
 */
export const placedFiles = (config: ReleaseConfig): readonly PlacedFiles[] => {
  return Array.filterMap(config.targets, (target, index) => {
    if (target.kind !== 'files') {
      return Result.failVoid;
    }

    return Result.succeed({
      index,
      target,
    });
  });
};

/**
 * The problems of the files of the `files` targets, target by target: a name two assets of a release would share, a
 * file a person builds beside a site, files beside both an npm package and a site, and one built on a Windows runner.
 */
export const releaseFileProblems = (config: ReleaseConfig): readonly string[] => {
  return Array.flatMap(placedFiles(config), (placed) => {
    return [...repeatedNameProblems(placed), ...takenNameProblems(placed, config.targets), ...personBesideSiteProblems(placed, config.targets), ...npmBesideSiteProblems(placed, config.targets), ...windowsRunnerProblems(placed)];
  });
};
