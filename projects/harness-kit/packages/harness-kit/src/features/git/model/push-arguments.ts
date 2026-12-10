import { argumentGrammar, optionsNamed, type ParsedOption, readArguments } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Match, Option, pipe, String } from 'effect';

/**
 * A `git push` as its arguments read.
 */
export interface PushArguments {
  /**
   * Whether the push deletes: `--delete` or `-d`.
   */
  readonly deleting: boolean;
  /**
   * Whether the push is a dry run: `--dry-run` or `-n`.
   */
  readonly dryRun: boolean;
  /**
   * Whether the push writes every local branch: `--all` or `--branches`.
   */
  readonly everyBranch: boolean;
  /**
   * Whether the push writes (or deletes) every ref of the remote: `--mirror`.
   */
  readonly mirror: boolean;
  /**
   * The refspecs after the remote, as written.
   */
  readonly refspecs: readonly string[];
  /**
   * The remote named: the first positional word, which git takes over `--repo`, else `--repo`; none for a bare push.
   */
  readonly remote: Option.Option<string>;
  /**
   * Whether the push goes without refspecs: `--tags`, `--all`, `--branches` or `--mirror`.
   */
  readonly wholeRemote: boolean;
}

/**
 * How the arguments of `git push` read: the options that take the next word (or `=`) as their value.
 */
const PUSH_GRAMMAR = argumentGrammar(['-o', '--exec', '--push-option', '--receive-pack', '--repo']);

/**
 * The flags of `git push` the guard reads, by what they set.
 */
const FLAGS = {
  deleting: ['--delete', '-d'],
  dryRun: ['--dry-run', '-n'],
  everyBranch: ['--all', '--branches'],
  mirror: ['--mirror'],
  wholeRemote: ['--all', '--branches', '--mirror', '--tags'],
};

/**
 * Whether any of the options is one of the flags.
 */
const given = (options: readonly ParsedOption[], flags: readonly string[]) => {
  return Array.isReadonlyArrayNonEmpty(optionsNamed(options, flags));
};

/**
 * Reads the arguments of a `git push` (the words after `push`): the first positional word is the remote, as git reads
 * it, even beside `--repo`, which names the remote only when no positional word does.
 */
export const pushArguments = (args: readonly string[]): PushArguments => {
  const { operands, options } = readArguments(args, PUSH_GRAMMAR);

  return {
    deleting: given(options, FLAGS.deleting),
    dryRun: given(options, FLAGS.dryRun),
    everyBranch: given(options, FLAGS.everyBranch),
    mirror: given(options, FLAGS.mirror),
    refspecs: Array.drop(operands, 1),
    remote: Option.orElse(Array.head(operands), () => {
      return Option.flatMap(Array.last(optionsNamed(options, ['--repo'])), ({ value }) => {
        return value;
      });
    }),
    wholeRemote: given(options, FLAGS.wholeRemote),
  };
};

/**
 * The prefixes a refspec's destination may name a branch with, as git reads them: `refs/heads/main`, `heads/main`.
 */
const HEADS = /^(?:refs\/)?heads\//u;

/**
 * The branch a refspec writes to: the text after its last `:` (all of it without one), without a leading `+` and
 * `refs/heads/` or `heads/`; `HEAD` and its shorthand `@` read as `HEAD`.
 */
export const refspecDestination = (refspec: string) => {
  return Match.value(pipe(refspec, String.replace(/^\+/u, ''), String.split(':'), Array.lastNonEmpty)).pipe(Match.when('@', Function.constant('HEAD')), Match.orElse(String.replace(HEADS, '')));
};

/**
 * Whether a refspec deletes its destination: `:<branch>`.
 */
export const deletesDestination = (refspec: string) => {
  return pipe(refspec, String.startsWith(':'));
};

/**
 * Whether a refspec names a branch without a destination of its own (`feature/x`, not `HEAD` or `a:b`), which pushes
 * to whatever `push.default` makes of it.
 */
export const namesBranchOnly = (refspec: string) => {
  return !pipe(refspec, String.includes(':')) && refspecDestination(refspec) !== 'HEAD';
};
