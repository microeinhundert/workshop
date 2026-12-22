import { Array, Function, Option, pipe } from 'effect';

import { shellAfterUnset } from '#src/features/invocation/model/current-shell.ts';
import { type Reading, settled } from '#src/features/invocation/model/reading.ts';
import { changeDirectory, childShell, lostShell } from '#src/features/invocation/model/shell-state.ts';
import { commandScripts } from '#src/features/syntax/model/traverse.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

/**
 * The reading of a line as it is written, which follows one shell: every pipeline of a list and every script of a
 * compound command runs, one after another, a variable holds what a plain assignment (`NAME=value`) gave it, and a
 * child shell sees every variable and no function. A line that skips a part, declares a variable (`export`) or hands a
 * child shell a function may leave another shell, which `possible-reading.ts` follows.
 */
export const WRITTEN_READING: Reading = {
  afterBuiltin: (shell, call) => {
    const changed = pipe(
      shellAfterUnset(shell, call),
      Option.orElse(() => {
        return changeDirectory(shell, call.lookup, call);
      }),
      Option.getOrElse(Function.constant(shell)),
    );

    return [changed];
  },
  afterCompound: (command, shells, walkScript) => {
    return Array.reduce(commandScripts(command), settled(shells), ({ after }, script) => {
      return walkScript(script, after);
    });
  },
  afterList: ({ pipelines }, shells, walkPipeline) => {
    return Array.reduce(pipelines, settled(shells), ({ after }, pipeline) => {
      return walkPipeline(pipeline, after);
    });
  },
  afterUnread: (shell) => {
    return [lostShell(shell)];
  },
  childShell,
  endsShell: Function.constFalse,
  evalShell: Function.identity,
  expandedShell: Function.identity,
  mostCommands: Number.POSITIVE_INFINITY,
  textReader: Function.constant({
    bodyText: ({ body }) => {
      return body;
    },
    wordText,
  }),
};
