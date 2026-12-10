// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Effect, Option, pipe, Schema, String } from 'effect';

/**
 * The options of `branch-switch`, as a configuration writes them. Each option's meaning and default are on the option
 * itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the docs
 * site's option tables render.
 */
export const BranchSwitchOptionsSchema = Schema.Struct({
  forbid: Schema.Literals(['all', 'none', 'subagents'])
    .annotate({
      description: "Who may not switch the shared checkout's branch: `subagents` (a call that carries `agent_id`), `all` or `none`.",
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed('subagents'))),
});

/**
 * The decoded options of `branch-switch`.
 */
export type BranchSwitchOptions = typeof BranchSwitchOptionsSchema.Type;

/**
 * The `git checkout` options that move `HEAD` whatever follows them.
 */
const SWITCHING_OPTIONS = ['-', '-B', '-b', '-d', '--detach', '--orphan'];

/**
 * A short option cluster that ends in, or holds, `-b` or `-B` (`-qb`, `-tb`, `-bevil`).
 */
const CREATING_CLUSTER = /^-[A-Za-z]*[bB]/u;

/**
 * How a `git checkout` reads: whether it switches for sure, else the one word that may name a branch, a tag or a
 * commit, which the guard looks up (none: it restores files).
 */
export interface CheckoutReading {
  readonly lookUp: Option.Option<string>;
  readonly switches: boolean;
}

/**
 * A checkout that switches for sure.
 */
const SWITCHES: CheckoutReading = {
  lookUp: Option.none(),
  switches: true,
};

/**
 * A checkout that restores files.
 */
const RESTORES: CheckoutReading = {
  lookUp: Option.none(),
  switches: false,
};

/**
 * Whether an option word of `git checkout` moves `HEAD`.
 */
const switchingOption = (word: string) => {
  if (Array.contains(SWITCHING_OPTIONS, word)) {
    return true;
  }

  return !pipe(word, String.startsWith('--')) && CREATING_CLUSTER.test(word);
};

/**
 * Whether a word holds an expansion the shell fills in (`$BRANCH`, `$(…)`, a backtick), so it may name anything.
 */
const expanded = (word: string) => {
  return pipe(word, String.includes('$')) || pipe(word, String.includes('`'));
};

/**
 * Reads a `git checkout` from its arguments: an option that moves `HEAD` switches; with `--`, what follows it is files
 * and it restores; otherwise a word holding an expansion switches, since it may name anything, and a single word
 * other than `HEAD` may name a branch, a tag or a commit.
 */
export const readCheckout = (args: readonly string[]): CheckoutReading => {
  const optionPart = Array.takeWhile(args, (arg) => {
    return arg !== '--';
  });

  const options = Array.filter(optionPart, String.startsWith('-'));

  const words = Array.filter(optionPart, (arg) => {
    return !pipe(arg, String.startsWith('-'));
  });

  if (Array.some(options, switchingOption)) {
    return SWITCHES;
  }

  if (Array.contains(args, '--')) {
    return RESTORES;
  }

  if (Array.some(words, expanded)) {
    return SWITCHES;
  }

  return {
    lookUp: Option.filter(Array.head(words), (word) => {
      return words.length === 1 && word !== 'HEAD';
    }),
    switches: false,
  };
};
