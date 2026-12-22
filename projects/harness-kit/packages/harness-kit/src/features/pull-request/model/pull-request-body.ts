import { Array, Function, Number, Option, pipe, RegExp, String } from 'effect';

import type { PullRequest } from '#src/features/forge/model/forge-records.ts';
import type { TrackerCapabilities } from '#src/features/tracker/model/tracker-records.ts';
import { shownName } from '#src/shared/model/printed-text.ts';
import { checkedRegExp, wrapped } from '#src/shared/model/regexp-text.ts';

/**
 * The first `/pull/<number>` of a tool's answer: the pull request a create or an edit printed.
 */
const PULL_NUMBER = /\/pull\/(?<number>[1-9][0-9]*)/u;

/**
 * The `/<owner>/<name>/pull/<number>` of a tool's answer: the repository the pull request a create or an edit printed
 * lives in, which `--repo` may have named.
 */
const PULL_REPOSITORY = /[a-z][a-z\d+.-]*:\/\/[^/\s]+\/(?<repository>[^/\s]+\/[^/\s]+)\/pull\/[1-9][0-9]*/u;

/**
 * The pull request number a tool's answer names, if any.
 */
export const answeredNumber = (answer: string): Option.Option<number> => {
  return pipe(PULL_NUMBER.exec(answer)?.groups?.number, Option.fromNullishOr, Option.flatMap(Number.parse));
};

/**
 * The repository (`owner/name`) of the pull request a tool's answer names, if its URL gives it.
 */
export const answeredRepository = (answer: string): Option.Option<string> => {
  return pipe(
    answer,
    String.match(PULL_REPOSITORY),
    Option.flatMapNullishOr((match) => {
      return match.groups?.repository;
    }),
  );
};

/**
 * The first line of a body that is not blank, with carriage returns removed; none for an empty body.
 */
const firstBodyLine = (body: string): Option.Option<string> => {
  const lines = pipe(body, String.replaceAll('\r', ''), String.split('\n'), Array.map(String.trim));

  return Array.findFirst(lines, String.isNonEmpty);
};

/**
 * The pattern a first line must match: the configured one with `{issue_url}` replaced by the pattern of any issue's
 * URL, the tracker's template with its `{key}` standing for the key pattern.
 */
const firstLinePattern = (firstLine: string, capabilities: TrackerCapabilities) => {
  const line = wrapped(capabilities.keyPattern, (key) => {
    const issueUrl = pipe(RegExp.escape(capabilities.issueUrlTemplate), String.replaceAll(RegExp.escape('{key}'), `(?:${key})`));

    return pipe(firstLine, String.replaceAll('{issue_url}', issueUrl));
  });

  return checkedRegExp(line);
};

/**
 * Whether a pull request's body opens with a line the configured pattern matches.
 */
export const opensRight = (body: string, firstLine: string, capabilities: TrackerCapabilities) => {
  const pattern = firstLinePattern(firstLine, capabilities);

  return Option.exists(firstBodyLine(body), (line) => {
    return pattern.test(line);
  });
};

/**
 * The issue URL the body should open with, from the key the title names; a description of it when the title names
 * none.
 */
const expectedLink = (pullRequest: PullRequest, capabilities: TrackerCapabilities) => {
  const key = pipe(
    pullRequest.title,
    String.match(
      checkedRegExp(
        wrapped(capabilities.keyPattern, (pattern) => {
          return `(?:${pattern})`;
        }),
      ),
    ),
    Option.map((match) => {
      return match[0];
    }),
  );

  return Option.match(key, {
    onNone: Function.constant('its issue’s URL (the title names no key to guess it from)'),
    onSome: (found) => {
      return pipe(capabilities.issueUrlTemplate, String.replaceAll('{key}', shownName(found)));
    },
  });
};

/**
 * The refusal of a body that does not open right: the pattern it misses and how to repair it.
 */
export const bodyRefusal = (pullRequest: PullRequest, firstLine: string, capabilities: TrackerCapabilities) => {
  const file = `pr-${pullRequest.number}-body.md`;

  return {
    fix: `gh pr view ${pullRequest.number} --json body -q .body > ${file}, put ${expectedLink(pullRequest, capabilities)} alone on its first line, then gh pr edit ${pullRequest.number} --body-file ${file}`,
    reason: `The body of pull request #${pullRequest.number} must open with a line that matches the configured first line (${firstLine}, {issue_url} standing for an issue's URL).`,
  };
};
