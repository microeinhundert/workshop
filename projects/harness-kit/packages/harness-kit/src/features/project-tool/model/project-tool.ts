// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Function, Option, Record, Schema } from 'effect';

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
 * The files of the folder the Policy works in of which it must hold one for a tool to run: one name or several, each a
 * path relative to the folder; `example` is one an entry may name.
 */
const toolMarkersSchema = (example: string) => {
  const name = Schema.NonEmptyString.annotate({
    examples: [example],
  });

  return Schema.Union([name, Schema.NonEmptyArray(name)]);
};

/**
 * The files of which a folder must hold one for a tool to run there, as an entry writes them.
 */
export type ToolMarkers = readonly [string, ...string[]] | string;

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
      toolMarkersSchema('biome.json').annotate({
        description: `A file of the folder the Policy works in, without which the ${kind} is skipped; one name or several, of which the folder must hold one.`,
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
 * What the descriptions of the options of an entry that names a preset say of a Policy's tools.
 */
interface PresetWording {
  /**
   * The files the Policy hands its tools (`edited files`).
   */
  readonly files: string;
  /**
   * The kind of tool the Policy runs (`formatter`, `linter`).
   */
  readonly kind: string;
  /**
   * An example of a file an entry may name in `whenFile`.
   */
  readonly marker: string;
}

/**
 * The options an entry that names a preset may replace of it, described for the kind of tool a Policy runs.
 */
export const presetToolFields = ({ files, kind, marker }: PresetWording) => {
  return {
    glob: Schema.optionalKey(
      ToolGlobsSchema.annotate({
        description: `The ${files} the ${kind} takes, replacing the preset's own; one glob or several, relative to the folder the Policy works in.`,
      }),
    ),
    whenFile: Schema.optionalKey(
      toolMarkersSchema(marker).annotate({
        description: `A file of the folder the Policy works in, without which the ${kind} is skipped, replacing the preset's own; one name or several, of which the folder must hold one.`,
      }),
    ),
  };
};

/**
 * What the description of `preset` says: every name of the entries of a table of presets.
 */
export const presetDescription = (kind: string, presets: { readonly [Name in string]: ProjectTool }) => {
  const names = Array.map(Record.keys(presets), (name) => {
    return `\`${name}\``;
  });

  return `The ${kind} the kit knows by this name: ${Array.join(names, ', ')}.`;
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
   * The files of the folder of which it must hold one, or the tool is skipped; none for a tool that needs none.
   */
  readonly whenFiles: readonly string[];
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
