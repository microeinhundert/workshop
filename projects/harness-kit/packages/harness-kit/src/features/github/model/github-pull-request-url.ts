import { Number, Option, pipe, String } from 'effect';

/**
 * A pull request's link as Markdown, for a message that shows how one is written.
 */
export const PULL_REQUEST_LINK_EXAMPLE = '[#32](https://github.com/<owner>/<repo>/pull/32)';

/**
 * The first `/pull/<number>` of a tool's answer: the pull request a create or an edit printed.
 */
const PULL_NUMBER = /\/pull\/(?<number>[1-9][0-9]*)/u;

/**
 * The `/<owner>/<name>/pull/<number>` of a tool's answer: the repository the pull
 * request a create or an edit printed lives in, which `--repo` may have named.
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
