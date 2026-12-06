import { Array, Effect, Function, Match, Option, pipe, Predicate, Result, Schema, String } from 'effect';

import type { GitCommand } from '#src/shared/model/git-commands.ts';

/**
 * The options of `stage-scope`, as a configuration writes them. Each option's meaning and default are on the option
 * itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the docs
 * site's option tables render.
 */
export const StageScopeOptionsSchema = Schema.Struct({
  limit: Schema.Int.check(Schema.isGreaterThan(0))
    .annotate({
      description: 'The most files of other sessions the refusal names; the rest are counted.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(10))),
});

/**
 * The decoded options of `stage-scope`.
 */
export type StageScopeOptions = typeof StageScopeOptionsSchema.Type;

/**
 * A `git add` that stages more than the files it names, as far as its words tell.
 */
export interface BroadAdd {
  /**
   * The words after `add`, which its dry run is given again.
   */
  readonly args: readonly string[];
  /**
   * What it names.
   */
  readonly pathspecs: readonly string[];
  /**
   * Whether an option makes it stage the whole tree (`-A`, `--all`, `-u`, `--update`).
   */
  readonly sweeps: boolean;
}

/**
 * The words of a command line before its `--`, and the pathspecs after it.
 */
const splitAtDashes = (args: readonly string[]) => {
  const [options, rest] = Array.span(args, (word) => {
    return word !== '--';
  });

  return {
    options,
    rest: Array.drop(rest, 1),
  };
};

/**
 * Whether a word is an option: it starts with `-`.
 */
const isOption = String.startsWith('-');

/**
 * The single-letter flags of the option words that are clusters (`-Av`), each as its letter; a long option gives none.
 */
const shortFlags = (options: readonly string[]) => {
  return Array.flatMap(options, (word) => {
    if (!isOption(word) || pipe(word, String.startsWith('--'))) {
      return [];
    }

    return Array.drop(String.split(word, ''), 1);
  });
};

/**
 * Whether any of the flags is among the wanted ones.
 */
const hasFlag = (flags: readonly string[], wanted: readonly string[]) => {
  return Array.some(wanted, (flag) => {
    return Array.contains(flags, flag);
  });
};

/**
 * Whether any of the long options is written, with or without `=<value>`.
 */
const hasLong = (options: readonly string[], names: readonly string[]) => {
  return Array.some(options, (word) => {
    return Array.contains(names, pipe(word, String.split('='), Array.headNonEmpty));
  });
};

/**
 * Whether a `git add`'s options make it stage nothing at once or read what to stage elsewhere: a dry run, an interactive
 * stage and a pathspec file.
 */
const addsNothingAtOnce = (options: readonly string[]) => {
  const short = hasFlag(shortFlags(options), ['e', 'i', 'n', 'p']);

  return short || hasLong(options, ['--dry-run', '--edit', '--interactive', '--patch', '--pathspec-from-file']);
};

/**
 * The words of a `git add` after its options: the pathspecs, those after `--` too.
 */
const addPathspecs = (words: readonly string[]) => {
  const { options, rest } = splitAtDashes(words);

  return [...Array.filter(options, Predicate.not(isOption)), ...rest];
};

/**
 * The broad stage a `git add` makes, if it makes one: it sweeps or names pathspecs, and is no dry run or interactive
 * stage. Any other command makes none.
 */
export const broadAdd = (command: GitCommand): Option.Option<BroadAdd> => {
  const { args } = command.invocation;
  const { options } = splitAtDashes(args);

  if (!Option.contains(command.invocation.subcommand, 'add') || addsNothingAtOnce(options)) {
    return Option.none();
  }

  const sweeps = hasLong(options, ['--all', '--update']) || hasFlag(shortFlags(options), ['A', 'u']);
  const pathspecs = addPathspecs(args);

  if (!sweeps && !Array.isReadonlyArrayNonEmpty(pathspecs)) {
    return Option.none();
  }

  return Option.some({
    args,
    pathspecs,
    sweeps,
  });
};

/**
 * The short options of `git commit` that take a value, which may follow in the same word.
 */
const COMMIT_VALUE_FLAGS = ['C', 'F', 'S', 'c', 'm', 't', 'u'];

/**
 * What one option word of `git commit` says: whether it stages every tracked change (`--all`, or `-a` in a cluster of
 * letters read up to the first that takes a value), and whether its value is the next word, as the last letter of
 * `-m` is.
 */
const commitWord = (word: string) => {
  if (!isOption(word) || pipe(word, String.startsWith('--'))) {
    return {
      all: word === '--all',
      takesNext: false,
    };
  }

  const letters = Array.drop(String.split(word, ''), 1);

  const valueAt = Array.findFirstIndex(letters, (letter) => {
    return Array.contains(COMMIT_VALUE_FLAGS, letter);
  });

  const before = Option.match(valueAt, {
    onNone: Function.constant(letters),
    onSome: (index) => {
      return Array.take(letters, index);
    },
  });

  return {
    all: Array.contains(before, 'a'),
    takesNext: Option.exists(valueAt, (index) => {
      return index === letters.length - 1;
    }),
  };
};

/**
 * Whether the option words of a `git commit` hold `-a` or `--all`; a word that is no option, or a long option other than
 * `--all`, says nothing.
 */
const commitAllIn = (words: readonly string[]): boolean => {
  return Array.matchLeft(words, {
    onEmpty: Function.constFalse,
    onNonEmpty: (word, rest) => {
      const read = commitWord(word);

      if (read.all) {
        return true;
      }

      return commitAllIn(Array.drop(rest, read.takesNext ? 1 : 0));
    },
  });
};

/**
 * Whether a command is a `git commit` that stages every tracked change first (`-a`, `--all`).
 */
export const commitsAll = (command: GitCommand) => {
  if (!Option.contains(command.invocation.subcommand, 'commit')) {
    return false;
  }

  return commitAllIn(splitAtDashes(command.invocation.args).options);
};

/**
 * The files `git add --dry-run` reports it would stage, as `add 'path'` and `remove 'path'` lines name them.
 */
export const dryRunPaths = (lines: readonly string[]) => {
  return Array.filterMap(lines, (line) => {
    const path = pipe(
      line,
      String.match(/^(?:add|remove) '(.*)'$/u),
      Option.flatMapNullishOr((found) => {
        return found[1];
      }),
    );

    return Result.fromOption(path, Function.constVoid);
  });
};

/**
 * The number of files in words: `1 file`, `3 files`.
 */
const fileCount = (count: number) => {
  return Match.value(count).pipe(
    Match.when(1, Function.constant('1 file')),
    Match.orElse(() => {
      return `${count} files`;
    }),
  );
};

/**
 * The refusal of a stage that would sweep in files other sessions left, naming up to `limit` of them.
 */
export const stageReason = (foreign: readonly string[], limit: number) => {
  const listed = Array.take(foreign, limit);
  const more = foreign.length - listed.length;
  const rest = more > 0 ? `, and ${more} more` : '';

  return `Blocked: this stage would include ${fileCount(foreign.length)} this session never wrote, which another session or a person may have left in the shared working copy: ${Array.join(listed, ', ')}${rest}.`;
};

/**
 * The step that stages only what the session wrote, or confirms the sweep.
 */
export const STAGE_FIX = 'Stage the files you wrote by name: git add <files>. To stage the others too, run the same command again.';
