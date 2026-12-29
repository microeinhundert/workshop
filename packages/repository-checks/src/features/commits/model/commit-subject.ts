import { unindent } from '@microeinhundert/effect-kit';
import { Array, Option, Predicate, Schema, String } from 'effect';

/**
 * What a subject is of: a commit, which git may have written itself, or
 * a pull request, whose title becomes the subject of a commit on `main`.
 */
export type SubjectKind = 'commit' | 'title';

/**
 * The types a subject may have.
 */
const TYPES: readonly string[] = ['feat', 'fix', 'docs', 'style', 'refactor', 'perf', 'test', 'build', 'ci', 'chore', 'revert'];

/**
 * The start of a subject git writes itself: a merge, a revert, the revert of a
 * revert, and the commits a later `git rebase --autosquash` folds into another.
 */
const GIT_FORM = /^(?:Merge |(?:Reapply|Revert) "|(?:amend|fixup|squash)! )/u;

/**
 * A subject up to its colon, however the colon is spaced, and what follows it.
 */
const SUBJECT = /^(?<type>[^\s():!]+)(?:\((?<scope>[^()]*)\))?!?(?<colon>\s*:\s*)(?<description>.*)$/u;

/**
 * What stands between two scopes where a subject names more than one.
 */
const SCOPE_SEPARATOR = /[\s,/&+]/u;

/**
 * The parts of a subject, as {@link SUBJECT} names them: the group of a scope left out is there and `undefined`.
 */
const SubjectPartsSchema = Schema.Struct({
  colon: Schema.String,
  description: Schema.String,
  scope: Schema.UndefinedOr(Schema.String),
  type: Schema.String,
});

/**
 * The parts of a subject as a value.
 */
type SubjectParts = typeof SubjectPartsSchema.Type;

/**
 * Reads the parts of a subject from the groups of a match, none where nothing matched.
 */
const decodeParts = Schema.decodeUnknownOption(SubjectPartsSchema);

/**
 * What is wrong with a subject's type.
 */
const typeFault = ({ type }: SubjectParts) => {
  if (Array.contains(TYPES, type)) {
    return Option.none();
  }

  return Option.some(`\`${type}\` is not a type.`);
};

/**
 * What is wrong with a subject's scope, which it may leave out.
 */
const scopeFault = ({ scope }: SubjectParts, scopes: readonly string[]) => {
  if (Predicate.isUndefined(scope) || Array.contains(scopes, scope)) {
    return Option.none();
  }

  if (String.isEmpty(String.trim(scope))) {
    return Option.some('Its parentheses hold no scope.');
  }

  return Option.some(SCOPE_SEPARATOR.test(scope) ? `\`${scope}\` names more than one scope.` : `\`${scope}\` is not a scope.`);
};

/**
 * What is wrong with a subject from its colon on.
 */
const descriptionFault = ({ colon, description }: SubjectParts) => {
  if (String.isEmpty(description)) {
    return Option.some('It has no description after the colon.');
  }

  if (colon !== ': ') {
    return Option.some('The colon takes no space before it and one after it.');
  }

  return Option.none();
};

/**
 * Everything that is wrong with a subject, a sentence each, in the order of its parts,
 * and nothing for one that follows Conventional Commits with a scope of the given ones
 * or none. A form git writes itself is right for a commit and wrong for a title.
 */
export const subjectFaults = (subject: string, kind: SubjectKind, scopes: readonly string[]): readonly string[] => {
  if (GIT_FORM.test(subject)) {
    if (kind !== 'title') {
      return [];
    }

    return ['Only a commit may have this form, since git writes this form itself. A title says what the change does; one that takes a change back starts with `revert: `.'];
  }

  return Option.match(decodeParts(SUBJECT.exec(subject)?.groups), {
    onNone: () => {
      return ['It does not start with a type, an optional scope in parentheses and a colon.'];
    },
    onSome: (parts) => {
      return Array.getSomes([typeFault(parts), scopeFault(parts, scopes), descriptionFault(parts)]);
    },
  });
};

/**
 * The refusal of a subject: what is wrong with it, the form, the values the repository allows and an example.
 */
export const refusalText = (subject: string, faults: readonly string[], scopes: readonly string[]) => {
  const listed = Array.map(faults, (fault) => {
    return `  - ${fault}`;
  });

  return unindent`
    "${subject}" does not follow Conventional Commits.

    ${Array.join(listed, '\n')}

    Form:    type(scope): description
    Types:   ${Array.join(TYPES, ', ')}
    Scopes:  ${Array.join(scopes, ', ')}, or none for a change across the repository
    Example: fix(harness): keep the log of a check that failed (#123)

    What each type and scope is for: docs/conventions/commits.md
  `;
};
