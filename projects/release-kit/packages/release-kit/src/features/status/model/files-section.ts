import { Array, Function, Match, Option, Result, Struct } from 'effect';

import { carries, type ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { laneEnvironment, releasedOnce } from '#src/features/observe/model/deployments.ts';
import type { ObservedFile, ObservedFiles, ObservedFilesVersion, RemovedFiles } from '#src/features/observe/model/observed-state.ts';
import { lackedFrom } from '#src/features/plan/model/lacked-files.ts';
import { intendedFiles } from '#src/features/plan/model/lane-history.ts';
import { filesTargetOf } from '#src/features/plan/model/release-lanes.ts';
import { isTargeted, untargetedNotice } from '#src/features/plan/model/removed-files.ts';
import { RERUN_LIMIT } from '#src/features/plan/model/rerun-limit.ts';
import { attachHint } from '#src/features/plan/model/waiting-files.ts';
import { lanesByName } from '#src/features/settings/model/lane-approvals.ts';

/**
 * Where a version's GitHub Release is: not seen, a draft, or published.
 */
type ReleasePoint = 'draft' | 'published' | 'unseen';

/**
 * Where the GitHub Release of a version is, a published one before a draft.
 */
const pointOf = ({ releases }: ObservedFilesVersion): ReleasePoint => {
  return Array.match(releases, {
    onEmpty: Function.constant('unseen'),
    onNonEmpty: (seen) => {
      if (Array.every(seen, Struct.get('draft'))) {
        return 'draft';
      }

      return 'published';
    },
  });
};

/**
 * How the status names who builds a release file.
 */
const builderName = (builder: ObservedFile['builder']) => {
  return Match.value(builder).pipe(Match.when('person', Function.constant('a person')), Match.when('workflow', Function.constant('the workflow')), Match.exhaustive);
};

/**
 * The release files a version still lacks, each with who builds it.
 */
const lacked = (files: readonly ObservedFile[]) => {
  return Array.filterMap(files, ({ builder, name, whole }) => {
    if (whole) {
      return Result.failVoid;
    }

    return Result.succeed(`\`${name}\` (from ${builderName(builder)})`);
  });
};

/**
 * What a complete draft still waits for, as the plan decides it: its tag, or the run that tagged it where no Deployment
 * says which files it was drafted for, npm where it has not published the version, else any run; nothing is said where
 * the Deployments were not read.
 */
const awaited = ({ deployment, npmPublished, tag }: ObservedFilesVersion, deploymentsRead: boolean) => {
  if (Option.isNone(tag.commit)) {
    return `, but no tag ${tag.name}: put the tag on the commit its files are built from.`;
  }

  if (!deploymentsRead) {
    return '.';
  }

  if (Option.isNone(deployment)) {
    return `, but its run was cut off before it published it: rerun the run that tagged ${tag.name}. ${RERUN_LIMIT}`;
  }

  if (npmPublished === false) {
    return ', and it is published once the version is approved on npm.';
  }

  return ', and a run of the release workflow publishes it.';
};

/**
 * What the status says of a target's files is read from: the Project's configuration and its file as the command was
 * given it, and whether the Deployments could be read.
 */
interface StatusSource {
  readonly config: ReleaseConfig;
  readonly configFile: string;
  readonly deploymentsRead: boolean;
}

/**
 * What a person does about a draft that lacks files of theirs, none where it lacks none or has no tag to build them
 * from.
 */
const personHint = (configFile: string, workspace: string, observed: ObservedFilesVersion) => {
  const { files, tag, version } = observed;

  if (Option.isNone(tag.commit) || Array.isReadonlyArrayEmpty(lackedFrom('person', files))) {
    return '';
  }

  return ` ${attachHint(configFile, {
    ...Struct.pick(observed, ['npmPublished']),
    tag: tag.name,
    version,
    workspace,
  })}`;
};

/**
 * What is said of an unfinished draft of a workspace's version.
 */
const draftLine = ({ configFile, deploymentsRead }: StatusSource, workspace: string, observed: ObservedFilesVersion) => {
  return Array.match(lacked(observed.files), {
    onEmpty: () => {
      return `- ${observed.version} is not released: its draft GitHub Release has every file${awaited(observed, deploymentsRead)}`;
    },
    onNonEmpty: (names) => {
      return `- ${observed.version} is not released: its draft GitHub Release lacks ${Array.join(names, ', ')}.${personHint(configFile, workspace, observed)}`;
    },
  });
};

/**
 * What is said of a version that is published but not recorded as released.
 */
const publishedLine = (version: string, missing: readonly string[]) => {
  return Array.match(missing, {
    onEmpty: () => {
      return `- ${version} is published with every file, but not recorded as released: a run of the release workflow finishes it.`;
    },
    onNonEmpty: (names) => {
      return `- ${version} is published without ${Array.join(names, ', ')}: release a new version, since nothing is attached to a published GitHub Release.`;
    },
  });
};

/**
 * The line of a published version: none where the Deployments were not read, since one may say it is released, nor
 * where it has neither a Deployment nor any of the files, as one published before its workspace had the target.
 */
const publishedVersion = ({ deployment, files, version }: ObservedFilesVersion, deploymentsRead: boolean) => {
  const begun = Option.isSome(deployment) || Array.some(files, Struct.get('whole'));

  if (!deploymentsRead || !begun) {
    return Option.none<string>();
  }

  return Option.some(publishedLine(version, lacked(files)));
};

/**
 * Why a GitHub Release may not be seen though it is there.
 */
const DRAFTS_HIDDEN = 'A draft shows only to a token with push access.';

/**
 * The line of a version whose GitHub Release is not seen: none before the version is tagged.
 */
const unseenVersion = ({ tag, version }: ObservedFilesVersion) => {
  return Option.map(tag.commit, () => {
    return `- ${version} is tagged, but no GitHub Release of it is seen. ${DRAFTS_HIDDEN}`;
  });
};

/**
 * The line of a version that is begun and not finished, none of a released, a rejected or an untouched one.
 */
const unfinishedLine = (source: StatusSource, target: Pick<ObservedFiles, 'deployments' | 'workspace'>) => {
  return (observed: ObservedFilesVersion): Option.Option<string> => {
    if (observed.rejected || releasedOnce(target.deployments, observed.version)) {
      return Option.none();
    }

    return Match.value(pointOf(observed)).pipe(
      Match.when('draft', () => {
        return Option.some(draftLine(source, target.workspace, observed));
      }),
      Match.when('published', () => {
        return publishedVersion(observed, source.deploymentsRead);
      }),
      Match.when('unseen', () => {
        return unseenVersion(observed);
      }),
      Match.exhaustive,
    );
  };
};

/**
 * A line per lane the target carries: the version released there, the newest one, since files are never rolled back.
 */
const laneLines = ({ config, deploymentsRead }: StatusSource, observed: ObservedFiles) => {
  const target = filesTargetOf(config, observed.workspace);

  return Array.filterMap(lanesByName(config), ([name, lane]) => {
    const carried = Option.exists(target, (found) => {
      return carries(found, name, lane);
    });

    if (!carried) {
      return Result.failVoid;
    }

    if (!deploymentsRead) {
      return Result.succeed(`- \`${name}\`: released unconfirmed`);
    }

    const released = intendedFiles(observed.deployments, {
      environment: laneEnvironment(config.name, name),
      workspace: observed.workspace,
    });

    return Result.succeed(`- \`${name}\`: released ${Option.getOrElse(released, Function.constant('none'))}`);
  });
};

/**
 * An observed `files` target's section of the status: its heading, a line per lane it carries, and a line per version
 * that is begun and not finished, its manifest's first, naming the files it still lacks and who builds each, with the
 * command that attaches a person's.
 */
export const filesSection = (source: StatusSource) => {
  return (observed: ObservedFiles) => {
    const unfinished = Array.getSomes(Array.map([observed, ...observed.earlier], unfinishedLine(source, observed)));

    return [`### Files of \`${observed.workspace}\``, '', ...laneLines(source, observed), ...unfinished, ''];
  };
};

/**
 * The line of an unreleased version whose workspace has no target any more, which is what the plan says of it
 * ({@link untargetedNotice}): none of a rejected one, nor of one a person published, which no run records any more.
 */
const untargetedLine = (removed: RemovedFiles) => {
  return (observed: ObservedFilesVersion) => {
    if (observed.rejected) {
      return Option.none<string>();
    }

    const notice = `- ${untargetedNotice(removed, observed)}`;

    return Match.value(pointOf(observed)).pipe(
      Match.when('draft', () => {
        return Option.some(notice);
      }),
      Match.when('published', () => {
        return Option.none<string>();
      }),
      Match.when('unseen', () => {
        return Option.some(`${notice} ${DRAFTS_HIDDEN}`);
      }),
      Match.exhaustive,
    );
  };
};

/**
 * The section of a workspace whose `files` target the configuration no longer has: its heading, and a line per version
 * its Deployments still say is unreleased, which a run finishes only beside another target of the workspace.
 */
export const removedFilesSection = (source: StatusSource) => {
  return (removed: RemovedFiles) => {
    const line = isTargeted(source.config, removed.workspace) ? unfinishedLine(source, removed) : untargetedLine(removed);
    const unfinished = Array.getSomes(Array.map(removed.versions, line));

    return Array.match(unfinished, {
      onEmpty: Array.empty<string>,
      onNonEmpty: (lines) => {
        return [`### Files of \`${removed.workspace}\``, '', '- The configuration has no `files` target of it any more.', ...lines, ''];
      },
    });
  };
};
