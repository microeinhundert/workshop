import { Array, Option, pipe, String } from 'effect';

/**
 * A `git push` as its arguments read:
 *
 * - `remote`: the remote named (the first positional word, or `--repo`); none for a bare push.
 * - `refspecs`: the refspecs after the remote, as written.
 * - `dryRun`: `--dry-run` or `-n`; `deleting`: `--delete` or `-d`; `wholeRemote`: `--tags`, `--all` or `--mirror`.
 */
export interface PushArguments {
  readonly deleting: boolean;
  readonly dryRun: boolean;
  readonly refspecs: readonly string[];
  readonly remote: Option.Option<string>;
  readonly wholeRemote: boolean;
}

/**
 * The options of `git push` that take the next word as their value.
 */
const VALUE_OPTIONS = ['-o', '--exec', '--push-option', '--receive-pack', '--repo'];

/**
 * The flags of `git push` the guard reads, by what they set.
 */
const FLAGS = {
  deleting: ['--delete', '-d'],
  dryRun: ['--dry-run', '-n'],
  wholeRemote: ['--all', '--mirror', '--tags'],
};

/**
 * A push read so far: what its flags set, the remote `--repo` names and the positional words.
 */
interface PushReading {
  readonly deleting: boolean;
  readonly dryRun: boolean;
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
    wholeRemote: reading.wholeRemote || Array.contains(FLAGS.wholeRemote, word),
  };
};

/**
 * Reads the arguments of a push word by word.
 */
const readPush = (args: readonly string[], reading: PushReading): PushReading => {
  if (!Array.isReadonlyArrayNonEmpty(args)) {
    return reading;
  }

  const word = Array.headNonEmpty(args);
  const rest = Array.tailNonEmpty(args);

  if (word === '--') {
    return {
      ...reading,
      positional: [...reading.positional, ...rest],
    };
  }

  if (Array.contains(VALUE_OPTIONS, word)) {
    const repo = word === '--repo' ? Array.head(rest) : reading.repo;

    return readPush(Array.drop(rest, 1), {
      ...reading,
      repo,
    });
  }

  if (pipe(word, String.startsWith('-'))) {
    return readPush(rest, withFlag(reading, word));
  }

  return readPush(rest, {
    ...reading,
    positional: [...reading.positional, word],
  });
};

/**
 * Reads the arguments of a `git push` (the words after `push`).
 */
export const pushArguments = (args: readonly string[]): PushArguments => {
  const reading = readPush(args, {
    deleting: false,
    dryRun: false,
    positional: [],
    repo: Option.none(),
    wholeRemote: false,
  });

  return {
    deleting: reading.deleting,
    dryRun: reading.dryRun,
    refspecs: Option.isSome(reading.repo) ? reading.positional : Array.drop(reading.positional, 1),
    remote: Option.orElse(reading.repo, () => {
      return Array.head(reading.positional);
    }),
    wholeRemote: reading.wholeRemote,
  };
};

/**
 * The prefix a refspec's destination may name a branch with.
 */
const HEADS = 'refs/heads/';

/**
 * The branch a refspec writes to: the text after its last `:` (all of it without one), without a leading `+` and
 * `refs/heads/`; `HEAD` stays `HEAD`.
 */
export const refspecDestination = (refspec: string) => {
  const forced = pipe(refspec, String.startsWith('+')) ? pipe(refspec, String.slice(1)) : refspec;
  const destination = pipe(forced, String.split(':'), Array.lastNonEmpty);

  return pipe(destination, String.startsWith(HEADS)) ? pipe(destination, String.slice(HEADS.length)) : destination;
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
