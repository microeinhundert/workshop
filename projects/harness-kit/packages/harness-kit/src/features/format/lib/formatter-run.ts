import { Console, Duration, Effect } from 'effect';

import { runFormatter } from '#src/features/format/api/formatter-program.ts';
import { fillFile } from '#src/features/format/model/formatter.ts';
import { readyCommand } from '#src/features/project-tool/lib/tool-command.ts';
import { missingProgramText } from '#src/features/project-tool/model/missing-program.ts';
import type { ProjectTool } from '#src/features/project-tool/model/project-tool.ts';

/**
 * Writes a skip note on standard error, where Claude Code shows it to the user and never to the agent as a refusal.
 */
export const skipNote = (note: string) => {
  return Console.error(`format-on-edit: ${note}`);
};

/**
 * Formats the given file with the chosen formatter, in the folder: its command behind its prefix where the folder holds
 * the prefix's file. A program that is not installed, a formatter that cannot be started, that a signal ends or that
 * outlasts its deadline writes a skip note, each its own.
 */
export const formatWith = Effect.fnUntraced(
  function* (formatter: ProjectTool, place: { readonly file: string; readonly root: string }, deadline: Duration.Duration) {
    const { command, program } = yield* readyCommand(formatter, place.root, fillFile(place.file));

    const ended = yield* runFormatter(place.root, command, deadline).pipe(
      Effect.catchTags({
        ProcessLost: (lost) => {
          return Effect.as(skipNote(`${program} was lost after it started, so the edited file may be formatted in part: ${lost.message}`), true);
        },
        ProcessNotStarted: (notStarted) => {
          return Effect.as(skipNote(`${program} could not be started, so the edited file was not formatted: ${notStarted.message}`), true);
        },
        ProcessSignalled: (signalled) => {
          return Effect.as(skipNote(`${program} was ended by ${signalled.signal}; the edited file may be formatted in part.`), true);
        },
      }),
    );

    if (!ended) {
      yield* skipNote(`${program} did not finish within ${Duration.format(deadline)} and was stopped; the edited file may be formatted in part.`);
    }
  },
  Effect.catchTag('ToolProgramMissing', (missing) => {
    return skipNote(missingProgramText(missing, 'the edited file was not formatted'));
  }),
);
