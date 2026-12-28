import { Array, Function, Option } from 'effect';

import type { CommandPrefix, ProjectTool, ToolCommand, ToolGlobsSchema, ToolMarkers } from '#src/features/project-tool/model/project-tool.ts';

/**
 * What an entry that names a preset may replace of it.
 */
interface PresetEntry {
  readonly glob?: typeof ToolGlobsSchema.Type;
  readonly whenFile?: ToolMarkers;
}

/**
 * A tool as a configuration writes it out.
 */
interface WrittenEntry {
  readonly glob: typeof ToolGlobsSchema.Type;
  readonly missingHint?: string;
  readonly run: ToolCommand;
  readonly whenFile?: ToolMarkers;
  readonly wrapIf?: CommandPrefix;
}

/**
 * An option that takes one text or several, as a list; the given list where the entry leaves it out.
 */
export const listOr = (written: readonly string[] | string | undefined, otherwise: readonly string[]): readonly string[] => {
  return Option.match(Option.fromUndefinedOr(written), {
    onNone: Function.constant(otherwise),
    onSome: (given) => {
      return Array.ensure<string>(given);
    },
  });
};

/**
 * A preset with an entry's `glob` and `whenFile` in place of its own.
 */
export const presetTool = <Tool extends ProjectTool>(preset: Tool, entry: PresetEntry) => {
  return {
    ...preset,
    globs: listOr(entry.glob, preset.globs),
    whenFiles: listOr(entry.whenFile, preset.whenFiles),
  };
};

/**
 * The tool an entry writes out.
 */
export const writtenTool = (entry: WrittenEntry): ProjectTool => {
  return {
    globs: Array.ensure<string>(entry.glob),
    missingHint: Option.fromUndefinedOr(entry.missingHint),
    run: entry.run,
    whenFiles: listOr(entry.whenFile, []),
    wrapIf: Option.fromUndefinedOr(entry.wrapIf),
  };
};
