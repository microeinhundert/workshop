import { Array, Option, pipe } from 'effect';

import { isOfWorkspace, ownAsset, placedFiles, type PlacedFiles } from '#src/features/config/model/files-target-problems.ts';
import { nameClash } from '#src/features/config/model/name-clash.ts';
import type { ReleaseConfig, Target } from '#src/features/config/model/release-config.ts';
import { isKeptName, type ReleaseFile, sharedEntryName, withVersion } from '#src/features/config/model/release-files.ts';

/**
 * A version of a workspace, whose release files' names are checked with it filled in.
 */
interface FilledVersion {
  readonly version: string;
  readonly workspace: string;
}

/**
 * A release file with its place in the configuration and its name at a version.
 */
interface FilledFile {
  readonly file: ReleaseFile;
  readonly name: string;
  readonly path: string;
}

/**
 * The problem of a name GitHub would change at a version, such as one with a
 * version's build metadata (`+`): the asset would never be found under it.
 */
const changedNameProblems = ({ name, path }: FilledFile): readonly string[] => {
  if (isKeptName(name)) {
    return [];
  }

  return [`\`${path}.name\` is \`${name}\`, which GitHub changes on upload, so the file would never count as attached: release a version without build metadata (\`+…\`), or take \`{version}\` out of the name`];
};

/**
 * The problem of a file whose name is an earlier one's at a version.
 */
const repeatedNameProblems = (files: readonly FilledFile[]) => {
  return Array.flatMap(files, ({ name, path }, place) => {
    const clash = Array.findFirst(Array.take(files, place), (other) => {
      return nameClash(name, {
        taken: other.name,
        whose: `the name of \`${other.path}\``,
      });
    });

    return Option.toArray(
      Option.map(clash, (words) => {
        return `\`${path}.name\` ${words}; rename one`;
      }),
    );
  });
};

/**
 * The problems of the files whose name another target of the workspace attaches its own artifact under at a version.
 */
const takenNameProblems = (files: readonly FilledFile[], siblings: readonly Target[], version: string) => {
  const assets = pipe(siblings, Array.map(ownAsset), Array.getSomes);

  return Array.flatMap(assets, (asset) => {
    const taken = withVersion(asset.name, version);

    return Array.flatMap(files, ({ name, path }) => {
      const clash = nameClash(name, {
        taken,
        whose: `the name the workspace’s ${asset.what} is attached under`,
      });

      return Option.toArray(
        Option.map(clash, (words) => {
          return `\`${path}.name\` ${words}; rename the file`;
        }),
      );
    });
  });
};

/**
 * The problem of an archive of which two entries have one name at a version.
 */
const sharedEntryProblems = ({ file, path }: FilledFile, version: string) => {
  const entries = Array.map(file.pack ?? [], (entry) => {
    return withVersion(entry, version);
  });

  return Option.toArray(
    Option.map(sharedEntryName(entries), (name) => {
      return `\`${path}.pack\` names several entries called \`${name}\`, and each lies at the archive’s top level under its own name: rename one, or pack a folder that holds them all`;
    }),
  );
};

/**
 * The files of a `files` target at a version.
 */
const filledFiles = ({ index, target }: PlacedFiles, version: string) => {
  return Array.map(target.files, (file, place): FilledFile => {
    return {
      file,
      name: withVersion(file.name, version),
      path: `targets[${index}].files[${place}]`,
    };
  });
};

/**
 * The problems of the names of a version's release files once the version is filled in, which the
 * templates checked as the configuration loads do not show: `a-1.2.0.json` meets `a-{version}.json`
 * only at 1.2.0. Two files of one name, one that takes the name of the npm tarball or site build of
 * the same workspace, an archive with two entries of one name, and a name GitHub changes.
 */
export const filledNameProblems = (config: ReleaseConfig, { version, workspace }: FilledVersion): readonly string[] => {
  return Array.flatMap(placedFiles(config), (placed) => {
    if (placed.target.workspace !== workspace) {
      return [];
    }

    const files = filledFiles(placed, version);
    const siblings = Array.filter(config.targets, isOfWorkspace(placed.target));

    return [
      ...Array.flatMap(files, changedNameProblems),
      ...repeatedNameProblems(files),
      ...takenNameProblems(files, siblings, version),
      ...Array.flatMap(files, (file) => {
        return sharedEntryProblems(file, version);
      }),
    ];
  });
};
