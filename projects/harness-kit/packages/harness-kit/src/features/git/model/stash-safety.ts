// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Effect, Function, Match, Option, pipe, Record, Schema, String } from 'effect';

import type { GitCommand } from '#src/shared/model/git-commands.ts';

/**
 * The options of `stash-safety`, as a configuration writes them. Each option's meaning and default are on the option
 * itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the docs
 * site's option tables render.
 */
export const StashSafetyOptionsSchema = Schema.Struct({
  refuse: Schema.Array(
    Schema.NonEmptyString.annotate({
      examples: ['pop'],
    }),
  )
    .annotate({
      description: 'The stash subcommands that drop entries, which are refused.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(['branch', 'clear', 'drop', 'pop']))),
});

/**
 * The decoded options of `stash-safety`.
 */
export type StashSafetyOptions = typeof StashSafetyOptionsSchema.Type;

/**
 * The global options and variables that name the repository a command works on, rather than its folder's.
 */
const TARGET_OPTIONS = ['-C', '--git-dir'];

/**
 * The stash subcommand a `git stash` runs: its first word that is not an option; none for a bare `git stash`.
 */
export const stashSubcommand = (command: GitCommand) => {
  return Array.findFirst(command.invocation.args, (arg) => {
    return !pipe(arg, String.startsWith('-'));
  });
};

/**
 * Whether a command names the repository it works on (`-C`, `--git-dir`, `GIT_DIR`), so it is judged even where its
 * folder is no repository.
 */
export const namesTarget = (command: GitCommand) => {
  const option = Array.some(command.invocation.options, ({ name }) => {
    return Array.contains(TARGET_OPTIONS, name);
  });

  return option || Record.has(command.command.environment, 'GIT_DIR');
};

/**
 * What a refused stash subcommand does to the stack.
 */
const stashVerb = (subcommand: string) => {
  return Match.value(subcommand).pipe(
    Match.when('pop', Function.constant('applies the newest entry and drops it')),
    Match.when('drop', Function.constant('deletes an entry for good')),
    Match.when('clear', Function.constant('deletes every entry for good')),
    Match.when('branch', Function.constant('checks out a new branch from an entry and drops the entry')),
    Match.orElse(Function.constant('drops stash entries')),
  );
};

/**
 * The number of stash entries in words: `no entries`, `1 entry`, `3 entries`.
 */
const entryCount = (count: number) => {
  return Match.value(count).pipe(
    Match.when(0, Function.constant('no entries')),
    Match.when(1, Function.constant('1 entry')),
    Match.orElse(() => {
      return `${count} entries`;
    }),
  );
};

/**
 * What the guard read of the stack a stash command works on: its entries and the worktree it runs in (none: a main
 * checkout), or nothing when it cannot read them.
 */
export interface StackReading {
  readonly entries: Option.Option<number>;
  readonly worktree: Option.Option<string>;
}

/**
 * The reason a refused stash command gives: what it does, and what the stack holds and who shares it.
 */
export const stashReason = (subcommand: string, reading: StackReading) => {
  const action = `Blocked: git stash ${subcommand} ${stashVerb(subcommand)}.`;

  return Option.match(reading.entries, {
    onNone: () => {
      return `${action} The guard cannot read from here which stack it would change.`;
    },
    onSome: (count) => {
      const sharing = Option.match(reading.worktree, {
        onNone: Function.constant('This main checkout shares its stack with every worktree of the repository'),
        onSome: (worktree) => {
          return `This linked worktree (${worktree}) shares its stack with the main checkout and every other worktree`;
        },
      });

      return `${action} ${sharing}, which holds ${entryCount(count)}.`;
    },
  });
};

/**
 * The step that keeps the entries while using them.
 */
export const stashFix = (subcommand: string) => {
  return `Look first: git stash list; use an entry without dropping it: git stash apply stash@{0}. If it must go, run git stash ${subcommand} yourself, outside the agent.`;
};
