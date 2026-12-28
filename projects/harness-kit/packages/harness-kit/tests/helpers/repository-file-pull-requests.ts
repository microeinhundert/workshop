import { Option } from 'effect';

import { changedFile, page, plain, pullRequest, type PullRequestAnswers } from '#tests/helpers/repository-pull-request-answers.ts';

/**
 * The pull requests into `main` that the list of their files decides, each named by what GitHub says of it.
 */
export const FILE_PULL_REQUESTS = {
  copiedFromNowhere: 2363,
  copiedGuardedFile: 2361,
  emptyOldPath: 2368,
  missingFilesPage: 2354,
  modifiedFromGuardedFile: 2366,
  namelessFile: 2367,
  noFiles: 2370,
  renamedFromNowhere: 2362,
  renamedGuardedFile: 2353,
  unknownFileStatus: 2369,
  unreadableFiles: 2355,
};

/**
 * What GitHub says of each of the {@link FILE_PULL_REQUESTS}: a `plain` one but for its files.
 */
export const FILE_PULL_REQUEST_ANSWERS: readonly PullRequestAnswers[] = [
  {
    ...plain(FILE_PULL_REQUESTS.copiedFromNowhere),
    files: Option.some([[changedFile('docs/instructions.md', 'copied')]]),
  },
  {
    ...plain(FILE_PULL_REQUESTS.copiedGuardedFile),
    files: Option.some([[changedFile('docs/instructions.md', 'copied', 'AGENTS.md')]]),
  },
  {
    ...plain(FILE_PULL_REQUESTS.emptyOldPath),
    files: Option.some([[changedFile('docs/instructions.md', 'renamed', '')]]),
  },
  {
    ...plain(FILE_PULL_REQUESTS.missingFilesPage),
    files: Option.some([page(['docs/conventions.md', 'docs/machine-setup.md'])]),
    pullRequest: pullRequest(FILE_PULL_REQUESTS.missingFilesPage, {
      files: 3,
    }),
  },
  {
    ...plain(FILE_PULL_REQUESTS.modifiedFromGuardedFile),
    files: Option.some([[changedFile('docs/instructions.md', 'modified', 'AGENTS.md')]]),
  },
  {
    ...plain(FILE_PULL_REQUESTS.namelessFile),
    files: Option.some([[changedFile('')]]),
  },
  {
    ...plain(FILE_PULL_REQUESTS.noFiles),
    files: Option.some([[]]),
    pullRequest: pullRequest(FILE_PULL_REQUESTS.noFiles, {
      files: 0,
    }),
  },
  {
    ...plain(FILE_PULL_REQUESTS.renamedFromNowhere),
    files: Option.some([[changedFile('docs/instructions.md', 'renamed')]]),
  },
  {
    ...plain(FILE_PULL_REQUESTS.renamedGuardedFile),
    files: Option.some([[changedFile('docs/instructions.md', 'renamed', 'AGENTS.md')]]),
  },
  {
    ...plain(FILE_PULL_REQUESTS.unknownFileStatus),
    files: Option.some([[changedFile('docs/instructions.md', 'moved')]]),
  },
  {
    ...plain(FILE_PULL_REQUESTS.unreadableFiles),
    files: Option.none(),
  },
];
