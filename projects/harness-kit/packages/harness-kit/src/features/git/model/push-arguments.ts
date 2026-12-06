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
 * The options of `git push` that take the next word as their value.
 */
const VALUE_OPTIONS = ['-o', '--exec', '--push-option', '--receive-pack', '--repo'];

/**
 * The word after which every word is positional.
 */
const END_OF_OPTIONS = '--';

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
 * A push read so far: what its flags set, the remote `--repo` names and the positional words.
 */
interface PushReading {
  readonly deleting: boolean;
  readonly dryRun: boolean;
  readonly everyBranch: boolean;
  readonly mirror: boolean;
  readonly positional: readonly string[];
  readonly repo: Option.Option<string>;
  readonly wholeRemote: boolean;
}

/**
 * The reading with one flag word applied: `--repo=<remote>`, or a flag the guard reads; any other option is skipped.
 */
const withFlag = (reading: PushReading, word: string): PushReading => {
  if (pipe(word, String.startsWith('--repo='))) {
    return {
      ...reading,
      repo: Option.some(pipe(word, String.slice('--repo='.length))),
    };
  }

  return {
    ...reading,
    deleting: reading.deleting || Array.contains(FLAGS.deleting, word),
    dryRun: reading.dryRun || Array.contains(FLAGS.dryRun, word),
    everyBranch: reading.everyBranch || Array.contains(FLAGS.everyBranch, word),
    mirror: reading.mirror || Array.contains(FLAGS.mirror, word),
    wholeRemote: reading.wholeRemote || Array.contains(FLAGS.wholeRemote, word),
  };
};

/**
 * The reading after an option that takes the next word as its value: `--repo` names the remote, the others are
 * skipped with their value.
 */
const withValueOption = (reading: PushReading, option: string, value: Option.Option<string>): PushReading => {
  if (option !== '--repo') {
    return reading;
  }

  return {
    ...reading,
    repo: value,
  };
};

/**
 * Reads the arguments of a push word by word; after `--` every word is positional.
 */
const readPush = (args: readonly string[], reading: PushReading): PushReading => {
  if (!Array.isReadonlyArrayNonEmpty(args)) {
    return reading;
  }

  const word = Array.headNonEmpty(args);
  const rest = Array.tailNonEmpty(args);

  if (Array.contains(VALUE_OPTIONS, word)) {
    return readPush(Array.drop(rest, 1), withValueOption(reading, word, Array.head(rest)));
  }

  if (pipe(word, String.startsWith('-')) && word !== END_OF_OPTIONS) {
    return readPush(rest, withFlag(reading, word));
  }

  const ended = word === END_OF_OPTIONS;

  return readPush(ended ? [] : rest, {
    ...reading,
    positional: [...reading.positional, ...(ended ? rest : [word])],
  });
};

/**
 * Reads the arguments of a `git push` (the words after `push`): the first positional word is the remote, as git reads
 * it, even beside `--repo`, which names the remote only when no positional word does.
 */
export const pushArguments = (args: readonly string[]): PushArguments => {
  const reading = readPush(args, {
    deleting: false,
    dryRun: false,
    everyBranch: false,
    mirror: false,
    positional: [],
    repo: Option.none(),
    wholeRemote: false,
  });

  return {
    deleting: reading.deleting,
    dryRun: reading.dryRun,
    everyBranch: reading.everyBranch,
    mirror: reading.mirror,
    refspecs: Array.drop(reading.positional, 1),
    remote: Option.orElse(Array.head(reading.positional), () => {
      return reading.repo;
    }),
    wholeRemote: reading.wholeRemote,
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
