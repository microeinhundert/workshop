import { Array, Predicate } from 'effect';

import type { WaitingFiles } from '#src/features/plan/model/file-work.ts';

/**
 * A version of a target, by its workspace's package name.
 */
interface NamedVersion {
  readonly version: string;
  readonly workspace: string;
}

/**
 * The command that attaches a version's files a person builds, as release-kit shows it wherever such a file is awaited:
 * with the Project's configuration file, as its commands were given it.
 */
const attachCommand = (configFile: string, { version, workspace }: NamedVersion) => {
  return `npx release-kit attach ${workspace}@${version} --config ${configFile}`;
};

/**
 * How a person gives up a version that waits for their files: by the input of a manual run, since no command does it.
 */
const giveUpHint = ({ version, workspace }: NamedVersion) => {
  return `give the version up with a manual run of the release workflow whose \`reject\` input is \`${workspace}@${version}\``;
};

/**
 * What a version waits for, in words: how many files, and their names.
 */
export const waitingWords = (names: readonly string[]) => {
  const count = Predicate.isTupleOf(names, 1) ? '1 file' : `${names.length} files`;

  return `${count}: ${Array.join(names, ', ')}`;
};

/**
 * A tagged version of a target.
 */
interface TaggedVersion extends NamedVersion {
  readonly tag: string;
}

/**
 * What to do about a version that waits for a person's files: from where and with which command they are attached, or
 * how the version is given up.
 */
export const attachHint = (configFile: string, version: TaggedVersion) => {
  return `In a checkout of ${version.tag}, attach with \`${attachCommand(configFile, version)}\`, or ${giveUpHint(version)}.`;
};

/**
 * A version that waits for a person's files as a summary lists it: the files, and what to do ({@link attachHint}).
 */
export const waitingLine = (configFile: string, waiting: WaitingFiles) => {
  return `- ${waiting.workspace} ${waiting.version} waits for ${waitingWords(waiting.files)}. ${attachHint(configFile, waiting)}`;
};
