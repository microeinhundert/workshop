import type { RepositoryField } from '@microeinhundert/workspaces';
import { Array, Option, Predicate, Result } from 'effect';

/**
 * The form the published packages share: the root's URL and the package's folder.
 */
interface ExpectedRepository {
  readonly folder: string;
  readonly url: string;
}

/**
 * The `repository` object of a manifest.
 */
type RepositoryObject = Exclude<RepositoryField, string>;

/**
 * The repository URL a manifest declares: its `repository` string or the `url` of its `repository` object; none where
 * it declares neither.
 */
export const declaredUrl = (repository: RepositoryField | undefined): Option.Option<string> => {
  if (Predicate.isString(repository)) {
    return Option.some(repository);
  }

  return Option.fromUndefinedOr(repository?.url);
};

/**
 * What a field holds, as a message names it: its text in backticks, or `missing`.
 */
const shown = (value: string | undefined): string => {
  if (Predicate.isString(value)) {
    return `\`${value}\``;
  }

  return 'missing';
};

/**
 * The problems of a declared `repository` object: a `type` that is not `git`, a `url` that is not the root's and a
 * `directory` that is not the package's folder.
 */
const objectProblems = (declared: RepositoryObject, expected: ExpectedRepository): readonly string[] => {
  const file = `${expected.folder}/package.json`;

  const problems: readonly (readonly [boolean, string])[] = [
    [declared.type === 'git', `The \`repository.type\` of ${file} is ${shown(declared.type)}, not \`git\`.`],
    [declared.url === expected.url, `The \`repository.url\` of ${file} is ${shown(declared.url)}, not the root's \`${expected.url}\`.`],
    [declared.directory === expected.folder, `The \`repository.directory\` of ${file} is ${shown(declared.directory)}, not \`${expected.folder}\`.`],
  ];

  return Array.filterMap(problems, ([holds, message]) => {
    if (holds) {
      return Result.failVoid;
    }

    return Result.succeed(message);
  });
};

/**
 * The problems of one declared `repository` against the form the published packages share, one message per problem:
 * none declared, a string, or an object whose `type` is not `git`, whose `url` is not the root's or whose `directory`
 * is not the package's folder.
 */
export const repositoryProblems = (repository: RepositoryField | undefined, expected: ExpectedRepository): readonly string[] => {
  if (Predicate.isUndefined(repository)) {
    return [`The published package ${expected.folder} declares no \`repository\`.`];
  }

  if (Predicate.isString(repository)) {
    return [`The \`repository\` of ${expected.folder}/package.json is a string, not an object with \`type\`, \`url\` and \`directory\`.`];
  }

  return objectProblems(repository, expected);
};
