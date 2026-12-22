import { Array, Function, MutableRef, Option, pipe, Predicate, Schema, String, Struct } from 'effect';
import { ChildProcess } from 'effect/process';

import { commandChildShell } from '#src/features/invocation/model/child-shell.ts';
import { type CommandLineWalk, type DerivedScript, type FileRedirection, type Invocation, type Location, Wrapper } from '#src/features/invocation/model/invocation.ts';
import { producedText } from '#src/features/invocation/model/produced-text.ts';
import { makeShell, mayNotRun, type Shell, variableLookup, withFunction } from '#src/features/invocation/model/shell-state.ts';
import { type SimpleOutcome, walkSimpleCommand } from '#src/features/invocation/model/simple-invocation.ts';
import { emit, recordRedirections, type Stage, type Walk, walkApart, walkDerived } from '#src/features/invocation/model/walk.ts';
import { type Assignment, type Command, type FunctionDefinition, type Pipeline, type Script, SimpleCommand } from '#src/features/syntax/model/syntax-tree.ts';
import { allPipelines, commandScripts, commandWords, wordScripts } from '#src/features/syntax/model/traverse.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

/**
 * A command of a pipeline as the walk found it: what walking it gave, and where it stands in the pipeline.
 */
interface PipelineStep {
  readonly index: number;
  readonly outcome: SimpleOutcome;
}

/**
 * The commands that move the shell they run in, read by name: `cd`, `pushd`, `popd` and a script it sources.
 */
const MOVES = ['.', 'cd', 'popd', 'pushd', 'source'];

/**
 * The words in front of a command that run it in the same shell (`builtin cd`, `command cd`, `eval cd …`).
 */
const PASSING = ['builtin', 'command', 'eval'];

/**
 * The program a simple command runs in the shell it is in: its first word past `builtin`, `command` and `eval`, read up
 * to its first space (`eval 'cd /srv'` runs `cd`).
 */
const currentShellProgram = (command: SimpleCommand) => {
  return pipe(
    Array.findFirst(Array.map(command.words, wordText), (text) => {
      return !Array.contains(PASSING, text);
    }),
    Option.map((text) => {
      return pipe(text, String.trim, String.split(' '), Array.headNonEmpty);
    }),
  );
};

/**
 * The shell after a function definition: the function's name among the movers when a command anywhere in its body moves
 * the shell (a `cd`, `pushd`, `popd`, a sourced script, a call of another function that moves), so that a call of it
 * loses the folder. The body is read, not walked again: a move it balances out still counts, and nested definitions
 * cost no more than their size.
 */
const definedFunction = (definition: FunctionDefinition, shell: Shell): Shell => {
  const moves = Array.some(allPipelines(definition.body), ({ commands }) => {
    return Array.some(Array.filter(commands, Schema.is(SimpleCommand)), (command) => {
      return Option.exists(currentShellProgram(command), (program) => {
        return Array.contains(MOVES, program) || Array.contains(shell.movers, program);
      });
    });
  });

  return withFunction(shell, {
    moves,
    name: definition.name,
  });
};

/**
 * Records the file redirections of a compound command, then walks the scripts it runs one after another, through the
 * same shell (a `cd` in a condition moves the body), or apart from it for a subshell and a function body. Outside a
 * `{ … }` group, a script may not run, so a function it removes or redefines stays a mover (`mayNotRun`).
 */
const walkCompound = (command: Exclude<Command, SimpleCommand>, shell: Shell, walk: Walk) => {
  walkApart(walk, Array.flatMap(commandWords(command), wordScripts), shell);
  recordRedirections(walk, Predicate.isTagged(command, 'FunctionDefinition') ? [] : command.redirections, {
    lookup: variableLookup(shell, walk.location),
    shell,
  });

  const scripts = commandScripts(command);

  if (Predicate.isTagged(command, 'FunctionDefinition')) {
    walkApart(walk, scripts, shell);

    return definedFunction(command, shell);
  }

  if (Predicate.isTagged(command, 'Subshell')) {
    walkApart(walk, scripts, shell);

    return shell;
  }

  return Array.reduce(scripts, shell, (current, script) => {
    const after = walk.walkScript(script, current, walk);

    if (Predicate.isTagged(command, 'Group')) {
      return after;
    }

    return mayNotRun(current, after);
  });
};

/**
 * Walks one command of a pipeline: a simple command gives its outcome, a compound command emits what it runs.
 */
const walkStage = (command: Command, shell: Shell, walk: Walk): SimpleOutcome => {
  if (Predicate.isTagged(command, 'SimpleCommand')) {
    return walkSimpleCommand(command, shell, walk);
  }

  return {
    readsInput: false,
    shell: walkCompound(command, shell, walk),
    stage: Option.none(),
  };
};

/**
 * The wrappers of a shell a pipe gives its script: the stage's own, then the shell itself, reading its input.
 */
const inputWrappers = (stage: Option.Option<Stage>) => {
  return Array.flatMap(Option.toArray(stage), ({ argv, wrappers }) => {
    return Array.append(
      wrappers,
      Wrapper.make({
        argv,
        runs: 'input',
      }),
    );
  });
};

/**
 * The `NAME=value` prefixes of a pipeline's command, which it hands the shell it runs.
 */
const stageAssignments = (pipeline: Pipeline, index: number): readonly Assignment[] => {
  return pipe(
    Array.get(pipeline.commands, index),
    Option.filter(Schema.is(SimpleCommand)),
    Option.match({
      onNone: Function.constant([]),
      onSome: Struct.get('assignments'),
    }),
  );
};

/**
 * The stage of a pipeline's command, or nothing when the command is a shell the previous command's output gives a
 * script (`echo … | sh`), which is walked as a script of its own instead.
 */
const fedStage = (pipeline: Pipeline, { index, outcome }: PipelineStep, walk: Walk) => {
  const fed = pipe(
    Option.liftPredicate(outcome, ({ readsInput }) => {
      return readsInput;
    }),
    Option.flatMap(() => {
      return Array.get(pipeline.commands, index - 1);
    }),
    Option.filter(Schema.is(SimpleCommand)),
    Option.flatMap(producedText),
  );

  return Option.match(fed, {
    onNone: () => {
      return outcome.stage;
    },
    onSome: (text) => {
      const child = commandChildShell(outcome.shell, walk.location, {
        assignments: stageAssignments(pipeline, index),
        lookup: variableLookup(outcome.shell, walk.location),
      });

      walkDerived(walk, child, {
        remote: false,
        span: pipeline.span,
        text,
        wrappers: inputWrappers(outcome.stage),
      });

      return Option.none();
    },
  });
};

/**
 * How a pipe joins two commands: standard error too for `|&`.
 */
const pipeOptions = (operator: Option.Option<'|&' | '|'>): ChildProcess.PipeOptions => {
  if (Option.contains(operator, '|&')) {
    return {
      from: 'all',
    };
  }

  return {};
};

/**
 * The pipe of a pipeline's stages, joined as its operators join them.
 */
const pipedCommand = (pipeline: Pipeline, stages: readonly [Stage, ...Stage[]]) => {
  const first: ChildProcess.Command = Array.headNonEmpty(stages).command;

  return Array.reduce(Array.drop(stages, 1), first, (left: ChildProcess.Command, stage, index): ChildProcess.Command => {
    return ChildProcess.pipeTo(left, stage.command, pipeOptions(Array.get(pipeline.pipes, index)));
  });
};

/**
 * A command found on its own, with the values of its words as the one list of its command.
 */
const singleStage = (stage: Stage) => {
  return {
    ...stage,
    values: [stage.values],
  };
};

/**
 * Emits the stages of a pipe: one piped command when every command of the pipeline is one, or one by one otherwise.
 */
const emitPipe = (walk: Walk, pipeline: Pipeline, stages: readonly Stage[]) => {
  const whole = Array.isReadonlyArrayNonEmpty(stages) && stages.length === pipeline.commands.length;

  if (whole) {
    emit(
      walk,
      {
        command: pipedCommand(pipeline, stages),
        values: Array.map(stages, Struct.get('values')),
        words: Array.flatMap(stages, Struct.get('words')),
        wrappers: Array.flatMap(stages, Struct.get('wrappers')),
      },
      pipeline.span,
    );

    return;
  }

  Array.forEach(stages, (stage) => {
    emit(walk, singleStage(stage), pipeline.span);
  });
};

/**
 * Walks a pipeline of several commands, each in a subshell of its own, which leaves the shell as it was.
 */
const walkPipe = (pipeline: Pipeline, shell: Shell, walk: Walk) => {
  const outcomes = Array.map(pipeline.commands, (command) => {
    return walkStage(command, shell, walk);
  });

  const stages = Array.getSomes(
    Array.map(outcomes, (outcome, index) => {
      return fedStage(
        pipeline,
        {
          index,
          outcome,
        },
        walk,
      );
    }),
  );

  emitPipe(walk, pipeline, stages);

  return shell;
};

/**
 * Walks a pipeline: a lone command runs in the current shell, which its `cd` moves; several run as a pipe.
 */
const walkPipeline = (pipeline: Pipeline, shell: Shell, walk: Walk) => {
  const commands = pipeline.commands;

  if (!Predicate.isTupleOf(commands, 1)) {
    return walkPipe(pipeline, shell, walk);
  }

  const outcome = walkStage(commands[0], shell, walk);

  Option.match(outcome.stage, {
    onNone: Function.constVoid,
    onSome: (stage) => {
      emit(walk, singleStage(stage), pipeline.span);
    },
  });

  return outcome.shell;
};

/**
 * Walks a script statement by statement; a statement sent to the background runs in a subshell of its own, and a
 * pipeline after `&&` or `||` may not run, so a function it removes or redefines stays a mover (`mayNotRun`).
 */
const walkScript = (script: Script, shell: Shell, walk: Walk): Shell => {
  return Array.reduce(script.statements, shell, (current, statement) => {
    const after = Array.reduce(statement.body.pipelines, current, (inner, pipeline, index) => {
      const walked = walkPipeline(pipeline, inner, walk);

      if (index === 0) {
        return walked;
      }

      return mayNotRun(inner, walked);
    });

    if (statement.background) {
      return current;
    }

    return after;
  });
};

/**
 * Walks a parsed command line from `location` once, collecting the commands it would run, the files it redirects and
 * the scripts its wrappers run, parsed again: what `invocations` and `fileRedirections` give, the derived scripts, for
 * a caller that reads their syntax trees too (a guard scanning every script a line runs for text bash evaluates), and
 * the folder the line leaves the shell in.
 */
export const commandLineWalk = (script: Script, location: Location): CommandLineWalk => {
  const derived = MutableRef.make<readonly DerivedScript[]>([]);
  const found = MutableRef.make<readonly Invocation[]>([]);
  const partial = MutableRef.make(false);
  const redirected = MutableRef.make<readonly FileRedirection[]>([]);

  const end = walkScript(script, makeShell(location), {
    derived,
    found,
    location,
    partial,
    redirected,
    remote: false,
    segment: Option.none(),
    walkScript,
    wrappers: [],
  });

  return {
    derived: MutableRef.get(derived),
    end: end.cwd,
    invocations: MutableRef.get(found),
    partial: MutableRef.get(partial),
    redirections: MutableRef.get(redirected),
  };
};

/**
 * The commands a parsed command line would run, in the order they appear, each with its folder followed through
 * `cd`, `pushd` and `popd` from `location`, its environment from `NAME=value` prefixes and `env`, the wrappers it hides
 * behind (`sudo`, `env`, `timeout 5`, `xargs`, `ssh host`, `sh -c`, `eval`, a pipe or heredoc into a shell), and its
 * segment of the text. Substitutions, and the scripts of `sh -c`, `eval` and the like, are walked again; a pipe of
 * commands that all run as commands of their own is one `PipedCommand`.
 */
export const invocations = (script: Script, location: Location): readonly Invocation[] => {
  return commandLineWalk(script, location).invocations;
};

/**
 * The file redirections of a parsed command line, in the order they appear, each with the file it names from the folder
 * its command runs in, followed from `location` as `invocations` follows it: those of simple commands (a redirection
 * without a command too), of compound commands, of substitutions and of the scripts of `sh -c`, `eval` and the like.
 * Heredocs and here-strings open no file and are left out.
 */
export const fileRedirections = (script: Script, location: Location): readonly FileRedirection[] => {
  return commandLineWalk(script, location).redirections;
};
