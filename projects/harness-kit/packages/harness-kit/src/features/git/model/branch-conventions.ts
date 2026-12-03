import { Array, Effect, Function, Option, pipe, Schema, String } from 'effect';

import { checkedRegExp, RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * The default branch of a repository whose remote's `HEAD` names none: the branches a team shares, which an agent may
 * not commit or push to, are its default branch alone unless a configuration names others.
 */
export const FALLBACK_DEFAULT_BRANCH = 'main';

/**
 * A list of branch names or globs (`stage/*`), where `*` stands for any text, `/` included.
 */
export const BranchListSchema = Schema.Array(
  Schema.NonEmptyString.annotate({
    examples: ['release/*'],
  }),
);

/**
 * A list of branch names or globs whose items are shown with an example of their own.
 */
export const branchListOf = (example: string) => {
  return Schema.Array(
    Schema.NonEmptyString.annotate({
      examples: [example],
    }),
  );
};

/**
 * How a configuration names copies of a branch: `worktreeSuffix`, a pattern of the suffix a worktree's copy adds
 * (`feat-x-2` is a copy of `feat-x`), and `multiTargetSuffix`, the text that opens the suffix of a copy made for one
 * target (`feat-x-onto-release-3`).
 */
export const CopiesSchema = Schema.Struct({
  multiTargetSuffix: Schema.NonEmptyString.annotate({
    description: "The text that opens the suffix of a branch's copy made for one target, such as `-onto-` in `feat-x-onto-release-3`.",
    examples: ['-onto-'],
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('-onto-'))),
  worktreeSuffix: RegExpTextSchema.annotate({
    description: "The pattern of the suffix a worktree's copy of a branch adds, such as `-[0-9]+$` for `feat-x-2`, a copy of `feat-x`.",
    examples: [RegExpTextSchema.make('-[0-9]+$')],
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('-[0-9]+$'))),
});

/**
 * The copy suffixes of a configuration.
 */
export type Copies = typeof CopiesSchema.Type;

/**
 * The copy suffixes when a configuration names none.
 */
export const DEFAULT_COPIES: Copies = {
  multiTargetSuffix: '-onto-',
  worktreeSuffix: RegExpTextSchema.make('-[0-9]+$'),
};

/**
 * Whether the rest of a name holds the parts of a glob after its first `*`, in order, the last one ending it.
 */
const matchesParts = (parts: readonly [string, ...string[]], rest: string): boolean => {
  const part = Array.headNonEmpty(parts);
  const others = Array.tailNonEmpty(parts);

  if (!Array.isReadonlyArrayNonEmpty(others)) {
    return pipe(rest, String.endsWith(part));
  }

  return pipe(
    rest,
    String.indexOf(part),
    Option.match({
      onNone: Function.constFalse,
      onSome: (at) => {
        return matchesParts(others, pipe(rest, String.slice(at + part.length)));
      },
    }),
  );
};

/**
 * Whether a branch name matches a glob of a branch list, where `*` stands for any text, `/` included.
 */
export const matchesBranchGlob = (glob: string, name: string) => {
  const parts = String.split(glob, '*');
  const first = Array.headNonEmpty(parts);
  const others = Array.tailNonEmpty(parts);

  if (!Array.isReadonlyArrayNonEmpty(others)) {
    return name === glob;
  }

  return pipe(name, String.startsWith(first)) && matchesParts(others, pipe(name, String.slice(first.length)));
};

/**
 * Whether a branch name matches any glob of a branch list.
 */
export const listed = (globs: readonly string[], name: string) => {
  return Array.some(globs, (glob) => {
    return matchesBranchGlob(glob, name);
  });
};

/**
 * A branch name without its worktree suffix: `feat-x-2` gives `feat-x`.
 */
export const withoutWorktreeSuffix = (name: string, copies: Copies) => {
  return pipe(name, String.replace(checkedRegExp(copies.worktreeSuffix), ''));
};

/**
 * The target a per-target copy names after its suffix (`feat-x-onto-release-3` gives `release-3`), if it is one.
 */
export const copyTarget = (name: string, copies: Copies) => {
  return pipe(
    name,
    String.indexOf(copies.multiTargetSuffix),
    Option.map((start) => {
      return pipe(name, String.slice(start + copies.multiTargetSuffix.length));
    }),
  );
};

/**
 * The branch a name copies: the name without its per-target suffix and its worktree suffix.
 */
export const originalBranch = (name: string, copies: Copies) => {
  const base = pipe(
    name,
    String.indexOf(copies.multiTargetSuffix),
    Option.match({
      onNone: Function.constant(name),
      onSome: (start) => {
        return pipe(name, String.slice(0, start));
      },
    }),
  );

  return withoutWorktreeSuffix(base, copies);
};
