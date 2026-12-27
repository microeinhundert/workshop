import { Array, Function, Option, pipe } from 'effect';

import type { CommandPrefix, ProjectTool, ToolCommand, ToolGlobsSchema } from '#src/features/project-tool/model/project-tool.ts';

/**
 * What an entry that names a preset may replace of it.
 */
interface PresetEntry {
  readonly glob?: typeof ToolGlobsSchema.Type;
  readonly whenFile?: string;
}

/**
 * A tool as a configuration writes it out.
 */
interface WrittenEntry {
  readonly glob: typeof ToolGlobsSchema.Type;
  readonly missingHint?: string;
  readonly run: ToolCommand;
  readonly whenFile?: string;
  readonly wrapIf?: CommandPrefix;
}

/**
 * One glob or several as a list.
 */
const globList = (glob: typeof ToolGlobsSchema.Type): readonly string[] => {
  return Array.ensure<string>(glob);
};

/**
 * A preset with an entry's `glob` and `whenFile` in place of its own.
 */
export const presetTool = <Tool extends ProjectTool>(preset: Tool, entry: PresetEntry) => {
  return {
    ...preset,
    globs: pipe(Option.fromUndefinedOr(entry.glob), Option.map(globList), Option.getOrElse(Function.constant(preset.globs))),
    whenFile: Option.orElse(Option.fromUndefinedOr(entry.whenFile), Function.constant(preset.whenFile)),
  };
};

/**
 * The tool an entry writes out.
 */
export const writtenTool = (entry: WrittenEntry): ProjectTool => {
  return {
    globs: globList(entry.glob),
    missingHint: Option.fromUndefinedOr(entry.missingHint),
    run: entry.run,
    whenFile: Option.fromUndefinedOr(entry.whenFile),
    wrapIf: Option.fromUndefinedOr(entry.wrapIf),
  };
};
