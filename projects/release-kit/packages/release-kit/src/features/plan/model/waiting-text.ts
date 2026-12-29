import { Array, Predicate } from 'effect';

import type { NamedVersion } from '#src/features/config/model/named-version.ts';
import { attachCommandLine } from '#src/features/config/model/person-files.ts';
import type { WaitingFiles } from '#src/features/plan/model/files-plan.ts';

/**
 * A tagged version of a target, and beside an npm target whether npm has published it.
 */
interface TaggedVersion extends NamedVersion {
  readonly npmPublished?: boolean;
  readonly tag: string;
}

/**
 * How a person gives up a version that waits for their files, as an alternative to attaching
 * them: by the input of a manual run, since no command does it for files alone; by the command
 * that rejects it on npm where that has it too; and not at all once npm has published it.
 */
const giveUpHint = (configFile: string, { npmPublished, version, workspace }: TaggedVersion) => {
  if (Predicate.isUndefined(npmPublished)) {
    return `, or give the version up with a manual run of the release workflow whose \`reject\` input is \`${workspace}@${version}\``;
  }

  if (npmPublished) {
    return '; npm has published the version, so it can no longer be given up';
  }

  return `, or give the version up on npm as well with \`npx release-kit reject --config ${configFile} ${workspace}@${version}\``;
};

/**
 * What a version waits for, in words: how many files, and their names.
 */
export const waitingWords = (names: readonly string[]) => {
  const count = Predicate.isTupleOf(names, 1) ? '1 file' : `${names.length} files`;

  return `${count}: ${Array.join(names, ', ')}`;
};

/**
 * What to do about a version that waits for a person's files: from where and with which
 * command they are attached, and how the version is given up where it still can be.
 */
export const attachHint = (configFile: string, version: TaggedVersion) => {
  return `In a checkout of ${version.tag}, attach with \`${attachCommandLine(configFile, version)}\`${giveUpHint(configFile, version)}.`;
};

/**
 * A version that waits for a person's files as a summary lists it: the files, and what to do ({@link attachHint}).
 */
export const waitingLine = (configFile: string, waiting: WaitingFiles) => {
  return `- ${waiting.workspace} ${waiting.version} waits for ${waitingWords(waiting.files)}. ${attachHint(configFile, waiting)}`;
};
