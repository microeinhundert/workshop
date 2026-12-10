// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { argumentGrammar, optionsNamed, type ParsedOption, readArguments } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Effect, Function, Match, Option, pipe, Result, Schema, String } from 'effect';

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
 * How the arguments of `git add` read: a cluster of flags (`-Av`) is one flag per letter, and the options that take the
 * next word (or `=`) as their value are named.
 */
const ADD_GRAMMAR = argumentGrammar(['--chmod', '--pathspec-from-file'], {
  clusters: true,
});

/**
 * The short options of `git commit` that take a value, which may follow in the same word (`-m`, `-mfix`, `-am fix`).
 */
const COMMIT_GRAMMAR = argumentGrammar(['-C', '-F', '-S', '-c', '-m', '-t', '-u'], {
  attached: true,
  clusters: true,
});

/**
 * Whether any of the options is one of the wanted ones.
 */
const given = (options: readonly ParsedOption[], wanted: readonly string[]) => {
  return Array.isReadonlyArrayNonEmpty(optionsNamed(options, wanted));
};

/**
 * Whether a `git add`'s options make it stage nothing at once or read what to stage elsewhere: a dry run, an
 * interactive stage and a pathspec file.
 */
const addsNothingAtOnce = (options: readonly ParsedOption[]) => {
  return given(options, ['-e', '-i', '-n', '-p', '--dry-run', '--edit', '--interactive', '--patch', '--pathspec-from-file']);
};

/**
 * The broad stage a `git add` makes, if it makes one: it sweeps or names pathspecs, and is no dry run or interactive
 * stage. Any other command makes none.
 */
export const broadAdd = (command: GitCommand): Option.Option<BroadAdd> => {
  const { args } = command.invocation;
  const { operands, options } = readArguments(args, ADD_GRAMMAR);

  if (!Option.contains(command.invocation.subcommand, 'add') || addsNothingAtOnce(options)) {
    return Option.none();
  }

  const sweeps = given(options, ['-A', '-u', '--all', '--update']);

  if (!sweeps && !Array.isReadonlyArrayNonEmpty(operands)) {
    return Option.none();
  }

  return Option.some({
    args,
    pathspecs: operands,
    sweeps,
  });
};

/**
 * Whether a command is a `git commit` that stages every tracked change first (`-a`, `--all`).
 */
export const commitsAll = (command: GitCommand) => {
  if (!Option.contains(command.invocation.subcommand, 'commit')) {
    return false;
  }

  return given(readArguments(command.invocation.args, COMMIT_GRAMMAR).options, ['-a', '--all']);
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
