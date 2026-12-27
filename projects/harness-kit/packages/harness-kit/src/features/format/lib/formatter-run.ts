import { Duration, Effect, Option } from 'effect';

import { runFormatter } from '#src/features/format/api/formatter-program.ts';
import { noteMissing, skipNote } from '#src/features/format/lib/format-notes.ts';
import type { FormatRefusal } from '#src/features/format/model/format-refusal.ts';
import { fillFile } from '#src/features/format/model/formatter.ts';
import { readyCommand } from '#src/features/project-tool/lib/tool-command.ts';
import type { ProjectTool } from '#src/features/project-tool/model/project-tool.ts';
import type { SessionCall } from '#src/features/session/api/state-entry.ts';

/**
 * Writes the skip note of a formatter that gave no exit code, which leaves nothing for the agent to correct.
 */
const skipped = (note: string) => {
  return Effect.as(skipNote(note), Option.none<FormatRefusal>());
};

/**
 * A file with the formatter that takes it.
 */
export interface TakenFile {
  /**
   * The file's absolute path.
   */
  readonly file: string;
  readonly formatter: ProjectTool;
  /**
   * The file's path relative to the folder it is formatted in.
   */
  readonly relative: string;
}

/**
 * What the files of one call are formatted under: the call, how long each formatter may run and the folder it runs in.
 */
export interface FormatRun {
  readonly call: SessionCall;
  readonly deadline: Duration.Duration;
  readonly root: string;
}

/**
 * Formats a file with its formatter, in the folder: its command behind its prefix where the folder holds the prefix's
 * file. Gives the refusal of a formatter that exits with a code other than 0. A program that is not installed is noted
 * (`noteMissing`), and a formatter that cannot be started, that a signal ends or that outlasts its deadline writes a
 * skip note, each its own.
 */
export const formatWith = Effect.fnUntraced(
  function* ({ file, formatter, relative }: TakenFile, { deadline, root }: FormatRun) {
    const { command, program } = yield* readyCommand(formatter, root, fillFile(file));

    return yield* runFormatter(root, command, deadline).pipe(
      Effect.map((end) => {
        if (end.exitCode === 0) {
          return Option.none<FormatRefusal>();
        }

        return Option.some({
          ...end,
          file: relative,
          program,
        });
      }),
      Effect.catchTags({
        ProcessLost: (lost) => {
          return skipped(`${program} was lost after it started, so the edited file may be formatted in part: ${lost.message}`);
        },
        ProcessNotStarted: (notStarted) => {
          return skipped(`${program} could not be started, so the edited file was not formatted: ${notStarted.message}`);
        },
        ProcessSignalled: (signalled) => {
          return skipped(`${program} was ended by ${signalled.signal}; the edited file may be formatted in part.`);
        },
        ProcessTimedOut: () => {
          return skipped(`${program} did not finish within ${Duration.format(deadline)} and was stopped; the edited file may be formatted in part.`);
        },
      }),
    );
  },
  (formatting, _taken, { call, root }) => {
    return Effect.catchTag(formatting, 'ToolProgramMissing', (missing) => {
      return Effect.as(noteMissing(call, root, missing), Option.none<FormatRefusal>());
    });
  },
);
