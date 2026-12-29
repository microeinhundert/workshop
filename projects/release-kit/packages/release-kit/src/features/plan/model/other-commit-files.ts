import { Array, Function, Option, Struct } from 'effect';

import { combined, type FilePlan, NO_FILES, onlyNoting } from '#src/features/plan/model/files-plan.ts';
import { type FilesInLane, labelOf, npmFact, releaseFields } from '#src/features/plan/model/files-version.ts';
import { lackedFiles, lackedFrom } from '#src/features/plan/model/lacked-files.ts';
import { RERUN_LIMIT } from '#src/features/plan/model/rerun-limit.ts';

/**
 * What a version of another commit without a Deployment waits for. Nobody knows what its commit declared, so even a
 * draft with every file declared today may lack one; nor whether a run of the target ever tagged it: a tag older than
 * the target has no run that builds its files, so the notice says what helps there too.
 */
const undeployed = (version: FilesInLane) => {
  const { files, tag } = version.observed;
  const lacked = lackedFiles(files);

  if (Array.isReadonlyArrayEmpty(lacked)) {
    return `${labelOf(version)} carries every file the configuration names today, but it is tagged on another commit and no Deployment says which files it was drafted for, so it is not published: rerun the run that tagged ${tag.name}. ${RERUN_LIMIT}`;
  }

  return `${labelOf(version)} lacks ${Array.join(lacked, ', ')} on its GitHub Release, and no Deployment says a run got as far as releasing it: where the run that tagged ${tag.name} was cut off, rerun it; where the tag is older than the files target, release a new version, since no run builds files for this one. ${RERUN_LIMIT}`;
};

/**
 * The plan of a version of another commit whose Deployment says which files it was drafted
 * for: it waits for the files of a person it lacks (`waitingFiles`), and those of the workflow
 * only the run of its own commit builds, which a notice says. It may lack some of both.
 */
const awaitingFiles = (version: FilesInLane): FilePlan => {
  const { files, tag } = version.observed;

  const waiting = Array.match(lackedFrom('person', files), {
    onEmpty: Function.constant(NO_FILES),
    onNonEmpty: (names): FilePlan => {
      return {
        ...NO_FILES,
        waitingFiles: [
          {
            ...releaseFields(version),
            ...npmFact(version),
            files: names,
          },
        ],
      };
    },
  });

  return Array.match(lackedFrom('workflow', files), {
    onEmpty: Function.constant(waiting),
    onNonEmpty: (names) => {
      return combined(waiting, onlyNoting(`${labelOf(version)} still lacks ${Array.join(names, ', ')} on its GitHub Release: rerun the run that tagged ${tag.name}, whose commit its files are built from. ${RERUN_LIMIT}`));
    },
  });
};

/**
 * What an unfinished version waits for that the run cannot do: its tag, where it has none, or the files it lacks
 * ({@link awaitingFiles}); without a Deployment, {@link undeployed} says it.
 */
export const unfinishedFiles = (version: FilesInLane) => {
  const { deployment, tag } = version.observed;

  if (Option.isNone(tag.commit)) {
    return onlyNoting(`${labelOf(version)} was begun but has no tag ${tag.name}, so it is not published: put the tag on the commit its files are built from.`);
  }

  if (Option.isNone(deployment)) {
    return onlyNoting(undeployed(version));
  }

  return awaitingFiles(version);
};

/**
 * Whether a version is another commit's to finish: it is tagged there, or it has files without a
 * tag, which are of a commit nobody knows, since a run tags a version before it attaches anything.
 * The build job reads tags as every job does, but no drafts, so the tag also keeps it from building
 * again what a draft already carries; the files of a draft without a tag it builds for nothing.
 */
export const isOfAnotherCommit = ({ commit, observed }: FilesInLane) => {
  return Option.match(observed.tag.commit, {
    onNone: () => {
      return Array.some(observed.files, Struct.get('whole'));
    },
    onSome: (tagged) => {
      return tagged !== commit;
    },
  });
};
