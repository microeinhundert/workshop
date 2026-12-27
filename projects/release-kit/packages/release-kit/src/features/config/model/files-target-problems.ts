import { Array, Function, Match, Option, pipe, Result } from 'effect';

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
export const ofWorkspace = (target: Target) => {
  return (other: Target) => {
    return other.workspace === target.workspace;
  };
};

/**
 * The problems of the files that take the name of an earlier file of their target.
 */
const repeatedNameProblems = ({ index, target }: PlacedFiles): readonly string[] => {
  return Array.flatMap(target.files, ({ name }, place) => {
    const earlier = Array.some(Array.take(target.files, place), (other) => {
      return other.name === name;
    });

    if (!earlier) {
      return [];
    }

    return [`\`targets[${index}].files[${place}].name\` is \`${name}\`, the name of an earlier file of the target: a release holds one asset of a name; rename one`];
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
      return ofWorkspace(target)(other);
    });

    return Option.match(asset, {
      onNone: Function.constant([]),
      onSome: ({ name, what }) => {
        return Array.filterMap(target.files, (file, place) => {
          if (file.name !== name) {
            return Result.failVoid;
          }

          return Result.succeed(`\`targets[${index}].files[${place}].name\` is \`${name}\`, the name \`targets[${otherIndex}]\` attaches its ${what} under: a release holds one asset of a name; rename the file`);
        });
      },
    });
  });
};

/**
 * The problems of the files a person builds beside a Pages target of the same workspace, whose site is deployed from
 * the published release in the run that makes it.
 */
const personBesideSiteProblems = ({ index, target }: PlacedFiles, targets: readonly Target[]): readonly string[] => {
  const site = Array.findFirstIndex(targets, (other) => {
    return other.kind === 'pages' && ofWorkspace(target)(other);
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
 * The problems of the files of the `files` targets, target by target: a name two assets of a release would share, and a
 * file a person builds beside a site.
 */
export const releaseFileProblems = (config: ReleaseConfig): readonly string[] => {
  return Array.flatMap(placedFiles(config), (placed) => {
    return [...repeatedNameProblems(placed), ...takenNameProblems(placed, config.targets), ...personBesideSiteProblems(placed, config.targets)];
  });
};

/**
 * The problems of the `files` targets that would be released: this version of release-kit decodes and checks them, and
 * neither plans nor releases them, so loading a configuration that has one fails rather than leaving its files out in
 * silence.
 */
export const unreleasableProblems = (config: ReleaseConfig): readonly string[] => {
  return pipe(
    placedFiles(config),
    Array.map(({ index }) => {
      return `\`targets[${index}]\` is a files target, which this version of release-kit checks but cannot release yet: remove it until a version that releases files is installed`;
    }),
  );
};
