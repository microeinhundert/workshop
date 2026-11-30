import { Array, Effect, Option, pipe, Schema, String } from 'effect';

/**
 * The options of `branch-switch`: `forbid`, who may not switch the shared checkout's branch: `subagents` (the default,
 * a call that carries `agent_id`; an `--agent` main thread carries only `agent_type`), `all` or `none`.
 */
export const BranchSwitchOptionsSchema = Schema.Struct({
  forbid: Schema.Literals(['all', 'none', 'subagents']).pipe(Schema.withDecodingDefaultKey(Effect.succeed('subagents'))),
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
 * How a `git checkout` reads: whether it switches for sure, else the one word that may name a branch, a tag or a commit,
 * which the guard looks up (none: it restores files).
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
 * Whether an option word of `git checkout` moves `HEAD`.
 */
const switchingOption = (word: string) => {
  return Array.contains(SWITCHING_OPTIONS, word) || (!pipe(word, String.startsWith('--')) && CREATING_CLUSTER.test(word));
};

/**
 * Reads a `git checkout` from its arguments: an option that moves `HEAD` switches; with `--`, what follows it is files
 * and it restores; otherwise a word holding an expansion switches, since it may name anything, and a single word
 * other than `HEAD` may name a branch, a tag or a commit.
 */
export const readCheckout = (args: readonly string[]): CheckoutReading => {
  const separated = Array.contains(args, '--');
  const optionPart = Array.takeWhile(args, (arg) => arg !== '--');

  if (Array.some(optionPart, (arg) => pipe(arg, String.startsWith('-')) && switchingOption(arg))) {
    return SWITCHES;
  }

  const words = Array.filter(optionPart, (arg) => !pipe(arg, String.startsWith('-')));

  if (!separated && Array.some(words, (word) => pipe(word, String.includes('$')) || pipe(word, String.includes('`')))) {
    return SWITCHES;
  }

  return {
    lookUp: Option.filter(Array.head(words), (word) => !separated && words.length === 1 && word !== 'HEAD'),
    switches: false,
  };
};
