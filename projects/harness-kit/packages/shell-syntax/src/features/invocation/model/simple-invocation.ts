import { Array, Function, Option } from 'effect';

import { givenEnvironment, type Scope, stageOf } from '#src/features/invocation/model/command-stage.ts';
import { builtinTaken, evaluatedText, evaluatesHere, evaluatesUnread, isInCurrentShell, SOURCING } from '#src/features/invocation/model/current-shell.ts';
import { derivedScript } from '#src/features/invocation/model/derived-script.ts';
import type { Wrapper } from '#src/features/invocation/model/invocation.ts';
import { moved, type Outcome, settled, type Walk } from '#src/features/invocation/model/reading.ts';
import { assignVariables, type Shell } from '#src/features/invocation/model/shell-state.ts';
import type { Unwrapped } from '#src/features/invocation/model/unwrapped.ts';
import { affordingShell, walkLookup } from '#src/features/invocation/model/walk-costs.ts';
import { recordRedirections, type Stage, walkApart, walkDerived } from '#src/features/invocation/model/walk.ts';
import { unwrap } from '#src/features/invocation/model/wrappers.ts';
import type { SimpleCommand } from '#src/features/syntax/model/syntax-tree.ts';
import { commandWords, wordScripts } from '#src/features/syntax/model/traverse.ts';

/**
 * What walking a simple command gives: the shells after it, the command it runs when that is a command of its own, and
 * whether that command is a shell that reads its script from its input with none of its own, which a pipe into it may
 * give.
 */
export interface SimpleOutcome extends Outcome {
  readonly readsInput: boolean;
  readonly stage: Option.Option<Stage>;
}

/**
 * The builtins that move the shell, which leave it where it was when they fail.
 */
const MOVING = ['cd', 'popd', 'pushd'];

/**
 * The outcome of something the walk cannot read that ran in the shell (a script it sources, an `eval` of a text it does
 * not know, a function that moves): in no folder it knows, whether it failed or not. As a move, it is taken to succeed
 * where the line goes on with `&&`, so that a `cd` to a folder the walk knows settles the shell again.
 */
const afterUnread = ({ shell, walk }: Scope) => {
  const after = walk.reading.afterUnread(shell, walk);

  return moved(after, after);
};

/**
 * The outcome of a builtin of the current shell: the shells it leaves, where a move that fails leaves the shell as it
 * was. A move that leaves the very shell it found (`popd` with nothing on the stack) is one that fails.
 */
const builtinOutcome = (command: SimpleCommand, unwrapped: Unwrapped, { lookup, shell, walk }: Scope): Outcome => {
  const { program, taken } = builtinTaken(unwrapped);

  const after = walk.reading.afterBuiltin(shell, {
    args: Array.drop(command.words, unwrapped.consumed + taken),
    lookup,
    program,
    texts: Array.drop(unwrapped.argv, taken),
    walk,
  });

  const stays = Array.some(after, (left) => {
    return left === shell;
  });

  if (Array.contains(MOVING, program) && !stays) {
    return moved(after, [shell]);
  }

  return settled(after);
};

/**
 * The outcome of a command that is no script the walk parses again: the shells a builtin leaves (behind `command` or
 * `builtin` too), those after a script it sources or a function the line defined that moves, or the shell as it was.
 */
const commandOutcome = (command: SimpleCommand, unwrapped: Unwrapped, scope: Scope): Outcome => {
  const { program } = builtinTaken(unwrapped);

  if (!isInCurrentShell(unwrapped)) {
    return settled([scope.shell]);
  }

  if (Array.contains(SOURCING, program) || Array.contains(scope.shell.movers, program)) {
    return afterUnread(scope);
  }

  return builtinOutcome(command, unwrapped, scope);
};

/**
 * Whether a command ends the shell it runs in, as the walk reads it.
 */
const endsShell = (unwrapped: Unwrapped, { reading }: Walk) => {
  return isInCurrentShell(unwrapped) && reading.endsShell(builtinTaken(unwrapped).program);
};

/**
 * The outcome of a command that runs no command of its own: the shells after it, and no stage.
 */
export const stageless = (outcome: Outcome): SimpleOutcome => {
  return {
    ...outcome,
    readsInput: false,
    stage: Option.none(),
  };
};

/**
 * The outcome of a command of assignments alone, which fails only through a substitution in a value.
 */
const assignmentOutcome = (command: SimpleCommand, { lookup, shell }: Scope): Outcome => {
  const after = [assignVariables(shell, lookup, command.assignments)];

  const substitutes = Array.some(commandWords(command), (word) => {
    return Array.isReadonlyArrayNonEmpty(wordScripts(word));
  });

  if (substitutes) {
    return settled(after);
  }

  return moved(after, []);
};

/**
 * What walking the script a wrapper runs takes: the script's text and wrappers, and the shell it starts from.
 */
interface ScriptWalk {
  readonly derivation: {
    readonly text: string;
    readonly wrappers: readonly Wrapper[];
  };
  readonly scope: Scope;
}

/**
 * Walks the script a wrapper of a command runs, parsed again, from the shell the walk is in, or a child of it unless an
 * `eval` runs the script in it; gives the outcome of the command: that of the script for an `eval`, the shells after
 * something unread for an `eval` of a word whose value the walk does not know, else the shell as it was.
 */
const walkedScript = (command: SimpleCommand, unwrapped: Unwrapped, { derivation, scope }: ScriptWalk) => {
  const { lookup, shell, walk } = scope;
  const here = evaluatesHere(unwrapped);

  const text = Option.getOrElse(evaluatedText(command, unwrapped, lookup), Function.constant(derivation.text));
  const start = here ? walk.reading.evalShell : walk.reading.childShell;

  const outcome = walkDerived(walk, start(shell, givenEnvironment(command, unwrapped, scope)), {
    ...derivation,
    remote: unwrapped.remote,
    span: command.span,
    text,
  });

  if (!here) {
    return settled([shell]);
  }

  if (evaluatesUnread(command, unwrapped, lookup)) {
    return afterUnread(scope);
  }

  return outcome;
};

/**
 * The scope of a command in a shell, once the shell expanded its words.
 */
const scopeIn = (command: SimpleCommand, before: Shell, walk: Walk): Scope => {
  const shell = walk.reading.expandedShell(before, command, walkLookup(walk, before));
  const lookup = walkLookup(walk, shell);

  return {
    lookup,
    reader: walk.reading.textReader(lookup),
    shell,
    walk,
  };
};

/**
 * Walks a simple command in a shell, past the substitutions in its words: its file redirections, then the command it
 * runs, behind its wrappers, or the script a wrapper runs, parsed again. A command of assignments alone sets the
 * shell's variables.
 */
const walkInShell = (command: SimpleCommand, scope: Scope): SimpleOutcome => {
  recordRedirections(scope.walk, command.redirections, scope);

  if (Array.isReadonlyArrayEmpty(command.words)) {
    return stageless(assignmentOutcome(command, scope));
  }

  const unwrapped = unwrap(Array.map(command.words, scope.reader.wordText), scope.walk.meter);

  if (endsShell(unwrapped, scope.walk)) {
    return stageless(settled([]));
  }

  return Option.match(derivedScript(command, unwrapped, scope.reader), {
    onNone: () => {
      return {
        ...commandOutcome(command, unwrapped, scope),
        readsInput: unwrapped.runs === 'input',
        stage: Option.some(stageOf(command, unwrapped, scope)),
      };
    },
    onSome: (derivation) => {
      return stageless(
        walkedScript(command, unwrapped, {
          derivation,
          scope,
        }),
      );
    },
  });
};

/**
 * Walks a simple command from each of the shells it may run in: the substitutions in its words, once for all of them,
 * so that nested ones cost no more than their size, then the command itself, whose outcome stands at its shell's place.
 * From a shell past what the walk may cost it is left out.
 */
export const walkSimpleCommand = (command: SimpleCommand, shells: readonly Shell[], walk: Walk): readonly SimpleOutcome[] => {
  walkApart(walk, Array.flatMap(commandWords(command), wordScripts), shells);

  const affords = affordingShell(walk, command);

  return Array.map(shells, (shell) => {
    if (!affords(shell)) {
      return stageless(settled([shell]));
    }

    return walkInShell(command, scopeIn(command, shell, walk));
  });
};
