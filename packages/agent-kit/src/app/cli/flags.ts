import { RepositoryShorthand } from '@microeinhundert/git';
import { Schema } from 'effect';
import { Flag } from 'effect/cli';

/**
 * A pull request's number: a positive integer.
 */
const PullNumberSchema = Schema.Int.check(Schema.isGreaterThan(0));

/**
 * `--pr`: the number of the pull request.
 */
export const pullFlag = Flag.Int('pr').pipe(Flag.withSchema(PullNumberSchema), Flag.withDescription('The number of the pull request, a positive integer'));

/**
 * `--repository`: the repository as `<owner>/<name>`, read as a GitHub repository.
 */
export const repositoryFlag = Flag.String('repository').pipe(Flag.withSchema(RepositoryShorthand), Flag.withDescription('The repository, as <owner>/<name>'));
