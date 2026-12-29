import { Array, Function, Option, pipe, Predicate } from 'effect';

import { isSourcing, shellAfterUnset, wrapsInCurrentShell } from '#src/features/invocation/model/current-shell.ts';
import { afterDefinition } from '#src/features/invocation/model/function-definitions.ts';
import { type Reading, settled } from '#src/features/invocation/model/reading.ts';
import { changeDirectory, childShell, lostShell } from '#src/features/invocation/model/shell-state.ts';
import { wordValue } from '#src/features/invocation/model/word-value.ts';
import { commandScripts } from '#src/features/syntax/model/traverse.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

/**
 * The reading of a line as it is written, which follows one shell: every pipeline of a list and every script of a
 * compound command runs, one after another, a variable holds what a plain assignment (`NAME=value`) gave it, and a
 * child shell sees every variable and no function. A line that skips a part, declares a variable (`export`) or hands a
 * child shell a function may leave another shell, which `possible-reading.ts` follows.
 *
 * A list of one pipeline and a compound command of one script are walked without a loop around them, whose frames would
 * count against how deeply a line may nest.
 */
export const WRITTEN_READING: Reading = {
  afterBuiltin: (shell, call) => {
    const changed = pipe(
      shellAfterUnset(shell, call),
      Option.orElse(() => {
        return changeDirectory(shell, call);
      }),
      Option.getOrElse(Function.constant(shell)),
    );

    return [changed];
  },
  afterCompound: (command, shells, walk) => {
    const scripts = commandScripts(command);

    if (Predicate.isTupleOf(scripts, 1)) {
      return walk.walkScript(scripts[0], shells, walk);
    }

    return Array.reduce(scripts, settled(shells), ({ after }, script) => {
      return walk.walkScript(script, after, walk);
    });
  },
  afterDefinition,
  afterList: ({ pipelines }, shells, walk) => {
    if (Predicate.isTupleOf(pipelines, 1)) {
      return walk.walkPipeline(pipelines[0], shells, walk);
    }

    return Array.reduce(pipelines, settled(shells), ({ after }, pipeline) => {
      return walk.walkPipeline(pipeline, after, walk);
    });
  },
  afterPipe: Function.identity,
  afterUnread: (shell) => {
    return [lostShell(shell)];
  },
  argumentValue: wordValue,
  assignedValue: wordValue,
  childShell,
  doubtsPartial: false,
  endsShell: Function.constFalse,
  evalShell: Function.identity,
  expandedShell: Function.identity,
  hidesFolder: Function.constFalse,
  isUnread: isSourcing,
  sharesShell: wrapsInCurrentShell,
  textReader: Function.constant({
    bodyText: ({ body }) => {
      return body;
    },
    printsPlainly: Function.constTrue,
    wordText,
  }),
};
