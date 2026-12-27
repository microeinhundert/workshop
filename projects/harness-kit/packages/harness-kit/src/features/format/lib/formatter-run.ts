import { Console, Duration, Effect, Option } from 'effect';

import { runFormatter } from '#src/features/format/api/formatter-program.ts';
import type { FormatRefusal } from '#src/features/format/model/format-refusal.ts';
import { fillFile } from '#src/features/format/model/formatter.ts';
import { readyCommand } from '#src/features/project-tool/lib/tool-command.ts';
import { missingProgramText } from '#src/features/project-tool/model/missing-program.ts';
import type { ProjectTool } from '#src/features/project-tool/model/project-tool.ts';

/**
 * Writes a skip note on standard error, which Claude Code keeps in the session's transcript for the user: a hook that
 * exits with 0 hands none of it to the agent.
 */
export const skipNote = (note: string) => {
  return Console.error(`format-on-edit: ${note}`);
};

/**
 * Writes the skip note of a formatter that gave no exit code, which leaves nothing for the agent to correct.
 */
const skipped = (note: string) => {
  return Effect.as(skipNote(note), Option.none<FormatRefusal>());
};

/**
 * A file to format: its absolute path, its name relative to the folder, and the folder.
 */
interface FormatPlace {
  readonly file: string;
  readonly relative: string;
  readonly root: string;
}

/**
 * Formats the given file with the chosen formatter, in the folder: its command behind its prefix where the folder holds
 * the prefix's file. Gives the refusal of a formatter that exits with a code other than 0. A program that is not
 * installed, a formatter that cannot be started, that a signal ends or that outlasts its deadline writes a skip note,
 * each its own.
 */
export const formatWith = Effect.fnUntraced(
  function* (formatter: ProjectTool, { file, relative, root }: FormatPlace, deadline: Duration.Duration) {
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
  Effect.catchTag('ToolProgramMissing', (missing) => {
    return skipped(missingProgramText(missing, 'the edited file was not formatted'));
  }),
);
