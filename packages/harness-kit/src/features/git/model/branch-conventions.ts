import { Array, Effect, Function, Option, pipe, Schema, String } from 'effect';

/**
 * The branches a team shares, which an agent may not commit or push to: `main`, `develop` and `staging` unless a
 * configuration names others.
 */
export const DEFAULT_PROTECTED_BRANCHES = ['develop', 'main', 'staging'];

/**
 * A list of branch names or globs (`stage/*`), where `*` stands for any text, `/` included.
 */
export const BranchListSchema = Schema.Array(Schema.NonEmptyString);

/**
 * How a configuration names copies of a branch: `worktreeSuffix`, a pattern of the suffix a worktree's copy adds
 * (`feat-x-2` is a copy of `feat-x`), and `multiTargetSuffix`, the text that opens the suffix of a copy made for one
 * target (`feat-x-onto-release-3`).
 */
export const CopiesSchema = Schema.Struct({
  multiTargetSuffix: Schema.NonEmptyString.pipe(Schema.withDecodingDefaultKey(Effect.succeed('-onto-'))),
  worktreeSuffix: Schema.NonEmptyString.pipe(Schema.withDecodingDefaultKey(Effect.succeed('-[0-9]+$'))),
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
  worktreeSuffix: '-[0-9]+$',
};

/**
 * A glob's characters that a regular expression would read as syntax.
 */
const REGEX_SYNTAX = /[.+?^${}()|[\]\\]/gu;

/**
 * Whether a branch name matches a glob of a branch list.
 */
export const matchesGlob = (glob: string, name: string) => {
  const source = pipe(glob, String.replaceAll(REGEX_SYNTAX, '\\$&'), String.replaceAll('*', '.*'));

  return new RegExp(`^${source}$`, 'u').test(name);
};

/**
 * Whether a branch name matches any glob of a branch list.
 */
export const listed = (globs: readonly string[], name: string) => {
  return Array.some(globs, (glob) => {
    return matchesGlob(glob, name);
  });
};

/**
 * A branch name without its worktree suffix: `feat-x-2` gives `feat-x`.
 */
export const withoutWorktreeSuffix = (name: string, copies: Copies) => {
  return pipe(name, String.replace(new RegExp(copies.worktreeSuffix, 'u'), ''));
};

/**
 * The target a per-target copy names after its suffix (`feat-x-onto-release-3` gives `release-3`), if it is one.
 */
export const copyTarget = (name: string, copies: Copies) => {
  return pipe(
    String.indexOf(copies.multiTargetSuffix)(name),
    Option.map((start) => {
      return pipe(name, String.slice(start + copies.multiTargetSuffix.length));
    }),
  );
};

/**
 * The branch a name copies: the name without its per-target suffix and its worktree suffix.
 */
export const originalBranch = (name: string, copies: Copies) => {
  const base = Option.match(String.indexOf(copies.multiTargetSuffix)(name), {
    onNone: Function.constant(name),
    onSome: (start) => {
      return pipe(name, String.slice(0, start));
    },
  });

  return withoutWorktreeSuffix(base, copies);
};
