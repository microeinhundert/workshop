// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Function, Option, Schema } from 'effect';

import { GlobSchema } from '#src/shared/model/glob-match.ts';

/**
 * The placeholder of a missing-program hint that stands for the project's install command (`npm ci`, `pnpm install
 * --frozen-lockfile`, …), as its package manager names it.
 */
export const INSTALL_PLACEHOLDER = '{install}';

/**
 * The files a tool takes: one glob or several, relative to the folder the Policy works in.
 */
export const ToolGlobsSchema = Schema.Union([
  GlobSchema.annotate({
    examples: ['src/**/*.ts'],
  }),
  Schema.NonEmptyArray(
    GlobSchema.annotate({
      examples: ['src/**/*.ts'],
    }),
  ),
]);

/**
 * A prefix put before a tool's command where a file is in the folder the Policy works in, such as `bundle exec` with a
 * `Gemfile.lock`.
 */
const CommandPrefixSchema = Schema.Struct({
  file: Schema.NonEmptyString.annotate({
    description: 'A file whose presence in the folder the Policy works in puts the prefix before the command.',
    examples: ['Gemfile.lock'],
  }),
  prefix: Schema.NonEmptyArray(
    Schema.NonEmptyString.annotate({
      examples: ['bundle'],
    }),
  ),
});

/**
 * A prefix put before a tool's command where a file is in the folder.
 */
export type CommandPrefix = typeof CommandPrefixSchema.Type;

/**
 * The option that gives a tool its prefix, described for the kind of tool a Policy runs (`formatter`).
 */
const commandPrefixSchema = (kind: string) => {
  return Schema.Struct({
    ...CommandPrefixSchema.fields,
    prefix: CommandPrefixSchema.fields.prefix.annotate({
      description: `The words put before the ${kind} command, a program and its arguments.`,
    }),
  });
};

/**
 * The options every tool a configuration writes out has beside its `glob` and its `run`, described for the kind of tool
 * a Policy runs (`formatter`, `linter`).
 */
export const writtenToolFields = (kind: string) => {
  return {
    missingHint: Schema.optionalKey(
      Schema.NonEmptyString.annotate({
        description: `What the message says to do when the ${kind}'s program is not installed; \`${INSTALL_PLACEHOLDER}\` stands for the project's install command.`,
        examples: ['run {install}; a fresh worktree has no node_modules'],
      }),
    ),
    whenFile: Schema.optionalKey(
      Schema.NonEmptyString.annotate({
        description: `A file of the folder the Policy works in, without which the ${kind} is skipped.`,
        examples: ['biome.json'],
      }),
    ),
    wrapIf: Schema.optionalKey(
      commandPrefixSchema(kind).annotate({
        description: 'A prefix put before the command where a file is in the folder, such as `bundle exec` with a `Gemfile.lock`.',
      }),
    ),
  };
};

/**
 * A program and its arguments.
 */
export type ToolCommand = readonly [string, ...string[]];

/**
 * A tool of the project that a Policy runs on files, presets expanded and defaults filled in.
 */
export interface ProjectTool {
  /**
   * The files it takes, relative to the folder the Policy works in.
   */
  readonly globs: readonly string[];
  /**
   * What to do when its program is not installed; {@link INSTALL_PLACEHOLDER} stands for the project's install command.
   */
  readonly missingHint: Option.Option<string>;
  /**
   * Its command, whose placeholders the Policy fills.
   */
  readonly run: ToolCommand;
  /**
   * The file of the folder without which it is skipped.
   */
  readonly whenFile: Option.Option<string>;
  readonly wrapIf: Option.Option<CommandPrefix>;
}

/**
 * The words one word of a tool's command stands for once its placeholders are filled, itself where it holds none.
 */
export type FillWord = (word: string) => ToolCommand;

/**
 * The command a tool runs: its own, its placeholders filled, behind its prefix when the folder holds the prefix's file.
 */
export const toolCommand = (tool: ProjectTool, fill: FillWord, prefixed: boolean): ToolCommand => {
  const command = Array.flatMap(tool.run, fill);

  return Option.match(Option.filter(tool.wrapIf, Function.constant(prefixed)), {
    onNone: Function.constant(command),
    onSome: ({ prefix }) => {
      return Array.appendAll(prefix, command);
    },
  });
};
