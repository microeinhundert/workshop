import { Array, Function, Option, Result } from 'effect';

import type { ReleaseConfig, Target } from '#src/features/config/model/release-config.ts';

/**
 * A version of a target, by its workspace's package name.
 */
export interface NamedVersion {
  readonly version: string;
  readonly workspace: string;
}

/**
 * The command that attaches a version's files a person builds, as release-kit shows it wherever it speaks of such a
 * file: with the Project's configuration file, as release-kit was given it.
 */
export const attachCommand = (configFile: string, { version, workspace }: NamedVersion) => {
  return `npx release-kit attach ${workspace}@${version} --config ${configFile}`;
};

/**
 * The names of a target's files a person builds, with the version's place left open; none where it has no such file.
 */
const personNames = (target: Target) => {
  if (target.kind !== 'files') {
    return Option.none();
  }

  const names = Array.filterMap(target.files, ({ builder, name }) => {
    if (builder !== 'person') {
      return Result.failVoid;
    }

    return Result.succeed(`\`${name}\``);
  });

  return Option.liftPredicate(names, Array.isReadonlyArrayNonEmpty);
};

/**
 * What a Project's releases need a person for, as a line per target with files a person builds: which files, and the
 * command that attaches them to a version.
 */
export const personFileLines = (config: ReleaseConfig, configFile: string) => {
  return Array.filterMap(config.targets, (target) => {
    return Option.match(personNames(target), {
      onNone: Function.constant(Result.failVoid),
      onSome: (names) => {
        const command = attachCommand(configFile, {
          version: '<version>',
          workspace: target.workspace,
        });

        return Result.succeed(`Every release of \`${target.workspace}\` waits for a person to build and attach ${Array.join(names, ', ')}: in a checkout of its tag, with \`${command}\`.`);
      },
    });
  });
};
