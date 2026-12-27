import { Array, Console, Effect, Option, Struct } from 'effect';

import { type CheckedOutVersion, releasedVersion } from '#src/features/attach/lib/checked-out-version.ts';
import { PublicationNotStarted } from '#src/features/attach/model/attach-failures.ts';
import { requireAttachable } from '#src/features/attach/model/attachable-release.ts';
import type { ObservedFilesVersion } from '#src/features/observe/model/observed-state.ts';
import { lackedFrom } from '#src/features/plan/model/lacked-files.ts';
import { RERUN_LIMIT } from '#src/features/plan/model/rerun-limit.ts';
import { attachHint, waitingWords } from '#src/features/plan/model/waiting-files.ts';
import { releaseWorkflowOf } from '#src/features/steps/lib/release-workflow.ts';
import { GitHub } from '#src/shared/api/github.ts';
import type { GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import type { Deployment } from '#src/shared/model/github-records.ts';

/**
 * The failure of a start GitHub refused, naming the run that a person starts by hand in its place.
 */
const notStarted = (run: string) => {
  return Effect.mapError(({ message }: GitHubRequestFailed) => {
    return PublicationNotStarted.make({
      fix: `Run ${run} by hand (on GitHub: Actions, the workflow, Run workflow), which publishes the release; any later run of it does too. The files stay attached.`,
      message: `Every file is attached, but the release workflow could not be started: ${message}`,
    });
  });
};

/**
 * Starts the release workflow whose run recorded a version's Deployment, whose deploy job then finds every file
 * attached and publishes.
 */
const startPublication = Effect.fnUntraced(function* (deployment: Deployment) {
  const gitHub = yield* GitHub;
  const dispatch = yield* releaseWorkflowOf(deployment).pipe(notStarted("the Project's release workflow on the default branch"));

  yield* gitHub.dispatchWorkflow(dispatch).pipe(notStarted(`${dispatch.workflow} on ${dispatch.ref}`));

  yield* Console.log(`Every file is attached. Started ${dispatch.workflow} on ${dispatch.ref}, which publishes the release.`);
});

/**
 * What a version still waits for once a person's files are attached, one line per builder.
 */
const missingLines = ({ configFile, workspace }: CheckedOutVersion, observed: ObservedFilesVersion) => {
  const { files, tag, version } = observed;
  const byPerson = lackedFrom('person', files);
  const byWorkflow = lackedFrom('workflow', files);

  const lines = [
    Option.map(Option.liftPredicate(byPerson, Array.isReadonlyArrayNonEmpty), (names) => {
      return `The release still waits for ${waitingWords(names)}. ${attachHint(configFile, {
        ...Struct.pick(observed, ['npmPublished']),
        tag: tag.name,
        version,
        workspace: workspace.name,
      })}`;
    }),
    Option.map(Option.liftPredicate(byWorkflow, Array.isReadonlyArrayNonEmpty), (names) => {
      return `The release still lacks ${waitingWords(names)}, which the release workflow builds and attaches: a run in progress goes on to publish it; otherwise rerun the run that tagged ${tag.name}, whose commit its files are built from. ${RERUN_LIMIT}`;
    }),
  ];

  return Array.getSomes(lines);
};

/**
 * What follows a complete draft: the workflow started where a Deployment names it. Without one, the run that drafted
 * the version has not reached its deploy job, which reads the draft again once it recorded the Deployment, so it finds
 * the files by itself.
 */
const publishComplete = ({ deployment, tag }: ObservedFilesVersion) => {
  return Option.match(deployment, {
    onNone: () => {
      return Console.log(`Every file is attached. The run that tagged ${tag.name} publishes the release as it goes on; where that run has ended, rerun it. ${RERUN_LIMIT}`);
    },
    onSome: startPublication,
  });
};

/**
 * What is said of a complete draft whose version npm has not published: no run is started for it, since the one that
 * follows the approval publishes the release. Without a Deployment
 * of the files, a run on a later commit does not know the version, so the run that tagged it has to go on or be rerun.
 */
const awaitsApproval = ({ configFile, workspace }: CheckedOutVersion, { deployment, tag, version }: ObservedFilesVersion) => {
  const waits = `Every file is attached. The release waits for npm to publish the version: approve it with \`npx release-kit approve --config ${configFile} ${workspace.name}@${version}\`, and the run that starts publishes the release. Where it is approved already, any later run of the release workflow publishes it.`;

  if (Option.isSome(deployment)) {
    return waits;
  }

  return `${waits} The run that tagged ${tag.name} has not recorded the Deployment of its files yet: where that run has ended, rerun it. ${RERUN_LIMIT}`;
};

/**
 * Has a version published once its draft, read after the last upload, has every file: by the release workflow, started
 * as `approve` starts it. A draft that still lacks files stays, and what it lacks is said, and so does one whose
 * version npm has not published ({@link awaitsApproval}). A version a run published meanwhile is done.
 */
export const finishVersion = Effect.fn('finishVersion')(function* (checkedOut: CheckedOutVersion, names: readonly string[]) {
  const observed = yield* releasedVersion(checkedOut);
  const release = yield* Effect.fromResult(requireAttachable(checkedOut.workspace.name, observed, names));

  if (!release.draft) {
    return yield* Console.log(`${release.tag} is published with ${Array.join(names, ', ')}: there is nothing left to do.`);
  }

  const missing = missingLines(checkedOut, observed);

  if (Array.isReadonlyArrayNonEmpty(missing)) {
    return yield* Console.log(Array.join(missing, '\n'));
  }

  if (observed.npmPublished === false) {
    return yield* Console.log(awaitsApproval(checkedOut, observed));
  }

  return yield* publishComplete(observed);
});
