import { Array, Effect } from 'effect';

import { repositoryScopes } from '#src/features/commits/lib/repository-scopes.ts';
import { SubjectRefused } from '#src/features/commits/lib/subject-check-failures.ts';
import { refusalText, subjectFaults, type SubjectKind } from '#src/features/commits/model/commit-subject.ts';

/**
 * How a subject is checked.
 */
interface SubjectCheckOptions {
  /**
   * Whether it is of a commit or the title of a pull request.
   */
  readonly kind: SubjectKind;
  /**
   * The root of the repository whose folders are its scopes.
   */
  readonly root: string;
}

/**
 * Checks a subject against Conventional Commits with the scopes of the repository, and fails with `SubjectRefused`,
 * which names everything that is wrong with it.
 */
export const checkSubject = Effect.fn('checkSubject')(function* (subject: string, { kind, root }: SubjectCheckOptions) {
  const scopes = yield* repositoryScopes(root);
  const faults = subjectFaults(subject, kind, scopes);

  if (Array.isReadonlyArrayNonEmpty(faults)) {
    return yield* SubjectRefused.make({
      message: refusalText(subject, faults, scopes),
    });
  }
});
